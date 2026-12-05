// POST /api/check  - the "find the best date" lookup.
// Flow: (1) read calendar database + registered events  (2) filter by date window & radius (computed distance)
//       (3) ONE AI call: rate similarity + quick live web search for events the sweep missed  (4) validate, merge, analyse days.
import { json, fail, readJson, cleanText, clamp, clientIp, hashIp, todayISO, addDays, validISO } from '../lib/util.mjs';
import { getStore, rateLimit } from '../lib/store.mjs';
import { loadSwept } from '../lib/sweepers.mjs';
import { registeredAsEvents } from '../lib/registrations.mjs';
import { aiConfig, rankAndSearch } from '../lib/llm.mjs';
import { inScope, keywordScore, levelFromScore, validateFound, eventKey, analyzeDays, summarize } from '../lib/match.mjs';
import { sampleEvents } from '../lib/demo.mjs';

export const config = { path: '/api/check' };
const fmt = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const LIMIT_HR = +(process.env.LOOKUP_LIMIT_PER_HOUR || 15);
const DAILY_CAP = +(process.env.DAILY_LOOKUP_CAP || 300);

export default async (req, context) => {
  if (req.method !== 'POST') return fail(405, 'Use POST');
  let body;
  try { body = await readJson(req, 4096); } catch (e) { return fail(e.status || 400, e.message); }

  const name = cleanText(body.name, 80), description = cleanText(body.description, 400), date = String(body.date || '');
  if (name.length < 3) return fail(400, 'Please give your event a name (at least 3 characters).');
  if (description.length < 5) return fail(400, 'Please add a short description of your event.');
  const today = todayISO();
  if (!validISO(date)) return fail(400, 'Please choose a date.');
  if (date < today) return fail(400, 'Please choose a date that has not passed yet.');
  if (date > addDays(today, 730)) return fail(400, 'Please choose a date within the next two years.');
  const windowDays = clamp(body.windowDays, 0, 30, 14);
  const radius = clamp(body.radiusMiles, 10, 100, 60);
  const from = addDays(date, -windowDays), to = addDays(date, windowDays);
  const query = { name, description, date };

  const store = await getStore();
  const cfg = aiConfig();
  const ipH = hashIp(clientIp(req, context));
  const rl = await rateLimit(store, `check/${ipH}/${Math.floor(Date.now() / 3600000)}`, LIMIT_HR, 3600);
  if (!rl.allowed) return fail(429, 'You have reached the hourly limit for date checks. Please try again a little later.', { retryAfterSec: rl.retryAfterSec });
  if (!cfg.demo) {
    const day = await rateLimit(store, `check-all/${today}`, DAILY_CAP, 86400);
    if (!day.allowed) return fail(429, 'This tool is very busy today. Please try again tomorrow.', { retryAfterSec: day.retryAfterSec });
  }

  const warnings = [];
  const meta = await store.get('events/meta');
  const registered = await registeredAsEvents(store, { from, to });
  let matches = [], otherCount = 0, usage = null, droppedWeb = null;

  if (cfg.demo) {
    // DEMO: sample events + any REAL registrations made in this app (so the register -> area check loop can be shown).
    matches = sampleEvents(date).filter((m) => m.end >= from && m.start <= to);
    for (const r of inScope(registered, { from, to, radius })) matches.push({ ...r, similarity: levelFromScore(Math.max(keywordScore(query, r), 0.2)), note: 'Registered with Plan It Seguin by another planner.' });
  } else {
    const swept = inScope(await loadSwept(store), { from, to, radius });
    const pool = [...inScope(registered, { from, to, radius }), ...swept]
      .map((e) => ({ ...e, _k: keywordScore(query, e) }))
      .sort((a, b) => (b.kind === 'registered') - (a.kind === 'registered') || b._k - a._k);
    const candidates = pool.slice(0, 40);
    const known = new Set(pool.map(eventKey));
    let ai = null;
    try {
      ai = await rankAndSearch({ query, candidates, radius, from, to, cfg });
      usage = ai.usage;
    } catch (e) {
      console.error('AI step failed:', e.message);
      warnings.push('The live web search is unavailable right now, so these results come from the city calendars we keep up to date. Try again in a minute for a wider search.');
    }
    const ratings = new Map((ai?.ratings || []).map((r) => [String(r.id), r]));
    for (const c of candidates) {
      const r = ratings.get(c.id);
      let similarity, note;
      if (r && ['high', 'medium', 'low', 'none'].includes(r.similarity)) { similarity = r.similarity; note = cleanText(r.note, 220); }
      else { similarity = levelFromScore(c._k); note = similarity === 'none' ? '' : 'Similar wording to your event (keyword match).'; }
      if (c.kind === 'registered' && similarity === 'none') similarity = 'low';
      if (similarity === 'none') { otherCount++; continue; }
      const { _k, ...clean } = c;
      matches.push({ ...clean, similarity, note, origin: c.kind === 'registered' ? 'registered' : 'calendar' });
    }
    otherCount += Math.max(0, pool.length - candidates.length);
    if (ai?.found?.length) {
      const v = validateFound(ai.found, { from, to, radius, knownKeys: known });
      droppedWeb = v.dropped;
      matches.push(...v.ok.map((m) => ({ ...m, origin: 'web' })));
    }
  }
  matches = matches.map((m) => ({ ...m, origin: m.origin || (m.sample ? 'sample' : m.kind) }));

  const { days, suggestions } = analyzeDays(matches, { date, from, to, today });
  const summary = summarize({ date, days, matches, suggestions, fmt });
  const order = { high: 0, medium: 1, low: 2 };
  matches.sort((a, b) => order[a.similarity] - order[b.similarity] || a.start.localeCompare(b.start));

  return json({
    ok: true,
    mode: cfg.demo ? 'demo' : 'live', sample: cfg.demo,
    query: { ...query, windowDays, radiusMiles: radius, from, to, dateLabel: fmt(date) },
    summary, matches, otherCount, days, suggestions: suggestions.map((s) => ({ ...s, label: fmt(s.date) })), warnings,
    info: {
      lastSweep: meta?.updatedAt || null, calendarEventsInDatabase: meta?.count ?? 0,
      ai: cfg.demo ? null : { provider: cfg.provider, model: cfg.model, ...(usage || {}) },
      droppedWeb,
      distanceNote: 'Distances are straight-line miles from Seguin to the host city center.',
    },
  });
};
