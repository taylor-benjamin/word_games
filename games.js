'use strict';
// Each game: setup() makes the shared puzzle for the round, init() makes one player's state,
// view() is what that player's phone sees, act() handles a move, progress() feeds the TV.
// act() returns { points, done, flash }. ctx.bonus(max) scales by time left.
const D = require('./data');
const W = require('./words');
const G = require('./geo');

const rint = n => Math.floor(Math.random() * n);
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Draws without repeats until the list runs out
function picker(list) {
  let bag = [];
  return () => { if (!bag.length) bag = shuffle(list); return bag.pop(); };
}

// ---------- Word Hunt: guess a 5-letter word in 6 tries
const nextWord = picker([...new Set([...D.WORDS, ...W.ANSWERS5])]);
function markGuess(guess, ans) {
  const res = Array(5).fill('x'), left = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === ans[i]) res[i] = 'g';
    else left[ans[i]] = (left[ans[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] !== 'g' && left[guess[i]] > 0) { res[i] = 'y'; left[guess[i]]--; }
  }
  return res.join('');
}
const greens = st => Math.max(0, ...st.marks.map(m => (m.match(/g/g) || []).length));

const wordhunt = {
  key: 'wordhunt', title: 'Word Hunt', tag: 'guess the 5-letter word', seconds: 150,
  howto: 'Find the hidden 5-letter word in 6 guesses. Teal means right letter, right spot. Orange means right letter, wrong spot.',
  setup: () => ({ answer: nextWord() }),
  init: () => ({ guesses: [], marks: [], solved: false }),
  view: (sh, st, reveal) => ({
    guesses: st.guesses, marks: st.marks, solved: st.solved,
    answer: reveal || st.solved || st.guesses.length >= 6 ? sh.answer : null,
  }),
  act(sh, st, m, ctx) {
    if (m.a !== 'guess') return;
    const w = String(m.word || '').toLowerCase();
    if (!/^[a-z]{5}$/.test(w)) return { flash: 'Five letters, please' };
    if (st.guesses.includes(w)) return { flash: 'Already tried that' };
    if (!W.FIVES.has(w) && !D.WORDS.includes(w)) return { flash: 'Not in the word list' };
    st.guesses.push(w);
    st.marks.push(markGuess(w, sh.answer));
    if (w === sh.answer) {
      st.solved = true;
      return { done: true, points: 300 + (6 - st.guesses.length) * 100 + ctx.bonus(400), flash: 'Got it!' };
    }
    if (st.guesses.length >= 6) return { done: true, points: greens(st) * 30, flash: 'Out of guesses' };
  },
  timeUp: (sh, st) => greens(st) * 30,
  progress: (sh, st) => ({
    text: st.solved ? `Solved in ${st.guesses.length}` : `${st.guesses.length}/6 guesses`,
    pct: st.solved ? 1 : st.guesses.length / 6,
    marks: st.marks,
  }),
};

// ---------- Link Four: sort 16 words into 4 groups
const nextGrid = picker(D.GRIDS);
const linkfour = {
  key: 'linkfour', title: 'Link Four', tag: 'sort 16 words into 4 groups', seconds: 180,
  howto: 'Sort 16 words into 4 secret groups of 4. Pick four, then submit. Four mistakes and you are out.',
  setup() {
    const groups = nextGrid();
    return { groups, words: shuffle(groups.flatMap(g => g.words)) };
  },
  init: () => ({ found: [], mistakes: 0, tried: [] }),
  view(sh, st, reveal) {
    const out = st.mistakes >= 4;
    const groups = st.found.map(i => ({ ...sh.groups[i], level: i }));
    if (reveal || out) {
      sh.groups.forEach((g, i) => { if (!st.found.includes(i)) groups.push({ ...g, level: i, missed: true }); });
    }
    const gone = new Set(groups.flatMap(g => g.words));
    return { words: sh.words.filter(w => !gone.has(w)), groups, mistakes: st.mistakes, out };
  },
  act(sh, st, m, ctx) {
    if (m.a !== 'guess' || !Array.isArray(m.words)) return;
    const pick = [...new Set(m.words.map(String))];
    if (pick.length !== 4) return { flash: 'Pick exactly four' };
    const gone = new Set(st.found.flatMap(i => sh.groups[i].words));
    if (pick.some(w => !sh.words.includes(w) || gone.has(w))) return;
    const key = [...pick].sort().join('|');
    if (st.tried.includes(key)) return { flash: 'Already tried that' };
    const gi = sh.groups.findIndex(g => pick.every(w => g.words.includes(w)));
    if (gi >= 0) {
      st.found.push(gi);
      if (st.found.length === 4) {
        return { done: true, points: 200 + Math.max(0, ctx.bonus(400) - st.mistakes * 50), flash: 'All four!' };
      }
      return { points: 200, flash: sh.groups[gi].name };
    }
    st.tried.push(key);
    st.mistakes++;
    if (st.mistakes >= 4) return { done: true, flash: 'Out of mistakes' };
    const close = sh.groups.some((g, i) => !st.found.includes(i) && pick.filter(w => g.words.includes(w)).length === 3);
    return { flash: close ? 'One away!' : 'Not a group' };
  },
  timeUp: () => 0,
  progress: (sh, st) => ({
    text: `${st.found.length}/4 groups${st.mistakes ? ` · ${st.mistakes} miss` : ''}`,
    pct: st.found.length / 4,
  }),
};

// ---------- Mini Sudoku: 6x6 grid, boxes are 2 rows x 3 cols
function makeSudoku() {
  const digits = shuffle([1, 2, 3, 4, 5, 6]);
  const rows = shuffle([0, 1, 2]).flatMap(b => shuffle([0, 1]).map(r => b * 2 + r));
  const cols = shuffle([0, 1]).flatMap(s => shuffle([0, 1, 2]).map(c => s * 3 + c));
  const solution = [];
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 6; c++) {
      const R = rows[r], C = cols[c];
      solution.push(digits[(R * 3 + Math.floor(R / 2) + C) % 6]);
    }
  }
  const puzzle = solution.slice();
  for (const i of shuffle([...Array(36).keys()]).slice(0, 21)) puzzle[i] = 0; // 15 clues
  return { puzzle, solution };
}
function sudokuOk(g) {
  for (let k = 0; k < 6; k++) {
    const row = new Set(), col = new Set(), box = new Set();
    for (let j = 0; j < 6; j++) {
      row.add(g[k * 6 + j]);
      col.add(g[j * 6 + k]);
      const r = Math.floor(k / 2) * 2 + Math.floor(j / 3), c = (k % 2) * 3 + (j % 3);
      box.add(g[r * 6 + c]);
    }
    if (row.size < 6 || col.size < 6 || box.size < 6 || row.has(0)) return false;
  }
  return true;
}
const sudoku = {
  key: 'sudoku', title: 'Mini Sudoku', tag: '6×6 number grid', seconds: 240,
  howto: 'Fill the 6×6 grid so every row, column and box has 1 to 6 exactly once.',
  setup: makeSudoku,
  init: sh => ({ grid: sh.puzzle.slice(), solved: false }),
  view: (sh, st, reveal) => ({ puzzle: sh.puzzle, grid: st.grid, solved: st.solved, solution: reveal ? sh.solution : null }),
  act(sh, st, m, ctx) {
    if (m.a !== 'set') return;
    const i = m.i | 0, v = m.v | 0;
    if (i < 0 || i > 35 || v < 0 || v > 6 || sh.puzzle[i]) return;
    st.grid[i] = v;
    if (!st.grid.includes(0)) {
      if (sudokuOk(st.grid)) { st.solved = true; return { done: true, points: 500 + ctx.bonus(600), flash: 'Solved!' }; }
      return { flash: 'Full, but something is off' };
    }
  },
  timeUp: (sh, st) => st.grid.reduce((n, v, i) => n + (!sh.puzzle[i] && v === sh.solution[i] ? 15 : 0), 0),
  progress(sh, st) {
    const empty = sh.puzzle.filter(v => !v).length;
    const filled = st.grid.filter((v, i) => v && !sh.puzzle[i]).length;
    return { text: st.solved ? 'Solved' : `${filled}/${empty} filled`, pct: st.solved ? 1 : (filled / empty) * 0.95 };
  },
};

// ---------- Quick Maths: score attack for 60 seconds
// Problem kinds unlock as the round goes on (lvl 0-3). Answers are always whole numbers >= 0.
const pick = arr => arr[rint(arr.length)];
const MATH_KINDS = [
  // [first level it appears, generator(lvl)]
  [0, lvl => { const a = rint(9 + lvl * 25) + 2, b = rint(9 + lvl * 25) + 2; return { q: `${a} + ${b}`, a: a + b }; }],
  [0, lvl => { const a = rint(9 + lvl * 25) + 2, b = rint(9 + lvl * 25) + 2; const [x, y] = a >= b ? [a, b] : [b, a]; return { q: `${x} − ${y}`, a: x - y }; }],
  [0, lvl => { const a = rint(4 + lvl * 3) + 2, b = rint(8) + 2; return { q: `${a} × ${b}`, a: a * b }; }],
  [0, lvl => { const b = rint(8) + 2, ans = rint(4 + lvl * 2) + 2; return { q: `${b * ans} ÷ ${b}`, a: ans }; }],
  // Doubles and halves
  [0, lvl => { const n = rint(20 + lvl * 30) + 5; return { q: `Double ${n}`, a: n * 2 }; }],
  [1, lvl => { const n = (rint(20 + lvl * 30) + 3) * 2; return { q: `Half of ${n}`, a: n / 2 }; }],
  // Missing number
  [1, lvl => { const a = rint(10 + lvl * 15) + 2, ans = rint(10 + lvl * 15) + 2; return { q: `${a} + ? = ${a + ans}`, a: ans }; }],
  [1, lvl => { const a = rint(5 + lvl * 2) + 2, ans = rint(8) + 2; return { q: `${a} × ? = ${a * ans}`, a: ans }; }],
  [2, lvl => { const ans = rint(30) + 5, b = rint(20) + 2; return { q: `? − ${b} = ${ans}`, a: ans + b }; }],
  // Squares
  [1, lvl => { const n = rint(lvl >= 2 ? 15 : 10) + 2; return { q: `${n}²`, a: n * n }; }],
  [3, () => { const n = rint(12) + 2; return { q: `√${n * n}`, a: n }; }],
  // Percent of
  [2, () => { const p = pick([10, 20, 25, 50, 75]), base = (rint(16) + 1) * (p === 25 || p === 75 ? 4 : p === 50 ? 2 : 10); return { q: `${p}% of ${base}`, a: (p * base) / 100 }; }],
  // Two steps
  [2, () => { const a = rint(8) + 2, b = rint(8) + 2, c = rint(20) + 1; return { q: `${a} × ${b} + ${c}`, a: a * b + c }; }],
  [3, () => { const b = rint(9) + 1, c = rint(6) + 2, a = b * c + rint(30) + 1; return { q: `${a} − ${b} × ${c}`, a: a - b * c }; }],
  [3, () => { const a = rint(9) + 2, b = rint(9) + 2, c = rint(4) + 2; return { q: `(${a} + ${b}) × ${c}`, a: (a + b) * c }; }],
  // Money and time
  [2, () => { const q = rint(7) + 2; return { q: `${q} quarters = ? cents`, a: q * 25 }; }],
  [2, () => { const h = rint(4) + 1, m = pick([0, 15, 30, 45]); return { q: `${h}h ${m}m = ? minutes`, a: h * 60 + m }; }],
];
function mathProblem(i) {
  const lvl = Math.min(3, Math.floor(i / 5));
  const open = MATH_KINDS.filter(([from]) => from <= lvl);
  // Lean on the basics, but mix in the newer kinds often
  const kind = rint(3) === 0 ? open[rint(4)] : open[rint(open.length)];
  return kind[1](lvl);
}
const quickmath = {
  key: 'quickmath', title: 'Quick Maths', tag: 'mental math race', seconds: 60,
  howto: 'Solve as many as you can in 60 seconds. Streaks earn extra.',
  setup: () => ({ problems: Array.from({ length: 200 }, (_, i) => mathProblem(i)) }),
  init: () => ({ i: 0, right: 0, wrong: 0, streak: 0 }),
  view: (sh, st) => ({ q: sh.problems[st.i].q, n: st.i, right: st.right, wrong: st.wrong, streak: st.streak }),
  act(sh, st, m) {
    if (m.a !== 'answer') return;
    const v = String(m.v ?? '').trim();
    if (!/^\d{1,5}$/.test(v)) return;
    const p = sh.problems[st.i];
    st.i = Math.min(st.i + 1, sh.problems.length - 1);
    if (Number(v) === p.a) {
      st.right++; st.streak++;
      return { points: 40 + 5 * Math.min(st.streak - 1, 4), flash: st.streak >= 3 ? `${st.streak} in a row!` : 'Correct' };
    }
    st.wrong++; st.streak = 0;
    return { flash: `It was ${p.a}` };
  },
  timeUp: () => 0,
  progress: (sh, st) => ({ text: `${st.right} right`, pct: Math.min(1, st.right / 25) }),
};

// ---------- Scramble: unscramble 5 words
// Hand-picked words plus ~1,400 common 6-7 letter words from the dictionary
const nextScramble = picker([...new Set([...D.SCRAMBLE, ...W.SCRAMBLE_COMMON])]);
const sortLetters = w => [...w].sort().join('');
function mix(w) {
  let s, tries = 0;
  // Don't show a jumble that already spells a real word
  do { s = shuffle(w.split('')).join(''); } while ((s === w || W.VALID.has(s)) && ++tries < 50);
  return s.toUpperCase();
}
const scramble = {
  key: 'scramble', title: 'Scramble', tag: 'unscramble the words', seconds: 120,
  howto: 'Unscramble 5 words. Tap letters to spell. Skip if stuck.',
  setup() {
    const words = [];
    while (words.length < 5) { const w = nextScramble(); if (!words.includes(w)) words.push(w); }
    return { words, mixed: words.map(mix) };
  },
  init: () => ({ i: 0, results: [] }),
  view: (sh, st, reveal) => ({
    i: st.i, total: sh.words.length,
    letters: st.i < sh.words.length ? sh.mixed[st.i] : null,
    results: st.results.map(r => ({ word: r.word, ok: r.ok })),
    remaining: reveal ? sh.words.slice(st.i) : null,
  }),
  act(sh, st, m, ctx) {
    if (st.i >= sh.words.length) return;
    const target = sh.words[st.i];
    let ok, word = target;
    if (m.a === 'skip') ok = false;
    else if (m.a === 'guess') {
      const g = String(m.word || '').toLowerCase();
      // Any real word using exactly these letters counts (LISTEN or SILENT)
      if (g !== target && !(sortLetters(g) === sortLetters(target) && W.VALID.has(g))) return { flash: 'Not quite' };
      ok = true;
      word = g;
    } else return;
    st.results.push({ ok, word });
    st.i++;
    const pts = ok ? 150 : 0;
    if (st.i >= sh.words.length) {
      const got = st.results.filter(r => r.ok).length;
      return { done: true, points: pts + Math.round((ctx.bonus(400) * got) / sh.words.length), flash: `${got}/5 solved` };
    }
    return { points: pts, flash: ok ? 'Nice!' : 'Skipped' };
  },
  timeUp: () => 0,
  progress: (sh, st) => ({ text: `${st.results.filter(r => r.ok).length}/5 words`, pct: st.i / sh.words.length }),
};

// ---------- Flash Grid: memorize lit squares, levels get harder
// Grid grows 4x4 -> 7x7 and squares go from 3 up to 16. Every 4th level is an "in order" level:
// squares light one at a time and must be tapped back in the same order.
// Lit time shrinks as levels climb.
function memPattern(level) {
  const size = level <= 2 ? 4 : level <= 5 ? 5 : level <= 9 ? 6 : 7;
  const ordered = level % 4 === 0;
  const count = ordered ? Math.min(3 + level / 4, 9) : Math.min(level + 2, 16);
  const cells = shuffle([...Array(size * size).keys()]).slice(0, count);
  if (!ordered) cells.sort((a, b) => a - b);
  const stepMs = Math.max(350, 700 - level * 20);
  const showMs = ordered ? count * stepMs : Math.max(700, 1000 + count * 200 - (level - 1) * 50);
  return { size, count, cells, ordered, stepMs, showMs };
}
const memory = {
  key: 'memory', title: 'Flash Grid', tag: 'memory squares', seconds: 120,
  howto: 'Squares light up for a moment. Tap the same ones from memory. Some levels light up one at a time: tap those in order. Three lives.',
  setup: () => ({}),
  init: () => ({ level: 1, lives: 3, pat: memPattern(1), show: 1 }),
  view: (sh, st) => ({
    level: st.level, lives: st.lives, size: st.pat.size, count: st.pat.count, cells: st.pat.cells, show: st.show,
    ordered: st.pat.ordered, stepMs: st.pat.stepMs, showMs: st.pat.showMs,
  }),
  act(sh, st, m) {
    if (m.a !== 'submit' || !Array.isArray(m.cells)) return;
    const taps = m.cells.map(Number);
    const ok = st.pat.ordered
      ? taps.length === st.pat.count && taps.every((v, i) => v === st.pat.cells[i])
      : (() => { const pick = [...new Set(taps)].sort((a, b) => a - b); return pick.length === st.pat.count && pick.every((v, i) => v === st.pat.cells[i]); })();
    st.show++;
    if (ok) {
      const pts = Math.round(20 * st.level * (st.pat.ordered ? 1.5 : 1)); // reaching level 10 is about 1,200, in line with other games
      st.level++;
      st.pat = memPattern(st.level);
      return { points: pts, flash: `Level ${st.level - 1} cleared` };
    }
    st.lives--;
    if (st.lives <= 0) return { done: true, flash: 'Out of lives' };
    st.pat = memPattern(st.level);
    return { flash: 'Missed one' };
  },
  timeUp: () => 0,
  progress: (sh, st) => ({ text: `Level ${st.level} · ${'♥'.repeat(Math.max(0, st.lives))}`, pct: Math.min(1, (st.level - 1) / 10) }),
};

// ---------- Letter Hive: make words from 7 letters, center letter required
const bit = ch => 1 << (ch.charCodeAt(0) - 97);
const maskOf = w => { let m = 0; for (const ch of w) m |= bit(ch); return m; };
const bitCount = m => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
// No S: keeps plurals from padding the list
const HIVE_POOL = [...W.VALID].filter(w => w.length >= 4 && !w.includes('s')).map(w => [w, maskOf(w)]);
const HIVE_SEEDS = [...W.COMMON].filter(w => w.length >= 7 && !w.includes('s') && bitCount(maskOf(w)) === 7);
const usedHives = new Set(); // letter sets already played since the server started
function makeHive() {
  let best = null;
  for (let t = 0; t < 300; t++) {
    const seed = HIVE_SEEDS[rint(HIVE_SEEDS.length)];
    const all = maskOf(seed);
    if (usedHives.has(all)) continue;
    const letters = [...new Set(seed)];
    const center = letters[rint(7)];
    const answers = HIVE_POOL.filter(([, m]) => (m & ~all) === 0 && (m & bit(center))).map(([w]) => w);
    const common = answers.filter(w => W.COMMON.has(w));
    const hive = { center, outer: shuffle(letters.filter(l => l !== center)), all, answers: new Set(answers), common };
    if (common.length >= 18 && common.length <= 70) { usedHives.add(all); return hive; }
    if (!best || Math.abs(common.length - 35) < Math.abs(best.common.length - 35)) best = hive;
  }
  if (best) usedHives.add(best.all);
  return best;
}
const hiveScore = (w, all) => (w.length === 4 ? 20 : w.length * 10) + (maskOf(w) === all ? 150 : 0);
const hive = {
  key: 'hive', title: 'Letter Hive', tag: 'words from 7 letters', seconds: 150,
  howto: 'Make words of 4+ letters from the 7 letters. Every word needs the center letter. Letters can repeat. Use all 7 for a big bonus.',
  setup: makeHive,
  init: () => ({ found: [] }),
  view: (sh, st, reveal) => ({
    center: sh.center, outer: sh.outer, found: st.found, total: sh.common.length,
    best: reveal ? sh.common.filter(w => maskOf(w) === sh.all).concat(sh.common.filter(w => maskOf(w) !== sh.all && !st.found.includes(w)).sort((a, b) => b.length - a.length)).slice(0, 8) : null,
  }),
  act(sh, st, m) {
    if (m.a !== 'word') return;
    const w = String(m.word || '').toLowerCase();
    if (!/^[a-z]+$/.test(w)) return;
    if (w.length < 4) return { flash: 'Too short' };
    if ((maskOf(w) & ~sh.all) !== 0) return { flash: 'Bad letters' };
    if (!w.includes(sh.center)) return { flash: 'Needs the center letter' };
    if (st.found.includes(w)) return { flash: 'Already found' };
    if (!sh.answers.has(w)) return { flash: 'Not in the word list' };
    st.found.push(w);
    const pts = hiveScore(w, sh.all);
    return { points: pts, flash: maskOf(w) === sh.all ? `All seven! +${pts}` : `+${pts}` };
  },
  timeUp: () => 0,
  progress: (sh, st) => ({ text: `${st.found.length} word${st.found.length === 1 ? "" : "s"}${st.found.some(w => maskOf(w) === sh.all) ? ' · all seven!' : ''}`, pct: Math.min(1, st.found.length / Math.max(1, sh.common.length * 0.5)) }),
};

// ---------- Letter Grid: trace words through touching letters on a 4x4 grid
const GRID_BAG = 'eeeeeeeeeeeeaaaaaaaaaiiiiiiiioooooooonnnnnnrrrrrrttttttllllssssssuuuudddddggghhhhccccmmmppbbffyywwkvjxqz';
const VOWEL = /[aeiou]/;
// n is the board width: 4 (normal) or 5 (big board, words need 4+ letters)
function adjacent(a, b, n = 4) {
  const dr = Math.abs(Math.floor(a / n) - Math.floor(b / n)), dc = Math.abs((a % n) - (b % n));
  return a !== b && dr <= 1 && dc <= 1;
}
function solveGrid(cells, n = 4, min = 3) {
  const found = new Set(), N = n * n;
  const dfs = (i, used, s) => {
    s += cells[i];
    if (!W.PREFIX.has(s)) return;
    if (s.length >= min && W.VALID.has(s)) found.add(s);
    for (let j = 0; j < N; j++) if (!(used & (1 << j)) && adjacent(i, j, n)) dfs(j, used | (1 << j), s);
  };
  for (let i = 0; i < N; i++) dfs(i, 1 << i, '');
  return found;
}
const BOARDS = {
  4: { min: 3, vowels: [5, 7], target: 40 },
  5: { min: 4, vowels: [8, 11], target: 60 },
};
function makeGrid(n = rint(5) < 2 ? 5 : 4) { // about 2 rounds in 5 get a big board
  const B = BOARDS[n];
  let best = null;
  for (let t = 0; t < 40; t++) {
    const cells = Array.from({ length: n * n }, () => { const ch = GRID_BAG[rint(GRID_BAG.length)]; return ch === 'q' ? 'qu' : ch; });
    const vowels = cells.filter(c => VOWEL.test(c)).length;
    if (vowels < B.vowels[0] || vowels > B.vowels[1]) continue;
    const words = solveGrid(cells, n, B.min);
    const common = [...words].filter(w => W.COMMON.has(w));
    const g = { n, min: B.min, cells, words, common };
    if (common.length >= B.target) return g;
    if (!best || common.length > best.common.length) best = g;
  }
  return best;
}
const GRID_PTS = [0, 0, 0, 10, 20, 40, 70, 110, 160];
const gridScore = w => GRID_PTS[Math.min(w.length, 8)] + (w.length > 8 ? (w.length - 8) * 40 : 0);
const lettergrid = {
  key: 'lettergrid', title: 'Letter Grid', tag: 'trace words in a grid', seconds: 120,
  howto: 'Drag through touching letters to spell words of 3+ letters (4+ on a big board). Diagonals count. Longer words score way more.',
  setup: () => makeGrid(),
  init: () => ({ found: [] }),
  view: (sh, st, reveal) => ({
    n: sh.n, min: sh.min, cells: sh.cells, found: st.found, total: sh.common.length,
    best: reveal ? sh.common.filter(w => !st.found.includes(w)).sort((a, b) => b.length - a.length).slice(0, 8) : null,
  }),
  act(sh, st, m) {
    if (m.a !== 'word' || !Array.isArray(m.path)) return;
    const path = m.path.map(n => n | 0);
    if (path.some(i => i < 0 || i >= sh.cells.length) || new Set(path).size !== path.length) return;
    for (let k = 1; k < path.length; k++) if (!adjacent(path[k - 1], path[k], sh.n)) return;
    const w = path.map(i => sh.cells[i]).join('');
    if (w.length < sh.min) return { flash: `${sh.min}+ letters` };
    if (st.found.includes(w)) return { flash: 'Already found' };
    if (!sh.words.has(w)) return { flash: `${w.toUpperCase()}? Not a word` };
    st.found.push(w);
    return { points: gridScore(w), flash: `${w.toUpperCase()} +${gridScore(w)}` };
  },
  timeUp: () => 0,
  progress: (sh, st) => ({ text: `${st.found.length} word${st.found.length === 1 ? "" : "s"}`, pct: Math.min(1, st.found.length / 25) }),
};

// ---------- Globe Hunt: guess the secret country, hints show how far away you are
const globe = {
  key: 'globe', title: 'Globe Hunt', tag: 'find the secret country', seconds: 150,
  howto: 'Find the secret country. Each guess shows how far it is from the target and heats up on the map. Neighbors show 0 km.',
  setup: () => ({ target: G.TARGETS[rint(G.TARGETS.length)] }),
  init: () => ({ guesses: [], found: false }),
  view: (sh, st, reveal) => ({
    guesses: st.guesses, found: st.found,
    target: reveal || st.found ? { id: sh.target, name: G.COUNTRIES[sh.target].name } : null,
  }),
  act(sh, st, m, ctx) {
    if (m.a !== 'guess') return;
    const id = Number(m.id);
    const c = G.COUNTRIES[id];
    if (!Number.isInteger(id) || !c) return;
    if (st.guesses.some(g => g.id === id)) return { flash: 'Already guessed' };
    const km = id === sh.target ? 0 : G.distanceKm(id, sh.target);
    st.guesses.push({ id, name: c.name, km, hit: id === sh.target });
    if (id === sh.target) {
      st.found = true;
      return { done: true, points: 300 + Math.max(0, 12 - st.guesses.length) * 30 + ctx.bonus(400), flash: `${c.name}! Found it` };
    }
    return { flash: km === 0 ? `${c.name} touches it!` : `${c.name}: ${km.toLocaleString('en-US')} km` };
  },
  timeUp(sh, st) {
    if (!st.guesses.length) return 0;
    const closest = Math.min(...st.guesses.map(g => g.km));
    return Math.max(0, Math.round(200 - closest / 25));
  },
  progress(sh, st) {
    if (st.found) return { text: `Found in ${st.guesses.length}`, pct: 1 };
    if (!st.guesses.length) return { text: 'No guesses yet', pct: 0 };
    const closest = Math.min(...st.guesses.map(g => g.km));
    return { text: `${st.guesses.length} guesses · closest ${closest.toLocaleString('en-US')} km`, pct: Math.max(0.05, 1 - closest / 8000) * 0.9 };
  },
};

// ---------- Rare Find: name things in a category; rarer answers score more, one hidden jackpot
const TIERS = { c: { name: 'Common', pts: 10 }, u: { name: 'Uncommon', pts: 25 }, r: { name: 'Rare', pts: 50 }, d: { name: 'Deep cut', pts: 100 } };
const JACKPOT_PTS = 300;
const norm = s => {
  let k = String(s).toLowerCase().replace(/&/g, 'and').normalize('NFD').replace(/[^a-z]/g, '');
  if (k.length > 3 && k.endsWith('s')) k = k.slice(0, -1); // plurals match singulars
  return k;
};
// Typo distance: insert, delete, change, or swap two neighbouring letters each cost 1
function editDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}
// How many typos a word of this length may have: about one in three letters
const typoAllowance = len => (len <= 3 ? 0 : len <= 5 ? 1 : Math.round(len * 0.34));
const CATEGORIES = D.CATEGORIES.map(cat => {
  const answers = [], lookup = new Map();
  for (const tier of Object.keys(TIERS)) {
    for (const entry of cat[tier].split(',')) {
      const names = entry.split('|').map(s => s.trim()).filter(Boolean);
      const a = { name: names[0], tier, jackpot: names[0] === cat.jackpot };
      answers.push(a);
      for (const n of names) if (!lookup.has(norm(n))) lookup.set(norm(n), a);
    }
  }
  return { prompt: cat.prompt, answers, lookup };
});
function matchAnswer(cat, guess) {
  const k = norm(guess);
  if (k.length < 2) return null;
  if (cat.lookup.has(k)) return cat.lookup.get(k);
  // It's a thinking game, not a spelling test: autocorrect to the closest answer.
  // Rank by typos, then by matching first letter; if still tied, don't guess.
  let best = null, bestScore = Infinity, tie = false;
  for (const [key, a] of cat.lookup) {
    const max = typoAllowance(Math.min(k.length, key.length));
    if (!max) continue;
    const d = editDistance(k, key, max);
    if (d > max) continue;
    const score = d * 2 + (k[0] === key[0] ? 0 : 1);
    if (score < bestScore) { best = a; bestScore = score; tie = false; } else if (score === bestScore && a !== best) tie = true;
  }
  return best && !tie ? best : null;
}
const nextCategory = picker(CATEGORIES);
const rarefind = {
  key: 'rarefind', title: 'Rare Find', tag: 'name rare answers in a category', seconds: 90,
  howto: 'Name as many as you can. Common answers score a little, rare ones a lot. One secret answer is the jackpot.',
  setup: () => ({ cat: nextCategory() }),
  init: () => ({ found: [] }),
  view(sh, st, reveal) {
    const got = new Set(st.found);
    const out = {
      prompt: sh.cat.prompt,
      found: st.found.map(n => { const a = sh.cat.answers.find(x => x.name === n); return { name: a.name, tier: a.tier, jackpot: a.jackpot }; }),
    };
    if (reveal) {
      const jp = sh.cat.answers.find(a => a.jackpot);
      out.jackpot = jp ? jp.name : null;
      out.missed = sh.cat.answers.filter(a => a.tier === 'd' && !got.has(a.name) && !a.jackpot).sort(() => Math.random() - 0.5).slice(0, 6).map(a => a.name);
    }
    return out;
  },
  act(sh, st, m) {
    if (m.a !== 'answer') return;
    const guess = String(m.text || '').slice(0, 40);
    const a = matchAnswer(sh.cat, guess);
    if (!a) return { flash: `Not on the list` };
    if (st.found.includes(a.name)) return { flash: `Already have ${a.name}` };
    st.found.push(a.name);
    const t = TIERS[a.tier];
    if (a.jackpot) return { points: t.pts + JACKPOT_PTS, flash: `💎 JACKPOT! ${a.name} +${t.pts + JACKPOT_PTS}` };
    return { points: t.pts, flash: `${t.name}: ${a.name} +${t.pts}` };
  },
  timeUp: () => 0,
  progress(sh, st) {
    const tiers = st.found.map(n => sh.cat.answers.find(a => a.name === n));
    const deep = tiers.filter(a => a.tier === 'd').length;
    const jp = tiers.some(a => a.jackpot);
    return { text: `${st.found.length} answer${st.found.length === 1 ? '' : 's'}${deep ? ` · ${deep} deep cut${deep === 1 ? '' : 's'}` : ''}${jp ? ' · 💎' : ''}`, pct: Math.min(1, st.found.length / 20) };
  },
};

const GAMES = { wordhunt, linkfour, sudoku, quickmath, scramble, memory, hive, lettergrid, globe, rarefind };
module.exports = { GAMES, ORDER: Object.keys(GAMES), shuffle, _test: { markGuess, sudokuOk, makeSudoku, makeHive, makeGrid, solveGrid, adjacent, CATEGORIES, matchAnswer, norm } };
