'use strict';
// Country shapes from world-atlas (Natural Earth 1:110m, ISC). Builds:
//  - an SVG map the phones draw (paths are projected here, once)
//  - border-to-border distances between countries
const topojson = require('topojson-client');
const atlas = require('world-atlas/countries-110m.json');
const d3 = require('d3-geo');

const RENAME = {
  'United States of America': 'United States', 'Dem. Rep. Congo': 'DR Congo', 'Central African Rep.': 'Central African Republic',
  'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Dominican Rep.': 'Dominican Republic', 'Eq. Guinea': 'Equatorial Guinea',
  'S. Sudan': 'South Sudan', 'Solomon Is.': 'Solomon Islands', 'Falkland Is.': 'Falkland Islands', 'W. Sahara': 'Western Sahara',
  'N. Cyprus': 'Northern Cyprus', 'Macedonia': 'North Macedonia', 'eSwatini': 'Eswatini', 'Fr. S. Antarctic Lands': 'French Southern Lands',
};
const ALIASES = {
  'United States': ['usa', 'us', 'america'], 'United Kingdom': ['uk', 'britain', 'great britain', 'england', 'scotland', 'wales'],
  'DR Congo': ['drc', 'democratic republic of the congo', 'congo kinshasa'], 'Congo': ['republic of the congo', 'congo brazzaville'],
  "Côte d'Ivoire": ['ivory coast', 'cote divoire'], 'Czechia': ['czech republic'], 'Eswatini': ['swaziland'], 'Myanmar': ['burma'],
  'North Macedonia': ['macedonia'], 'Timor-Leste': ['east timor'], 'South Korea': ['korea'], 'Netherlands': ['holland'],
  'United Arab Emirates': ['uae'], 'Bosnia and Herzegovina': ['bosnia'],
};
// Not picked as the secret country (disputed or tiny on this map)
const NOT_TARGET = new Set(['French Southern Lands', 'Northern Cyprus', 'Somaliland', 'Western Sahara', 'Falkland Islands', 'Kosovo', 'Palestine', 'New Caledonia', 'Puerto Rico', 'Greenland']);

const features = topojson.feature(atlas, atlas.objects.countries).features.filter(f => f.properties.name !== 'Antarctica');
const W = 1000, H = 520;
const projection = d3.geoEqualEarth().fitExtent([[4, 4], [W - 4, H - 4]], { type: 'FeatureCollection', features });
const pathGen = d3.geoPath(projection).digits(1);

const COUNTRIES = features.map((f, id) => {
  const name = RENAME[f.properties.name] || f.properties.name;
  const pts = [];
  const walk = c => { if (typeof c[0] === 'number') pts.push([c[0] * Math.PI / 180, c[1] * Math.PI / 180]); else c.forEach(walk); };
  walk(f.geometry.coordinates);
  return { id, name, aliases: ALIASES[name] || [], d: pathGen(f), pts };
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

const MAP_JSON = JSON.stringify({ w: W, h: H, countries: COUNTRIES.map(({ id, name, aliases, d }) => ({ id, name, aliases, d })) });

module.exports = { COUNTRIES, TARGETS, distanceKm, MAP_JSON };
