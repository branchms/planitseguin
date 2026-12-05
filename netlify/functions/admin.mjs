// Staff review API. Everything except /login and /logout needs the signed cookie from lib/auth.mjs.
import { json, fail, readJson, cleanText, clientIp, hashIp, safeEqual, todayISO } from '../lib/util.mjs';
import { getStore, rateLimit } from '../lib/store.mjs';
import { adminEnabled, isAuthed, makeCookie, clearCookie } from '../lib/auth.mjs';
import { listRegistrations, STATUSES } from '../lib/registrations.mjs';
import { getAdapter } from '../lib/adapters/index.mjs';

export const config = { path: '/api/admin/*' };
const NOINDEX = { 'x-robots-tag': 'noindex, nofollow' };
const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
const secure = (req) => new URL(req.url).protocol === 'https:';

export default async (req, context) => {
  if (!adminEnabled()) return fail(503, 'Staff area is not set up yet. Set the ADMIN_PASSWORD environment variable (8+ characters).', { disabled: true });
  const route = new URL(req.url).pathname.replace(/^\/api\/admin\/?/, '').replace(/\/$/, '');
  const store = await getStore();

  if (route === 'login' && req.method === 'POST') {
    const ip = hashIp(clientIp(req, context));
    const rl = await rateLimit(store, `adminlogin/${ip}/${Math.floor(Date.now() / 900000)}`, 8, 900);
    if (!rl.allowed) return fail(429, 'Too many attempts. Please wait 15 minutes.');
    let b; try { b = await readJson(req, 512); } catch { return fail(400, 'Bad request'); }
    if (!safeEqual(b.password || '', process.env.ADMIN_PASSWORD)) return fail(401, 'That password is not right.');
    return json({ ok: true }, 200, { 'set-cookie': makeCookie(secure(req)), ...NOINDEX });
  }
  if (route === 'logout') return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  if (!isAuthed(req)) return fail(401, 'Please sign in.', { needsLogin: true });
  if (req.method !== 'GET' && req.headers.get('x-requested-with') !== 'fetch') return fail(400, 'Missing header'); // CSRF belt-and-braces (cookie is also SameSite=Strict)

  if (route === 'me') return json({ ok: true, today: todayISO(), adapter: getAdapter().name, backend: store.backend }, 200, NOINDEX);

  if (route === 'list' && req.method === 'GET') {
    const rows = await listRegistrations(store);
    const counts = Object.fromEntries(STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length]));
    return json({ ok: true, counts, registrations: rows.map(({ ipHash, ...r }) => r) }, 200, NOINDEX);
  }
  if (route === 'update' && req.method === 'POST') {
    let b; try { b = await readJson(req, 4096); } catch (e) { return fail(400, e.message); }
    const rec = await store.get(`reg/${String(b.id || '').replace(/[^a-z0-9_]/gi, '')}`);
    if (!rec) return fail(404, 'Not found');
    if (b.status !== undefined) { if (!STATUSES.includes(b.status)) return fail(400, 'Bad status'); rec.status = b.status; }
    const note = cleanText(b.note, 1000);
    if (note) rec.notes.push({ at: new Date().toISOString(), by: 'staff', text: note });
    rec.updatedAt = new Date().toISOString();
    let adapterMessage = '';
    if (b.status === 'approved') { try { const r = await getAdapter().publish(rec, { store }); adapterMessage = r?.message || ''; if (r?.externalId) rec.externalId = r.externalId; } catch (e) { adapterMessage = 'Calendar sync: ' + e.message; } }
    await store.set(`reg/${rec.id}`, rec);
    const { ipHash, ...pub } = rec;
    return json({ ok: true, registration: pub, adapterMessage }, 200, NOINDEX);
  }
  if (route === 'export.csv' && req.method === 'GET') {
    const rows = await listRegistrations(store);
    const head = ['Reference', 'Submitted', 'Status', 'Request', 'Event', 'Description', 'Start date', 'End date', 'Start time', 'End time', 'Expected attendance', 'Venue', 'City', 'Organizer', 'Organization', 'Email', 'Phone', 'Amplified sound', 'Street closure', 'Alcohol', 'Vendors', 'Shown in area check', 'Staff notes'];
    const lines = [head.map(csvCell).join(',')];
    for (const r of rows) lines.push([r.ref, r.createdAt, r.status, r.requestType === 'venue' ? 'Venue request' : 'Notice only', r.title, r.description, r.date, r.endDate, r.startTime, r.endTime, r.attendance, r.venueName || r.venueOther, r.city, r.organizerName, r.orgName, r.email, r.phone, r.needs?.sound ? 'yes' : '', r.needs?.streetClosure ? 'yes' : '', r.needs?.alcohol ? 'yes' : '', r.needs?.vendors ? 'yes' : '', r.listPublicly === false ? 'no' : 'yes', (r.notes || []).map((n) => `${n.at.slice(0, 10)}: ${n.text}`).join(' | ')].map(csvCell).join(','));
    return new Response('\ufeff' + lines.join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="plan-it-seguin-registrations-${todayISO()}.csv"`, 'cache-control': 'no-store', ...NOINDEX } });
  }
  return fail(404, 'Unknown admin route');
};
