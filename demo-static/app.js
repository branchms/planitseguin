/* Plan It Seguin static demo. Matching runs in the browser against bundled official-calendar events. Registrations stay in localStorage. */
(() => {
  'use strict';
  const CFG = window.PIS_CONFIG || {};
  const M = window.PIS_MATCH;
  const STORE_KEY = 'pis-demo-registrations';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); }
    for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k));
    return el;
  };
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const parts = (iso) => ({ y: +iso.slice(0, 4), m: +iso.slice(5, 7), d: +iso.slice(8, 10) });
  const short = (iso) => { const p = parts(iso); const w = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); return `${DOW[w]}, ${MON[p.m - 1]} ${p.d}`; };
  const range = (a, b) => (a === b ? short(a) : `${short(a)} to ${short(b)}`);
  const todayISO = () => M.todayISO();

  const loadRegs = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch { return []; } };
  const saveRegs = (rows) => localStorage.setItem(STORE_KEY, JSON.stringify(rows));

  let state = { query: null, result: null };
  let calendar = { events: [], asOf: '', example: null };
  let eventsReady = null;

  function loadEvents() {
    if (eventsReady) return eventsReady;
    eventsReady = fetch('/events.json', { cache: 'no-cache' })
      .then((r) => { if (!r.ok) throw new Error('Could not load the event calendar.'); return r.json(); })
      .then((d) => { calendar = d; if ($('#calNote')) $('#calNote').textContent = `Demo: matches events from official area calendars as of ${d.asOf}.`; return d; });
    return eventsReady;
  }

  // ---------- views ----------
  const views = $$('[data-view]');
  function tabFor(name) {
    if (name === 'register' || name === 'done') return 'register';
    if (name === 'mine') return 'mine';
    return 'plan';
  }
  function syncTabs(name) {
    const t = tabFor(name);
    $$('.tabbar .tab-item').forEach((el) => {
      const on = el.dataset.tab === t;
      el.classList.toggle('is-active', on);
      if (on) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  }
  function scrollTop() {
    const main = $('#main');
    if (main) main.scrollTop = 0;
    window.scrollTo({ top: 0 });
  }
  function show(name, { focus = true, push = true } = {}) {
    if (name === 'results' && !state.result) name = 'check';
    if (name === 'register') prefillRegister(false);
    if (name === 'mine') renderMine();
    views.forEach((v) => { v.hidden = v.dataset.view !== name; });
    if (push && location.hash !== '#' + name) history.pushState({ v: name }, '', '#' + name);
    syncTabs(name);
    scrollTop();
    if (!focus) return;
    const target = { results: '#summary', done: '#doneCard', register: 'h1', check: 'h1', mine: 'h1' }[name];
    setTimeout(() => { const t = $(target, $(`[data-view="${name}"]`)) || $(target); if (t) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); } }, 30);
  }
  window.addEventListener('popstate', () => show((location.hash || '#check').slice(1), { push: false }));
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { e.preventDefault(); show(b.dataset.go); } });
  $$('.tabbar [data-tab]').forEach((el) => {
    if (el.tagName === 'A' && (el.getAttribute('href') || '').startsWith('/admin')) return;
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const tab = el.dataset.tab;
      if (tab === 'plan') show(state.result ? 'results' : 'check');
      else if (tab === 'register') show('register');
      else if (tab === 'mine') show('mine');
    });
  });

  // ---------- check form ----------
  const form = $('#checkForm');
  const dateIn = $('#evDate');
  dateIn.min = todayISO();
  dateIn.value = (CFG.example && CFG.example.date) || '2026-12-12';
  $('#evWindow').value = String(CFG.windowDays ?? 14); $('#evRadius').value = String(CFG.radiusMiles ?? 60);
  $('#evDesc').addEventListener('input', (e) => { $('#descCount').textContent = e.target.value.length; });

  const clearErrs = (root) => { $$('.err', root).forEach((p) => { p.textContent = ''; }); $$('[aria-invalid]', root).forEach((i) => i.removeAttribute('aria-invalid')); };
  const setErr = (root, key, msg) => { const p = $(`[data-err="${key}"]`, root); if (p) p.textContent = msg; const i = $(`[name="${key}"]`, root); if (i) i.setAttribute('aria-invalid', 'true'); };

  // small inline icons (our own constants only)
  const ICONS = {
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/>',
    star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
    market: '<path d="M4 9h16l-1.5-5h-13z"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/>',
    food: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10"/><path d="M17 3c-2 1.5-3 4-3 7h3v11"/>',
    sport: '<circle cx="12" cy="12" r="9"/><path d="M3.5 9.5c4 1 13 1 17 0M3.5 14.5c4-1 13-1 17 0M12 3v18"/>',
    kids: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14c1 1.6 2.2 2.2 3.5 2.2s2.5-.6 3.5-2.2M9 9.5h.01M15 9.5h.01"/>',
    arts: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3z"/><path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01"/>',
    pin: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
  };
  const svgEl = (key, cls) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); s.innerHTML = ICONS[key]; return s; };
  const CATS = [
    [/music|concert|band\b|jazz|symphon|choir|carol|singing|orchestra|live at/i, 'Music', 'music', 'c-teal'],
    [/nutcracker|ballet|theat|play\b|dance|exhibit|museum|gallery|film|art\b|arts\b|paint|craft class/i, 'Arts', 'arts', 'c-terra'],
    [/christmas|holiday|santa|stroll|lights|tree|noel|nativity|winter|snow|festival of/i, 'Holiday', 'star', 'c-gold'],
    [/market|vendor|craft|bazaar|fair\b|shop|sale\b/i, 'Market', 'market', 'c-mint'],
    [/food|dinner|breakfast|bbq|chili|taste|brew|wine|cook|pancake|lunch|tamale/i, 'Food', 'food', 'c-terra'],
    [/run\b|5k|race|walk\b|tournament|game|ride\b|bike|golf|fishing|swim|soccer|baseball|volleyball|basketball|pickleball|yoga|fitness/i, 'Active', 'sport', 'c-teal'],
    [/kid|family|child|story|youth|teen|movie|toddler|lego|craft/i, 'Family', 'kids', 'c-gold']
  ];
  const category = (title) => { const t = String(title || ''); const c = CATS.find((x) => x[0].test(t)); return c ? { label: c[1], icon: c[2], cls: c[3] } : { label: 'Community', icon: 'pin', cls: 'c-mint' }; };

  function applyExample(ex, run) {
    $('#evName').value = ex.name;
    $('#evDesc').value = ex.description;
    $('#descCount').textContent = ex.description.length;
    dateIn.value = ex.date;
    $('#evWindow').value = String(ex.windowDays ?? 14);
    $('#evRadius').value = String(ex.radiusMiles ?? 60);
    if (run) form.requestSubmit();
  }
  function runExample() {
    const ex = calendar.example || { name: 'Holiday Family Fest', description: 'A family festival downtown with crafts, hot cocoa, games for kids and a little winter fun.', date: '2026-12-12', windowDays: 14, radiusMiles: 60 };
    applyExample(ex, true);
  }
  const heroEx = $('#tryExampleHero');
  if (heroEx) heroEx.addEventListener('click', runExample);

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrs(form); $('#checkErr').textContent = '';
    const q = { name: $('#evName').value.trim(), description: $('#evDesc').value.trim(), date: dateIn.value, windowDays: +$('#evWindow').value, radiusMiles: +$('#evRadius').value };
    let bad = false;
    if (q.name.length < 3) { setErr(form, 'name', 'Please give your event a name.'); bad = true; }
    if (q.description.length < 5) { setErr(form, 'description', 'Please add a short description.'); bad = true; }
    if (!q.date) { setErr(form, 'date', 'Please choose a date.'); bad = true; } else if (q.date < todayISO()) { setErr(form, 'date', 'Please choose a date that has not passed.'); bad = true; }
    if (bad) { const f = $('[aria-invalid="true"]', form); if (f) f.focus(); return; }
    await runCheck(q);
  });

  // ---------- scanning overlay ("checking area calendars") ----------
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SCAN_TOWNS = ['Seguin city calendar', 'Visit Seguin', 'Seguin library', 'New Braunfels', 'San Marcos', 'Schertz', 'Cibolo', 'Universal City', 'Lockhart'];
  async function scanFor(ms) {
    const box = $('#scan'); const town = $('#scanTown');
    if (!box) return;
    const total = reduceMotion() ? 350 : ms;
    box.hidden = false;
    const step = total / SCAN_TOWNS.length; let i = 0;
    town.textContent = SCAN_TOWNS[0];
    const iv = setInterval(() => { i = Math.min(i + 1, SCAN_TOWNS.length - 1); town.textContent = SCAN_TOWNS[i]; }, step);
    await new Promise((r) => setTimeout(r, total));
    clearInterval(iv); box.hidden = true;
  }

  async function runCheck(q) {
    const btn = $('#checkBtn'); const label = btn.textContent;
    btn.disabled = true; btn.replaceChildren(h('span', { class: 'spin', 'aria-hidden': 'true' }), ' Looking around Seguin\u2026');
    $('#checkErr').textContent = '';
    try {
      await loadEvents();
      const data = M.runCheckLocal(calendar.events, loadRegs(), q, todayISO());
      if (!data.ok) throw new Error('Something went wrong. Please try again.');
      await scanFor(1200);
      state = { query: q, result: data };
      renderResults(data); show('results');
    } catch (err) {
      $('#scan').hidden = true;
      $('#checkErr').textContent = err.message || 'Something went wrong. Please try again.';
      show('check', { focus: false, push: false });
    } finally { btn.disabled = false; btn.textContent = label; }
  }

  // ---------- results ----------
  const LEVEL_TXT = { high: 'Similar audience', medium: 'Some overlap', low: 'Light overlap' };
  const TONE = { great: ['Wide open', 'star'], good: ['Works well', 'check'], options: ['Better dates nearby', 'cal'] };
  const FULLDOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dowOf = (iso) => { const p = parts(iso); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); };

  function renderResults(d) {
    if ($('#calNote') && calendar.asOf) $('#calNote').textContent = `Demo: matches events from official area calendars as of ${calendar.asOf}.`;
    const w = $('#warnings'); w.replaceChildren(...(d.warnings || []).map((t) => h('div', { class: 'notice notice-warn', role: 'status', text: t })));

    // verdict hero card
    const qd = parts(d.query.date); const [badgeTxt, badgeIcon] = TONE[d.summary.tone] || TONE.good;
    $('#summary').className = 'verdict ' + d.summary.tone;
    $('#summary').replaceChildren(
      h('div', { class: 'v-date', 'aria-hidden': 'true' }, h('small', { class: 'vd-top', text: DOW[dowOf(d.query.date)] }), h('b', { text: String(qd.d) }), h('small', { class: 'vd-bot', text: MON[qd.m - 1] })),
      h('div', { class: 'v-body' }, h('span', { class: 'v-badge' }, svgEl(badgeIcon), badgeTxt), h('h2', { text: d.summary.headline }), h('p', { text: d.summary.detail })));
    $('#ctaDate').textContent = short(d.query.date);

    // suggested dates carousel
    $('#sugBlock').hidden = !d.suggestions.length;
    $('#suggestions').replaceChildren(...d.suggestions.map((s) => {
      const p = parts(s.date); const n = Math.abs(s.daysFromChosen);
      return h('button', { type: 'button', class: 'tile', 'aria-label': `${FULLDOW[dowOf(s.date)]}, ${MON[p.m - 1]} ${p.d}: ${s.level === 'open' ? 'wide open' : 'light overlap'}, ${n} day${n === 1 ? '' : 's'} ${s.daysFromChosen < 0 ? 'earlier' : 'later'}. Check this date.`, onclick: () => useDate(s.date) },
        h('span', { class: 't-mo', text: MON[p.m - 1] }), h('span', { class: 't-day', text: String(p.d) }), h('span', { class: 't-dow', text: DOW[dowOf(s.date)] }),
        h('span', { class: 't-lvl' + (s.level === 'open' ? ' open' : ''), text: s.level === 'open' ? 'Wide open' : 'Light' }),
        h('span', { class: 't-rel', text: s.daysFromChosen === 0 ? 'same day' : `${n} day${n === 1 ? '' : 's'} ${s.daysFromChosen < 0 ? 'earlier' : 'later'}` }));
    }));

    // heat calendar, grouped by month
    const strip = $('#strip'); const byId = new Map(d.matches.map((m) => [m.id, m]));
    const cells = []; let lastMo = null;
    d.days.forEach((day) => {
      const p = parts(day.date);
      if (p.m !== lastMo) {
        lastMo = p.m;
        cells.push(h('div', { class: 'cal-mo', 'aria-hidden': 'true', text: `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][p.m - 1]} ${p.y}` }));
        for (let i = 0; i < day.dow; i++) cells.push(h('span', { class: 'pad', 'aria-hidden': 'true' }));
      }
      const label = `${short(day.date)}: ${{ open: 'wide open', light: 'light', shared: 'shared', busy: 'busy' }[day.level]}${day.count ? `, ${day.count} nearby event${day.count === 1 ? '' : 's'}` : ''}${day.date === d.query.date ? ', your date' : ''}`;
      cells.push(h('button', { type: 'button', class: `day d-${day.level}${day.date === d.query.date ? ' is-chosen' : ''}${day.past ? ' is-past' : ''}`, 'aria-label': label, 'data-date': day.date, disabled: day.past, onclick: (e) => selectDay(day, byId, e.currentTarget) },
        h('strong', { text: String(p.d) }), h('span', { class: 'dots', 'aria-hidden': 'true' }, ...Array.from({ length: Math.min(day.count, 3) }, () => h('i')))));
    });
    strip.replaceChildren(...cells);
    $('#dayPanel').hidden = true;
    $('#tlSub').textContent = `Showing ${range(d.query.from, d.query.to)}. Darker green means more room to shine. Tap a day for details.`;

    // radius map + event cards
    renderMap(d);
    const list = $('#matches');
    $('#mSub').textContent = d.matches.length ? `${d.matches.length} event${d.matches.length === 1 ? '' : 's'} within ${d.query.radiusMiles} miles of Seguin, ${range(d.query.from, d.query.to)}.` : '';
    if (!d.matches.length) list.replaceChildren(h('div', { class: 'empty' }, h('strong', { text: 'We did not find anything similar nearby. ' }), 'That is a good sign for your event. Official calendars are not a complete picture of everything happening in the area.'));
    else list.replaceChildren(...d.matches.map((m, i) => card(m, i)));
    $('#otherCount').textContent = d.otherCount ? `${d.otherCount} other event${d.otherCount === 1 ? '' : 's'} in the area looked unrelated to yours, so we left them out.` : '';
    $('#infoLine').textContent = `Distances are straight-line miles from Seguin to the host city center. Official area calendars as of ${calendar.asOf || 'this demo'}.`;
  }

  function card(m, i) {
    const cat = category(m.title);
    const src = m.url ? h('a', { class: 'src', href: m.url, target: '_blank', rel: 'noopener noreferrer' }, `View on ${m.sourceLabel || 'source'}`, h('span', { class: 'sr', text: ' (opens in a new tab)' }), ' \u2197') : h('span', { class: 'src meta', text: m.sourceLabel || '' });
    const ico = h('div', { class: `ec-ico ${cat.cls}`, 'aria-hidden': 'true' }, svgEl(cat.icon));
    const el = h('article', { class: `ecard s-${m.similarity}` }, ico,
      h('div', { class: 'ec-main' },
        h('div', { class: 'badges' }, h('span', { class: 'cat', text: cat.label }), h('span', { class: `badge b-${m.similarity}`, text: LEVEL_TXT[m.similarity] }), m.origin === 'registered' ? h('span', { class: 'badge b-tag', text: 'Registered here' }) : null),
        h('h3', { text: m.title }),
        h('div', { class: 'pills' },
          h('span', { class: 'pill' }, svgEl('cal'), range(m.start, m.end)),
          h('span', { class: 'pill' }, svgEl('pin'), m.city || 'Nearby'),
          m.distanceMiles != null ? h('span', { class: 'pill pill-dist', text: m.distanceMiles === 0 ? 'In Seguin' : `${m.distanceMiles} mi away` }) : null),
        m.note ? h('p', { class: 'note', text: m.note }) : null, src));
    el.style.animationDelay = `${Math.min(i, 8) * 45}ms`;
    return el;
  }

  // "map-like" ring of nearby towns, positioned from the bundled coordinate table
  function renderMap(d) {
    const Rmax = d.query.radiusMiles || 60; const C = 160; const RAD = 128; const NS = 'http://www.w3.org/2000/svg';
    const SEG = { lat: 29.5688, lng: -97.9647 };
    const towns = new Map();
    d.matches.forEach((m) => {
      const key = (m.city || '').trim(); if (!key) return;
      const pt = M.cityCoords(key); if (!pt) return;
      const t = towns.get(key) || { name: key, pt, n: 0, lvl: 0 };
      t.n += 1; t.lvl = Math.max(t.lvl, { low: 1, medium: 2, high: 3 }[m.similarity] || 0); towns.set(key, t);
    });
    const raw = [...towns.values()].filter((t) => t.name.toLowerCase() !== 'seguin').map((t) => {
      const dx = (t.pt.lng - SEG.lng) * Math.cos(SEG.lat * Math.PI / 180) * 69.17; const dy = (t.pt.lat - SEG.lat) * 69;
      return { ...t, dx, dy, dist: Math.hypot(dx, dy) || 0.1 };
    });
    // zoom the map to the farthest town (rings stay true miles)
    const far = raw.reduce((a, t) => Math.max(a, t.dist), 0);
    const R = [20, 30, 45, 60, 80, 100].find((r) => r >= far * 1.2 && r <= Rmax) || Rmax;
    const list = raw.map((t) => { const k = Math.min(1, (R * 0.96) / t.dist); return { ...t, x: C + (t.dx * k) / R * RAD, y: C - (t.dy * k) / R * RAD }; }).sort((a, b) => b.n - a.n);
    const COL = { 1: '#6bbbae', 2: '#f2a900', 3: '#e8743b' };
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 320 320'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Map of nearby towns within ${R} miles of Seguin: ${list.length ? list.map((t) => `${t.name} ${t.n}`).join(', ') : 'none with similar events'}`);
    const add = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); if (text) e.textContent = text; svg.append(e); return e; };
    add('path', { d: 'M-10 40C70 100 110 120 160 160S250 250 335 300', fill: 'none', stroke: 'rgba(107,187,174,.4)', 'stroke-width': 9, 'stroke-linecap': 'round' });
    add('path', { d: 'M-10 40C70 100 110 120 160 160S250 250 335 300', fill: 'none', stroke: 'rgba(255,255,255,.12)', 'stroke-width': 2, 'stroke-dasharray': '2 8', 'stroke-linecap': 'round' });
    [1, .5].forEach((f) => { add('circle', { cx: C, cy: C, r: RAD * f, fill: f === 1 ? 'rgba(255,255,255,.03)' : 'none', stroke: 'rgba(255,255,255,.3)', 'stroke-width': 1.5, 'stroke-dasharray': f === 1 ? '' : '4 6' }); });
    add('text', { x: C, y: C + RAD * .5 + 17, 'text-anchor': 'middle', fill: '#bfe6de', 'font-size': 13, 'font-weight': 700 }, `${Math.round(R / 2)} mi`);
    add('text', { x: C, y: C + RAD - 8, 'text-anchor': 'middle', fill: '#bfe6de', 'font-size': 13, 'font-weight': 700 }, `${R} mi`);
    // labels: try above, below, right, left; skip when they would overlap something already placed
    const boxes = [{ x0: C - 24, x1: C + 24, y0: C - 20, y1: C + 42 }];
    const hit = (b) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    list.forEach((t) => { const r = 8 + Math.min(t.n, 6); boxes.push({ x0: t.x - r, x1: t.x + r, y0: t.y - r, y1: t.y + r }); });
    list.forEach((t, i) => {
      const r = 8 + Math.min(t.n, 6);
      const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'dot'); g.style.animationDelay = `${150 + i * 70}ms`; svg.append(g);
      const c = document.createElementNS(NS, 'circle'); [['cx', t.x], ['cy', t.y], ['r', r], ['fill', COL[t.lvl] || '#6bbbae'], ['stroke', '#fff'], ['stroke-width', 2]].forEach(([k, v]) => c.setAttribute(k, v)); g.append(c);
      const tx = document.createElementNS(NS, 'text'); [['x', t.x], ['y', t.y + 4.5], ['text-anchor', 'middle'], ['font-size', 12], ['font-weight', 800], ['fill', '#0b1f1b']].forEach(([k, v]) => tx.setAttribute(k, v)); tx.textContent = String(t.n); g.append(tx);
      if (i >= 8) return;
      const w = t.name.length * 7.4 + 6; const hgt = 16;
      const cands = [
        { x: t.x, y: t.y - r - 6, a: 'middle', b: { x0: t.x - w / 2, x1: t.x + w / 2, y0: t.y - r - 6 - hgt, y1: t.y - r - 2 } },
        { x: t.x, y: t.y + r + 15, a: 'middle', b: { x0: t.x - w / 2, x1: t.x + w / 2, y0: t.y + r + 2, y1: t.y + r + 19 } },
        { x: t.x + r + 6, y: t.y + 5, a: 'start', b: { x0: t.x + r + 4, x1: t.x + r + 6 + w, y0: t.y - 9, y1: t.y + 9 } },
        { x: t.x - r - 6, y: t.y + 5, a: 'end', b: { x0: t.x - r - 6 - w, x1: t.x - r - 4, y0: t.y - 9, y1: t.y + 9 } }
      ];
      const ok = cands.find((cd) => cd.b.x0 > 2 && cd.b.x1 < 318 && cd.b.y0 > 2 && cd.b.y1 < 318 && !hit(cd.b));
      if (ok) { boxes.push(ok.b); add('text', { x: ok.x, y: ok.y, 'text-anchor': ok.a, fill: '#fff', 'font-size': 13, 'font-weight': 700, 'paint-order': 'stroke', stroke: 'rgba(0,36,30,.85)', 'stroke-width': 3 }, t.name); }
    });
    add('circle', { class: 'ring-pulse', cx: C, cy: C, r: 18, fill: 'none', stroke: '#f2a900', 'stroke-width': 2 });
    add('circle', { cx: C, cy: C, r: 15, fill: '#f2a900', stroke: '#fff', 'stroke-width': 3 });
    const star = document.createElementNS(NS, 'use'); star.setAttribute('href', '#star'); star.setAttribute('transform', `translate(${C},${C}) scale(1.05)`); star.setAttribute('fill', '#00372f'); svg.append(star);
    add('text', { x: C, y: C + 33, 'text-anchor': 'middle', fill: '#fff', 'font-size': 14, 'font-weight': 800, 'paint-order': 'stroke', stroke: 'rgba(0,36,30,.85)', 'stroke-width': 3 }, 'Seguin');
    $('#radiusMap').replaceChildren(svg);
    const inTown = d.matches.filter((m) => (m.city || '').toLowerCase() === 'seguin').length;
    const nTowns = list.length + (inTown ? 1 : 0);
    $('#mapSub').textContent = nTowns ? `${d.matches.length} similar event${d.matches.length === 1 ? '' : 's'} in ${nTowns} town${nTowns === 1 ? '' : 's'}, zoomed to ${R} miles. Bigger dots mean more events.` : `Nothing similar within ${Rmax} miles. Wide open.`;
  }

  function selectDay(day, byId, btn) {
    $$('.day').forEach((b) => b.classList.remove('is-sel')); btn.classList.add('is-sel');
    const p = $('#dayPanel'); p.hidden = false;
    const evs = day.ids.map((id) => byId.get(id)).filter(Boolean);
    p.replaceChildren(h('h3', { text: short(day.date) }),
      evs.length ? h('ul', {}, evs.map((e) => h('li', { text: `${e.title} (${e.city}, ${LEVEL_TXT[e.similarity].toLowerCase()})` }))) : h('p', { text: 'Nothing similar nearby. Your event would have the spotlight.' }),
      day.date !== state.query.date ? h('button', { type: 'button', class: 'btn btn-primary', onclick: () => useDate(day.date) }, 'Check ' + short(day.date)) : h('p', { class: 'fine', text: 'This is the date you chose.' }));
    setTimeout(() => p.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }), 40);
  }
  async function useDate(date) { dateIn.value = date; state.query = { ...state.query, date }; await runCheck({ ...state.query, date }); }
  $('#toRegister').addEventListener('click', () => { goStep(1); prefillRegister(true); show('register'); });

  // ---------- register wizard (localStorage only; no email, no server) ----------
  const reg = $('#regForm');
  const sel = $('#rVenue');
  sel.replaceChildren(h('option', { value: '', text: 'Choose a venue\u2026' }), ...(CFG.venues || []).map((v) => h('option', { value: v.id, text: v.name })), h('option', { value: 'other', text: 'Other / not on this list' }));
  function syncType() {
    const venue = $('[name=requestType]:checked', reg).value === 'venue';
    $('#venueField').hidden = !venue;
    const showOther = venue ? sel.value === 'other' : true;
    $('#otherField').hidden = !showOther;
    $('label[for=rOther]').firstChild.textContent = venue ? 'Where will it be? ' : 'Where will it be? (or write \u201cnot sure yet\u201d) ';
  }
  $$('[name=requestType]', reg).forEach((r) => r.addEventListener('change', syncType)); sel.addEventListener('change', syncType); syncType();
  function prefillRegister(fromQuery) {
    const q = fromQuery && state.query ? state.query : null;
    if (q) {
      $('#rTitle').value = q.name; $('#rDesc').value = q.description; $('#rDate').value = q.date;
    } else if (!$('#rDate').value) {
      $('#rDate').value = todayISO();
    }
    $('#rDate').min = todayISO();
    if ($('#rDate').value) $('#rEnd').min = $('#rDate').value;
  }
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const STEP_NAMES = ['Event', 'When and where', 'Contact', 'Review'];
  const STEP_FIELDS = { 1: ['title', 'description'], 2: ['date', 'endDate', 'startTime', 'endTime', 'attendance', 'venueId', 'venueOther'], 3: ['organizerName', 'email', 'phone'], 4: ['agree'] };
  let step = 1;

  function goStep(n) {
    step = n;
    $$('.step', reg).forEach((f) => { f.hidden = +f.dataset.step !== n; });
    $('#wizNum').textContent = `Step ${n} of 4`; $('#wizName').textContent = STEP_NAMES[n - 1];
    $$('.wiz-bar span').forEach((s, i) => { s.classList.toggle('on', i < n); s.classList.toggle('cur', i === n - 1); });
    $('#wizBack').hidden = n === 1;
    $('#regBtn').textContent = n === 4 ? 'Send to the City' : 'Continue';
    $('#regErr').textContent = '';
    if (n === 4) renderReview();
    scrollTop();
  }
  function collect() {
    const fd = new FormData(reg); const body = {};
    for (const [k, v] of fd.entries()) { if (k.startsWith('needs.')) { body.needs = body.needs || {}; body.needs[k.slice(6)] = true; } else body[k] = String(v).trim(); }
    body.agree = !!fd.get('agree'); body.listPublicly = !!fd.get('listPublicly'); body.attendance = Number(body.attendance);
    return body;
  }
  function validate(body) {
    const errors = {};
    if (!body.title || body.title.length < 3) errors.title = 'Please enter the event name.';
    if (!body.description || body.description.length < 10) errors.description = 'Please describe the event in a sentence or two.';
    if (!M.validISO(body.date) || body.date < todayISO()) errors.date = 'Please choose a valid upcoming date.';
    if (body.endDate) { if (!M.validISO(body.endDate) || body.endDate < body.date) errors.endDate = 'The end date must be on or after the start date.'; }
    if (body.startTime && !TIME_RE.test(body.startTime)) errors.startTime = 'Please use a valid start time.';
    if (body.endTime && !TIME_RE.test(body.endTime)) errors.endTime = 'Please use a valid end time.';
    if (!Number.isInteger(body.attendance) || body.attendance < 1) errors.attendance = 'Please estimate how many people you expect.';
    if (!body.organizerName || body.organizerName.length < 2) errors.organizerName = 'Please enter the organizer\'s name.';
    if (!EMAIL_RE.test(body.email || '')) errors.email = 'Please enter an email address the City can reach you at.';
    if (body.phone && !/^[0-9+()\-.\s]{7,30}$/.test(body.phone)) errors.phone = 'That phone number looks off.';
    const venue = (CFG.venues || []).find((v) => v.id === body.venueId);
    if (body.requestType === 'venue') {
      if (body.venueId === 'other') { if ((body.venueOther || '').length < 3) errors.venueId = 'Please tell us where the event will be.'; }
      else if (!venue) errors.venueId = 'Please choose a venue, or choose "Other".';
    } else if ((body.venueOther || '').length < 3) errors.venueOther = 'Please tell us where the event will be (or write \u201cnot sure yet\u201d).';
    if (!body.agree) errors.agree = 'Please check the box so we know you understand how this works.';
    return { errors, venue };
  }
  function showErrors(errors, onlyStep) {
    clearErrs(reg); $('#regErr').textContent = '';
    const keys = Object.keys(errors).filter((k) => !onlyStep || STEP_FIELDS[onlyStep].includes(k));
    keys.forEach((k) => setErr(reg, k, errors[k]));
    if (keys.length) { $('#regErr').textContent = 'Please fix the highlighted fields.'; const f = $('[aria-invalid="true"]', reg); if (f) f.focus(); }
    return keys.length;
  }
  const fmtLong = (iso) => `${FULLDOW[dowOf(iso)]}, ${MON[parts(iso).m - 1]} ${parts(iso).d}, ${parts(iso).y}`;
  function renderReview() {
    const b = collect(); const venue = (CFG.venues || []).find((v) => v.id === b.venueId);
    const where = b.requestType === 'venue' ? (venue ? venue.name : (b.venueOther || 'Other venue')) : (b.venueOther || 'Not sure yet');
    const sec = (title, stepNo, rows) => h('div', { class: 'rv' }, h('div', { class: 'rv-h' }, h('b', { text: title }), h('button', { type: 'button', 'aria-label': `Edit ${title}`, onclick: () => goStep(stepNo) }, 'Edit')), h('dl', {}, ...rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })])));
    const when = b.endDate && b.endDate !== b.date ? `${fmtLong(b.date)} to ${short(b.endDate)}` : (b.date ? fmtLong(b.date) : 'Not set');
    $('#reviewBox').replaceChildren(
      sec('Event', 1, [['Request', b.requestType === 'venue' ? 'City venue request' : 'Just letting the City know'], ['Name', b.title || 'Not set'], ['Details', b.description || 'Not set']]),
      sec('When and where', 2, [['Date', when], ['Time', [b.startTime, b.endTime].filter(Boolean).join(' - ') || 'Not given'], ['Where', `${where}${b.city ? `, ${b.city}` : ''}`], ['Attendance', Number.isFinite(b.attendance) ? String(b.attendance) : 'Not set']]),
      sec('Contact', 3, [['Organizer', (b.organizerName || 'Not set') + (b.orgName ? ` (${b.orgName})` : '')], ['Email', b.email || 'Not set'], ['Phone', b.phone || 'Not given']]));
  }
  $('#wizBack').addEventListener('click', () => goStep(Math.max(1, step - 1)));

  reg.addEventListener('submit', (e) => {
    e.preventDefault();
    if ((new FormData(reg).get('company_website') || '').toString().trim()) { $('#refNo').textContent = 'PIS-0000'; show('done'); return; }
    const body = collect(); const { errors, venue } = validate(body);
    if (step < 4) { if (!showErrors(errors, step)) goStep(step + 1); return; }
    const firstBad = Object.keys(errors).length ? [1, 2, 3, 4].find((s) => Object.keys(errors).some((k) => STEP_FIELDS[s].includes(k))) : null;
    if (firstBad && firstBad < 4) { goStep(firstBad); showErrors(errors, firstBad); return; }
    if (firstBad === 4) { showErrors(errors, 4); return; }
    if (!body.endDate) body.endDate = body.date;
    const id = 'reg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const rec = {
      id, ref: 'PIS-' + id.slice(-6).toUpperCase(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      status: 'new', notes: [],
      title: body.title, description: body.description, date: body.date, endDate: body.endDate,
      startTime: body.startTime || '', endTime: body.endTime || '', attendance: body.attendance,
      organizerName: body.organizerName, orgName: body.orgName || '', email: body.email, phone: body.phone || '',
      requestType: body.requestType === 'venue' ? 'venue' : 'notify',
      venueId: body.venueId || '', venueName: venue ? venue.name : '', venueOther: venue ? '' : (body.venueOther || ''),
      city: body.city || 'Seguin',
      needs: { sound: !!(body.needs && body.needs.sound), streetClosure: !!(body.needs && body.needs.streetClosure), alcohol: !!(body.needs && body.needs.alcohol), vendors: !!(body.needs && body.needs.vendors) },
      listPublicly: body.listPublicly !== false
    };
    const rows = loadRegs(); rows.unshift(rec); saveRegs(rows);
    $('#refNo').textContent = rec.ref;
    $('#doneSum').replaceChildren(h('dl', {}, h('dt', { text: 'Event' }), h('dd', { text: rec.title }), h('dt', { text: 'Date' }), h('dd', { text: fmtLong(rec.date) }), h('dt', { text: 'Request' }), h('dd', { text: rec.requestType === 'venue' ? `City venue${rec.venueName ? `: ${rec.venueName}` : ''}` : 'Notice only' })));
    reg.reset(); syncType(); goStep(1);
    show('done');
  });
  $('#again').addEventListener('click', () => { state = { query: null, result: null }; });

  function renderMine() {
    const rows = loadRegs();
    const list = $('#mineList');
    if (!list) return;
    if (!rows.length) {
      list.replaceChildren(h('div', { class: 'empty' }, h('strong', { text: 'No events saved on this device yet. ' }), 'Plan a date and register one \u2014 it will show up here.'));
      return;
    }
    list.replaceChildren(...rows.map((r) => h('article', { class: 'reg-row' },
      h('b', { text: r.title }), h('span', { class: `st st-${r.status}`, text: r.status }),
      h('span', { class: 'meta', text: `${short(r.date)} \u00b7 ${r.requestType === 'venue' ? 'Venue request' : 'Notice only'} \u00b7 ${r.ref}` }))));
  }

  // ---------- demo chip ----------
  const chip = $('#demoChip'); const info = $('#demoInfo');
  function setInfo(open) { info.hidden = !open; chip.setAttribute('aria-expanded', String(open)); }
  chip.addEventListener('click', () => setInfo(info.hidden));
  $('#demoInfoClose').addEventListener('click', () => setInfo(false));
  document.addEventListener('click', (e) => { if (!info.hidden && !e.target.closest('.top')) setInfo(false); });

  // ---------- PWA + Add to Home Screen toast ----------
  let deferred; let toastTimer;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  const isPhone = () => matchMedia('(max-width: 700px)').matches;
  function showToast() {
    const box = $('#a2hs'); if (!box) return;
    if (standalone() || !isPhone() || localStorage.getItem('pis-a2hs-dismissed') === '1') { box.hidden = true; return; }
    if (isIOS()) { $('#a2hsText').textContent = 'Install this app: tap Share, then Add to Home Screen.'; $('#a2hsInstall').hidden = true; }
    else if (deferred) { $('#a2hsText').textContent = 'Add Plan It Seguin to your Home Screen.'; $('#a2hsInstall').hidden = false; }
    else { $('#a2hsText').textContent = 'Tip: open your browser menu and tap Add to Home Screen.'; $('#a2hsInstall').hidden = true; }
    box.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { box.hidden = true; }, 16000);
  }
  function scheduleToast() { setTimeout(showToast, 4000); }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    if (!standalone()) { const b = $('#installBtn'); if (b) b.hidden = false; }
    if (!$('#a2hs').hidden) showToast();
  });
  async function doInstall() {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    const b = $('#installBtn'); if (b) b.hidden = true;
    $('#a2hs').hidden = true;
  }
  const inst = $('#installBtn'); if (inst) inst.addEventListener('click', doInstall);
  $('#a2hsInstall').addEventListener('click', doInstall);
  $('#a2hsDismiss').addEventListener('click', () => { localStorage.setItem('pis-a2hs-dismissed', '1'); $('#a2hs').hidden = true; });
  window.addEventListener('appinstalled', () => { const b = $('#installBtn'); if (b) b.hidden = true; $('#a2hs').hidden = true; localStorage.setItem('pis-a2hs-dismissed', '1'); });
  if ($('#iosHint') && isIOS() && !standalone()) $('#iosHint').hidden = false;
  scheduleToast();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {});

  loadEvents().then((d) => { const s = $('#statEvents'); if (s && d.events) s.textContent = String(d.events.length); }).catch((err) => { $('#checkErr').textContent = err.message; });
  const start = (location.hash || '#check').slice(1);
  show(['check', 'results', 'register', 'done', 'mine'].includes(start) ? start : 'check', { focus: false, push: false });
})();
