/* Plan It Seguin — client-side matching (same keyword fallback, distances, date window and open-date logic as the full app). */
(() => {
'use strict';
// Distances come from this table + the haversine formula, NOT from the AI model.
// Coordinates are approximate city centers (good to ~1 mile). Straight-line ("as the crow flies") miles.
const SEGUIN = { name: 'Seguin', lat: 29.5688, lng: -97.9647 };

const T = {
  'seguin': [29.5688, -97.9647], 'marion': [29.5711, -98.1417], 'santa clara': [29.5863, -98.0600], 'mcqueeney': [29.5886, -98.0230],
  'geronimo': [29.6141, -97.9028], 'kingsbury': [29.6563, -97.8447], 'staples': [29.7619, -97.8211], 'zuehl': [29.4900, -98.1000],
  'schertz': [29.5522, -98.2697], 'cibolo': [29.5611, -98.2264], 'selma': [29.5836, -98.3069], 'universal city': [29.5472, -98.3011],
  'converse': [29.5183, -98.3164], 'live oak': [29.5655, -98.3367], 'kirby': [29.4533, -98.3794], 'san antonio': [29.4241, -98.4936],
  'helotes': [29.5786, -98.6906], 'boerne': [29.7947, -98.7320], 'fair oaks ranch': [29.7430, -98.6430], 'bulverde': [29.7425, -98.4511],
  'spring branch': [29.8858, -98.4411], 'canyon lake': [29.8750, -98.2630], 'new braunfels': [29.7030, -98.1245], 'gruene': [29.7383, -98.1056],
  'garden ridge': [29.6500, -98.3000], 'bracken': [29.6600, -98.3000], 'lockhart': [29.8849, -97.6700], 'luling': [29.6827, -97.6475],
  'gonzales': [29.5016, -97.4528], 'nixon': [29.2686, -97.7653], 'smiley': [29.2686, -97.6264], 'stockdale': [29.2386, -97.9611],
  'floresville': [29.1336, -98.1561], 'la vernia': [29.3566, -98.1181], 'adkins': [29.3200, -98.2500], 'poth': [29.0658, -98.0814],
  'pleasanton': [28.9672, -98.4781], 'castroville': [29.3558, -98.8786], 'hondo': [29.3480, -99.1415], 'lytle': [29.2330, -98.7957],
  'devine': [29.1405, -98.9036], 'natalia': [29.1900, -98.8600], 'bastrop': [30.1105, -97.3153], 'elgin': [30.3499, -97.3703],
  'austin': [30.2672, -97.7431], 'kyle': [29.9891, -97.8772], 'buda': [30.0852, -97.8403], 'san marcos': [29.8833, -97.9414],
  'wimberley': [29.9974, -98.0986], 'dripping springs': [30.1902, -98.0867], 'round rock': [30.5083, -97.6789], 'pflugerville': [30.4394, -97.6200],
  'georgetown': [30.6333, -97.6780], 'taylor': [30.5708, -97.4094], 'smithville': [30.0083, -97.1594], 'giddings': [30.1824, -96.9361],
  'la grange': [29.9057, -96.8764], 'schulenburg': [29.6833, -96.9061], 'shiner': [29.4252, -97.1708], 'yoakum': [29.2894, -97.1520],
  'cuero': [29.0942, -97.2892], 'victoria': [28.8053, -97.0036], 'kerrville': [30.0474, -99.1403], 'fredericksburg': [30.2752, -98.8720],
  'comfort': [29.9697, -98.9045], 'bandera': [29.7266, -99.0737], 'blanco': [30.0977, -98.4217], 'johnson city': [30.2761, -98.4125],
  'lakeway': [30.3633, -97.9795], 'bee cave': [30.3083, -97.9470], 'manchaca': [30.1349, -97.8228], 'lulling': [29.6827, -97.6475],
  'martindale': [29.8438, -97.8467], 'maxwell': [29.8888, -97.8269], 'redwood': [29.8960, -97.9360], 'seguin tx': [29.5688, -97.9647],
  'sattler': [29.8530, -98.2860], 'cuero tx': [29.0942, -97.2892], 'leesville': [29.4900, -97.5600], 'harwood': [29.7200, -97.4900],
  'dale': [29.9400, -97.5600], 'prairie lea': [29.8800, -97.7600], 'fentress': [29.8800, -97.7800], 'shertz': [29.5522, -98.2697],
};

const norm = (s) => String(s || '').toLowerCase().replace(/\btx\b|\btexas\b/g, '').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS = { 'new braunfels tx': 'new braunfels', 'ft sam houston': 'san antonio', 'schertz cibolo': 'schertz', 'mc queeney': 'mcqueeney' };

function cityCoords(name) {
  let k = norm(name);
  if (ALIAS[k]) k = ALIAS[k];
  return T[k] ? { name: k.replace(/\b\w/g, (c) => c.toUpperCase()), lat: T[k][0], lng: T[k][1] } : null;
}
function findCityInText(text) {
  const s = ' ' + norm(text) + ' ';
  let best = null;
  for (const k of Object.keys(T)) if (k.length > 3 && s.includes(' ' + k + ' ') && (!best || k.length > best.length)) best = k;
  return best ? cityCoords(best) : null;
}
function miles(a, b) {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const milesFromSeguin = (pt) => miles(SEGUIN, pt);
const KNOWN_CITY_COUNT = Object.keys(T).length;


const TZ = 'America/Chicago';
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
function todayISO(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const toUTC = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
function addDays(iso, n) {
  const d = new Date(toUTC(iso) + n * 86400000);
  return d.toISOString().slice(0, 10);
}
const diffDays = (a, b) => Math.round((toUTC(a) - toUTC(b)) / 86400000);
const dow = (iso) => new Date(toUTC(iso)).getUTCDay();
function validISO(iso) {
  if (!ISO_RE.test(iso || '')) return false;
  const d = new Date(toUTC(iso));
  return d.toISOString().slice(0, 10) === iso;
}
function* eachDay(start, end) {
  for (let d = start; d <= end; d = addDays(d, 1)) yield d;
}
const overlaps = (aS, aE, bS, bE) => aS <= bE && bS <= aE;
const clamp = (n, lo, hi, dflt) => {
  n = Number(n);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, Math.round(n)));
};
const cleanText = (v, max) => {
  if (v == null) return '';
  return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+\n/g, '\n').trim().slice(0, max);
};

// Matching helpers: keyword scoring (free, used as pre-filter and as fallback), validation of AI output,
// merge + radius/date filtering, and the "open dates" logic. Distances ALWAYS come from geo.mjs.

const STOP = new Set('the a an and or of in at on for to with from by is are be this that it its our your event events annual day night free community city texas tx seguin new first second third join come all'.split(' '));
const SYN = { fest: 'festival', festivals: 'festival', concerts: 'concert', music: 'concert', band: 'concert', market: 'market', markets: 'market', vendors: 'market', craft: 'market', fair: 'festival', parade: 'parade', stroll: 'festival', run: 'race', '5k': 'race', marathon: 'race', walk: 'race', rodeo: 'rodeo', bbq: 'food', cookoff: 'food', chili: 'food', tasting: 'food', kids: 'family', children: 'family', storytime: 'family', snow: 'winter', sledding: 'winter', ice: 'winter', skating: 'winter', christmas: 'holiday', lighting: 'holiday', santa: 'holiday', tournament: 'sports', game: 'sports', pickleball: 'sports' };
const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
function tokens(s) {
  return new Set(String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)).map((w) => SYN[w] || SYN[stem(w)] || stem(w)));
}
function keywordScore(query, ev) {
  const a = tokens(`${query.name} ${query.name} ${query.description}`), b = tokens(`${ev.title} ${ev.title} ${(ev.description || '').slice(0, 200)}`);
  if (!a.size || !b.size) return 0;
  let inter = 0; for (const t of a) if (b.has(t)) inter++;
  return inter / Math.sqrt(a.size * b.size);
}
const levelFromScore = (s) => (s >= 0.34 ? 'high' : s >= 0.18 ? 'medium' : s >= 0.07 ? 'low' : 'none');
const LEVELS = ['none', 'low', 'medium', 'high'];
const WEIGHT = { high: 3, medium: 1.2, low: 0.3 };

/** Calendar events inside the date window and radius (computed). Adds distanceMiles. */
function inScope(events, { from, to, radius }) {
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

const eventKey = (e) => `${String(e.title).toLowerCase().replace(/[^a-z0-9]/g, '')}|${e.start}`;

/** Per-day picture of the window + friendly suggestions for open dates. */
function analyzeDays(matches, { date, from, to, today }) {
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

function summarize({ date, days, matches, suggestions, fmt }) {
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


function keywordNote(query, ev) {
  const a = tokens(`${query.name} ${query.name} ${query.description}`);
  const b = tokens(`${ev.title} ${ev.title} ${(ev.description || '').slice(0, 200)}`);
  const shared = [...a].filter((t) => b.has(t)).slice(0, 4);
  if (shared.length) return 'Shares wording with your event (' + shared.join(', ') + ').';
  return 'Similar wording to your event (keyword match).';
}
function runCheckLocal(calendarEvents, registrations, query, today) {
  const windowDays = clamp(query.windowDays, 0, 30, 14);
  const radius = clamp(query.radiusMiles, 10, 100, 60);
  const from = addDays(query.date, -windowDays), to = addDays(query.date, windowDays);
  const q = { name: query.name, description: query.description, date: query.date };
  const regEvents = (registrations || []).filter((r) => r.status !== 'declined' && r.listPublicly !== false)
    .map((r) => ({
      id: r.id, kind: 'registered', source: 'plan-it-seguin',
      sourceLabel: r.status === 'approved' ? 'Registered with the City' : 'Registered (awaiting City review)',
      title: r.title, description: r.description || '', city: r.city || 'Seguin',
      venue: r.venueName || r.venueOther || '', start: r.date, end: r.endDate || r.date,
      startTime: r.startTime || '', url: null, status: r.status,
      lat: 29.5688, lng: -97.9647
    }));
  const pool = inScope([...regEvents, ...calendarEvents], { from, to, radius });
  const matches = [];
  let otherCount = 0;
  for (const e of pool) {
    let similarity = levelFromScore(keywordScore(q, e));
    if (e.kind === 'registered' && similarity === 'none') similarity = 'low';
    if (similarity === 'none') { otherCount++; continue; }
    matches.push({
      ...e,
      origin: e.kind === 'registered' ? 'registered' : 'calendar',
      similarity,
      note: e.kind === 'registered' ? 'Registered with Plan It Seguin by another planner (saved on this device).' : keywordNote(q, e)
    });
  }
  const { days, suggestions } = analyzeDays(matches, { date: q.date, from, to, today });
  const fmt = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const summary = summarize({ date: q.date, days, matches, suggestions, fmt });
  const order = { high: 0, medium: 1, low: 2 };
  matches.sort((a, b) => order[a.similarity] - order[b.similarity] || a.start.localeCompare(b.start));
  return {
    ok: true, mode: 'demo-calendars',
    query: { ...q, windowDays, radiusMiles: radius, from, to, dateLabel: fmt(q.date) },
    summary, matches, otherCount, days,
    suggestions: suggestions.map((s) => ({ ...s, label: fmt(s.date) })),
    warnings: []
  };
}

window.PIS_MATCH = { todayISO, addDays, validISO, clamp, cleanText, cityCoords, milesFromSeguin, keywordScore, levelFromScore, inScope, analyzeDays, summarize, keywordNote, runCheckLocal, tokens };
})();
