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

export async function stripeRequest(secret: string, path: string, params: Record<string, unknown>) {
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

export interface CheckoutInput {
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

export function createCheckoutSession(i: CheckoutInput) {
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
export async function verifyStripeSignature(rawBody: string, header: string | null, secret: string, toleranceSec = 300) {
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
