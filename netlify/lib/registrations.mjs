// Registration data model + helpers. One record per submission, stored at "reg/<id>".
//   { id, ref, createdAt, updatedAt, status:'new'|'approved'|'declined', notes:[{at,by,text}], ipHash,
//     requestType:'venue'|'notify', venueId, venueName, venueOther,
//     title, description, date, endDate, startTime, endTime, attendance, city,
//     organizerName, orgName, email, phone, needs:{sound,streetClosure,alcohol,vendors}, listPublicly:bool, externalId? }
import { overlaps } from './util.mjs';
export const STATUSES = ['new', 'approved', 'declined'];
export async function listRegistrations(store) {
  const keys = await store.list('reg/');
  const rows = (await Promise.all(keys.map((k) => store.get(k)))).filter(Boolean);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
/** Registered events (new + approved, opted-in) as area-check events. Declined are excluded. */
export async function registeredAsEvents(store, { from, to }) {
  return (await listRegistrations(store))
    .filter((r) => r.status !== 'declined' && r.listPublicly !== false && overlaps(r.date, r.endDate || r.date, from, to))
    .map((r) => ({ id: r.id, kind: 'registered', source: 'plan-it-seguin', sourceLabel: r.status === 'approved' ? 'Registered with the City' : 'Registered (awaiting City review)', title: r.title, description: r.description, city: r.city || 'Seguin', venue: r.venueName || r.venueOther || '', start: r.date, end: r.endDate || r.date, startTime: r.startTime, url: null, status: r.status, lat: 29.5688, lng: -97.9647 }));
}
