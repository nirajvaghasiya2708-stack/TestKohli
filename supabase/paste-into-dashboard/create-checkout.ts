// create-checkout: single-file version for pasting into Supabase → Edge Functions → Deploy a new function → Via editor.
// Same code as supabase/functions/create-checkout (shared helpers copied in). Function name must be exactly: create-checkout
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

// ---- create-checkout ----
// Starts a payment.
//  • { type: 'course', plan: 'p1' | 'p2', batch_id }      → logged-in student enrols in a batch
//  • { type: 'consult', slot_id, full_name, email, phone, whatsapp, message } → anyone books a 1:1 consultation
// Seats and time slots are reserved in the database first (atomically), then a Stripe Checkout page is created.

const PLAN_NAMES: Record<string, string> = {
  p1: 'Phase 1 · Full grammar course, Basic to Advanced (4 months)',
  p2: 'Phase 2 · Non-exam-specific practice (1.5 months)',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const url = env('SUPABASE_URL');
  const service = createClient(url, env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const site = env('SITE_URL', 'http://localhost:5173').replace(/\/$/, '');
  const stripeKey = env('STRIPE_SECRET_KEY');
  const demo = !stripeKey && env('DEMO_PAYMENTS') === 'true';
  if (!stripeKey && !demo) return json({ error: 'Payments are not set up yet. Please contact us.' }, 503);

  let body: Record<string, string>;
  try { body = await req.json(); } catch { return json({ error: 'Invalid request' }, 400); }

  try {
    if (body.type === 'course') {
      const auth = req.headers.get('Authorization') ?? '';
      const userClient = createClient(url, env('SUPABASE_ANON_KEY'), {
        global: { headers: { Authorization: auth } }, auth: { persistSession: false },
      });
      const { data: u } = await userClient.auth.getUser();
      if (!u?.user) return json({ error: 'Please log in first' }, 401);
      const { data: row, error } = await userClient.rpc('create_pending_enrollment', { p_plan: body.plan, p_batch: body.batch_id });
      if (error) return json({ error: error.message }, 409);
      const successUrl = `${site}/enroll/success?enrollment=${row.id}`;
      if (demo) {
        await service.rpc('mark_paid', { p_kind: 'enrollment', p_id: row.id, p_session: null, p_amount: row.amount_cents });
        return json({ url: successUrl, demo: true });
      }
      const session = await createCheckoutSession({
        secret: stripeKey, name: PLAN_NAMES[body.plan] ?? 'French with Kohli course', amountCents: row.amount_cents,
        email: u.user.email, kind: 'enrollment', id: row.id,
        successUrl, cancelUrl: `${site}/enroll?plan=${body.plan}&cancelled=1`,
      });
      await service.from('enrollments').update({ stripe_session_id: session.id }).eq('id', row.id);
      return json({ url: session.url });
    }

    if (body.type === 'consult') {
      const { data: row, error } = await service.rpc('create_pending_booking', {
        p_slot: body.slot_id, p_name: body.full_name ?? '', p_email: body.email ?? '',
        p_phone: body.phone ?? '', p_whatsapp: body.whatsapp ?? '', p_message: body.message ?? '',
      });
      if (error) return json({ error: error.message }, 409);
      const successUrl = `${site}/booking/${row.access_token}`;
      if (demo) {
        await service.rpc('mark_paid', { p_kind: 'booking', p_id: row.id, p_session: null, p_amount: row.amount_cents });
        return json({ url: successUrl, demo: true });
      }
      const when = new Date(row.starts_at).toLocaleString('en-CA', {
        timeZone: 'America/Toronto', dateStyle: 'full', timeStyle: 'short',
      });
      const session = await createCheckoutSession({
        secret: stripeKey, name: '1:1 consultation with Vaibhav Kohli', description: `${when} (Toronto time) · ${row.duration_min} minutes on Zoom`,
        amountCents: row.amount_cents, email: row.email, kind: 'booking', id: row.id,
        successUrl, cancelUrl: `${site}/consultation?cancelled=1`,
      });
      await service.from('consult_bookings').update({ stripe_session_id: session.id }).eq('id', row.id);
      return json({ url: session.url });
    }

    return json({ error: 'Unknown checkout type' }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || 'Could not start the payment' }, 500);
  }
});
