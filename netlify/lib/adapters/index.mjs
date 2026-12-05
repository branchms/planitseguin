// CALENDAR ADAPTER SEAM (see HOW-IT-WORKS.md, "Connecting to the City's real calendar").
// An adapter has this shape:
//   { name: string,
//     async pull(ctx)            -> Event[]   // events from an outside calendar, same shape as swept events (feeds the area check)
//     async publish(registration, ctx) -> { ok, externalId?, message? }   // send an APPROVED registration out to that calendar
//   }
// Pick one with CALENDAR_ADAPTER=none|ics (default none). To add CivicPlus later, create civicplus.mjs with the same shape
// and register it below. Nothing else in the app has to change.
import none from './none.mjs';
import ics from './ics.mjs';
import civicplus from './civicplus.mjs';
const ADAPTERS = { none, ics, civicplus };
export const getAdapter = () => ADAPTERS[process.env.CALENDAR_ADAPTER || 'none'] || none;
export const listAdapters = () => Object.keys(ADAPTERS);
