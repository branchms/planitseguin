// Scheduled function: refresh the calendar database. Runs every night at 2:00 AM Central (08:00 UTC).
// Set SWEEP_FREQUENCY=weekly to make it run only on Sundays instead. The sweep uses no AI (cost = a few seconds of compute).
import sourceCfg from '../../config/sources.mjs';
import { getStore } from '../lib/store.mjs';
import { runSweep } from '../lib/sweepers.mjs';

export const config = { schedule: '0 8 * * *' };
const { sources } = sourceCfg;

export default async () => {
  if ((process.env.SWEEP_FREQUENCY || 'daily') === 'weekly' && new Date().getUTCDay() !== 0) return new Response('skipped (weekly mode)');
  const r = await runSweep({ store: await getStore(), sources });
  console.log(`sweep: ${r.count} events in ${r.durationMs}ms`, JSON.stringify(r.stats.sources));
  return new Response(`ok ${r.count}`);
};
