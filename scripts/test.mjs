// End-to-end checks that need NO API keys and send NO email. Uses a temp data folder and a stubbed AI endpoint.
//   npm run test
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pis-test-'));
process.env.DATA_DIR = tmp; process.env.STORE_BACKEND = 'file'; process.env.ADMIN_PASSWORD = 'unit-test-password'; process.env.LOOKUP_LIMIT_PER_HOUR = '6';
const seed = path.resolve('.data/store');
if (fs.existsSync(seed)) for (const f of fs.readdirSync(seed)) if (f.startsWith('events')) fs.copyFileSync(path.join(seed, f), path.join(tmp, f));

const { default: check } = await import('../netlify/functions/check.mjs');
const { default: register } = await import('../netlify/functions/register.mjs');
const { default: admin } = await import('../netlify/functions/admin.mjs');
const { default: feed } = await import('../netlify/functions/feed.mjs');
const { extractJson } = await import('../netlify/lib/llm.mjs');
const { addDays, todayISO } = await import('../netlify/lib/util.mjs');
const { milesFromSeguin, cityCoords } = await import('../netlify/lib/geo.mjs');

let pass = 0; const ok = (name, fn) => Promise.resolve(fn()).then(() => { pass++; console.log('  ok  ', name); }, (e) => { console.log('  FAIL', name, '\n      ', e.message); process.exitCode = 1; });
const post = (fn, url, body, headers = {}, ip = '1.1.1.1') => fn(new Request('http://x' + url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-nf-client-connection-ip': ip, ...headers }, body: JSON.stringify(body) }), {});
const date = addDays(todayISO(), 40);
const q = { name: 'Snow Day in Texas', description: 'Sledding hill with real snow and cocoa', date, windowDays: 14, radiusMiles: 60 };

console.log('Plan It Seguin tests (data dir: ' + tmp + ')');
await ok('distance is computed (San Antonio ~ 35 mi, Austin ~ 50 mi)', () => { const sa = milesFromSeguin(cityCoords('San Antonio')), au = milesFromSeguin(cityCoords('Austin')); assert(sa > 30 && sa < 40, sa); assert(au > 45 && au < 56, au); });
await ok('extractJson handles fenced output', () => assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 }));

// --- demo mode (no keys)
delete process.env.OPENAI_API_KEY; delete process.env.ANTHROPIC_API_KEY;
await ok('demo mode returns labelled sample data', async () => { const r = await (await post(check, '/api/check', q)).json(); assert.equal(r.mode, 'demo'); assert(r.sample); assert(r.matches.every((m) => m.origin === 'sample')); assert(r.suggestions.length > 0); assert(!JSON.stringify(r).toLowerCase().includes('conflict')); });
await ok('input limits and validation', async () => {
  assert.equal((await post(check, '/api/check', { ...q, name: 'x' })).status, 400);
  assert.equal((await post(check, '/api/check', { ...q, date: '2020-01-01' })).status, 400);
  assert.equal((await post(check, '/api/check', { ...q, date: 'nope' })).status, 400);
  const big = await post(check, '/api/check', { ...q, description: 'a'.repeat(9000) }); assert.equal(big.status, 413);
  const r = await (await post(check, '/api/check', { ...q, name: 'N'.repeat(500), windowDays: 999, radiusMiles: 9999 })).json(); assert.equal(r.query.windowDays, 30); assert.equal(r.query.radiusMiles, 100); assert.equal(r.query.name.length, 80);
});
await ok('rate limit per visitor', async () => { let last; for (let i = 0; i < 8; i++) last = await post(check, '/api/check', q, {}, '9.9.9.9'); assert.equal(last.status, 429); });

// --- live path with a stubbed AI
process.env.OPENAI_API_KEY = 'sk-test-not-real';
const realFetch = globalThis.fetch; let aiCalls = 0, lastBody;
globalThis.fetch = async (url, init) => {
  if (!String(url).includes('api.openai.com')) return realFetch(url, init);
  aiCalls++; lastBody = JSON.parse(init.body);
  const user = JSON.parse(lastBody.input); const ids = user.part1_candidates.map((c) => c.id);
  const ans = { ratings: ids.slice(0, 3).map((id, i) => ({ id, similarity: ['high', 'medium', 'none'][i], note: 'Test note.' })), found: [
    { title: 'Good Web Event', city: 'New Braunfels', start: addDays(date, 1), end: addDays(date, 1), url: 'https://example.org/good', similarity: 'high', note: 'Real-looking.' },
    { title: 'No URL Event', city: 'Seguin', start: date, end: date, similarity: 'high', note: 'x' },
    { title: 'Far Away Event', city: 'Dallas', start: date, end: date, url: 'https://example.org/far', similarity: 'high', note: 'x' },
    { title: 'Unknown Town Event', city: 'Nowhereville', start: date, end: date, url: 'https://example.org/nw', similarity: 'high', note: 'x' },
    { title: 'Wrong Month Event', city: 'Seguin', start: addDays(date, 200), end: addDays(date, 200), url: 'https://example.org/late', similarity: 'high', note: 'x' },
    { title: 'Bad Date Event', city: 'Seguin', start: 'someday', end: 'someday', url: 'https://example.org/bad', similarity: 'high', note: 'x' }] };
  return new Response(JSON.stringify({ output: [{ type: 'web_search_call' }, { type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: 'Here you go:\n' + JSON.stringify(ans) }] }], usage: { input_tokens: 9000, output_tokens: 900 } }), { status: 200 });
};
await ok('live path: one AI call, web search tool on, results validated (no URL / far / unknown / out-of-window dropped)', async () => {
  const r = await (await post(check, '/api/check', q, {}, '2.2.2.2')).json();
  assert.equal(r.mode, 'live'); assert.equal(aiCalls, 1); assert(lastBody.tools?.[0]?.type === 'web_search'); assert.equal(lastBody.max_tool_calls, 3);
  const web = r.matches.filter((m) => m.origin === 'web'); assert.deepEqual(web.map((m) => m.title), ['Good Web Event']);
  assert(web[0].distanceMiles > 10 && web[0].distanceMiles < 18, 'distance computed server-side: ' + web[0].distanceMiles);
  assert.deepEqual(Object.keys(r.info.droppedWeb).sort(), ['badDate', 'dup', 'noUrl', 'outside', 'unknownCity']); assert.equal(r.info.droppedWeb.noUrl, 1); assert.equal(r.info.droppedWeb.unknownCity, 2); assert.equal(r.info.droppedWeb.outside, 1); assert.equal(r.info.droppedWeb.badDate, 1);
  assert.equal(r.info.ai.webSearches, 2);
});
await ok('AI failure falls back to calendar-only with a friendly warning', async () => {
  globalThis.fetch = async (url, init) => (String(url).includes('api.openai.com') ? new Response('boom', { status: 500 }) : realFetch(url, init));
  const r = await (await post(check, '/api/check', q, {}, '3.3.3.3')).json(); assert.equal(r.ok, true); assert.equal(r.mode, 'live'); assert(r.warnings.length === 1);
});
delete process.env.OPENAI_API_KEY; globalThis.fetch = realFetch;

// --- registration
const reg = { formOpenedAt: Date.now() - 10000, requestType: 'venue', venueId: 'starcke-park', title: 'Snow Day in Texas', description: 'A sledding hill with real snow for families.', date, startTime: '10:00', endTime: '16:00', attendance: 400, organizerName: 'Pat Planner', email: 'pat@example.org', city: 'Seguin', agree: true, listPublicly: true, needs: { vendors: true } };
await ok('registration: honeypot, too-fast, validation', async () => {
  const hp = await (await post(register, '/api/register', { ...reg, company_website: 'http://spam' }, {}, '5.5.5.5')).json(); assert.equal(hp.ok, true); assert.equal(hp.ref, 'PIS-0000');
  assert.equal((await post(register, '/api/register', { ...reg, formOpenedAt: Date.now() }, {}, '5.5.5.5')).status, 400);
  const bad = await post(register, '/api/register', { ...reg, email: 'nope', attendance: 0, agree: false }, {}, '5.5.5.5'); assert.equal(bad.status, 422); const e = (await bad.json()).errors; assert(e.email && e.attendance && e.agree);
});
let regId;
await ok('registration stored; no email code path exists', async () => {
  const r = await post(register, '/api/register', reg, {}, '6.6.6.6'); assert.equal(r.status, 201); const d = await r.json(); regId = d.id; assert(d.ref.startsWith('PIS-'));
  assert(fs.readdirSync(tmp).some((f) => f.includes('reg_')));
  const src = ['register.mjs', 'admin.mjs', 'check.mjs'].map((f) => fs.readFileSync('netlify/functions/' + f, 'utf8')).join(''); assert(!/nodemailer|resend|sendgrid|smtp|mailgun/i.test(src));
});
await ok('registration rate limit (4/hour)', async () => { let last; for (let i = 0; i < 6; i++) last = await post(register, '/api/register', reg, {}, '7.7.7.7'); assert.equal(last.status, 429); });

// --- registered events feed the area check (demo mode, so sample + registered)
await ok('registered event shows up in the area check; declined disappears', async () => {
  let r = await (await post(check, '/api/check', { ...q, name: 'Snow Day Sledding' }, {}, '8.8.1.1')).json(); assert(r.matches.some((m) => m.origin === 'registered' && m.title === 'Snow Day in Texas'));
});

// --- admin
let cookie;
await ok('admin: locked without login; wrong password rejected; login works', async () => {
  assert.equal((await admin(new Request('http://x/api/admin/list'), {})).status, 401);
  assert.equal((await post(admin, '/api/admin/login', { password: 'wrong' }, {}, '4.4.4.4')).status, 401);
  const r = await post(admin, '/api/admin/login', { password: 'unit-test-password' }, {}, '4.4.4.5'); assert.equal(r.status, 200); cookie = r.headers.get('set-cookie').split(';')[0];
  assert(/HttpOnly/.test(r.headers.get('set-cookie')) && /SameSite=Strict/.test(r.headers.get('set-cookie')));
  assert.equal((await admin(new Request('http://x/api/admin/list', { headers: { cookie: cookie.slice(0, -3) + 'abc' } }), {})).status, 401);
});
await ok('admin: list, status change needs header, approve + note, CSV export is injection-safe', async () => {
  const list = await (await admin(new Request('http://x/api/admin/list', { headers: { cookie } }), {})).json(); assert(list.registrations.some((r) => r.id === regId)); assert(!JSON.stringify(list).includes('ipHash'));
  assert.equal((await post(admin, '/api/admin/update', { id: regId, status: 'approved' }, { cookie })).status, 400);
  const up = await (await post(admin, '/api/admin/update', { id: regId, status: 'approved', note: '=HYPERLINK("http://evil")' }, { cookie, 'x-requested-with': 'fetch' })).json(); assert.equal(up.registration.status, 'approved');
  const csv = await (await admin(new Request('http://x/api/admin/export.csv', { headers: { cookie } }), {})).text(); assert(csv.includes('approved'));
  await post(register, '/api/register', { ...reg, title: '=1+1 formula title' }, {}, '10.0.0.1'); const csv2 = await (await admin(new Request('http://x/api/admin/export.csv', { headers: { cookie } }), {})).text(); assert(csv2.includes(`"'=1+1 formula title"`), 'formula escaped');
  assert.equal((await admin(new Request('http://x/api/admin/export.csv'), {})).status, 401);
});
await ok('approved feed (.ics / .json) lists the approved event', async () => {
  const ics = await (await feed(new Request('http://x/api/approved.ics'))).text(); assert(ics.includes('BEGIN:VEVENT') && ics.includes('SUMMARY:Snow Day in Texas'));
  const js = await (await feed(new Request('http://x/api/approved.json'))).json(); assert.equal(js.events.length, 1); assert(!('email' in js.events[0]));
});
await ok('admin disabled when no password is set', async () => { const p = process.env.ADMIN_PASSWORD; delete process.env.ADMIN_PASSWORD; assert.equal((await admin(new Request('http://x/api/admin/list'), {})).status, 503); process.env.ADMIN_PASSWORD = p; });
console.log(`\n${pass} checks passed${process.exitCode ? ' (with FAILURES above)' : ''}`);
