# Plan It Seguin: cost estimate

Prices checked **December 4, 2026** from the providers' own pages (links at the bottom). Prices change, so re-check before launch.
All dollar figures are estimates built on the assumptions listed below; **no real API key was available, so the AI step was tested with a stubbed response, not a live call.** Measure the first real lookups (the app returns token and search counts in `info.ai`) and update this file.

## What costs money, and what does not

| Piece | When it runs | AI cost |
|---|---|---|
| **Nightly sweep** of city and tourism calendars | Once a night (or weekly) | **$0.** It reads feeds and pages, no AI. Only a few seconds of Netlify compute. |
| **Lookup** (planner checks a date) | Every time someone presses "Find my best date" | One AI call that also does the live web search. This is the main cost. |
| Registration form, staff review page, calendar feed | Occasionally | $0 AI. Tiny compute and storage. |
| Demo mode (no key) | Always available | $0. |

Distance, date window, radius and day-by-day open dates are all computed in our own code for free. The AI only rates "how similar" and finds extra events.

## Per lookup (AI + search), four ways to do it

Assumptions per lookup: up to 40 calendar events sent to the AI (about 3,500 input tokens including instructions), **3 web searches**, search results the model reads about 6,000 tokens per search (18,000), answer about 2,000 to 2,500 tokens (including the model's thinking).

| Option | How it works | Est. cost per lookup |
|---|---|---|
| **A. OpenAI `gpt-5-mini` + built-in web search (default)** | One call. Search fee $10 per 1,000 searches + tokens ($0.25 per million in, $2.00 per million out) | **about $0.04** (searches $0.030 + tokens $0.010) |
| B. Anthropic Claude Haiku 4.5 + built-in web search | One call. Search $10 per 1,000 + tokens ($1 per million in, $5 per million out) | about $0.06 |
| C. Brave Search API + OpenAI `gpt-5-mini` | We run 3 Brave searches ($5 per 1,000 requests), then a small AI call to rank. Brave includes $5 of free credit each month. | about $0.02 |
| D. OpenAI `gpt-6-luna` + built-in web search | Cheapest model on the price list ($0.10 in / $0.50 out per million). Search fee still dominates. Quality not tested. | about $0.03 |

Why A is the default: one request does searching and ranking, it is simple and robust, and the model is cheap. The web search fee is about three quarters of the cost, so **the biggest lever is the number of searches** (`MAX_WEB_SEARCHES`, default 3; each one less saves about a penny). Option C is cheapest at volume. Switch with environment variables only (`AI_PROVIDER`, `AI_MODEL`, `SEARCH_PROVIDER`); no code changes.

## Per month at four usage levels (AI + search only)

| Lookups per month | A. OpenAI mini (default) | B. Claude Haiku | C. Brave + mini | D. gpt-6-luna |
|---|---|---|---|---|
| 100 | $4.04 | $6.15 | $2.08 (about $0.58 after Brave's free $5 credit) | $3.34 |
| 500 | $20 | $31 | $10 (about $5.38 after Brave's free credit) | $17 |
| 2,000 | $81 | $123 | $42 (about $37 after credit) | $67 |
| 10,000 | $404 | $615 | $208 (about $203 after credit) | $334 |

## Sweep cost

- **Per run:** about 9 calendars, finished in **8.6 seconds** on the dev box (9 city and tourism sources, 307 upcoming events). AI cost $0. Netlify compute is about 10 seconds x 1 GB, about **0.03 credits**.
- **Per month:** nightly = 30 runs, about **1 credit** (well under a dollar). Weekly is about 0.1 credit.
- Scheduled functions are limited to 30 seconds. The current sweep fits, but if more calendars are added, split sources across two scheduled functions.

## Netlify costs (hosting, functions, storage)

Netlify now bills in **credits** (checked on netlify.com/pricing): Free plan has a hard 300-credit monthly limit with no overage charges; Personal is $9 for 1,000 credits; Pro starts at $20 for 3,000. Rates used: production deploy 15 credits, compute 10 credits per GB-hour, bandwidth 20 credits per GB, web requests 2 credits per 10,000. Functions default to 1,024 MB; synchronous limit 60 seconds, scheduled 30 seconds ([docs](https://docs.netlify.com/build/functions/optional-configuration/)).

Assumptions: a lookup function runs about 15 seconds (it mostly waits for the AI), plus about 4 web requests and 0.3 MB of bandwidth per visit; the sweep is nightly; 4 deploys a month (60 credits).

| Lookups per month | Netlify credits for lookups | + sweep + 4 deploys | Fits which plan |
|---|---|---|---|
| 100 | about 5 | about 66 | Free |
| 500 | about 24 | about 85 | Free |
| 2,000 | about 97 | about 158 | Free |
| 10,000 | about 485 | about 546 | Personal ($9) |

Storage uses **Netlify Blobs**, which has no separate line item on the pricing page we checked. If the City later moves to Netlify Database (Postgres), it "consumes credits for the compute and bandwidth used" and is available on credit-based plans only ([docs](https://docs.netlify.com/build/data-and-storage/netlify-database/)).

## Total monthly cost, rough (default option A)

| Lookups | AI + search | Netlify | About |
|---|---|---|---|
| 100 | $4 | $0 (Free) | **$4** |
| 500 | $20 | $0 (Free) | **$20** |
| 2,000 | $81 | $0 (Free) | **$81** |
| 10,000 | $404 | $9 (Personal) | **about $413** |

Domain name (if the City wants a custom address) is extra and not included.

## Keeping the bill under control (built in)

- `DAILY_LOOKUP_CAP` (default 300 live lookups a day across all visitors) is the spend guard: 300 x $0.04 = about **$12 a day maximum**. Lower it (for example 100 = $4 a day) for the beta.
- `LOOKUP_LIMIT_PER_HOUR` (default 15 per visitor), text length limits, and the demo-mode fallback.
- Also set a **monthly spend limit in the OpenAI or Anthropic dashboard**; that is the real safety net.
- If the AI call fails or times out (24 seconds), the app still answers from the saved calendars and tells the user the live search is unavailable.

## Alternatives not chosen

- **Netlify AI Gateway** would bill model usage through Netlify credits; the pricing calculator lists "AI inference: 180 credits per $1 of model usage", which at the Personal plan rate works out to a markup over calling the provider directly. We did not find documentation that it includes web search, so it was not used.
- **Tavily** (search API): free 1,000 credits a month, then $0.008 per credit, about the same as Brave per search. Not wired in; could be added next to Brave.
- **Perplexity-style answer APIs** and **Google Programmable Search** were not priced.

## Sources (checked 2026-12-04)

- OpenAI API pricing (models and web search at $10 per 1,000 calls): https://developers.openai.com/api/docs/pricing
- Anthropic pricing (web search $10 per 1,000 searches; Haiku 4.5 $1 / $5 per million tokens): https://docs.anthropic.com/en/docs/about-claude/pricing and https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/web-search-tool
- Brave Search API ($5 per 1,000 requests, $5 free credit monthly): https://brave.com/search/api/
- Tavily pricing: https://tavily.com/pricing
- Netlify pricing and credit rates: https://www.netlify.com/pricing/
- Netlify function limits: https://docs.netlify.com/build/functions/optional-configuration/ and https://docs.netlify.com/build/functions/scheduled-functions/
- Netlify Blobs / Database: https://docs.netlify.com/build/data-and-storage/netlify-blobs/ and https://docs.netlify.com/build/data-and-storage/netlify-database/
