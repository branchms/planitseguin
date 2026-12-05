// STUB - not implemented. Reserved for a future two-way sync with the City's CivicPlus calendar (seguintexas.gov).
// What it would need (to be confirmed with the City / CivicPlus): an approved integration path (admin-created API access or an
// import route for calendar events), credentials stored as Netlify environment variables, and a mapping from this app's
// registration fields (see HOW-IT-WORKS.md) to CivicPlus calendar event fields and category.
//   publish(registration): create/update the event in CivicPlus after staff approve it, store the returned id on the registration.
//   pull(): read city-created events (already partly covered by the nightly sweep of the public calendar feed).
export default {
  name: 'civicplus',
  async pull() { return []; },
  async publish() { throw new Error('CivicPlus adapter is a stub. See HOW-IT-WORKS.md.'); },
};
