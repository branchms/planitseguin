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
    if (name === 'register') return 'register';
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
    if (name === 'register') prefillRegister(!!state.query);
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
  $('#tryExample').addEventListener('click', runExample);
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

  async function runCheck(q) {
    const btn = $('#checkBtn'); const label = btn.textContent;
    btn.disabled = true; btn.replaceChildren(h('span', { class: 'spin', 'aria-hidden': 'true' }), ' Looking around Seguin\u2026');
    $('#checkErr').textContent = '';
    try {
      await loadEvents();
      const data = M.runCheckLocal(calendar.events, loadRegs(), q, todayISO());
      if (!data.ok) throw new Error('Something went wrong. Please try again.');
      state = { query: q, result: data };
      renderResults(data); show('results');
    } catch (err) {
      $('#checkErr').textContent = err.message || 'Something went wrong. Please try again.';
      show('check', { focus: false, push: false });
    } finally { btn.disabled = false; btn.textContent = label; }
  }

  // ---------- results ----------
  const LEVEL_TXT = { high: 'Similar audience', medium: 'Some overlap', low: 'Light overlap' };
  function renderResults(d) {
    if ($('#calNote') && calendar.asOf) $('#calNote').textContent = `Demo: matches events from official area calendars as of ${calendar.asOf}.`;
    const w = $('#warnings'); w.replaceChildren(...(d.warnings || []).map((t) => h('div', { class: 'notice notice-warn', role: 'status', text: t })));
    const ico = { great: '\u2713', good: '\u2713', options: '\u2605' }[d.summary.tone];
    $('#summary').replaceChildren(h('div', { class: 'summary-ico', 'aria-hidden': 'true', text: ico }), h('div', {}, h('h2', { text: d.summary.headline }), h('p', { text: d.summary.detail })));
    $('#summary').className = 'summary ' + d.summary.tone;
    $('#ctaDate').textContent = short(d.query.date);

    $('#sugBlock').hidden = !d.suggestions.length;
    $('#suggestions').replaceChildren(...d.suggestions.map((s) => h('button', { type: 'button', class: 'chip', onclick: () => useDate(s.date) },
      h('b', { text: short(s.date) }), h('span', { text: s.level === 'open' ? 'Wide open' : 'Light overlap' }), ' \u00b7 ', h('span', { text: s.daysFromChosen === 0 ? 'same day' : `${Math.abs(s.daysFromChosen)} day${Math.abs(s.daysFromChosen) === 1 ? '' : 's'} ${s.daysFromChosen < 0 ? 'earlier' : 'later'}` }))));

    const strip = $('#strip'); const byId = new Map(d.matches.map((m) => [m.id, m]));
    strip.replaceChildren(...d.days.map((day) => {
      const p = parts(day.date);
      const label = `${short(day.date)}: ${{ open: 'wide open', light: 'light', shared: 'shared', busy: 'busy' }[day.level]}${day.count ? `, ${day.count} nearby event${day.count === 1 ? '' : 's'}` : ''}${day.date === d.query.date ? ', your date' : ''}`;
      return h('button', { type: 'button', class: `day d-${day.level}${day.date === d.query.date ? ' is-chosen' : ''}${day.past ? ' is-past' : ''}`, 'aria-label': label, 'data-date': day.date, disabled: day.past, onclick: (e) => selectDay(day, byId, e.currentTarget) },
        h('small', { text: DOW[day.dow] }), h('strong', { text: String(p.d) }), h('span', { class: 'mo', text: p.d === 1 || day.date === d.days[0].date ? MON[p.m - 1] : '' }), h('span', { class: 'bar' }), h('span', { class: 'n', text: day.count ? String(day.count) : '' }));
    }));
    const chosen = $('.is-chosen', strip); if (chosen) setTimeout(() => {
      const sRect = strip.getBoundingClientRect();
      const cRect = chosen.getBoundingClientRect();
      const mid = strip.scrollLeft + (cRect.left - sRect.left) - (strip.clientWidth / 2) + (cRect.width / 2);
      strip.scrollTo({ left: Math.max(0, mid), behavior: 'smooth' });
    }, 60);
    $('#dayPanel').hidden = true;
    $('#tlSub').textContent = `Showing ${range(d.query.from, d.query.to)}. Each day shows how much similar activity is nearby. Tap a day for details.`;

    const list = $('#matches');
    $('#mSub').textContent = d.matches.length ? `${d.matches.length} event${d.matches.length === 1 ? '' : 's'} within ${d.query.radiusMiles} miles of Seguin, ${range(d.query.from, d.query.to)}.` : '';
    if (!d.matches.length) list.replaceChildren(h('div', { class: 'empty' }, h('strong', { text: 'We did not find anything similar nearby. ' }), 'That is a good sign for your event. Official calendars are not a complete picture of everything happening in the area.'));
    else list.replaceChildren(...d.matches.map(card));
    $('#otherCount').textContent = d.otherCount ? `${d.otherCount} other event${d.otherCount === 1 ? '' : 's'} in the area looked unrelated to yours, so we left them out.` : '';
    $('#infoLine').textContent = `Distances are straight-line miles from Seguin to the host city center. Official area calendars as of ${calendar.asOf || 'this demo'}.`;
  }
  function card(m) {
    const src = m.url ? h('a', { class: 'src', href: m.url, target: '_blank', rel: 'noopener noreferrer' }, `View on ${m.sourceLabel || 'source'}`, h('span', { class: 'sr', text: ' (opens in a new tab)' }), ' \u2197') : h('span', { class: 'src meta', text: m.sourceLabel || '' });
    const tag = m.origin === 'registered' ? 'Registered here' : 'City / tourism calendar';
    return h('article', { class: `ecard s-${m.similarity}` },
      h('div', { class: 'badges' }, h('span', { class: `badge b-${m.similarity}`, text: LEVEL_TXT[m.similarity] }), h('span', { class: 'badge b-tag', text: tag })),
      h('h3', { text: m.title }),
      h('p', { class: 'meta' }, h('b', { text: range(m.start, m.end) }), ` \u00b7 ${m.city}`, m.distanceMiles != null ? ` \u00b7 ${m.distanceMiles} mi from Seguin` : ''),
      m.note ? h('p', { class: 'note', text: m.note }) : null, src);
  }
  function selectDay(day, byId, btn) {
    $$('.day').forEach((b) => b.classList.remove('is-sel')); btn.classList.add('is-sel');
    const p = $('#dayPanel'); p.hidden = false;
    const evs = day.ids.map((id) => byId.get(id)).filter(Boolean);
    p.replaceChildren(h('h3', { text: short(day.date) }),
      evs.length ? h('ul', {}, evs.map((e) => h('li', { text: `${e.title} (${e.city}, ${LEVEL_TXT[e.similarity].toLowerCase()})` }))) : h('p', { text: 'Nothing similar nearby. Your event would have the spotlight.' }),
      day.date !== state.query.date ? h('button', { type: 'button', class: 'btn btn-primary', onclick: () => useDate(day.date) }, 'Check ' + short(day.date)) : h('p', { class: 'fine', text: 'This is the date you chose.' }));
  }
  async function useDate(date) { dateIn.value = date; state.query = { ...state.query, date }; await runCheck({ ...state.query, date }); }
  $('#toRegister').addEventListener('click', () => { prefillRegister(); show('register'); });

  // ---------- register (localStorage only; no email, no server) ----------
  const reg = $('#regForm');
  let openedAt = 0;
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
    openedAt = Date.now();
    const q = fromQuery && state.query ? state.query : null;
    if (q) {
      $('#rTitle').value = q.name; $('#rDesc').value = q.description; $('#rDate').value = q.date;
    } else if (!$('#rTitle').value) {
      $('#rDate').value = $('#rDate').value || todayISO();
    }
    $('#rDate').min = todayISO();
    if ($('#rDate').value) $('#rEnd').min = $('#rDate').value;
    clearErrs(reg); $('#regErr').textContent = '';
  }
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  reg.addEventListener('submit', (e) => {
    e.preventDefault(); clearErrs(reg); $('#regErr').textContent = '';
    const fd = new FormData(reg);
    if ((fd.get('company_website') || '').toString().trim()) { $('#refNo').textContent = 'PIS-0000'; show('done'); return; }
    if (!(openedAt > 0) || Date.now() - openedAt < 4000) { $('#regErr').textContent = 'That was quick! Please take a moment to review the form and send it again.'; return; }
    const body = {};
    for (const [k, v] of fd.entries()) { if (k.startsWith('needs.')) { body.needs = body.needs || {}; body.needs[k.slice(6)] = true; } else body[k] = String(v).trim(); }
    body.agree = !!fd.get('agree'); body.listPublicly = !!fd.get('listPublicly');
    body.attendance = Number(body.attendance);
    const errors = {};
    if (!body.title || body.title.length < 3) errors.title = 'Please enter the event name.';
    if (!body.description || body.description.length < 10) errors.description = 'Please describe the event in a sentence or two.';
    if (!M.validISO(body.date) || body.date < todayISO()) errors.date = 'Please choose a valid upcoming date.';
    if (body.endDate) {
      if (!M.validISO(body.endDate) || body.endDate < body.date) errors.endDate = 'The end date must be on or after the start date.';
    } else body.endDate = body.date;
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
    } else if ((body.venueOther || '').length < 3 && body.venueId !== 'none') {
      /* notify: allow "not sure yet" typed into other, or empty if they write something short — require a place or "not sure yet" */
      if ((body.venueOther || '').length < 3) errors.venueOther = 'Please tell us where the event will be (or write “not sure yet”).';
    }
    if (!body.agree) errors.agree = 'Please check the box so we know you understand how this works.';
    if (Object.keys(errors).length) { Object.entries(errors).forEach(([k, m]) => setErr(reg, k, m)); $('#regErr').textContent = 'Please fix the highlighted fields.'; const f = $('[aria-invalid="true"]', reg); if (f) f.focus(); return; }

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
    $('#refNo').textContent = rec.ref; show('done');
  });
  $('#again').addEventListener('click', () => { state = { query: null, result: null }; });

  function renderMine() {
    const rows = loadRegs();
    const list = $('#mineList');
    if (!list) return;
    if (!rows.length) {
      list.replaceChildren(h('div', { class: 'empty' }, h('strong', { text: 'No events saved on this device yet. ' }), 'Plan a date and register one — it will show up here.'));
      return;
    }
    list.replaceChildren(...rows.map((r) => h('article', { class: 'reg-row' },
      h('b', { text: r.title }), h('span', { class: `st st-${r.status}`, text: r.status }),
      h('span', { class: 'meta', text: `${short(r.date)} · ${r.requestType === 'venue' ? 'Venue request' : 'Notice only'} · ${r.ref}` }))));
  }

  // ---------- PWA + Add to Home Screen hint ----------
  let deferred;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
  function refreshA2hs() {
    const box = $('#a2hs');
    if (!box) return;
    if (standalone() || localStorage.getItem('pis-a2hs-dismissed') === '1') { box.hidden = true; return; }
    box.hidden = false;
    if (isIOS()) {
      $('#a2hsText').textContent = 'Add Plan It Seguin to your Home Screen: tap Share, then Add to Home Screen.';
      $('#a2hsInstall').hidden = true;
    } else if (deferred) {
      $('#a2hsText').textContent = 'Add Plan It Seguin to your Home Screen so it opens like an app.';
      $('#a2hsInstall').hidden = false;
    } else {
      $('#a2hsText').textContent = 'Add Plan It Seguin to your Home Screen from your browser menu (Add to Home Screen or Install app).';
      $('#a2hsInstall').hidden = true;
    }
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e;
    if (!standalone()) { const b = $('#installBtn'); if (b) b.hidden = false; }
    refreshA2hs();
  });
  async function doInstall() {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    const b = $('#installBtn'); if (b) b.hidden = true;
    const box = $('#a2hs'); if (box) box.hidden = true;
  }
  const inst = $('#installBtn'); if (inst) inst.addEventListener('click', doInstall);
  const a2hsInst = $('#a2hsInstall'); if (a2hsInst) a2hsInst.addEventListener('click', doInstall);
  const a2hsDismiss = $('#a2hsDismiss');
  if (a2hsDismiss) a2hsDismiss.addEventListener('click', () => { localStorage.setItem('pis-a2hs-dismissed', '1'); const box = $('#a2hs'); if (box) box.hidden = true; });
  window.addEventListener('appinstalled', () => { const b = $('#installBtn'); if (b) b.hidden = true; const box = $('#a2hs'); if (box) box.hidden = true; localStorage.setItem('pis-a2hs-dismissed', '1'); });
  if ($('#iosHint') && isIOS() && !standalone()) $('#iosHint').hidden = false;
  refreshA2hs();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {});

  loadEvents().catch((err) => { $('#checkErr').textContent = err.message; });
  const start = (location.hash || '#check').slice(1);
  show(['check', 'results', 'register', 'done', 'mine'].includes(start) ? start : 'check', { focus: false, push: false });
})();
