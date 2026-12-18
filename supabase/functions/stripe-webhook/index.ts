// Receives Stripe events and marks enrolments / consultations as paid.
// Deploy with:  supabase functions deploy stripe-webhook --no-verify-jwt
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { env } from '../_shared/cors.ts';
import { verifyStripeSignature } from '../_shared/stripe.ts';
import { escapeHtml, sendEmail } from '../_shared/email.ts';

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
