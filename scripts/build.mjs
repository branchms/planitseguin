// Build step: web/ (templates) -> public/ (what Netlify serves). No framework, no bundler.
// The app name lives ONLY in config/app.mjs. Change it there, run `npm run build`, and the pages, wordmark,
// PWA manifest (name + short_name), service worker and docs-facing strings all follow.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import app from '../config/app.mjs';
import venues from '../config/venues.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = path.join(root, 'web'), out = path.join(root, 'public');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const TEXT = /\.(html|css|js|webmanifest|txt|json|svg)$/;
const files = [];
(function walk(d, rel = '') {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n), r = path.join(rel, n);
    if (fs.statSync(p).isDirectory()) { fs.mkdirSync(path.join(out, r), { recursive: true }); walk(p, r); } else files.push(r);
  }
})(src);

const buildId = crypto.createHash('sha1').update(files.map((f) => fs.readFileSync(path.join(src, f))).join('') + JSON.stringify(app)).digest('hex').slice(0, 10);
const vars = { APP_NAME: app.name, SHORT_NAME: app.shortName, TAGLINE: app.tagline, DESCRIPTION: app.description, PROTOTYPE_NOTE: app.prototypeNote, THEME: app.themeColor, BG: app.backgroundColor, BUILD_ID: buildId, DEFAULT_WINDOW: app.defaults.windowDays, DEFAULT_RADIUS: app.defaults.radiusMiles };
for (const f of files) {
  const from = path.join(src, f), to = path.join(out, f);
  if (TEXT.test(f)) {
    let s = fs.readFileSync(from, 'utf8');
    s = s.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in vars ? String(vars[k]).replace(/"/g, '&quot;') : m));
    fs.writeFileSync(to, s);
  } else fs.copyFileSync(from, to);
}

// config.js: values the browser needs (no secrets)
fs.writeFileSync(path.join(out, 'config.js'), `window.PIS_CONFIG=${JSON.stringify({ name: app.name, shortName: app.shortName, venues: venues.venues, windowDays: app.defaults.windowDays, radiusMiles: app.defaults.radiusMiles })};\n`);

// Web app manifest (installable PWA)
const manifest = {
  id: '/', name: app.name, short_name: app.shortName, description: app.description, start_url: '/?source=pwa', scope: '/', display: 'standalone',
  orientation: 'portrait-primary', lang: 'en-US', theme_color: app.themeColor, background_color: app.backgroundColor, categories: ['government', 'events', 'utilities'],
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [{ name: 'Check a date', url: '/?source=shortcut#check' }],
};
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// Service worker app-shell list
const shell = ['/', '/offline.html', '/styles.css', '/app.js', '/config.js', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png', '/fonts/source-sans-3-latin-wght-normal.woff2', '/fonts/roboto-slab-latin-wght-normal.woff2'];
const swPath = path.join(out, 'sw.js');
fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace('__SHELL__', JSON.stringify(shell)));
console.log(`Built "${app.name}" -> public/ (build ${buildId}, ${files.length} files)`);
