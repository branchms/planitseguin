// Staff gate for the beta: ONE shared password in the ADMIN_PASSWORD environment variable.
// Login sets a signed, HttpOnly, SameSite=Strict cookie (8 hours). If ADMIN_PASSWORD is not set, the admin area is disabled.
// Before a real launch, switch to individual staff logins (Netlify Identity / the City's single sign-on). See README.
import crypto from 'node:crypto';
const COOKIE = 'pis_admin';
const TTL = 8 * 3600;
const secret = () => process.env.ADMIN_SESSION_SECRET || crypto.createHash('sha256').update('pis-session:' + (process.env.ADMIN_PASSWORD || '')).digest('hex');
const b64 = (b) => Buffer.from(b).toString('base64url');
const sign = (p) => crypto.createHmac('sha256', secret()).update(p).digest('base64url');
export const adminEnabled = () => !!process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 8;
export function makeCookie(secure = true) {
  const payload = b64(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + TTL, v: 1 }));
  return `${COOKIE}=${payload}.${sign(payload)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${TTL}${secure ? '; Secure' : ''}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
export function isAuthed(req) {
  if (!adminEnabled()) return false;
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig) return false;
  const good = sign(payload);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now() / 1000; } catch { return false; }
}
