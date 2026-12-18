// Optional e-mails through Resend (https://resend.com). Skipped when RESEND_API_KEY is not set.
import { env } from './cors.ts';

export async function sendEmail(to: string | string[], subject: string, html: string) {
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

export function escapeHtml(s: string) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
