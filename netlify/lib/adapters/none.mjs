// Default: nothing leaves this app. Staff copy approved events into the city calendar by hand (CSV or .ics export).
export default { name: 'none', async pull() { return []; }, async publish() { return { ok: true, message: 'No outside calendar connected (CALENDAR_ADAPTER=none).' }; } };
