// DEMO mode (no AI key): realistic SAMPLE events placed around the planner's date, so the UI can be shown without any keys.
// Everything returned here is flagged sample:true and labelled "Sample data" in the UI.
import { addDays } from './util.mjs';
import { cityCoords, milesFromSeguin } from './geo.mjs';

const SAMPLES = [
  { off: 0, len: 0, title: 'Sample: Riverfront Craft & Food Market', city: 'New Braunfels', similarity: 'high', note: 'Sample result. A big weekend market that tends to draw the same family crowd.' },
  { off: 2, len: 1, title: 'Sample: Hill Country Winter Festival', city: 'San Marcos', similarity: 'medium', note: 'Sample result. A festival with a related theme and a wider regional audience.' },
  { off: -3, len: 0, title: 'Sample: Downtown Seguin Third Thursday', city: 'Seguin', similarity: 'low', note: 'Sample result. A small monthly evening event with a different crowd.' },
  { off: 6, len: 1, title: 'Sample: Lockhart Family Fun Weekend', city: 'Lockhart', similarity: 'high', note: 'Sample result. Family activities that overlap strongly with a community event.' },
  { off: -7, len: 0, title: 'Sample: Schertz Neighborhood Movie Night', city: 'Schertz', similarity: 'medium', note: 'Sample result. Evening family event; some audience overlap.' },
  { off: 10, len: 0, title: 'Sample: Austin Pop-Up Makers Fair', city: 'Austin', similarity: 'low', note: 'Sample result. Far enough away that most attendees will be different.' },
  { off: -11, len: 2, title: 'Sample: Guadalupe County Youth Tournament', city: 'Seguin', similarity: 'medium', note: 'Sample result. Draws families, mostly for sports.' },
];

export function sampleEvents(date) {
  return SAMPLES.map((s, i) => {
    const pt = cityCoords(s.city);
    return { id: `demo_${i}`, kind: 'sample', sample: true, source: 'sample', sourceLabel: 'Sample data', title: s.title, city: pt.name, start: addDays(date, s.off), end: addDays(date, s.off + s.len), url: 'https://example.org/sample-event', distanceMiles: Math.round(milesFromSeguin(pt)), similarity: s.similarity, note: s.note };
  });
}
