// POST /api/register - register an event with the City (venue request or "just letting you know"). NO email is sent.
import { json, fail, readJson, cleanText, clamp, clientIp, hashIp, todayISO, addDays, validISO, newId } from '../lib/util.mjs';
import { getStore, rateLimit } from '../lib/store.mjs';
import { cityCoords } from '../lib/geo.mjs';

export const config = { path: '/api/register' };
import venueCfg from '../../config/venues.mjs';
const VENUES = venueCfg.venues;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default async (req, context) => {
  if (req.method !== 'POST') return fail(405, 'Use POST');
  let b;
  try { b = await readJson(req, 8192); } catch (e) { return fail(e.status || 400, e.message); }

  // Spam protection 1: honeypot. Real people never see/fill this field; bots do. Pretend it worked.
  if (cleanText(b.company_website, 200)) return json({ ok: true, id: 'reg_ok', ref: 'PIS-0000' });
  // Spam protection 2: a human takes more than 4 seconds to fill the form.
  if (!(Number(b.formOpenedAt) > 0) || Date.now() - Number(b.formOpenedAt) < 4000) return fail(400, 'That was quick! Please take a moment to review the form and send it again.');

  const store = await getStore();
  const ip = hashIp(clientIp(req, context));
  // Spam protection 3: rate limits (per person per hour, and everyone per day).
  const rl = await rateLimit(store, `reg/${ip}/${Math.floor(Date.now() / 3600000)}`, +(process.env.REGISTER_LIMIT_PER_HOUR || 4), 3600);
  if (!rl.allowed) return fail(429, 'Too many submissions from your connection. Please try again later.', { retryAfterSec: rl.retryAfterSec });
  const all = await rateLimit(store, `reg-all/${todayISO()}`, +(process.env.REGISTER_DAILY_CAP || 100), 86400);
  if (!all.allowed) return fail(429, 'The registration form is very busy today. Please try again tomorrow.');

  const errors = {};
  const r = {
    title: cleanText(b.title, 100), description: cleanText(b.description, 1000), date: String(b.date || ''), endDate: String(b.endDate || ''),
    startTime: String(b.startTime || ''), endTime: String(b.endTime || ''), attendance: Number.isInteger(Number(b.attendance)) && Number(b.attendance) >= 1 ? clamp(b.attendance, 1, 200000, 0) : 0,
    organizerName: cleanText(b.organizerName, 80), orgName: cleanText(b.orgName, 100), email: cleanText(b.email, 120), phone: cleanText(b.phone, 30),
    requestType: b.requestType === 'venue' ? 'venue' : 'notify', venueId: cleanText(b.venueId, 40), venueOther: cleanText(b.venueOther, 160),
    city: cleanText(b.city, 40) || 'Seguin',
  };
  if (r.title.length < 3) errors.title = 'Please enter the event name.';
  if (r.description.length < 10) errors.description = 'Please describe the event in a sentence or two.';
  if (!validISO(r.date) || r.date < todayISO() || r.date > addDays(todayISO(), 730)) errors.date = 'Please choose a valid upcoming date.';
  if (r.endDate && (!validISO(r.endDate) || r.endDate < r.date || r.endDate > addDays(r.date, 30))) errors.endDate = 'The end date must be on or after the start date (up to 30 days).';
  if (!r.endDate) r.endDate = r.date;
  if (r.startTime && !TIME_RE.test(r.startTime)) errors.startTime = 'Please use a valid start time.';
  if (r.endTime && !TIME_RE.test(r.endTime)) errors.endTime = 'Please use a valid end time.';
  if (!r.attendance) errors.attendance = 'Please estimate how many people you expect.';
  if (r.organizerName.length < 2) errors.organizerName = 'Please enter the organizer\'s name.';
  if (!EMAIL_RE.test(r.email)) errors.email = 'Please enter an email address the City can reach you at.';
  if (r.phone && !/^[0-9+()\-.\s]{7,30}$/.test(r.phone)) errors.phone = 'That phone number looks off.';
  const venue = VENUES.find((v) => v.id === r.venueId);
  if (r.requestType === 'venue') {
    if (r.venueId === 'other') { if (r.venueOther.length < 3) errors.venueId = 'Please tell us where the event will be.'; }
    else if (!venue) errors.venueId = 'Please choose a venue, or choose "Other".';
  } else if (r.venueOther.length < 3 && r.venueId !== 'none') errors.venueOther = 'Please tell us where the event will be (or choose "Not sure yet").';
  if (!b.agree) errors.agree = 'Please check the box so we know you understand how this works.';
  if (Object.keys(errors).length) return fail(422, 'Please fix the highlighted fields.', { errors });
  if (!cityCoords(r.city)) r.city = 'Seguin';

  const id = newId('reg');
  const rec = {
    id, ref: 'PIS-' + id.slice(-6).toUpperCase(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), status: 'new', notes: [], ipHash: ip,
    ...r, venueName: venue?.name || '', venueOther: venue ? '' : r.venueOther,
    needs: { sound: !!b.needs?.sound, streetClosure: !!b.needs?.streetClosure, alcohol: !!b.needs?.alcohol, vendors: !!b.needs?.vendors },
    listPublicly: b.listPublicly !== false,
  };
  await store.set(`reg/${id}`, rec);
  return json({ ok: true, id, ref: rec.ref, message: 'Thanks! Your event was saved for City staff to review. Nothing is reserved until the City confirms with you.' }, 201);
};
