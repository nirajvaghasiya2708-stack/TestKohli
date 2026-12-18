// Dates, times, money and small helpers. All class and consultation times are in the school's
// time zone (Toronto) so everyone sees the same schedule.
export const SCHOOL_TZ = 'America/Toronto';

export const money = (cents) => 'CAD $' + (Number(cents || 0) / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0 });

export const pad2 = (n) => String(n).padStart(2, '0');

/** "07:00" or "07:00:00" → "7:00 AM" */
export function fmtClock(t) {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${pad2(m)} ${ap}`;
}
export function addMinutes(t, mins) {
  const [h, m] = String(t).split(':').map(Number);
  const x = (h * 60 + m + mins) % (24 * 60);
  return `${pad2(Math.floor(x / 60))}:${pad2(x % 60)}`;
}
export const toMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
export const fromMin = (n) => `${pad2(Math.floor(n / 60))}:${pad2(n % 60)}`;

/** Parts of a moment as seen in a time zone. */
export function zoned(date, tz = SCHOOL_TZ) {
  const d = new Date(date);
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
/** Wall-clock date + time in a time zone → real moment (Date). Handles daylight saving. */
export function zonedToDate(dateIso, time, tz = SCHOOL_TZ) {
  const [y, mo, d] = dateIso.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  let guess = Date.UTC(y, mo - 1, d, h, mi);
  for (let i = 0; i < 3; i++) {
    const z = zoned(guess, tz);
    const [zy, zmo, zd] = z.date.split('-').map(Number);
    const [zh, zmi] = z.time.split(':').map(Number);
    const diff = Date.UTC(y, mo - 1, d, h, mi) - Date.UTC(zy, zmo - 1, zd, zh, zmi);
    if (!diff) break;
    guess += diff;
  }
  return new Date(guess);
}
export const todayIso = (tz = SCHOOL_TZ) => zoned(Date.now(), tz).date;
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + n));
  return `${x.getUTCFullYear()}-${pad2(x.getUTCMonth() + 1)}-${pad2(x.getUTCDate())}`;
}
export function weekday(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
export function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });
}
export function shortDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-CA', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
}
export function monthLabel(iso) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'long', year: 'numeric' });
}
/** A moment shown in school time: "Thursday, December 18 · 7:00 PM ET" */
export function momentLabel(ts) {
  const z = zoned(ts);
  return `${longDate(z.date)} · ${fmtClock(z.time)} ET`;
}
/** Same moment in the visitor's own time zone, or '' when it's the school's zone. */
export function localHint(ts) {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ''; }
  if (!tz || zoned(ts, tz).time === zoned(ts).time && zoned(ts, tz).date === zoned(ts).date) return '';
  return new Date(ts).toLocaleString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' your time';
}

export function ytId(url) {
  const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

export const isEmail = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(s || '').trim());
export const digits = (s) => String(s || '').replace(/\D/g, '');
export const waLink = (phone) => 'https://wa.me/' + digits(phone);

export const PLAN_INFO = {
  p1: { name: 'Phase 1 · Full grammar course', short: 'Phase 1 – Grammar', detail: 'Basic to Advanced (A1 → B2) · 4 months · 3 live sessions a week · max 10 students', priceKey: 'price_p1_cents' },
  p2: { name: 'Phase 2 · Non-exam-specific practice', short: 'Phase 2 – Practice', detail: 'Speaking & writing with a native speaker · 1.5 months', priceKey: 'price_p2_cents' },
  p3: { name: 'Phase 3 · 1:1 sessions with Kohli', short: 'Phase 3 – 1:1 with Kohli', detail: 'Exam-specific speaking & writing, 1:1 · 2.5 months', priceKey: 'price_p3_cents' },
};

export const TASK_KINDS = {
  pdf: { label: 'Revision PDF', bg: '#EAF1FC', fg: '#2B4C8C' },
  video: { label: 'YouTube video', bg: '#FBEAEB', fg: '#A81E2C' },
  article: { label: 'French article', bg: '#FFF4E0', fg: '#8A4B00' },
  exercise: { label: 'Exercise', bg: '#E6F4EA', fg: '#1E7A3C' },
  other: { label: 'Other', bg: '#F1F4F9', fg: '#415276' },
};
