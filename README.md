# Plan It Seguin (prototype)

**Purpose:** a public, mobile-friendly web app and installable PWA that helps an event planner pick the best date for an event in Seguin, TX (what else is happening within about 60 miles), then register the event with the City of Seguin (venue request or just a heads-up). City staff review registrations in a simple admin page. Built for Mark Shellard to hand to the City. **Prototype. Not an official City of Seguin site.**

**Status:** built and tested locally. **Not deployed. No accounts created.** Planned Netlify site name: `plan-it-seguin` (fallback `planitseguin`).

Read **`HOW-IT-WORKS.md`** (plain English, for non-technical readers) and **`COSTS.md`** (AI/search/Netlify cost estimate with sources).

## Stack

- Front end: plain HTML/CSS/JS (no framework), self-hosted fonts (Source Sans 3 + Roboto Slab, the City site's own families), City of Seguin green palette (`#00594c`, `#0d5257`, `#f2a900`, `#6bbbae`, `#00372f` pulled from seguintexas.gov's CSS). No monospace fonts.
- PWA: `manifest.webmanifest` (name/short name from config, standalone, theme `#00594c`, 192/512 + maskable icons, apple-touch-icon), service worker caching the app shell for offline loading (never `/api/*` or `/admin`), in-page "Install app" button where supported (and an iPhone hint).
- Back end: Netlify Functions (Node, ES modules) in `netlify/functions/`: `check` (lookup), `register`, `admin`, `feed`, `sweep` (scheduled).
- Storage: **Netlify Blobs** in production, JSON files in `.data/` locally. Same interface (`netlify/lib/store.mjs`).
- AI: provider switchable by env vars (OpenAI Responses API + web search by default; Anthropic or Brave+OpenAI optional). **Demo mode** with labelled sample data when no key is set.
- The app name is in `config/app.mjs` only.

## Run it locally

```bash
cd /workspace/projects/seguin-event-checker
npm install
cp .env.example .env        # optional; set ADMIN_PASSWORD (8+ chars) to try the staff page
npm run sweep               # seeds .data/ with real upcoming events from the city calendars (~9 seconds)
npm run dev                 # builds public/ and serves http://localhost:4173 (override with PORT=...; avoid 8797 and 54385)
npm test                    # 15 checks: demo mode, validation, rate limits, stubbed-AI lookup, registration, admin, CSV, feeds
node scripts/review.mjs     # screenshots + accessibility (axe) + PWA install/offline checks into review-shots/ (dev server must be running)
```

With no AI key it runs in **demo mode** ("Sample data" banner). To try a real lookup add `OPENAI_API_KEY` to `.env` and restart (not yet tested live: no key was available).

## Layout

```
config/app.mjs        app name, tagline, theme color, defaults  (rename the app here)
config/venues.mjs     PLACEHOLDER City venue list for the form
config/sources.mjs    calendars the sweep reads (add a row to add a source)
web/                  front-end templates -> built into public/ by scripts/build.mjs
netlify/functions/    check, register, admin, feed, sweep (scheduled)
netlify/lib/          store, geo (city table + distance), sweepers, llm, match, demo, auth, registrations, adapters/
scripts/              build, dev-server, sweep-local, test, review
```

## Environment variables (Netlify: Site configuration > Environment variables)

See `.env.example`. Key ones: `OPENAI_API_KEY` (or `ANTHROPIC_API_KEY`), `ADMIN_PASSWORD`, optional `AI_PROVIDER`, `AI_MODEL`, `SEARCH_PROVIDER`, `BRAVE_API_KEY`, `MAX_WEB_SEARCHES`, `DAILY_LOOKUP_CAP`, `SWEEP_FREQUENCY` (daily|weekly), `CALENDAR_ADAPTER`.

## To go live (not done; waiting on Mark's go-ahead)

1. Create the Netlify site (`plan-it-seguin`, or `planitseguin` if taken), connect it to a git repo of this folder (functions + scheduled function need a git or CLI deploy, not drag-and-drop). Build command and publish dir are in `netlify.toml`.
2. Set env vars: an AI key (`OPENAI_API_KEY`), `ADMIN_PASSWORD`, and a **monthly spend limit at the AI provider**. Consider `DAILY_LOOKUP_CAP=100` for the beta.
3. Deploy, then trigger the first sweep (Functions tab, or wait for 2 AM Central), or seed Blobs from this machine: `STORE_BACKEND=blobs NETLIFY_SITE_ID=... NETLIFY_AUTH_TOKEN=... npm run sweep`.
4. Run one real lookup ("Snow Day in Texas, sledding hill, Jan 2027") and check token and search counts against `COSTS.md`.
5. Confirm the real venue list with City staff; replace the shared admin password with individual staff logins before a public launch.
6. The site is marked `noindex` (header, meta tag, robots.txt); remove that when the City is ready to launch.

## Review results (one pass + one fix round)

Automated review run on the final build: axe WCAG 2.0/2.1 A and AA scan **0 violations** on all views (home, results, register, done, staff login, staff list), including color contrast; no horizontal scroll at 390 px wide; Chrome's own **installability check returns no errors**; service worker controls the page; the app loads **offline** from cache; API responses are never cached; offline lookups show a friendly message. Screenshots are in `review-shots/`.

## Caveats

- AI lookup was tested with a stubbed provider only (no key on the box). Real answer quality and cost need one live trial.
- Venue list and registration fields are placeholders for staff to confirm.
- Shared-password staff gate is for the beta only.
- Sweep coverage gaps: Floresville, Sights-N-Sounds, Visit New Braunfels, Visit San Marcos (see `config/sources.mjs`). Visit Seguin has only a handful of listed events.
- Chosen defaults assume Netlify's current 60-second function limit (AI step times out at 24 seconds and falls back to the saved calendars).
