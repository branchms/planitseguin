// Review pass: screenshots (desktop + mobile), axe accessibility/contrast scan, PWA installability + offline checks.
// Needs the dev server running (npm run dev) and Google Chrome. Output: review-shots/ and review-shots/review.json
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:4173';
const axeSrc = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const out = (n) => `review-shots/${n}.png`;
const report = { axe: {}, pwa: {} };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });

async function axe(page, name) {
  await page.evaluate(axeSrc);
  const r = await page.evaluate(async () => { const x = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }); return x.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.any[0]?.message || n.all[0]?.message || '')) })); });
  report.axe[name] = r; console.log(`axe ${name}: ${r.length} violation group(s)`, r.map((v) => v.id + '(' + v.impact + ')').join(', '));
}
const fill = async (page) => {
  await page.type('#evName', 'Snow Day in Texas'); await page.type('#evDesc', 'A sledding hill with real snow, hot cocoa and family games for kids.');
  await page.$eval('#evDate', (el) => { const d = new Date(); d.setDate(d.getDate() + 40); el.value = d.toISOString().slice(0, 10); });
};

// ---------- desktop ----------
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 900 });
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
await page.screenshot({ path: out('01-home-desktop') });
await axe(page, 'home');
await fill(page); await page.screenshot({ path: out('02-home-filled-desktop') });
await page.click('#checkBtn'); await page.waitForSelector('#results:not([hidden]) .ecard', { timeout: 15000 }); await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: out('03-results-desktop') });
await page.screenshot({ path: out('03b-results-desktop-full'), fullPage: true });
await axe(page, 'results');
await page.click('.day:not(.is-past):nth-child(8)'); await new Promise((r) => setTimeout(r, 200));
await page.click('#toRegister'); await page.waitForSelector('#register:not([hidden])'); await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: out('04-register-desktop'), fullPage: true });
await axe(page, 'register');
// error state: submit empty-ish
await page.$eval('#rTitle', (e) => { e.value = ''; });
await page.click('#regBtn'); await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: out('05-register-errors-desktop') });
// real submission
await page.type('#rTitle', 'Snow Day in Texas'); await page.select('#rVenue', 'starcke-park');
await page.type('#rAtt', '400'); await page.type('#rName', 'Pat Planner'); await page.type('#rEmail', 'pat@example.org'); await page.click('#rAgree');
await new Promise((r) => setTimeout(r, 4200));
await page.click('#regBtn'); await page.waitForSelector('#done:not([hidden])', { timeout: 8000 }); await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: out('06-done-desktop') });
await axe(page, 'done');

// admin
const adm = await browser.newPage(); await adm.setViewport({ width: 1366, height: 900 });
await adm.goto(BASE + '/admin/', { waitUntil: 'networkidle0' }); await adm.screenshot({ path: out('07-admin-login') }); await axe(adm, 'admin-login');
await adm.type('#pw', process.env.ADMIN_PASSWORD || 'beta-test-password-123'); await adm.click('#loginForm button'); await adm.waitForSelector('.reg-row', { timeout: 8000 });
await adm.click('.reg-row'); await new Promise((r) => setTimeout(r, 300)); await adm.screenshot({ path: out('08-admin-detail') }); await axe(adm, 'admin-app');

// ---------- mobile ----------
const m = await browser.newPage(); await m.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await m.goto(BASE + '/', { waitUntil: 'networkidle0' }); await m.screenshot({ path: out('10-home-mobile') });
await fill(m); await m.click('#checkBtn'); await m.waitForSelector('#results:not([hidden]) .ecard', { timeout: 15000 }); await new Promise((r) => setTimeout(r, 500));
await m.screenshot({ path: out('11-results-mobile') }); await m.screenshot({ path: out('11b-results-mobile-full'), fullPage: true });
await axe(m, 'results-mobile');
await m.click('#toRegister'); await new Promise((r) => setTimeout(r, 400)); await m.screenshot({ path: out('12-register-mobile') });
const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); report.mobileHorizontalOverflow = overflow; console.log('mobile horizontal overflow:', overflow);

// ---------- PWA ----------
const p = await browser.newPage(); const cdp = await p.createCDPSession();
await p.goto(BASE + '/', { waitUntil: 'networkidle0' });
await p.evaluate(() => navigator.serviceWorker.ready); await p.reload({ waitUntil: 'networkidle0' });
const man = await p.evaluate(async () => { const r = await fetch('/manifest.webmanifest'); return r.json(); });
report.pwa.manifest = { name: man.name, short_name: man.short_name, display: man.display, theme_color: man.theme_color, icons: man.icons.map((i) => `${i.sizes} ${i.purpose}`), start_url: man.start_url };
const inst = await cdp.send('Page.getInstallabilityErrors'); report.pwa.installabilityErrors = inst.installabilityErrors; console.log('installability errors:', JSON.stringify(inst.installabilityErrors));
report.pwa.swControlling = await p.evaluate(() => !!navigator.serviceWorker.controller); console.log('service worker controlling page:', report.pwa.swControlling);
report.pwa.iconsLoad = await p.evaluate(async (icons) => Promise.all(icons.map(async (i) => (await fetch(i.src)).status)), man.icons); report.pwa.appleTouch = await p.evaluate(async () => (await fetch(document.querySelector('link[rel=apple-touch-icon]').href)).status);
// API must never be cached
const apiCached = await p.evaluate(async () => { await fetch('/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Cache probe', description: 'probe', date: '2099-01-01' }) }); const ks = await caches.keys(); for (const k of ks) { const c = await caches.open(k); if ((await c.keys()).some((r) => r.url.includes('/api/'))) return true; } return false; });
report.pwa.apiResponsesCached = apiCached; console.log('API responses in cache:', apiCached);
await p.setOfflineMode(true); await p.reload({ waitUntil: 'domcontentloaded' });
report.pwa.offlineLoad = await p.evaluate(() => !!document.querySelector('#checkForm') && document.fonts.status !== undefined); console.log('loads offline:', report.pwa.offlineLoad);
await p.screenshot({ path: out('13-offline-load') });
await p.type('#evName', 'Offline test event'); await p.type('#evDesc', 'testing offline message'); await p.click('#checkBtn'); await new Promise((r) => setTimeout(r, 800));
report.pwa.offlineMessage = await p.$eval('#checkErr', (e) => e.textContent); console.log('offline message:', report.pwa.offlineMessage);
await p.setOfflineMode(false);
report.consoleErrors = errors; console.log('page/console errors:', errors);
fs.writeFileSync('review-shots/review.json', JSON.stringify(report, null, 2));
await browser.close();
