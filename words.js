'use strict';
// English word lists from SCOWL (via the wordlist-english package, MIT).
// Lower tiers are common words; higher tiers add rarer ones.
function load(tiers) {
  const s = new Set();
  for (const n of tiers) {
    for (const f of [`english-words-${n}`, `american-words-${n}`]) {
      for (const w of require(`wordlist-english/${f}.json`)) if (/^[a-z]+$/.test(w)) s.add(w);
    }
  }
  return s;
}

const COMMON = load([10, 20, 35]);                 // ~39k words: used to build fair puzzles
const VALID = load([10, 20, 35, 40, 50, 55, 60]);  // ~77k words: accepted as answers
const FIVES = new Set([...load([70]), ...VALID].filter(w => w.length === 5)); // Word Hunt guesses

// Prefixes of valid words, so the letter grid solver can stop early
const PREFIX = new Set();
for (const w of VALID) {
  if (w.length < 3 || w.length > 16) continue;
  for (let i = 1; i <= w.length; i++) PREFIX.add(w.slice(0, i));
}

module.exports = { COMMON, VALID, FIVES, PREFIX };
