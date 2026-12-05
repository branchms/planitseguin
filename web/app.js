/* {{APP_NAME}} front end. Plain JS, no framework. All text is inserted with textContent (no HTML injection). */
(() => {
  'use strict';
  const CFG = window.PIS_CONFIG || {};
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
  const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());

  let state = { query: null, result: null };

  // ---------- views ----------
  const views = $$('[data-view]');
  function show(name, { focus = true, push = true } = {}) {
    if (name === 'results' && !state.result) name = 'check';
    if (name === 'register' && !state.query) name = 'check';
    views.forEach((v) => { v.hidden = v.dataset.view !== name; });
    if (push && location.hash !== '#' + name) history.pushState({ v: name }, '', '#' + name);
    window.scrollTo({ top: 0 });
    if (!focus) return;
    const target = { results: '#summary', done: '#doneCard', register: 'h1', check: 'h1' }[name];
    setTimeout(() => { const t = $(target, $(`[data-view="${name}"]`)) || $(target); if (t) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); } }, 30);
  }
  window.addEventListener('popstate', () => show((location.hash || '#check').slice(1), { push: false }));
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { e.preventDefault(); show(b.dataset.go); } });

  // ---------- check form ----------
  const form = $('#checkForm');
  const dateIn = $('#evDate');
  dateIn.min = todayISO();
  { const d = new Date(); d.setDate(d.getDate() + 45); dateIn.value = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(d); }
  $('#evWindow').value = String(CFG.windowDays ?? 14); $('#evRadius').value = String(CFG.radiusMiles ?? 60);
  $('#evDesc').addEventListener('input', (e) => { $('#descCount').textContent = e.target.value.length; });

  const clearErrs = (root) => { $$('.err', root).forEach((p) => { p.textContent = ''; }); $$('[aria-invalid]', root).forEach((i) => i.removeAttribute('aria-invalid')); };
  const setErr = (root, key, msg) => { const p = $(`[data-err="${key}"]`, root); if (p) p.textContent = msg; const i = $(`[name="${key}"]`, root); if (i) i.setAttribute('aria-invalid', 'true'); };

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
      const r = await fetch('/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      state = { query: q, result: data };
      renderResults(data); show('results');
    } catch (err) {
      $('#checkErr').textContent = err instanceof TypeError ? 'We could not reach the server. Please check your internet connection and try again.' : err.message;
      show('check', { focus: false, push: false });
    } finally { btn.disabled = false; btn.textContent = label; }
  }

  // ---------- results ----------
  const LEVEL_TXT = { high: 'Similar audience', medium: 'Some overlap', low: 'Light overlap' };
  function renderResults(d) {
    $('#sampleBanner').hidden = !d.sample;
    const w = $('#warnings'); w.replaceChildren(...d.warnings.map((t) => h('div', { class: 'notice notice-warn', role: 'status', text: t })));
    const ico = { great: '\u2713', good: '\u2713', options: '\u2605' }[d.summary.tone];
    $('#summary').replaceChildren(h('div', { class: 'summary-ico', 'aria-hidden': 'true', text: ico }), h('div', {}, h('h2', { text: d.summary.headline }), h('p', { text: d.summary.detail })));
    $('#summary').className = 'summary ' + d.summary.tone;
    $('#ctaDate').textContent = short(d.query.date);

    // suggestions
    $('#sugBlock').hidden = !d.suggestions.length;
    $('#suggestions').replaceChildren(...d.suggestions.map((s) => h('button', { type: 'button', class: 'chip', onclick: () => useDate(s.date) },
      h('b', { text: short(s.date) }), h('span', { text: s.level === 'open' ? 'Wide open' : 'Light overlap' }), ' \u00b7 ', h('span', { text: s.daysFromChosen === 0 ? 'same day' : `${Math.abs(s.daysFromChosen)} day${Math.abs(s.daysFromChosen) === 1 ? '' : 's'} ${s.daysFromChosen < 0 ? 'earlier' : 'later'}` }))));

    // strip
    const strip = $('#strip'); const byId = new Map(d.matches.map((m) => [m.id, m]));
    strip.replaceChildren(...d.days.map((day) => {
      const p = parts(day.date);
      const label = `${short(day.date)}: ${{ open: 'wide open', light: 'light', shared: 'shared', busy: 'busy' }[day.level]}${day.count ? `, ${day.count} nearby event${day.count === 1 ? '' : 's'}` : ''}${day.date === d.query.date ? ', your date' : ''}`;
      return h('button', { type: 'button', class: `day d-${day.level}${day.date === d.query.date ? ' is-chosen' : ''}${day.past ? ' is-past' : ''}`, 'aria-label': label, 'data-date': day.date, disabled: day.past, onclick: (e) => selectDay(day, byId, e.currentTarget) },
        h('small', { text: DOW[day.dow] }), h('strong', { text: String(p.d) }), h('span', { class: 'mo', text: p.d === 1 || day.date === d.days[0].date ? MON[p.m - 1] : '' }), h('span', { class: 'bar' }), h('span', { class: 'n', text: day.count ? String(day.count) : '' }));
    }));
    const chosen = $('.is-chosen', strip); if (chosen) setTimeout(() => chosen.scrollIntoView({ inline: 'center', block: 'nearest' }), 60);
    $('#dayPanel').hidden = true;
    $('#tlSub').textContent = `Showing ${range(d.query.from, d.query.to)}. Each day shows how much similar activity is nearby. Tap a day for details.`;

    // cards
    const list = $('#matches');
    $('#mSub').textContent = d.matches.length ? `${d.matches.length} event${d.matches.length === 1 ? '' : 's'} within ${d.query.radiusMiles} miles of Seguin, ${range(d.query.from, d.query.to)}.` : '';
    if (!d.matches.length) list.replaceChildren(h('div', { class: 'empty' }, h('strong', { text: 'We did not find anything similar nearby. ' }), 'That is a good sign for your event. ', d.mode === 'live' ? 'Our search is not perfect, so a quick call to the local chamber of commerce never hurts.' : ''));
    else list.replaceChildren(...d.matches.map(card));
    $('#otherCount').textContent = d.otherCount ? `${d.otherCount} other event${d.otherCount === 1 ? '' : 's'} in the area looked unrelated to yours, so we left them out.` : '';
    const i = d.info; $('#infoLine').textContent = [i.distanceNote, d.mode === 'demo' ? 'Showing sample data.' : (i.lastSweep ? `City calendars last refreshed ${new Date(i.lastSweep).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' })}.` : 'City calendars have not been refreshed yet.')].join(' ');
  }
  function card(m) {
    const src = m.url ? h('a', { class: 'src', href: m.url, target: '_blank', rel: 'noopener noreferrer' }, `View on ${m.sourceLabel || 'source'}`, h('span', { class: 'sr', text: ' (opens in a new tab)' }), ' \u2197') : h('span', { class: 'src meta', text: m.sourceLabel || '' });
    const tag = m.origin === 'sample' ? 'Sample data' : m.origin === 'registered' ? 'Registered here' : m.origin === 'web' ? 'Found on the web' : 'City / tourism calendar';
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

  // ---------- register ----------
  const reg = $('#regForm'); const opened = () => Date.now();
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
  function prefillRegister() {
    const q = state.query; openedAt = opened();
    $('#rTitle').value = q.name; $('#rDesc').value = q.description; $('#rDate').value = q.date; $('#rDate').min = todayISO(); $('#rEnd').min = q.date;
    $('#rEnd').value = ''; clearErrs(reg); $('#regErr').textContent = '';
  }
  reg.addEventListener('submit', async (e) => {
    e.preventDefault(); clearErrs(reg); $('#regErr').textContent = '';
    const fd = new FormData(reg); const body = { formOpenedAt: openedAt || opened() - 1 };
    for (const [k, v] of fd.entries()) { if (k.startsWith('needs.')) { body.needs = body.needs || {}; body.needs[k.slice(6)] = true; } else body[k] = v; }
    body.agree = !!fd.get('agree'); body.listPublicly = !!fd.get('listPublicly');
    if ($('[name=requestType]:checked', reg).value === 'notify' && !body.venueOther) body.venueId = 'none';
    if (body.requestType === 'notify' && !String(body.venueOther || '').trim()) body.venueOther = '';
    const btn = $('#regBtn'); btn.disabled = true; btn.textContent = 'Sending\u2026';
    try {
      const r = await fetch('/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (data.errors) { Object.entries(data.errors).forEach(([k, m]) => setErr(reg, k, m)); $('#regErr').textContent = data.error || 'Please fix the highlighted fields.'; const f = $('[aria-invalid="true"]', reg) || $('[data-err]:not(:empty)', reg); if (f) f.focus?.(); }
        else $('#regErr').textContent = data.error || 'Something went wrong. Please try again.';
        return;
      }
      $('#refNo').textContent = data.ref; show('done');
    } catch { $('#regErr').textContent = navigator.onLine === false ? 'You appear to be offline. Please reconnect and send again.' : 'We could not reach the server. Please try again.'; }
    finally { btn.disabled = false; btn.textContent = 'Send to the City'; }
  });
  $('#again').addEventListener('click', () => { state = { query: null, result: null }; });

  // ---------- PWA: service worker + install button ----------
  let deferred;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (!standalone()) $('#installBtn').hidden = false; });
  $('#installBtn').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('#installBtn').hidden = true; });
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone()) $('#iosHint').hidden = false;
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {});

  show((location.hash || '#check').slice(1) === 'check' ? 'check' : 'check', { focus: false, push: false });
})();
