// Distances come from this table + the haversine formula, NOT from the AI model.
// Coordinates are approximate city centers (good to ~1 mile). Straight-line ("as the crow flies") miles.
export const SEGUIN = { name: 'Seguin', lat: 29.5688, lng: -97.9647 };

const T = {
  'seguin': [29.5688, -97.9647], 'marion': [29.5711, -98.1417], 'santa clara': [29.5863, -98.0600], 'mcqueeney': [29.5886, -98.0230],
  'geronimo': [29.6141, -97.9028], 'kingsbury': [29.6563, -97.8447], 'staples': [29.7619, -97.8211], 'zuehl': [29.4900, -98.1000],
  'schertz': [29.5522, -98.2697], 'cibolo': [29.5611, -98.2264], 'selma': [29.5836, -98.3069], 'universal city': [29.5472, -98.3011],
  'converse': [29.5183, -98.3164], 'live oak': [29.5655, -98.3367], 'kirby': [29.4533, -98.3794], 'san antonio': [29.4241, -98.4936],
  'helotes': [29.5786, -98.6906], 'boerne': [29.7947, -98.7320], 'fair oaks ranch': [29.7430, -98.6430], 'bulverde': [29.7425, -98.4511],
  'spring branch': [29.8858, -98.4411], 'canyon lake': [29.8750, -98.2630], 'new braunfels': [29.7030, -98.1245], 'gruene': [29.7383, -98.1056],
  'garden ridge': [29.6500, -98.3000], 'bracken': [29.6600, -98.3000], 'lockhart': [29.8849, -97.6700], 'luling': [29.6827, -97.6475],
  'gonzales': [29.5016, -97.4528], 'nixon': [29.2686, -97.7653], 'smiley': [29.2686, -97.6264], 'stockdale': [29.2386, -97.9611],
  'floresville': [29.1336, -98.1561], 'la vernia': [29.3566, -98.1181], 'adkins': [29.3200, -98.2500], 'poth': [29.0658, -98.0814],
  'pleasanton': [28.9672, -98.4781], 'castroville': [29.3558, -98.8786], 'hondo': [29.3480, -99.1415], 'lytle': [29.2330, -98.7957],
  'devine': [29.1405, -98.9036], 'natalia': [29.1900, -98.8600], 'bastrop': [30.1105, -97.3153], 'elgin': [30.3499, -97.3703],
  'austin': [30.2672, -97.7431], 'kyle': [29.9891, -97.8772], 'buda': [30.0852, -97.8403], 'san marcos': [29.8833, -97.9414],
  'wimberley': [29.9974, -98.0986], 'dripping springs': [30.1902, -98.0867], 'round rock': [30.5083, -97.6789], 'pflugerville': [30.4394, -97.6200],
  'georgetown': [30.6333, -97.6780], 'taylor': [30.5708, -97.4094], 'smithville': [30.0083, -97.1594], 'giddings': [30.1824, -96.9361],
  'la grange': [29.9057, -96.8764], 'schulenburg': [29.6833, -96.9061], 'shiner': [29.4252, -97.1708], 'yoakum': [29.2894, -97.1520],
  'cuero': [29.0942, -97.2892], 'victoria': [28.8053, -97.0036], 'kerrville': [30.0474, -99.1403], 'fredericksburg': [30.2752, -98.8720],
  'comfort': [29.9697, -98.9045], 'bandera': [29.7266, -99.0737], 'blanco': [30.0977, -98.4217], 'johnson city': [30.2761, -98.4125],
  'lakeway': [30.3633, -97.9795], 'bee cave': [30.3083, -97.9470], 'manchaca': [30.1349, -97.8228], 'lulling': [29.6827, -97.6475],
  'martindale': [29.8438, -97.8467], 'maxwell': [29.8888, -97.8269], 'redwood': [29.8960, -97.9360], 'seguin tx': [29.5688, -97.9647],
  'sattler': [29.8530, -98.2860], 'cuero tx': [29.0942, -97.2892], 'leesville': [29.4900, -97.5600], 'harwood': [29.7200, -97.4900],
  'dale': [29.9400, -97.5600], 'prairie lea': [29.8800, -97.7600], 'fentress': [29.8800, -97.7800], 'shertz': [29.5522, -98.2697],
};

const norm = (s) => String(s || '').toLowerCase().replace(/\btx\b|\btexas\b/g, '').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS = { 'new braunfels tx': 'new braunfels', 'ft sam houston': 'san antonio', 'schertz cibolo': 'schertz', 'mc queeney': 'mcqueeney' };

export function cityCoords(name) {
  let k = norm(name);
  if (ALIAS[k]) k = ALIAS[k];
  return T[k] ? { name: k.replace(/\b\w/g, (c) => c.toUpperCase()), lat: T[k][0], lng: T[k][1] } : null;
}
export function findCityInText(text) {
  const s = ' ' + norm(text) + ' ';
  let best = null;
  for (const k of Object.keys(T)) if (k.length > 3 && s.includes(' ' + k + ' ') && (!best || k.length > best.length)) best = k;
  return best ? cityCoords(best) : null;
}
export function miles(a, b) {
  const R = 3958.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const milesFromSeguin = (pt) => miles(SEGUIN, pt);
export const KNOWN_CITY_COUNT = Object.keys(T).length;
