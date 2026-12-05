// One tiny storage interface, two backends:
//   * Netlify Blobs  (production; zero setup, built into Netlify)
//   * JSON files in ./.data/store (local dev / seeding script)
// Values are JSON. Keys look like "events/swept" or "reg/reg_xxx".
import fs from 'node:fs/promises';
import path from 'node:path';

const useBlobs = () => process.env.STORE_BACKEND === 'blobs' || (process.env.STORE_BACKEND !== 'file' && (process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT));

let cached;
export async function getStore() {
  if (cached) return cached;
  if (useBlobs()) {
    const { getStore: gs } = await import('@netlify/blobs');
    const s = gs({ name: 'plan-it-seguin', consistency: 'strong' });
    cached = {
      backend: 'netlify-blobs',
      get: async (k) => (await s.get(k, { type: 'json' })) ?? null,
      set: async (k, v) => { await s.setJSON(k, v); },
      del: async (k) => { await s.delete(k); },
      list: async (prefix) => (await s.list({ prefix })).blobs.map((b) => b.key),
    };
  } else {
    const dir = process.env.DATA_DIR || path.resolve(process.cwd(), '.data', 'store');
    const f = (k) => path.join(dir, encodeURIComponent(k) + '.json');
    cached = {
      backend: 'local-files',
      get: async (k) => { try { return JSON.parse(await fs.readFile(f(k), 'utf8')); } catch { return null; } },
      set: async (k, v) => { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(f(k), JSON.stringify(v, null, 1)); },
      del: async (k) => { try { await fs.unlink(f(k)); } catch {} },
      list: async (prefix) => { try { return (await fs.readdir(dir)).map((n) => decodeURIComponent(n.replace(/\.json$/, ''))).filter((k) => k.startsWith(prefix)); } catch { return []; } },
    };
  }
  return cached;
}
export const resetStoreCache = () => { cached = undefined; };

// ---- simple fixed-window rate limiter on top of the store ----
export async function rateLimit(store, bucket, limit, windowSec) {
  const key = `rl/${bucket}`;
  const now = Date.now();
  let rec = await store.get(key);
  if (!rec || rec.resetAt < now) rec = { count: 0, resetAt: now + windowSec * 1000 };
  rec.count += 1;
  await store.set(key, rec);
  return { allowed: rec.count <= limit, remaining: Math.max(0, limit - rec.count), retryAfterSec: Math.ceil((rec.resetAt - now) / 1000) };
}
