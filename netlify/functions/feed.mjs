// GET /api/approved.ics and /api/approved.json - public feed of APPROVED, opted-in events (adapter seam: lets a city calendar subscribe/import).
import { getStore } from '../lib/store.mjs';
import { listRegistrations } from '../lib/registrations.mjs';
import { toIcs } from '../lib/adapters/ics.mjs';
import app from '../../config/app.mjs';
export const config = { path: ['/api/approved.ics', '/api/approved.json'] };
export default async (req) => {
  const rows = (await listRegistrations(await getStore())).filter((r) => r.status === 'approved' && r.listPublicly !== false);
  const pub = rows.map((r) => ({ id: r.id, title: r.title, description: r.description, date: r.date, endDate: r.endDate, startTime: r.startTime, endTime: r.endTime, venue: r.venueName || r.venueOther, city: r.city, createdAt: r.createdAt }));
  if (new URL(req.url).pathname.endsWith('.json')) return new Response(JSON.stringify({ events: pub }, null, 1), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } });
  return new Response(toIcs(rows, app.name), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'public, max-age=300' } });
};
