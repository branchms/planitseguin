// Small shared helpers: responses, input cleaning, dates (America/Chicago), hashing.
import crypto from 'node:crypto';

export const TZ = 'America/Chicago';

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
export const fail = (status, message, extra = {}) => json({ ok: false, error: message, ...extra }, status);

export function clientIp(req, context) {
  return (
    req.headers.get('x-nf-client-connection-ip') ||
    context?.ip ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'local'
  );
}
export const hashIp = (ip) =>
  crypto.createHash('sha256').update((process.env.IP_HASH_SALT || 'plan-it-seguin') + ip).digest('hex').slice(0, 16);

export function cleanText(v, max) {
  if (v == null) return '';
  return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+\n/g, '\n').trim().slice(0, max);
}
export const clamp = (n, lo, hi, dflt) => {
  n = Number(n);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, Math.round(n)));
};

export async function readJson(req, maxBytes = 8192) {
  const text = await req.text();
  if (text.length > maxBytes) throw Object.assign(new Error('Request too large'), { status: 413 });
  try { return JSON.parse(text || '{}'); } catch { throw Object.assign(new Error('Bad JSON'), { status: 400 }); }
}

// ---- dates: all "YYYY-MM-DD" strings, no time zones involved ----
export const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
export function todayISO(now = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return p; // en-CA gives YYYY-MM-DD
}
const toUTC = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export function addDays(iso, n) {
  const d = new Date(toUTC(iso) + n * 86400000);
  return d.toISOString().slice(0, 10);
}
export const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / 86400000);
export const dow = (iso) => new Date(toUTC(iso)).getUTCDay(); // 0 = Sunday
export function validISO(iso) {
  if (!ISO_RE.test(iso || '')) return false;
  const d = new Date(toUTC(iso));
  return d.toISOString().slice(0, 10) === iso;
}
export function* eachDay(start, end) {
  for (let d = start; d <= end; d = addDays(d, 1)) yield d;
}
export const overlaps = (aS, aE, bS, bE) => aS <= bE && bS <= aE;

export function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
export const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
