// stripe-webhook: single-file version for pasting into Supabase → Edge Functions → Deploy a new function → Via editor.
// Same code as supabase/functions/stripe-webhook (shared helpers copied in). Function name must be exactly: stripe-webhook
import { createClient } from 'jsr:@supabase/supabase-js@2';

// ---- from _shared/cors.ts ----
// Shared CORS headers so the website can call these functions from the browser.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function env(name: string, fallback = ''): string {
  return Deno.env.get(name) ?? fallback;
}

// ---- from _shared/stripe.ts ----
// Minimal Stripe helpers using Stripe's REST API directly (no SDK needed).

function formEncode(obj: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') out.push(...formEncode(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

async function stripeRequest(secret: string, path: string, params: Record<string, unknown>) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formEncode(params).join('&'),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message ?? 'Stripe request failed');
  return data;
}

interface CheckoutInput {
  secret: string;
  name: string;
  description?: string;
  amountCents: number;
  email?: string;
  kind: 'enrollment' | 'booking';
  id: string;
  successUrl: string;
  cancelUrl: string;
}

function createCheckoutSession(i: CheckoutInput) {
  return stripeRequest(i.secret, 'checkout/sessions', {
    mode: 'payment',
    success_url: i.successUrl,
    cancel_url: i.cancelUrl,
    customer_email: i.email,
    client_reference_id: i.id,
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    metadata: { kind: i.kind, id: i.id },
    payment_intent_data: { metadata: { kind: i.kind, id: i.id } },
    line_items: {
      0: {
        quantity: 1,
        price_data: {
          currency: 'cad',
          unit_amount: i.amountCents,
          product_data: { name: i.name, description: i.description },
        },
      },
    },
  });
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Checks the Stripe-Signature header. Returns true only for genuine, recent events. */
async function verifyStripeSignature(rawBody: string, header: string | null, secret: string, toleranceSec = 300) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(
    header.split(',').map((p) => {
      const i = p.indexOf('=');
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = parts['t'];
  const signatures = header.split(',').filter((p) => p.trim().startsWith('v1=')).map((p) => p.trim().slice(3));
  if (!t || !signatures.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > toleranceSec) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${rawBody}`)));
  return signatures.some((s) => safeEqual(s, sig));
}

// ---- from _shared/email.ts ----
// Optional e-mails through Resend (https://resend.com). Skipped when RESEND_API_KEY is not set.

async function sendEmail(to: string | string[], subject: string, html: string) {
  const key = env('RESEND_API_KEY');
  const from = env('EMAIL_FROM', 'French with Kohli <onboarding@resend.dev>');
  if (!key || !to || (Array.isArray(to) && !to.length)) return;
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html }),
    });
  } catch (_e) {
    // E-mail is a nice-to-have; never fail the payment because of it.
  }
}

function escapeHtml(s: string) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

// ---- stripe-webhook ----
// Receives Stripe events and marks enrolments / consultations as paid.
// Deploy with:  supabase functions deploy stripe-webhook --no-verify-jwt

Deno.serve(async (req) => {
  const raw = await req.text();
  const ok = await verifyStripeSignature(raw, req.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET'));
  if (!ok) return new Response('Bad signature', { status: 400 });

  const event = JSON.parse(raw);
  const s = event?.data?.object ?? {};
  const kind = s?.metadata?.kind;
  const id = s?.metadata?.id;
  if (!kind || !id) return new Response('ignored', { status: 200 });

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const site = env('SITE_URL', '').replace(/\/$/, '');

  if ((event.type === 'checkout.session.completed' && s.payment_status === 'paid') ||
      event.type === 'checkout.session.async_payment_succeeded') {
    const { error } = await db.rpc('mark_paid', { p_kind: kind, p_id: id, p_session: s.id, p_amount: s.amount_total });
    if (error) return new Response(error.message, { status: 500 });

    if (kind === 'booking') {
      const { data: b } = await db.from('consult_bookings').select('*').eq('id', id).single();
      if (b) {
        const when = new Date(b.starts_at).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'full', timeStyle: 'short' });
        const link = `${site}/booking/${b.access_token}`;
        await sendEmail(b.email, 'Your 1:1 consultation is booked',
          `<p>Hi ${escapeHtml(b.full_name)},</p><p>Your 1:1 consultation with Vaibhav Kohli is booked for <b>${escapeHtml(when)}</b> (Toronto time), ${b.duration_min} minutes on Zoom.</p>` +
          `<p>Open this page to join the call. The Zoom button switches on 10 minutes before your time:<br><a href="${link}">${link}</a></p><p>French with Kohli</p>`);
        const admin = env('ADMIN_NOTIFY_EMAIL');
        if (admin) await sendEmail(admin, `New consultation: ${b.full_name}`,
          `<p>${escapeHtml(b.full_name)} booked ${escapeHtml(when)}.</p><p>Email: ${escapeHtml(b.email)}<br>Phone: ${escapeHtml(b.phone)}<br>WhatsApp: ${escapeHtml(b.whatsapp)}</p>`);
      }
    } else if (kind === 'enrollment') {
      const admin = env('ADMIN_NOTIFY_EMAIL');
      if (admin) await sendEmail(admin, 'New course enrolment', `<p>A student just paid for a course. Open the admin portal to see the details.</p>`);
    }
  } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
    await db.rpc('cancel_pending', { p_kind: kind, p_id: id });
  }
  return new Response('ok', { status: 200 });
});
