// Run the sweep once from your computer to seed the database (local .data/store by default).
//   npm run sweep            -> writes .data/store (used by `npm run dev`)
//   STORE_BACKEND=blobs NETLIFY_SITE_ID=... NETLIFY_AUTH_TOKEN=... npm run sweep   -> seed the real Netlify Blobs store
import sourceCfg from '../config/sources.mjs';
import { getStore } from '../netlify/lib/store.mjs';
import { runSweep } from '../netlify/lib/sweepers.mjs';
const { sources } = sourceCfg;
const store = await getStore();
console.log(`Sweeping ${sources.length} calendars into ${store.backend} ...`);
const r = await runSweep({ store, sources });
console.log(`\nDone in ${(r.durationMs / 1000).toFixed(1)}s: ${r.count} upcoming events saved.`);
for (const [id, s] of Object.entries(r.stats.sources)) console.log(`  ${s.ok ? 'ok  ' : 'FAIL'} ${id.padEnd(20)} ${s.ok ? `${s.kept} kept (${s.found} found, ${s.dropped} dropped)` : s.error} ${s.ms}ms`);
