// Static demo review: screenshots (desktop + iPhone 390x844 + Android 412x915), axe, overflow, link check.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';

const BASE = process.env.BASE || 'http://127.0.0.1:4174';
const OUT = 'demo-shots';
fs.mkdirSync(OUT, { recursive: true });
const axeSrc = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const report = { axe: {}, overflow: {}, links: {}, errors: [], notes: [] };
const out = (n) => path.join(OUT, `${n}.png`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const UA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const UA_AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';

const SAMPLE_REG = [{
  id: 'demo-review-001',
  ref: 'PIS-EW0001',
  createdAt: '2026-12-04T18:00:00-06:00',
  updatedAt: '2026-12-04T18:00:00-06:00',
  status: 'new',
  notes: [],
  title: 'Holiday Family Fest',
  description: 'A family festival downtown with crafts, hot cocoa, games for kids and a little winter fun.',
  date: '2026-12-12',
  endDate: '',
  startTime: '',
  endTime: '',
  attendance: 250,
  requestType: 'venue',
  venueId: 'starcke-park',
  venueName: 'Starcke Park',
  venueOther: '',
  city: 'Seguin',
  organizerName: 'Pat Planner',
  orgName: 'Seguin Friends of the Park',
  email: 'pat@example.org',
  phone: '830-555-0100',
  needs: {},
  listPublicly: true,
}];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--font-render-hinting=none'],
});

async function axe(page, name) {
  await page.evaluate(axeSrc);
  const r = await page.evaluate(async () => {
    const x = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] });
    return x.violations.map((v) => ({
      id: v.id, impact: v.impact, help: v.help,
      nodes: v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' :: ' + (n.any[0]?.message || n.all[0]?.message || n.failureSummary || '')),
    }));
  });
  report.axe[name] = r;
  console.log(`axe ${name}: ${r.length} group(s)`, r.map((v) => v.id + '(' + v.impact + ')').join(', ') || 'clean');
}

async function overflow(page, name) {
  const r = await page.evaluate(() => {
    const w = window.innerWidth;
    const doc = document.documentElement.scrollWidth;
    const body = document.body.scrollWidth;
    const offenders = [...document.querySelectorAll('body *')].filter((el) => {
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      const rect = el.getBoundingClientRect();
      return rect.right > w + 2 && rect.width > 0;
    }).slice(0, 8).map((el) => {
      const r = el.getBoundingClientRect();
      return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className ? '.' + String(el.className).trim().split(/\s+/).slice(0, 2).join('.') : ''} right=${Math.round(r.right)} w=${Math.round(r.width)}`;
    });
    return { inner: w, scrollWidth: Math.max(doc, body), overflow: Math.max(doc, body) > w + 1, offenders };
  });
  report.overflow[name] = r;
  console.log(`overflow ${name}:`, r.overflow, r.offenders.join(' | ') || 'none');
}

async function shot(page, name) {
  await page.screenshot({ path: out(name), captureBeyondViewport: false });
}

async function waitReady(page) {
  await page.waitForFunction(() => {
    const n = document.querySelector('#calNote');
    return n && n.textContent.includes('Demo:');
  }, { timeout: 10000 }).catch(() => {});
  await sleep(250);
}

async function runExample(page) {
  await page.waitForSelector('#tryExampleHero');
  await page.click('#tryExampleHero');
  await page.waitForSelector('#results:not([hidden])', { timeout: 10000 });
  await sleep(900);
}

async function goRegister(page) {
  const btn = await page.$('#toRegister');
  if (btn) await page.click('#toRegister');
  else await page.evaluate(() => document.querySelector('[data-tab="register"]')?.click());
  await page.waitForSelector('#register:not([hidden])', { timeout: 8000 });
  await sleep(300);
}

function hookErrors(page, label) {
  page.on('pageerror', (e) => report.errors.push(label + ' pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(label + ' console: ' + m.text()); });
}

async function seedAndOpenAdmin(page, { loginShot, appShot, axeName }) {
  await page.goto(BASE + '/admin/', { waitUntil: 'networkidle0' });
  await page.evaluate((rows) => {
    localStorage.setItem('pis-demo-registrations', JSON.stringify(rows));
    sessionStorage.removeItem('pis-demo-staff');
  }, SAMPLE_REG);
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(200);
  if (loginShot) {
    await shot(page, loginShot);
    if (axeName) await axe(page, axeName + '-login');
  }
  await page.type('#pw', 'seguin');
  await page.click('#loginForm button[type=submit], #loginForm .btn');
  await page.waitForSelector('#app:not([hidden])', { timeout: 8000 });
  await sleep(250);
  const row = await page.$('.reg-row');
  if (appShot) await shot(page, appShot);
  if (row) { await row.click(); await sleep(700); }
  if (appShot) await shot(page, appShot + '-detail');
  if (axeName) await axe(page, axeName);
}

// ---------- desktop ----------
{
  const page = await browser.newPage();
  hookErrors(page, 'desktop');
  await page.setViewport({ width: 1366, height: 900 });
  await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => { localStorage.removeItem('pis-demo-registrations'); localStorage.removeItem('pis-a2hs-dismissed'); sessionStorage.clear(); });
  await waitReady(page);
  await shot(page, 'home-desktop');
  await axe(page, 'home-desktop');
  await overflow(page, 'home-desktop');
  await runExample(page);
  await shot(page, 'results-desktop');
  await page.screenshot({ path: out('results-desktop-full'), fullPage: true, captureBeyondViewport: true });
  await axe(page, 'results-desktop');
  await overflow(page, 'results-desktop');
  await goRegister(page);
  await shot(page, 'register-desktop');
  await page.screenshot({ path: out('register-desktop-full'), fullPage: true, captureBeyondViewport: true });
  await axe(page, 'register-desktop');
  await overflow(page, 'register-desktop');
  await seedAndOpenAdmin(page, { loginShot: 'admin-login-desktop', appShot: 'admin-desktop', axeName: 'admin-desktop' });
  await overflow(page, 'admin-desktop');
  await page.close();
}

async function fillWizard(page, prefix) {
  const steps = [];
  await page.waitForSelector('#register:not([hidden])');
  await sleep(300);
  await shot(page, `${prefix}-register`);
  await axe(page, `${prefix}-register`);
  await overflow(page, `${prefix}-register`);
  await page.click('#regBtn'); await sleep(450);           // step 2
  await page.select('#rVenue', 'starcke-park');
  await page.type('#rAtt', '250');
  await shot(page, `${prefix}-register-2`);
  await page.click('#regBtn'); await sleep(450);           // step 3
  await page.type('#rName', 'Pat Planner'); await page.type('#rOrg', 'Seguin Friends of the Park');
  await page.type('#rEmail', 'pat@example.org'); await page.type('#rPhone', '830-555-0100');
  await shot(page, `${prefix}-register-3`);
  await page.click('#regBtn'); await sleep(450);           // step 4
  await shot(page, `${prefix}-register-4`);
  await axe(page, `${prefix}-register-review`);
  await page.click('#rAgree');
  await page.click('#regBtn');
  await page.waitForSelector('#done:not([hidden])', { timeout: 6000 });
  await sleep(1300);
  await shot(page, `${prefix}-done`);
  await axe(page, `${prefix}-done`);
  await overflow(page, `${prefix}-done`);
  await page.evaluate(() => document.querySelector('[data-tab="mine"]').click()); await sleep(500);
  await shot(page, `${prefix}-mine`);
  await axe(page, `${prefix}-mine`);
}

async function phoneFlow({ prefix, width, height, ua, isAndroid }) {
  const page = await browser.newPage();
  hookErrors(page, prefix);
  await page.setUserAgent(ua);
  await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: 'networkidle0' });
  await waitReady(page);
  await sleep(500);
  await shot(page, `${prefix}-home`);
  await axe(page, `${prefix}-home`);
  await overflow(page, `${prefix}-home`);
  // home-screen toast appears after about 4 seconds
  await page.waitForFunction(() => !document.getElementById('a2hs').hidden, { timeout: 8000 }).catch(() => report.notes.push(prefix + ': toast did not appear'));
  await sleep(700);
  await shot(page, `${prefix}-home-toast`);
  await page.click('#a2hsDismiss'); await sleep(200);
  // scroll the form into view for a second home shot
  await page.evaluate(() => { document.getElementById('main').scrollTop = 420; }); await sleep(250);
  await shot(page, `${prefix}-home-scrolled`);
  await page.evaluate(() => { document.getElementById('main').scrollTop = 0; });
  // demo chip popover
  await page.click('#demoChip'); await sleep(350); await shot(page, `${prefix}-demo-info`); await page.click('#demoInfoClose');

  // loading state then results
  await page.click('#tryExampleHero'); await sleep(550); await shot(page, `${prefix}-scan`);
  await page.waitForSelector('#results:not([hidden])', { timeout: 10000 }); await sleep(900);
  await page.evaluate(() => { const m = document.getElementById('main'); if (m) m.scrollTop = 0; });
  await sleep(200);
  await shot(page, `${prefix}-results`);
  await axe(page, `${prefix}-results`);
  await overflow(page, `${prefix}-results`);
  for (const [n, y] of [['results-2', 520], ['results-3', 1150], ['results-4', 1900]]) {
    await page.evaluate((yy) => { document.getElementById('main').scrollTop = yy; }, y); await sleep(300);
    await shot(page, `${prefix}-${n}`);
  }
  await page.evaluate(() => { document.getElementById('main').scrollTop = 0; });

  await page.evaluate(() => document.getElementById('toRegister').click());
  await fillWizard(page, prefix);

  await seedAndOpenAdmin(page, { appShot: `${prefix}-admin`, axeName: `${prefix}-admin` });
  await overflow(page, `${prefix}-admin`);
  await page.close();
}

await phoneFlow({ prefix: 'iphone', width: 390, height: 844, ua: UA_IOS, isAndroid: false });
await phoneFlow({ prefix: 'android', width: 412, height: 915, ua: UA_AND, isAndroid: true });

// ---------- links ----------
function collectFiles(dir, acc = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) collectFiles(p, acc);
    else if (/\.(html|js|css|webmanifest|json|svg|txt|toml)$/.test(ent.name)) acc.push(p);
  }
  return acc;
}
const root = 'demo-static';
const hrefs = new Set();
for (const f of collectFiles(root)) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/(?:href|src)=["']([^"']+)["']/g)) hrefs.add(m[1]);
}
const events = JSON.parse(fs.readFileSync(path.join(root, 'events.json'), 'utf8'));
const eventUrls = [...new Set((events.events || []).map((e) => e.url).filter(Boolean))];
const missing = [];
const ignored = [];
for (const href of hrefs) {
  if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('data:')) continue;
  if (href.startsWith('http')) { ignored.push(href); continue; }
  const clean = href.split('#')[0].split('?')[0];
  const rel = clean.replace(/^\//, '');
  const candidates = [
    path.join(root, rel),
    path.join(root, rel, 'index.html'),
    path.join(root, rel + '.html'),
  ];
  if (!candidates.some((c) => fs.existsSync(c))) missing.push(href);
}
report.links.internalMissing = missing;
report.links.internalCount = hrefs.size;
console.log('internal missing:', missing.length ? missing : 'none');

function fetchStatus(url) {
  return new Promise((resolve) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.request(url, { method: 'HEAD', timeout: 8000, headers: { 'User-Agent': 'PlanItSeguinDemoLinkCheck/1.0' } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', (e) => resolve('ERR ' + e.message));
    req.on('timeout', () => { req.destroy(); resolve('TIMEOUT'); });
    req.end();
  });
}
// Sample a handful of unique host event links
const sample = [];
const seenHost = new Set();
for (const u of eventUrls) {
  try {
    const h = new URL(u).host;
    if (seenHost.has(h)) continue;
    seenHost.add(h);
    sample.push(u);
  } catch {}
}
report.links.eventUrlSample = [];
for (const u of sample.slice(0, 12)) {
  const st = await fetchStatus(u);
  report.links.eventUrlSample.push({ u, st });
  console.log('link', st, u);
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'review.json'), JSON.stringify(report, null, 2));
const axeHits = Object.entries(report.axe).filter(([, v]) => v.length);
console.log('\nAxe summary:', axeHits.length ? axeHits.map(([k, v]) => k + ':' + v.map((x) => x.id).join(',')).join(' | ') : 'all clean');
console.log('JS errors:', report.errors.length ? report.errors : 'none');
console.log('Wrote', OUT);
