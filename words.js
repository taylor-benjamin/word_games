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

// Word Hunt secret words: common 5-letter words, no plurals or past tenses, nothing crude
const NOT_ANSWERS = new Set(['muter', 'lamer', 'odder', 'sizer', 'coyer', 'purer', 'octal', 'tilde', 'sunup', 'opium', 'noose', 'grope', 'slain', 'bitch', 'whore', 'penis', 'dildo', 'pussy', 'boobs', 'horny', 'semen', 'sperm', 'nigga', 'negro', 'slave', 'rapes', 'raped', 'kinky', 'booze', 'bimbo', 'tramp', 'idiot', 'moron', 'crack', 'drugs', 'kills', 'death', 'dicks', 'bitch', 'butts', 'anals', 'enema', 'pubic', 'vomit', 'bowel', 'feces', 'faggs', 'slags', 'whips', 'satan']);
const ANSWERS5 = [...load([10, 20, 35])].filter(w => w.length === 5 && !/[^s]s$/.test(w) && !/(ed|ing)$/.test(w) && !NOT_ANSWERS.has(w));

// Scramble words: common 6-7 letter words, skipping plurals, -ed/-ing/-ly/-er/-est forms and dark topics
const DARK = /sex|rape|nazi|racis|heroin|cocain|suicid|murder|abuse|porn|terror|kill|slave|whore|bitch|penis|vagin|naked|nude|drug|bomb|corpse|kidnap|assault|torture|atheis|genocid/;
const SCRAMBLE_COMMON = [...load([10, 20])].filter(w => w.length >= 6 && w.length <= 7 && !/[^s]s$/.test(w) && !/(ed|ing|ly|er|est|ies)$/.test(w) && !DARK.test(w));

// Prefixes of valid words, so the letter grid solver can stop early
const PREFIX = new Set();
for (const w of VALID) {
  if (w.length < 3 || w.length > 16) continue;
  for (let i = 1; i <= w.length; i++) PREFIX.add(w.slice(0, i));
}

module.exports = { COMMON, VALID, FIVES, PREFIX, ANSWERS5, SCRAMBLE_COMMON };
