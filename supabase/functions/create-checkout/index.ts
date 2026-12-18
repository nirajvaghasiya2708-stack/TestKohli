// Starts a payment.
//  • { type: 'course', plan: 'p1' | 'p2', batch_id }      → logged-in student enrols in a batch
//  • { type: 'consult', slot_id, full_name, email, phone, whatsapp, message } → anyone books a 1:1 consultation
// Seats and time slots are reserved in the database first (atomically), then a Stripe Checkout page is created.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { corsHeaders, env, json } from '../_shared/cors.ts';
import { createCheckoutSession } from '../_shared/stripe.ts';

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
