# How Plan It Seguin works (plain English)

*Plan It Seguin helps someone planning an event in Seguin pick a date when their event gets the spotlight, and then register it with the City. It is a prototype and not an official City of Seguin site.*

## The short version

1. A planner types in their event (name, what people will do, the date they want, how flexible they are).
2. The app looks at what else is happening around Seguin: events we saved overnight from official calendars, events other planners registered here, **and** a quick live web search for things the calendars miss.
3. It shows what it found, which nearby dates are open, and a "register this event" button.
4. Registrations go to City staff for review, and approved ones show up for the next planner.

## 1. Where the event information comes from

There are three sources, merged on every lookup:

| Source | What it covers | How fresh |
|---|---|---|
| **Overnight "sweep" of official calendars** (saved in a small database) | City of Seguin calendar, Seguin Public Library, Visit Seguin, and the city calendars of New Braunfels, San Marcos, Universal City, Lockhart, Schertz and Cibolo | Refreshed every night (can be switched to weekly) |
| **Events registered in Plan It Seguin** | Events other planners registered with the City here (new and approved ones; declined ones are left out). Planners can opt out of being shown. | Instantly |
| **Live web search at lookup time** | Things the calendars miss: churches, chambers of commerce, schools, private venues, San Antonio and Austin area listings | Right now |

How the sweep reads each calendar (it uses real feeds where the website offers one, and only light page reading where there is no feed):

- **CivicPlus city websites** (Seguin, New Braunfels, San Marcos, Universal City, Lockhart): the built-in calendar feed (RSS), plus the monthly calendar pages for the next five months, which carry standard event markup.
- **Seguin Public Library**: its calendar's JSON feed.
- **Schertz and Cibolo**: their calendar system's data feed.
- **Visit Seguin**: no feed exists, so it reads the event pages it lists.
- Things that look like government meetings (council, boards, commissions) are left out because they are not public events a planner competes with.
- **Not covered yet:** Floresville (blocks automated visits), Sights-N-Sounds (bot check), Visit New Braunfels and Visit San Marcos (no usable feed). The live web search is the safety net for these. Asking those organizations for a feed would improve the data.

Each event is saved once, in one shape: name, description, host city, venue, dates, source link, and map position. Duplicates (the same event listed on two sites) are merged.

## 2. Which AI and search services each lookup calls

- **One call to one AI service** that has its own web search built in. Default: **OpenAI** (`gpt-5-mini` with its web search tool, up to 3 searches). It can be switched to **Anthropic Claude Haiku** or to **Brave Search + OpenAI** by changing settings on the server, with no code changes.
- That single call does two jobs: (a) rates how similar each saved event is to the planner's event, and (b) searches the web for extra events not already on the list.
- The sweep itself calls **no AI**. It only reads public calendars.
- The AI key lives on the server only. It never reaches the visitor's browser.
- With no key set, the app runs in **demo mode** with clearly labelled "Sample data" so it can be shown without any account.

## 3. How "similar" is decided

The AI compares the planner's event with each nearby event and answers *"would people go to both?"* in three levels:

- **Similar audience**: same kind of event or theme, likely the same crowd (for example two family festivals).
- **Some overlap**: related theme or some of the same people.
- **Light overlap**: little in common; mentioned for awareness.

Unrelated events are left out (and counted as "other events looked unrelated"). The AI also writes one friendly sentence for each event explaining the comparison. If the AI is unavailable, the app falls back to a free keyword match against the same list, and tells the user the live search is down.

## 4. How the radius and the date window are applied

These are done by the app's own code, not left to the AI.

- **Distance**: the miles shown are measured in a straight line from Seguin to the center of the event's host city, using a built-in table of about 90 Texas city locations and the standard great-circle formula. The AI never gives distances. If the AI finds an event in a town that is not in the table, it is left out because its distance cannot be checked. The default radius is 60 miles; planners can choose 30 to 80 (the server allows up to 100).
- **Date window**: the planner's date plus or minus a flexible window (default two weeks; 1, 2, 3 weeks, a month, or "this date only"). An event counts if **any of its days** falls inside the window (multi-day events count). Web results are re-checked against the same window and radius, and any result **without a real source link is dropped**.

## 5. Finding open dates

For every day in the window the app adds up how much *similar* activity is nearby (similar-audience events count most, light ones barely at all, and events within 25 miles count a bit more than far ones). Days with nothing similar are **wide open**; the best few future days, with a small preference for Fridays through Sundays and for dates close to the planner's choice, are shown as tappable suggestions. Tapping one re-runs the check for that date. The tone is meant to encourage: it celebrates a wide-open date, and when a date is shared it offers better ones instead of warning.

## 6. What a lookup costs

About **4 cents** with the default setup (about 3 cents of that is the web search itself), roughly **$4 a month at 100 lookups, $20 at 500, $81 at 2,000, $404 at 10,000**. The nightly sweep costs essentially nothing (no AI). A daily cap (default 300 live lookups, about $12 a day at most) protects the budget. Full numbers, assumptions and sources are in `COSTS.md`.

## 7. Registering an event

After checking a date, the planner presses **Register this event**. The form is pre-filled and asks for:

- what they want: **request a City venue** (pick from a list, or "Other / not on this list") or **just let the City know**
- event name, details, dates and times, expected attendance
- needs (amplified sound, street or parking closure, alcohol, vendors)
- organizer name, organization, email, phone
- a checkbox to show the event in date checks, and a checkbox acknowledging that nothing is reserved until staff confirm

Submissions are saved in the same database. **No email is sent by the app.** (Staff see submissions in the review page. Email notifications could be added later if the City wants them.) Spam protection: a hidden "honeypot" field bots fill in, a minimum fill-in time, a limit of 4 submissions per person per hour, and a daily cap.

The venue list is a **placeholder** until Parks & Recreation or Events staff confirm the real bookable venues.

## 8. Staff review page (`/admin/`)

City staff sign in, see a list of registrations (New, Approved, Declined, All), open one to see every detail, **approve or decline**, add **notes**, and **download everything as a CSV** for a spreadsheet. For the beta, access is one shared password stored as a server setting (`ADMIN_PASSWORD`, at least 8 characters). A signed, HttpOnly cookie lasts 8 hours, wrong guesses are limited, and the page is hidden from search engines. If no password is set, the page is switched off. **Before a real launch, switch to individual staff logins** (for example Netlify Identity or the City's own sign-in) so each action is attributable.

## 9. Data model (what is saved)

Stored in **Netlify Blobs** (simple built-in storage; no database server to run).

- **Calendar event** (`events/swept`): `id, source, sourceLabel, title, description, city, venue, lat, lng, start, end, startTime, url, fetchedAt`
- **Registration** (`reg/<id>`): `id, ref (PIS-XXXXXX), createdAt, updatedAt, status (new | approved | declined), notes[], requestType (venue | notify), venueId/venueName/venueOther, title, description, date, endDate, startTime, endTime, attendance, city, organizerName, orgName, email, phone, needs{sound, streetClosure, alcohol, vendors}, listPublicly, externalId (set if an outside calendar sync is turned on)`. The visitor's connection is stored only as a one-way scrambled code (for spam limits), never shown to staff.
- **Counters** (`rl/...`) for rate limits.

Why Blobs and not a full database: the data is small, there is nothing to set up or pay for separately, and every read loads a short list. If the City later needs reports or searching across thousands of registrations, **Netlify Database** (Postgres) is the upgrade path; only `netlify/lib/store.mjs` and `registrations.mjs` would change.

## 10. Connecting to the City's real calendar later (the adapter seam)

The City's site runs on CivicPlus. Nothing in this prototype writes into it, by design. The app is built so that can be added without redoing anything:

- **Today (works now):** approved events are available as a standard calendar feed (`/api/approved.ics`) and a simple data feed (`/api/approved.json`), and staff can export a CSV. Staff can copy approved events into the City calendar by hand, or subscribe a calendar tool to the feed.
- **Reading from the City calendar (already partly in place):** the nightly sweep already reads the City's public CivicPlus calendar feed, so city-created events show up in date checks.
- **Writing to the City calendar (future):** `netlify/lib/adapters/` holds one small interface, `{ pull(), publish(registration) }`. `civicplus.mjs` is an empty stub with notes. When the City and CivicPlus agree on an approved route (credentials stored as server settings), that one file is filled in; `publish` runs when staff press **Approve**, and the returned id is saved on the registration. Select it with `CALENDAR_ADAPTER=civicplus`. This needs the City's IT team and CivicPlus; we have not confirmed which integration methods the City's CivicPlus plan allows.

## 11. App name

The name lives in one file, `config/app.mjs` (**Plan It Seguin**). Change it there, run `npm run build`, and the page titles, wordmark, installable-app name and short name all update.

## Limits worth knowing

- Results are only as complete as the calendars and the web search; the app says so on screen. Planners should still confirm with organizers.
- Distances are city-center to city-center, not driving miles or street addresses.
- The overnight sweep sees events only as far out as each site lists them (usually the next several months).
