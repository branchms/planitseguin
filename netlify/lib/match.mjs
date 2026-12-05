// Matching helpers: keyword scoring (free, used as pre-filter and as fallback), validation of AI output,
// merge + radius/date filtering, and the "open dates" logic. Distances ALWAYS come from geo.mjs.
import { cityCoords, findCityInText, milesFromSeguin } from './geo.mjs';
import { addDays, diffDays, dow, eachDay, overlaps, validISO } from './util.mjs';

const STOP = new Set('the a an and or of in at on for to with from by is are be this that it its our your event events annual day night free community city texas tx seguin new first second third join come all'.split(' '));
const SYN = { fest: 'festival', festivals: 'festival', concerts: 'concert', music: 'concert', band: 'concert', market: 'market', markets: 'market', vendors: 'market', craft: 'market', fair: 'festival', parade: 'parade', stroll: 'festival', run: 'race', '5k': 'race', marathon: 'race', walk: 'race', rodeo: 'rodeo', bbq: 'food', cookoff: 'food', chili: 'food', tasting: 'food', kids: 'family', children: 'family', storytime: 'family', snow: 'winter', sledding: 'winter', ice: 'winter', skating: 'winter', christmas: 'holiday', lighting: 'holiday', santa: 'holiday', tournament: 'sports', game: 'sports', pickleball: 'sports' };
const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
export function tokens(s) {
  return new Set(String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => SYN[w] || SYN[stem(w)] || stem(w)));
}
export function keywordScore(query, ev) {
  const a = tokens(`${query.name} ${query.name} ${query.description}`), b = tokens(`${ev.title} ${ev.title} ${(ev.description || '').slice(0, 200)}`);
  if (!a.size || !b.size) return 0;
  let inter = 0; for (const t of a) if (b.has(t)) inter++;
  return inter / Math.sqrt(a.size * b.size);
}
export const levelFromScore = (s) => (s >= 0.34 ? 'high' : s >= 0.18 ? 'medium' : s >= 0.07 ? 'low' : 'none');
const LEVELS = ['none', 'low', 'medium', 'high'];
const WEIGHT = { high: 3, medium: 1.2, low: 0.3 };

/** Calendar events inside the date window and radius (computed). Adds distanceMiles. */
export function inScope(events, { from, to, radius }) {
  const out = [];
  for (const e of events) {
    if (!e.start || !overlaps(e.start, e.end || e.start, from, to)) continue;
    const pt = e.lat != null ? { lat: e.lat, lng: e.lng } : (cityCoords(e.city) || findCityInText(`${e.city} ${e.venue || ''}`));
    if (!pt) continue;
    const d = milesFromSeguin(pt);
    if (d > radius) continue;
    out.push({ ...e, distanceMiles: Math.round(d) });
  }
  return out;
}

/** Validate what the AI returned for "found" events. Drops anything unsafe or unverifiable. */
export function validateFound(found, { from, to, radius, knownKeys }) {
  const ok = [], dropped = { noUrl: 0, badDate: 0, unknownCity: 0, outside: 0, dup: 0 };
  for (const f of found.slice(0, 20)) {
    const url = String(f?.url || '').trim();
    if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) { dropped.noUrl++; continue; }
    const start = String(f.start || '').slice(0, 10), end = String(f.end || f.start || '').slice(0, 10);
    if (!validISO(start) || !validISO(end) || end < start) { dropped.badDate++; continue; }
    if (!overlaps(start, end, from, to)) { dropped.outside++; continue; }
    const pt = cityCoords(f.city) || findCityInText(`${f.city} ${f.title}`);
    if (!pt) { dropped.unknownCity++; continue; }
    const d = milesFromSeguin(pt);
    if (d > radius) { dropped.outside++; continue; }
    const key = `${String(f.title).toLowerCase().replace(/[^a-z0-9]/g, '')}|${start}`;
    if (knownKeys.has(key)) { dropped.dup++; continue; }
    knownKeys.add(key);
    const lvl = LEVELS.includes(f.similarity) && f.similarity !== 'none' ? f.similarity : 'low';
    ok.push({ id: 'web_' + key.slice(0, 24) + start.slice(5), kind: 'web', source: new URL(url).hostname.replace(/^www\./, ''), sourceLabel: new URL(url).hostname.replace(/^www\./, ''), title: String(f.title).slice(0, 140), city: pt.name, start, end, url, distanceMiles: Math.round(d), similarity: lvl, note: String(f.note || '').slice(0, 220) });
  }
  return { ok, dropped };
}

export const eventKey = (e) => `${String(e.title).toLowerCase().replace(/[^a-z0-9]/g, '')}|${e.start}`;

/** Per-day picture of the window + friendly suggestions for open dates. */
export function analyzeDays(matches, { date, from, to, today }) {
  const days = [];
  for (const d of eachDay(from, to)) {
    const on = matches.filter((m) => overlaps(m.start, m.end, d, d));
    let load = 0;
    for (const m of on) load += (WEIGHT[m.similarity] || 0) * (m.distanceMiles <= 25 ? 1 : 0.75);
    const level = load === 0 ? 'open' : load < 1.2 ? 'light' : load < 3 ? 'shared' : 'busy';
    days.push({ date: d, dow: dow(d), load: +load.toFixed(2), level, count: on.length, ids: on.map((m) => m.id), past: d < today });
  }
  const cand = days.filter((d) => !d.past && d.date !== date && (d.level === 'open' || d.level === 'light'));
  const score = (d) => d.load * 10 + Math.abs(diffDays(d.date, date)) * 0.35 - ([5, 6, 0].includes(d.dow) ? 1.5 : 0);
  const picked = cand.sort((a, b) => score(a) - score(b)).slice(0, 4).sort((a, b) => a.date.localeCompare(b.date));
  const suggestions = picked.map((d) => ({
    date: d.date, dow: d.dow, level: d.level,
    reason: d.level === 'open' ? 'Nothing similar planned. Your event gets the spotlight.' : `Only a light overlap (${d.count} nearby event${d.count === 1 ? '' : 's'}, not very similar).`,
    daysFromChosen: diffDays(d.date, date),
  }));
  return { days, suggestions };
}

export function summarize({ date, days, matches, suggestions, fmt }) {
  const chosen = days.find((d) => d.date === date);
  const sims = matches.filter((m) => m.similarity === 'high' || m.similarity === 'medium');
  const onDate = chosen ? matches.filter((m) => chosen.ids.includes(m.id) && (m.similarity === 'high' || m.similarity === 'medium')) : [];
  const high = onDate.filter((m) => m.similarity === 'high').length;
  let tone, headline, detail;
  if (!onDate.length) {
    tone = 'great';
    headline = sims.length ? `${fmt(date)} looks wide open for your event.` : `${fmt(date)} is a wide-open date. Your event gets the spotlight.`;
    detail = sims.length ? `A few related events are happening in the weeks around it, so you can plan ahead for a bit of shared audience. Nothing close to your date is a strong match.` : 'We did not find similar events nearby around that time. A great moment to shine.';
  } else if (high === 0) {
    tone = 'good';
    headline = `${fmt(date)} works well, with some friendly company.`;
    detail = `${onDate.length} somewhat related event${onDate.length === 1 ? ' is' : 's are'} nearby that day. Different draws, so a lot of your audience is likely still yours.`;
  } else {
    tone = 'options';
    headline = `${high} similar event${high === 1 ? '' : 's'} nearby on ${fmt(date)}. Want to find an even better date?`;
    detail = suggestions.length ? 'Here are nearby dates where your event would stand out more. You can still keep your date, since some planners like a busy day to bring crowds to town.' : 'Your date has company, and nearby dates do too. Consider a different time of day, or lean into the shared crowd.';
  }
  return { tone, headline, detail, similarOnDate: onDate.length, similarNearby: sims.length, total: matches.length };
}
