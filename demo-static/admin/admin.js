/* Staff review for the static demo. Reads and writes localStorage. Demo passcode is shown on the login screen. */
(() => {
  'use strict';
  const STORE_KEY = 'pis-demo-registrations';
  const AUTH_KEY = 'pis-demo-staff';
  const PASS = (window.PIS_CONFIG && window.PIS_CONFIG.demoPasscode) || 'seguin';
  const $ = (s) => document.querySelector(s);
  const h = (tag, attrs = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); } for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k)); return el; };
  const load = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch { return []; } };
  const save = (rows) => localStorage.setItem(STORE_KEY, JSON.stringify(rows));
  let rows = [], filter = 'new', current = null;
  const fmtDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

  function showLogin() { $('#login').hidden = false; $('#app').hidden = true; $('#logout').hidden = true; }
  function showApp() { $('#login').hidden = true; $('#app').hidden = false; $('#logout').hidden = false; rows = load(); render(); }

  $('#loginForm').addEventListener('submit', (e) => {
    e.preventDefault(); $('#loginErr').textContent = '';
    if (($('#pw').value || '').trim().toLowerCase() !== PASS) { $('#loginErr').textContent = 'That passcode is not right. Hint: it is shown above the form.'; return; }
    sessionStorage.setItem(AUTH_KEY, '1'); $('#pw').value = ''; showApp();
  });
  $('#logout').addEventListener('click', () => { sessionStorage.removeItem(AUTH_KEY); showLogin(); });

  function render() {
    rows = load();
    const counts = { new: 0, approved: 0, declined: 0 };
    rows.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
    const tabs = [['new', 'New'], ['approved', 'Approved'], ['declined', 'Declined'], ['all', 'All']];
    $('#tabs').replaceChildren(...tabs.map(([k, label]) => h('button', { type: 'button', class: 'tab', 'aria-pressed': String(filter === k), onclick: () => { filter = k; render(); } }, `${label} (${k === 'all' ? rows.length : counts[k] || 0})`)));
    const shown = rows.filter((r) => filter === 'all' || r.status === filter);
    $('#list').replaceChildren(...(shown.length ? shown.map((r) => h('button', { type: 'button', class: 'reg-row', 'aria-current': String(current === r.id), onclick: () => { current = r.id; render(); if (matchMedia('(max-width: 700px)').matches) setTimeout(() => $('#detail').scrollIntoView({ block: 'start', behavior: 'smooth' }), 40); } },
      h('b', { text: r.title }), h('span', { class: `st st-${r.status}`, text: r.status }),
      h('span', { class: 'meta', text: `${fmtDate(r.date)} \u00b7 ${r.requestType === 'venue' ? 'Venue request' : 'Notice only'} \u00b7 ${r.organizerName} \u00b7 ${r.ref}` }))) : [h('p', { class: 'sub', text: 'Nothing here yet. Register an event in the demo first, then come back.' })]));
    const r = rows.find((x) => x.id === current);
    if (!r) { $('#detail').replaceChildren(h('p', { class: 'sub', text: 'Choose a registration to review it.' })); return; }
    const dl = h('dl', {}, ...[
      ['Reference', r.ref], ['Submitted', new Date(r.createdAt).toLocaleString('en-US', { timeZone: 'America/Chicago' }) + ' CT'],
      ['Request', r.requestType === 'venue' ? 'City venue request' : 'Just letting the City know'],
      ['Dates', r.endDate && r.endDate !== r.date ? `${fmtDate(r.date)} to ${fmtDate(r.endDate)}` : fmtDate(r.date)],
      ['Time', [r.startTime, r.endTime].filter(Boolean).join(' - ') || 'Not given'],
      ['Expected attendance', String(r.attendance)], ['Venue', r.venueName || r.venueOther || 'Not given'], ['Town', r.city], ['Details', r.description],
      ['Needs', Object.entries(r.needs || {}).filter(([, v]) => v).map(([k]) => ({ sound: 'Amplified sound', streetClosure: 'Street/parking closure', alcohol: 'Alcohol', vendors: 'Vendors/food sales' }[k])).join(', ') || 'None marked'],
      ['Organizer', r.organizerName + (r.orgName ? ` (${r.orgName})` : '')], ['Email', r.email], ['Phone', r.phone || 'Not given'],
      ['Shown in date checks', r.listPublicly === false ? 'No (organizer opted out)' : 'Yes'],
    ].flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
    const note = h('textarea', { id: 'noteIn', rows: '3', maxlength: '1000', 'aria-label': 'Add a staff note' });
    const msg = h('p', { class: 'fine', role: 'status' });
    const act = (status) => {
      const rec = rows.find((x) => x.id === r.id); if (!rec) return;
      if (status) rec.status = status;
      const text = note.value.trim();
      if (text) rec.notes = rec.notes || [], rec.notes.push({ at: new Date().toISOString(), by: 'staff', text });
      rec.updatedAt = new Date().toISOString();
      save(rows); render();
      const m = document.querySelector('#detail .fine[role=status]'); if (m) m.textContent = 'Saved on this device.';
    };
    $('#detail').replaceChildren(h('div', { class: 'adm-bar' }, h('h2', { text: r.title }), h('span', { class: `st st-${r.status}`, text: r.status })), dl,
      h('h3', { text: 'Staff notes' }), ...(r.notes?.length ? r.notes.map((n) => h('div', { class: 'note-item' }, h('small', { text: new Date(n.at).toLocaleString('en-US', { timeZone: 'America/Chicago' }) + ' CT' }), h('div', { text: n.text }))) : [h('p', { class: 'fine', text: 'No notes yet.' })]),
      h('div', { class: 'field' }, h('label', { for: 'noteIn', text: 'Add a note (optional)' }), note),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: () => act('approved') }, 'Approve'), h('button', { type: 'button', class: 'btn btn-danger', onclick: () => act('declined') }, 'Decline'), h('button', { type: 'button', class: 'btn btn-outline', onclick: () => act('new') }, 'Mark as new'), h('button', { type: 'button', class: 'btn btn-outline', onclick: () => act(undefined) }, 'Save note only')), msg);
  }

  $('#csvBtn').addEventListener('click', () => {
    const rowsNow = load();
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const head = ['Reference', 'Submitted', 'Status', 'Request', 'Event', 'Description', 'Start date', 'End date', 'Start time', 'End time', 'Expected attendance', 'Venue', 'City', 'Organizer', 'Organization', 'Email', 'Phone', 'Amplified sound', 'Street closure', 'Alcohol', 'Vendors', 'Shown in area check', 'Staff notes'];
    const lines = [head.map(cell).join(',')];
    for (const r of rowsNow) lines.push([r.ref, r.createdAt, r.status, r.requestType === 'venue' ? 'Venue request' : 'Notice only', r.title, r.description, r.date, r.endDate, r.startTime, r.endTime, r.attendance, r.venueName || r.venueOther, r.city, r.organizerName, r.orgName, r.email, r.phone, r.needs?.sound ? 'yes' : '', r.needs?.streetClosure ? 'yes' : '', r.needs?.alcohol ? 'yes' : '', r.needs?.vendors ? 'yes' : '', r.listPublicly === false ? 'no' : 'yes', (r.notes || []).map((n) => `${(n.at || '').slice(0, 10)}: ${n.text}`).join(' | ')].map(cell).join(','));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'plan-it-seguin-demo-registrations.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  const chip = $('#demoChip'), info = $('#demoInfo');
  const setInfo = (o) => { info.hidden = !o; chip.setAttribute('aria-expanded', String(o)); };
  chip.addEventListener('click', () => setInfo(info.hidden)); $('#demoInfoClose').addEventListener('click', () => setInfo(false));
  document.addEventListener('click', (e) => { if (!info.hidden && !e.target.closest('.top')) setInfo(false); });

  if (sessionStorage.getItem(AUTH_KEY) === '1') showApp(); else showLogin();
})();
