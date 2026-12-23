'use strict';
// Countries from world-atlas (Natural Earth, ISC).
//  - The 1:50m set gives the full country list (small island nations included) and border distances.
//  - The lighter 1:110m shapes are what phones draw; countries too small for that map get a dot.
const topojson = require('topojson-client');
const d3 = require('d3-geo');

const load = file => { const t = require(`world-atlas/${file}`); return topojson.feature(t, t.objects.countries).features; };
const DETAILED = load('countries-50m.json');
const LIGHT = load('countries-110m.json');

const RENAME = {
  'United States of America': 'United States', 'Dem. Rep. Congo': 'DR Congo', 'Central African Rep.': 'Central African Republic',
  'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Dominican Rep.': 'Dominican Republic', 'Eq. Guinea': 'Equatorial Guinea',
  'S. Sudan': 'South Sudan', 'Solomon Is.': 'Solomon Islands', 'Falkland Is.': 'Falkland Islands', 'W. Sahara': 'Western Sahara',
  'N. Cyprus': 'Northern Cyprus', 'Macedonia': 'North Macedonia', 'eSwatini': 'Eswatini', 'Fr. S. Antarctic Lands': 'French Southern Lands',
  'Antigua and Barb.': 'Antigua and Barbuda', 'St. Kitts and Nevis': 'Saint Kitts and Nevis', 'St. Vin. and Gren.': 'Saint Vincent and the Grenadines',
  'Marshall Is.': 'Marshall Islands', 'Faeroe Is.': 'Faroe Islands', 'Fr. Polynesia': 'French Polynesia', 'N. Mariana Is.': 'Northern Mariana Islands',
  'Cook Is.': 'Cook Islands', 'British Virgin Is.': 'British Virgin Islands', 'U.S. Virgin Is.': 'US Virgin Islands', 'Cayman Is.': 'Cayman Islands',
  'Turks and Caicos Is.': 'Turks and Caicos Islands', 'Pitcairn Is.': 'Pitcairn Islands', 'Wallis and Futuna Is.': 'Wallis and Futuna',
  'S. Geo. and the Is.': 'South Georgia', 'St. Pierre and Miquelon': 'Saint Pierre and Miquelon', 'St-Barthélemy': 'Saint Barthélemy',
  'St-Martin': 'Saint Martin', 'Vatican': 'Vatican City', 'Cabo Verde': 'Cape Verde', 'São Tomé and Principe': 'São Tomé and Príncipe',
  'Saint Helena': 'Saint Helena', 'Åland': 'Åland Islands',
};
const ALIASES = {
  'United States': ['usa', 'us', 'america'], 'United Kingdom': ['uk', 'britain', 'great britain', 'england', 'scotland', 'wales'],
  'DR Congo': ['drc', 'democratic republic of the congo', 'congo kinshasa'], 'Congo': ['republic of the congo', 'congo brazzaville'],
  "Côte d'Ivoire": ['ivory coast', 'cote divoire'], 'Czechia': ['czech republic'], 'Eswatini': ['swaziland'], 'Myanmar': ['burma'],
  'North Macedonia': ['macedonia'], 'Timor-Leste': ['east timor'], 'South Korea': ['korea'], 'Netherlands': ['holland'],
  'United Arab Emirates': ['uae'], 'Bosnia and Herzegovina': ['bosnia'], 'Vatican City': ['vatican', 'holy see'],
  'Cape Verde': ['cabo verde'], 'São Tomé and Príncipe': ['sao tome and principe', 'sao tome'], 'Micronesia': ['federated states of micronesia'],
  'Saint Kitts and Nevis': ['st kitts and nevis', 'st kitts'], 'Saint Lucia': ['st lucia'], 'Saint Vincent and the Grenadines': ['st vincent', 'saint vincent'],
  'Antigua and Barbuda': ['antigua'], 'Trinidad and Tobago': ['trinidad'], 'Åland Islands': ['aland islands', 'aland'],
  'Curaçao': ['curacao'], 'Saint Barthélemy': ['st barts', 'saint barthelemy', 'st barths'],
};
// Left out entirely: uninhabited specks and a disputed glacier
const DROP = new Set(['Antarctica', 'Siachen Glacier', 'Ashmore and Cartier Is.', 'Indian Ocean Ter.', 'Br. Indian Ocean Ter.', 'Heard I. and McDonald Is.']);
// Can be guessed, but never the secret answer: territories, disputed areas, very remote islands
const NOT_TARGET = new Set(['French Southern Lands', 'Northern Cyprus', 'Somaliland', 'Western Sahara', 'Falkland Islands', 'Kosovo', 'Palestine',
  'New Caledonia', 'Puerto Rico', 'Greenland', 'American Samoa', 'Anguilla', 'Aruba', 'Bermuda', 'British Virgin Islands', 'Cayman Islands',
  'Cook Islands', 'Curaçao', 'Faroe Islands', 'French Polynesia', 'Guam', 'Guernsey', 'Hong Kong', 'Isle of Man', 'Jersey', 'Macao', 'Montserrat',
  'Northern Mariana Islands', 'Niue', 'Norfolk Island', 'Pitcairn Islands', 'South Georgia', 'Saint Helena', 'Sint Maarten', 'Saint Barthélemy',
  'Saint Martin', 'Saint Pierre and Miquelon', 'Turks and Caicos Islands', 'US Virgin Islands', 'Wallis and Futuna', 'Åland Islands']);

const detailed = DETAILED.filter(f => !DROP.has(f.properties.name));
const lightByName = new Map(LIGHT.map(f => [f.properties.name, f]));

// Project with the light map's frame (Antarctica excluded) so paths and dots line up
const W = 1000, H = 520;
const frame = { type: 'FeatureCollection', features: LIGHT.filter(f => f.properties.name !== 'Antarctica') };
const projection = d3.geoEqualEarth().fitExtent([[4, 4], [W - 4, H - 4]], frame);
const pathGen = d3.geoPath(projection).digits(1);

const MAX_PTS = 800; // per country, for distance math
const COUNTRIES = detailed.map((f, id) => {
  const raw = f.properties.name;
  const name = RENAME[raw] || raw;
  const pts = [];
  const walk = c => { if (typeof c[0] === 'number') pts.push([c[0] * Math.PI / 180, c[1] * Math.PI / 180]); else c.forEach(walk); };
  walk(f.geometry.coordinates);
  const step = Math.ceil(pts.length / MAX_PTS);
  const light = lightByName.get(raw);
  const c = projection(d3.geoCentroid(f));
  return {
    id, name, aliases: ALIASES[name] || [],
    d: light ? pathGen(light) : null,
    dot: light ? null : [Math.round(c[0] * 10) / 10, Math.round(c[1] * 10) / 10],
    pts: step > 1 ? pts.filter((_, i) => i % step === 0) : pts,
  };
});
const TARGETS = COUNTRIES.filter(c => !NOT_TARGET.has(c.name)).map(c => c.id);

// Great-circle distance between the closest border points, in km
const cache = new Map();
function distanceKm(a, b) {
  if (a === b) return 0;
  const key = a < b ? `${a}-${b}` : `${b}-${a}`;
  if (cache.has(key)) return cache.get(key);
  const A = COUNTRIES[a].pts, B = COUNTRIES[b].pts;
  let best = -1; // largest cosine of the angle = closest pair
  for (const [l1, p1] of A) {
    const c1 = Math.cos(p1), s1 = Math.sin(p1);
    for (const [l2, p2] of B) {
      const x = s1 * Math.sin(p2) + c1 * Math.cos(p2) * Math.cos(l2 - l1);
      if (x > best) best = x;
    }
  }
  // Under ~25 km counts as touching
  let km = Math.round(Math.acos(Math.min(1, best)) * 6371);
  if (km < 25) km = 0;
  cache.set(key, km);
  return km;
}

const MAP_JSON = JSON.stringify({ w: W, h: H, countries: COUNTRIES.map(({ id, name, aliases, d, dot }) => ({ id, name, aliases, d, dot })) });

module.exports = { COUNTRIES, TARGETS, distanceKm, MAP_JSON };
