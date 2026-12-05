// Produces a standard .ics feed of approved events (also served at /api/approved.ics) that most calendar tools can subscribe to or import.
export function toIcs(regs, appName = 'Plan It Seguin') {
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const d = (iso) => iso.replace(/-/g, '');
  const next = (iso) => { const t = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + 86400000); return t.toISOString().slice(0, 10).replace(/-/g, ''); };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${appName}//Approved events//EN`, `X-WR-CALNAME:${esc(appName)} approved events`];
  for (const r of regs) {
    lines.push('BEGIN:VEVENT', `UID:${r.id}@plan-it-seguin`, `DTSTAMP:${new Date(r.createdAt).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${d(r.date)}`, `DTEND;VALUE=DATE:${next(r.endDate || r.date)}`, `SUMMARY:${esc(r.title)}`,
      `DESCRIPTION:${esc(r.description)}${r.startTime ? esc(`\nTime: ${r.startTime}${r.endTime ? '-' + r.endTime : ''}`) : ''}`, `LOCATION:${esc(r.venueName || r.venueOther || '')}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
export default { name: 'ics', async pull() { return []; }, async publish() { return { ok: true, message: 'Approved events appear in /api/approved.ics' }; } };
