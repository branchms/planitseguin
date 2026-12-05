/* Staff review page. Simple on purpose: list, detail, status, notes, CSV. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const h = (tag, attrs = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); } for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k)); return el; };
  const api = async (path, opts = {}) => { const r = await fetch('/api/admin/' + path, { ...opts, headers: { 'content-type': 'application/json', 'x-requested-with': 'fetch', ...(opts.headers || {}) } }); const d = await r.json().catch(() => ({})); if (r.status === 401 || r.status === 503) { showLogin(d.disabled); throw new Error('auth'); } return d; };
  let rows = [], filter = 'new', current = null;
  const fmtDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

  function showLogin(disabled) { $('#login').hidden = false; $('#app').hidden = true; $('#logout').hidden = true; $('#disabled').hidden = !disabled; $('#loginForm').hidden = !!disabled; }
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('#loginErr').textContent = '';
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('#pw').value }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { $('#loginErr').textContent = d.error || 'Could not sign in.'; return; }
    $('#pw').value = ''; start();
  });
  $('#logout').addEventListener('click', async () => { await fetch('/api/admin/logout', { method: 'POST', headers: { 'x-requested-with': 'fetch' } }); showLogin(false); });

  async function start() {
    try {
      const me = await api('me'); $('#login').hidden = true; $('#app').hidden = false; $('#logout').hidden = false;
      $('#adapterNote').textContent = `Storage: ${me.backend}. Outside calendar sync: ${me.adapter === 'none' ? 'not connected (copy approved events into the City calendar, or use the CSV / .ics feed)' : me.adapter}.`;
      await load();
    } catch {}
  }
  async function load() {
    const d = await api('list'); rows = d.registrations;
    const tabs = [['new', 'New'], ['approved', 'Approved'], ['declined', 'Declined'], ['all', 'All']];
    $('#tabs').replaceChildren(...tabs.map(([k, label]) => h('button', { type: 'button', class: 'tab', 'aria-pressed': String(filter === k), onclick: () => { filter = k; render(); } }, `${label} (${k === 'all' ? rows.length : d.counts[k] || 0})`)));
    render();
  }
  function render() {
    [...$('#tabs').children].forEach((b, i) => b.setAttribute('aria-pressed', String(['new', 'approved', 'declined', 'all'][i] === filter)));
    const shown = rows.filter((r) => filter === 'all' || r.status === filter);
    $('#list').replaceChildren(...(shown.length ? shown.map((r) => h('button', { type: 'button', class: 'reg-row', 'aria-current': String(current === r.id), onclick: () => { current = r.id; render(); } },
      h('b', { text: r.title }), h('span', { class: `st st-${r.status}`, text: r.status }),
      h('span', { class: 'meta', text: `${fmtDate(r.date)} \u00b7 ${r.requestType === 'venue' ? 'Venue request' : 'Notice only'} \u00b7 ${r.organizerName} \u00b7 ${r.ref}` }))) : [h('p', { class: 'sub', text: 'Nothing here yet.' })]));
    const r = rows.find((x) => x.id === current);
    if (!r) { $('#detail').replaceChildren(h('p', { class: 'sub', text: 'Choose a registration to review it.' })); return; }
    const dl = h('dl', {}, ...[
      ['Reference', r.ref], ['Submitted', new Date(r.createdAt).toLocaleString('en-US', { timeZone: 'America/Chicago' }) + ' CT'], ['Request', r.requestType === 'venue' ? 'City venue request' : 'Just letting the City know'],
      ['Dates', r.endDate && r.endDate !== r.date ? `${fmtDate(r.date)} to ${fmtDate(r.endDate)}` : fmtDate(r.date)], ['Time', [r.startTime, r.endTime].filter(Boolean).join(' - ') || 'Not given'],
      ['Expected attendance', String(r.attendance)], ['Venue', r.venueName || r.venueOther || 'Not given'], ['Town', r.city], ['Details', r.description],
      ['Needs', Object.entries(r.needs || {}).filter(([, v]) => v).map(([k]) => ({ sound: 'Amplified sound', streetClosure: 'Street/parking closure', alcohol: 'Alcohol', vendors: 'Vendors/food sales' }[k])).join(', ') || 'None marked'],
      ['Organizer', r.organizerName + (r.orgName ? ` (${r.orgName})` : '')], ['Email', r.email], ['Phone', r.phone || 'Not given'], ['Shown in date checks', r.listPublicly === false ? 'No (organizer opted out)' : 'Yes'],
    ].flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
    const note = h('textarea', { id: 'noteIn', rows: '3', maxlength: '1000', 'aria-label': 'Add a staff note' });
    const msg = h('p', { class: 'fine', role: 'status' });
    const act = async (status) => { const d = await api('update', { method: 'POST', body: JSON.stringify({ id: r.id, status, note: note.value }) }); if (d.ok) { await load(); const m = $('#detail .fine[role=status]'); if (m) m.textContent = 'Saved. ' + (d.adapterMessage || ''); } else msg.textContent = d.error || 'Could not save.'; };
    $('#detail').replaceChildren(h('div', { class: 'adm-bar' }, h('h2', { text: r.title }), h('span', { class: `st st-${r.status}`, text: r.status })), dl,
      h('h3', { text: 'Staff notes' }), ...(r.notes?.length ? r.notes.map((n) => h('div', { class: 'note-item' }, h('small', { text: new Date(n.at).toLocaleString('en-US', { timeZone: 'America/Chicago' }) + ' CT' }), h('div', { text: n.text }))) : [h('p', { class: 'fine', text: 'No notes yet.' })]),
      h('div', { class: 'field' }, h('label', { for: 'noteIn', text: 'Add a note (optional)' }), note),
      h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: () => act('approved') }, 'Approve'), h('button', { type: 'button', class: 'btn btn-danger', onclick: () => act('declined') }, 'Decline'), h('button', { type: 'button', class: 'btn btn-outline', onclick: () => act('new') }, 'Mark as new'), h('button', { type: 'button', class: 'btn btn-outline', onclick: () => act(undefined) }, 'Save note only')), msg);
  }
  start();
})();
