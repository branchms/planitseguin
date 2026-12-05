// The sweep: reads official city / tourism calendars (feeds first, light page parsing only where there is no feed),
// normalizes everything to ONE event shape, de-duplicates, and saves it. No AI is used here, so the sweep costs $0 in AI.
//
// Event shape: { id, kind:'swept', source, sourceLabel, title, description, city, venue, lat, lng,
//                start:'YYYY-MM-DD', end:'YYYY-MM-DD', startTime, url, fetchedAt }
import crypto from 'node:crypto';
import { cityCoords, findCityInText } from './geo.mjs';
import { addDays, todayISO, validISO } from './util.mjs';

const UA = 'PlanItSeguinBot/0.1 (prototype event calendar reader; polite, low volume)';
const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const pad = (n) => String(n).padStart(2, '0');
const decode = (s) => String(s || '').replace(/&nbsp;/g, ' ').replace(/&thinsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&ndash;|&mdash;/g, '-').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const strip = (s) => decode(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

async function get(url, accept = '*/*') {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept }, signal: ctl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(t); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// "December 14, 2026" -> "2026-12-14"
function parseLongDate(s) {
  const m = String(s || '').match(/([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (!m || !MONTHS[m[1].toLowerCase()]) return null;
  return `${m[3]}-${pad(MONTHS[m[1].toLowerCase()])}-${pad(+m[2])}`;
}
const isoDate = (s) => { const m = String(s || '').match(/(\d{4}-\d{2}-\d{2})/); return m && validISO(m[1]) ? m[1] : null; };
const timeOf = (s) => { const m = String(s || '').match(/T(\d{2}:\d{2})/) || String(s || '').match(/ (\d{2}:\d{2})/); return m ? m[1] : ''; };

// City government "meetings" (council, boards, commissions) are not public events a planner competes with.
const MEETING_RE = /\b(commission|committee|council|board of|board meeting|public hearing|work ?session|agenda|zoning|planning and zoning|p&z|city meeting|court)\b/i;

function mk(src, o) {
  const city = o.city || src.city;
  const geo = cityCoords(city) || findCityInText(o.venue || '') || cityCoords(src.city);
  const start = o.start, end = o.end && o.end >= o.start ? o.end : o.start;
  return {
    id: 'sw_' + crypto.createHash('sha1').update(`${src.id}|${o.key || o.url || o.title}|${start}`).digest('hex').slice(0, 12),
    kind: 'swept', source: src.id, sourceLabel: src.label,
    title: strip(o.title).slice(0, 140), description: strip(o.description).slice(0, 400),
    city: geo?.name || city, venue: strip(o.venue).slice(0, 140),
    lat: geo?.lat ?? null, lng: geo?.lng ?? null,
    start, end, startTime: o.startTime || '', url: o.url || src.base, fetchedAt: new Date().toISOString(),
  };
}

// ---------- CivicPlus (seguintexas.gov, newbraunfels.gov, sanmarcostx.gov, ...) ----------
// 1) RSS feed (real feed, next few weeks)   2) month list pages (schema.org Event markup) for months further out.
async function civicplus(src, log) {
  const out = [];
  try {
    const xml = await get(`${src.base}/RSSFeed.aspx?ModID=58&CID=All-calendar.xml`, 'text/xml');
    for (const item of xml.split('<item>').slice(1)) {
      const tag = (t) => (item.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || '';
      const dates = tag('calendarEvent:EventDates').split(' - ').map(parseLongDate).filter(Boolean);
      if (!dates.length) continue;
      const times = tag('calendarEvent:EventTimes');
      const st = (times.match(/(\d{1,2}):(\d{2}) (AM|PM)/) || []);
      out.push(mk(src, { title: decode(tag('title')), url: strip(tag('link')), start: dates[0], end: dates[dates.length - 1], venue: decode(tag('calendarEvent:Location')).replace(/<br\s*\/?>/g, ', '), startTime: st[0] || '', key: strip(tag('link')) }));
    }
  } catch (e) { log(`  ${src.id} rss: ${e.message}`); }
  const now = new Date(); let y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
  for (let i = 0; i < (src.monthsAhead ?? 4); i++) {
    try {
      const html = await get(`${src.base}/Calendar.aspx?view=list&year=${y}&month=${m}`, 'text/html');
      const parts = html.split(/<a id="eventTitle_(\d+)"/).slice(1);
      for (let k = 0; k < parts.length; k += 2) {
        const eid = parts[k], block = parts[k + 1].split(/<a id="eventTitle_/)[0];
        const name = (block.match(/itemprop="name">([^<]+)</) || [])[1];
        const sd = isoDate((block.match(/itemprop="startDate"[^>]*>([^<]+)</) || [])[1]);
        const ed = isoDate((block.match(/itemprop="endDate"[^>]*>([^<]+)</) || [])[1]) || sd;
        if (!name || !sd) continue;
        const street = (block.match(/itemprop="streetAddress">([^<]*)</) || [])[1] || '';
        const loc = (block.match(/itemprop="addressLocality">([^<]*)</) || [])[1] || '';
        out.push(mk(src, { title: name, url: `${src.base}/Calendar.aspx?EID=${eid}`, start: sd, end: ed, venue: [street, loc].filter(Boolean).join(', '), startTime: timeOf((block.match(/itemprop="startDate"[^>]*>([^<]+)</) || [])[1]), key: `${src.base}/Calendar.aspx?EID=${eid}` }));
      }
    } catch (e) { log(`  ${src.id} month ${y}-${m}: ${e.message}`); }
    m++; if (m > 12) { m = 1; y++; }
    await sleep(250);
  }
  return out;
}

// ---------- LibraryCalendar JSON feed ----------
async function librarycalendar(src) {
  const arr = JSON.parse(await get(`${src.base}/events/feed/json`, 'application/json'));
  return arr.filter((e) => e.published !== false && isoDate(e.start_date)).map((e) => {
    const branch = e.branch && typeof e.branch === 'object' ? Object.values(e.branch)[0] : '';
    return mk(src, { title: e.title, description: e.description, url: e.url, start: isoDate(e.start_date), end: isoDate(e.end_date), startTime: timeOf(e.start_date), venue: [branch, e.room && typeof e.room === 'object' ? Object.values(e.room)[0] : ''].filter(Boolean).join(' - '), key: e.id });
  });
}

// ---------- Revize calendar JSON (schertz.com, cibolotx.gov) ----------
async function revize(src) {
  const url = `${src.base}/_assets_/plugins/revizeCalendar/calendar_data_handler.php?webspace=${src.webspace}&relative_revize_url=%2F%2Fbuilder1.revize.com&protocol=https:`;
  const arr = JSON.parse(await get(url, 'application/json'));
  if (!Array.isArray(arr)) throw new Error('unexpected response');
  return arr.filter((e) => isoDate(e.start)).map((e) => mk(src, { title: e.title, description: e.desc, url: e.url && /^https?:/.test(e.url) ? e.url : src.base + src.calendarPath, start: isoDate(e.start), end: isoDate(e.end) || isoDate(e.start), startTime: timeOf(e.start), venue: e.location, key: `${e.id}` }));
}

// ---------- Visit Seguin (no feed: read the JSON-LD "Event" on each event page) ----------
async function visitseguin(src, log) {
  const links = new Set();
  for (const p of ['/events/', '/events/annual-events/']) {
    try {
      const html = await get(src.base + p);
      for (const m of html.matchAll(/href="(https?:\/\/(?:www\.)?visitseguin\.com\/events\/[a-z0-9\-\/]+?)\/?"/gi)) {
        const u = m[1].replace('://www.', '://') + '/';
        if (!/\/events\/(annual-events|submit-an-event)\/$/.test(u) && u !== src.base + '/events/') links.add(u);
      }
    } catch (e) { log(`  ${src.id} ${p}: ${e.message}`); }
  }
  const out = [];
  for (const u of [...links].slice(0, 60)) {
    try {
      const html = await get(u);
      for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
        let d; try { d = JSON.parse(m[1]); } catch { continue; }
        for (const g of d['@graph'] || [d]) {
          if (!String(g['@type']).includes('Event') || !isoDate(g.startDate)) continue;
          out.push(mk(src, { title: g.name, description: g.description, url: u, start: isoDate(g.startDate), end: isoDate(g.endDate) || isoDate(g.startDate), startTime: timeOf(g.startDate), venue: g.location?.name || '', key: u }));
        }
      }
    } catch (e) { log(`  ${src.id} ${u}: ${e.message}`); }
    await sleep(200);
  }
  return out;
}

const PARSERS = { civicplus, librarycalendar, revize, visitseguin };

export function dedupe(events) {
  const seen = new Map();
  for (const e of events) {
    const k = `${norm(e.title)}|${e.start}|${norm(e.city)}`;
    const prev = seen.get(k);
    if (!prev || (!prev.url && e.url) || (e.description || '').length > (prev.description || '').length) seen.set(k, { ...prev, ...e });
  }
  return [...seen.values()];
}

/** Run the sweep. store: from store.mjs. Returns stats. A source that fails keeps its previous events. */
export async function runSweep({ store, sources, log = console.log, today = todayISO() }) {
  const t0 = Date.now();
  const prev = (await store.get('events/swept')) || { bySource: {} };
  const bySource = { ...prev.bySource };
  const stats = { startedAt: new Date().toISOString(), sources: {} };
  const horizon = addDays(today, 400);
  await Promise.all(sources.map(async (src) => {
    const s0 = Date.now();
    try {
      const raw = await PARSERS[src.type](src, log);
      let dropped = 0;
      const kept = dedupe(raw).filter((e) => {
        const ok = e.title && e.end >= addDays(today, -1) && e.start <= horizon && e.lat != null && !MEETING_RE.test(e.title);
        if (!ok) dropped++; return ok;
      });
      if (!kept.length && prev.bySource[src.id]?.length) throw new Error('0 usable events; keeping previous');
      bySource[src.id] = kept;
      stats.sources[src.id] = { ok: true, found: raw.length, kept: kept.length, dropped, ms: Date.now() - s0 };
    } catch (e) {
      stats.sources[src.id] = { ok: false, error: e.message, keptPrevious: (bySource[src.id] || []).length, ms: Date.now() - s0 };
      log(`  ! ${src.id} failed: ${e.message}`);
    }
  }));
  // cross-source de-dupe (same event listed by a city AND Visit Seguin)
  const all = dedupe(Object.values(bySource).flat()).filter((e) => e.end >= addDays(today, -1));
  const record = { updatedAt: new Date().toISOString(), count: all.length, bySource };
  await store.set('events/swept', record);
  await store.set('events/meta', { updatedAt: record.updatedAt, count: all.length, stats, durationMs: Date.now() - t0 });
  return { count: all.length, stats, durationMs: Date.now() - t0 };
}

export async function loadSwept(store) {
  const rec = await store.get('events/swept');
  if (!rec) return [];
  return dedupe(Object.values(rec.bySource).flat());
}
