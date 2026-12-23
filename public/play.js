(() => {
  const $app = document.getElementById('app');
  const $toast = document.getElementById('toast');
  const $banner = document.getElementById('banner');
  let ws, S = null, offset = 0, L = {}, roundKey = '', toastT;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const act = o => send({ t: 'act', ...o });
  const store = {
    get id() { return localStorage.getItem('bb_id'); }, set id(v) { localStorage.setItem('bb_id', v); },
    get name() { return localStorage.getItem('bb_name') || ''; }, set name(v) { localStorage.setItem('bb_name', v); },
    get room() { return localStorage.getItem('bb_room') || ''; }, set room(v) { localStorage.setItem('bb_room', v); },
    clear() { localStorage.removeItem('bb_id'); localStorage.removeItem('bb_name'); },
  };
  const params = new URLSearchParams(location.search);
  const urlName = params.get('name');
  if (urlName && !store.name) store.name = urlName.slice(0, 12);
  // The QR code carries the room code; a different room means a fresh player
  const urlRoom = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  if (urlRoom && urlRoom !== store.room) { store.room = urlRoom; localStorage.removeItem('bb_id'); }
  window.BB = { esc, act, get L() { return L; }, get S() { return S; }, rerender: () => renderGame(), toast };

  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
    ws.onopen = () => {
      $banner.classList.remove('show');
      if (store.name && store.room) send({ t: 'join', room: store.room, id: store.id, name: store.name });
      else renderJoin();
    };
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'joined') { store.id = m.id; store.room = m.room; }
      else if (m.t === 'err') {
        if (m.code === 'noroom') { localStorage.removeItem('bb_room'); localStorage.removeItem('bb_id'); }
        renderJoin(m.msg);
      }
      else if (m.t === 'kicked') { store.clear(); S = null; renderJoin(m.msg); }
      else if (m.t === 'you') { offset = m.now - Date.now(); onState(m); }
    };
    ws.onclose = () => { $banner.classList.add('show'); setTimeout(connect, 1500); };
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ws && ws.readyState > 1) connect();
  });

  function toast(msg) {
    $toast.textContent = msg;
    $toast.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => $toast.classList.remove('show'), 1400);
  }

  function renderJoin(msg) {
    S = null;
    $app.innerHTML = `<div class="screen center join">
      <h1 class="logo">Brain<br>Fart</h1>
      <form id="jf">
        <input id="rc" class="codein" maxlength="4" placeholder="Code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(store.room)}">
        <input id="nm" maxlength="12" placeholder="Your name" autocomplete="off" value="${esc(store.name)}">
        <button class="btn big">Join</button></form>
      <p class="err">${esc(msg || '')}</p></div>`;
    const nm = document.getElementById('nm'), rc = document.getElementById('rc');
    rc.oninput = () => { rc.value = rc.value.toUpperCase().replace(/[^A-Z]/g, ''); };
    document.getElementById('jf').onsubmit = e => {
      e.preventDefault();
      const code = rc.value.trim(), n = nm.value.trim();
      if (code.length !== 4) { rc.focus(); return toast('Enter the 4-letter code on the TV'); }
      if (!n) { nm.focus(); return; }
      if (code !== store.room) localStorage.removeItem('bb_id');
      store.room = code;
      store.name = n;
      send({ t: 'join', room: code, id: store.id, name: n });
    };
  }

  function onState(m) {
    const key = m.game && ['intro', 'play', 'results'].includes(m.phase) ? `${m.round}:${m.game.key}` : m.phase;
    if (key !== roundKey) { roundKey = key; if (L.t) clearTimeout(L.t); (L.timers || []).forEach(clearTimeout); L = {}; }
    S = m;
    window.BBTheme.applyTheme(m.theme);
    if (m.flash) toast(m.flash);
    render();
  }

  function render() {
    const m = S;
    if (!m) return;
    // Mid-round: keep the page and just refresh the game area (keeps inputs focused)
    if (m.phase === 'play' && L.built === roundKey && document.getElementById('game')) {
      document.getElementById('mypts').textContent = m.me.score;
      renderGame();
      return;
    }
    L.built = m.phase === 'play' ? roundKey : null;
    const top = `<header class="bar"><span class="dot" style="background:${m.me.color}"></span><b>${esc(m.me.name)}</b><span class="sp"></span>${m.phase === 'play' ? '<span class="timer" data-timer="m"></span>' : ''}<span class="pts" id="mypts">${m.me.score}</span></header>`;
    let body = '';
    if (m.phase === 'lobby') {
      body = `<div class="screen center">
        <div class="big-dot" style="background:${m.me.color}"></div>
        <h2>You're in, ${esc(m.me.name)}!</h2>
        <p class="muted">${m.count} player${m.count === 1 ? '' : 's'} here. Watch the TV.</p>
        ${m.me.vip ? '<button class="btn big" data-act="start">Start game</button>' : '<p class="muted">Waiting for the host to start</p>'}
        <button class="link" data-act="leave">Change name</button></div>`;
    } else if (m.phase === 'intro') {
      body = `<div class="screen center"><div class="kicker">Round ${m.round} of ${m.rounds}</div>
        <h1 class="gtitle pop">${esc(m.game.title)}</h1><p class="howto">${esc(m.game.howto)}</p>
        <div class="count" data-timer="s"></div></div>`;
    } else if (m.phase === 'play') {
      body = `<div class="game g-${m.game.key}" id="game"></div>`;
    } else if (m.phase === 'results') {
      body = `<div class="screen center"><div class="kicker">Round ${m.round} done</div>
        <div class="plus pop">+${m.me.roundScore}</div>
        <p>You're <b>#${m.me.rank}</b> with ${m.me.score}</p>
        ${m.view ? `<div class="recap">${recap(m.game.key, m.view)}</div>` : ''}
        <p class="muted">Eyes on the TV</p></div>`;
    } else if (m.phase === 'final') {
      body = `<div class="screen center"><div class="kicker">Final</div>
        <div class="plus pop">#${m.me.rank}</div><p>${m.me.score} points</p>
        ${m.breakdown && m.breakdown.length ? `<div class="mybreak">${m.breakdown.map(b =>
          `<div class="${b.best ? 'best' : ''}"><span>${esc(b.title)}</span><b>${b.pts == null ? '–' : b.pts}${b.best ? ' 🏆' : ''}</b></div>`).join('')}</div>` : ''}
        ${m.me.vip ? '<button class="btn big" data-act="again">Play again</button>' : '<p class="muted">Thanks for playing</p>'}</div>`;
    }
    $app.innerHTML = top + body;
    if (m.phase === 'play') renderGame();
    tick();
  }

  function renderGame() {
    const el = document.getElementById('game');
    if (!el || !S || !S.view || !R[S.game.key]) return;
    R[S.game.key](el, S.view, S);
    el.querySelectorAll(':scope > .donebar').forEach(d => d.remove());
    if (S.me.done) el.insertAdjacentHTML('beforeend', `<div class="donebar">Done! +${S.me.roundScore} this round</div>`);
  }

  function recap(key, v) {
    const chip = (w, ok) => `<span class="chip ${ok ? 'ok' : 'no'}">${esc(w.toUpperCase())}</span>`;
    switch (key) {
      case 'wordhunt': return `<div class="reveal">The word was <b>${esc((v.answer || '').toUpperCase())}</b></div>`;
      case 'linkfour': return v.groups.map(g => `<div class="lgroup lv${g.level}"><b>${esc(g.name)}</b><span>${g.words.map(esc).join(', ')}</span></div>`).join('');
      case 'sudoku': return `<div class="reveal">${v.solved ? 'You solved it' : 'Not solved this time'}</div>`;
      case 'quickmath': return `<div class="reveal">${v.right} right, ${v.wrong} wrong</div>`;
      case 'scramble': return `<div class="chips">${v.results.map(r => chip(r.word, r.ok)).join('')}${(v.remaining || []).map(w => chip(w, false)).join('')}</div>`;
      case 'memory': return `<div class="reveal">You reached level ${v.level}</div>`;
      default: return R[key] && R[key].recap ? R[key].recap(v) : '';
    }
  }

  // ---------- Game renderers
  const R = window.BB.R = {};

  R.wordhunt = (el, v, m) => {
    if (L.n !== v.guesses.length) { L.n = v.guesses.length; L.typed = ''; }
    L.typed = L.typed || '';
    let rows = '';
    for (let r = 0; r < 6; r++) {
      let cells = '';
      const g = v.guesses[r], mk = v.marks[r];
      for (let c = 0; c < 5; c++) {
        if (g) cells += `<div class="tile ${mk[c]}">${g[c]}</div>`;
        else if (r === v.guesses.length && !m.me.done) cells += `<div class="tile ${L.typed[c] ? 'typed' : ''}">${L.typed[c] || ''}</div>`;
        else cells += '<div class="tile"></div>';
      }
      rows += `<div class="wrow">${cells}</div>`;
    }
    const ks = {}, rank = { x: 1, y: 2, g: 3 };
    v.guesses.forEach((g, r) => [...g].forEach((ch, c) => {
      const s = v.marks[r][c];
      if (!ks[ch] || rank[s] > rank[ks[ch]]) ks[ch] = s;
    }));
    const kb = ['qwertyuiop', 'asdfghjkl', '⏎zxcvbnm⌫'].map(row => `<div class="krow">${[...row].map(k =>
      `<button class="key ${ks[k] || ''} ${k === '⏎' || k === '⌫' ? 'wide' : ''}" data-k="${k}">${k === '⏎' ? 'Enter' : k}</button>`).join('')}</div>`).join('');
    el.innerHTML = `<div class="wgrid">${rows}</div>
      ${v.answer ? `<div class="reveal">The word was <b>${esc(v.answer.toUpperCase())}</b></div>` : ''}
      ${m.me.done ? '' : `<div class="kb">${kb}</div>`}`;
    el.onclick = e => {
      const k = e.target.closest('[data-k]')?.dataset.k;
      if (k) whKey(k);
    };
  };
  function whKey(k) {
    if (k === '⌫') L.typed = L.typed.slice(0, -1);
    else if (k === '⏎') {
      if (L.typed.length === 5) act({ a: 'guess', word: L.typed });
      else toast('Five letters, please');
      return;
    } else if (L.typed.length < 5) L.typed += k;
    renderGame();
  }

  R.linkfour = (el, v, m) => {
    if (!L.order || L.order.length !== v.words.length || L.order.some(w => !v.words.includes(w))) L.order = v.words.slice();
    L.sel = (L.sel || []).filter(w => v.words.includes(w));
    const groups = v.groups.map(g => `<div class="lgroup lv${g.level} ${g.missed ? 'missed' : ''}"><b>${esc(g.name)}</b><span>${g.words.map(esc).join(', ')}</span></div>`).join('');
    const tiles = (m.me.done ? [] : L.order).map(w =>
      `<button class="ltile ${L.sel.includes(w) ? 'on' : ''} ${w.length > 8 ? 'long' : ''} ${w.length > 10 ? 'xlong' : ''}" data-w="${esc(w)}">${esc(w)}</button>`).join('');
    const dots = Array.from({ length: 4 }, (_, i) => `<span class="mdot ${i < 4 - v.mistakes ? '' : 'used'}"></span>`).join('');
    el.innerHTML = `${groups}<div class="lgrid">${tiles}</div>
      ${m.me.done ? '' : `<div class="mist">Mistakes left ${dots}</div>
      <div class="row3"><button class="btn ghost" data-b="shuf">Shuffle</button><button class="btn ghost" data-b="clr">Clear</button>
      <button class="btn" data-b="go" ${L.sel.length === 4 ? '' : 'disabled'}>Submit</button></div>`}`;
    el.onclick = e => {
      const w = e.target.closest('[data-w]')?.dataset.w;
      const b = e.target.closest('[data-b]')?.dataset.b;
      if (w) {
        if (L.sel.includes(w)) L.sel = L.sel.filter(x => x !== w);
        else if (L.sel.length < 4) L.sel.push(w);
      } else if (b === 'shuf') L.order = L.order.map(x => [Math.random(), x]).sort((a, c) => a[0] - c[0]).map(x => x[1]);
      else if (b === 'clr') L.sel = [];
      else if (b === 'go' && L.sel.length === 4) { act({ a: 'guess', words: L.sel }); L.sel = []; }
      else return;
      renderGame();
    };
  };

  function sudokuConflicts(g) {
    const bad = new Set();
    const box = i => Math.floor(Math.floor(i / 6) / 2) * 2 + Math.floor((i % 6) / 3);
    for (let a = 0; a < 36; a++) {
      if (!g[a]) continue;
      for (let b = a + 1; b < 36; b++) {
        if (g[a] !== g[b]) continue;
        if (Math.floor(a / 6) === Math.floor(b / 6) || a % 6 === b % 6 || box(a) === box(b)) { bad.add(a); bad.add(b); }
      }
    }
    return bad;
  }
  R.sudoku = (el, v, m) => {
    const g = v.grid, sel = L.sel ?? -1, bad = sudokuConflicts(g);
    let cells = '';
    for (let i = 0; i < 36; i++) {
      const r = Math.floor(i / 6), c = i % 6;
      const cls = ['cell', v.puzzle[i] ? 'given' : '', i === sel ? 'sel' : '', bad.has(i) ? 'bad' : '',
        c === 2 ? 'br' : '', r === 1 || r === 3 ? 'bb' : '', sel >= 0 && g[sel] && g[i] === g[sel] && i !== sel ? 'same' : ''].join(' ');
      cells += `<button class="${cls}" data-i="${i}">${g[i] || ''}</button>`;
    }
    const pad = [1, 2, 3, 4, 5, 6].map(n => `<button class="nkey" data-n="${n}">${n}</button>`).join('') + '<button class="nkey" data-n="0">⌫</button>';
    el.innerHTML = `<div class="sgrid">${cells}</div>${v.solved ? '<div class="reveal">Solved!</div>' : ''}${m.me.done ? '' : `<div class="npad">${pad}</div>`}`;
    el.onclick = e => {
      const t = e.target.closest('[data-i],[data-n]');
      if (!t || m.me.done) return;
      if (t.dataset.i !== undefined) { L.sel = +t.dataset.i; renderGame(); return; }
      if (sel < 0 || v.puzzle[sel]) return;
      const n = +t.dataset.n;
      v.grid[sel] = n;
      act({ a: 'set', i: sel, v: n });
      renderGame();
    };
  };

  R.quickmath = (el, v, m) => {
    if (L.n !== v.n) { L.n = v.n; L.in = ''; L.wait = false; }
    L.in = L.in || '';
    el.innerHTML = `<div class="qm">
      <div class="qstats"><span>✓ ${v.right}</span><span>${v.streak > 1 ? `🔥 ${v.streak}` : ''}</span><span>✗ ${v.wrong}</span></div>
      <div class="q ${v.q.length > 16 ? 'xlong' : v.q.length > 10 ? 'long' : ''}">${esc(v.q)}</div><div class="ans">${L.in || '&nbsp;'}</div>
      ${m.me.done ? '' : `<div class="numpad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}
      <button data-n="del">⌫</button><button data-n="0">0</button><button data-n="ok" class="ok">Go</button></div>`}</div>`;
    el.onclick = e => {
      const n = e.target.closest('[data-n]')?.dataset.n;
      if (n) qmKey(n);
    };
  };
  function qmKey(n) {
    if (L.wait) return;
    if (n === 'del') L.in = L.in.slice(0, -1);
    else if (n === 'ok') { if (L.in) { L.wait = true; act({ a: 'answer', v: L.in }); } return; }
    else if (L.in.length < 5) L.in += n;
    renderGame();
  }

  R.scramble = (el, v, m) => {
    if (L.i !== v.i) { L.i = v.i; L.pick = []; L.sent = false; }
    if (L.sent) { L.pick = []; L.sent = false; }
    const letters = v.letters ? [...v.letters] : [];
    const chips = v.results.map(r => `<span class="chip ${r.ok ? 'ok' : 'no'}">${esc(r.word.toUpperCase())}</span>`).join('');
    el.innerHTML = `<div class="sc">
      ${v.letters && !m.me.done ? `<div class="kicker">Word ${v.i + 1} of ${v.total}</div>
      <div class="slots">${letters.map((_, k) => `<button class="stile" data-s="${k}">${L.pick[k] != null ? letters[L.pick[k]] : ''}</button>`).join('')}</div>
      <div class="pool">${letters.map((ch, k) => `<button class="stile ${L.pick.includes(k) ? 'used' : ''}" data-p="${k}">${ch}</button>`).join('')}</div>
      <div class="row3" style="margin-top:0;width:100%"><button class="btn ghost" data-b="clr">Clear</button><button class="btn ghost" data-b="skip">Skip</button></div>` : ''}
      <div class="chips">${chips}</div></div>`;
    el.onclick = e => {
      const t = e.target.closest('[data-p],[data-s],[data-b]');
      if (!t || m.me.done) return;
      if (t.dataset.p !== undefined) {
        const k = +t.dataset.p;
        if (L.pick.includes(k)) return;
        L.pick.push(k);
        if (L.pick.length === letters.length) {
          L.sent = true;
          act({ a: 'guess', word: L.pick.map(i => letters[i]).join('') });
        }
      } else if (t.dataset.s !== undefined) L.pick.splice(+t.dataset.s, 1);
      else if (t.dataset.b === 'clr') L.pick = [];
      else if (t.dataset.b === 'skip') { act({ a: 'skip' }); return; }
      renderGame();
    };
  };

  R.memory = (el, v, m) => {
    if (L.show !== v.show) {
      L.show = v.show; L.taps = []; L.lock = false; L.showing = true; L.step = -1;
      (L.timers || []).forEach(clearTimeout);
      const redraw = () => { if (S && S.phase === 'play') renderGame(); };
      const lead = v.ordered ? 500 : 0; // short pause so the first square in a sequence isn't missed
      L.timers = v.ordered ? v.cells.map((_, k) => setTimeout(() => { L.step = k; redraw(); }, lead + k * v.stepMs)) : [];
      L.timers.push(setTimeout(() => { L.showing = false; redraw(); }, lead + v.showMs));
      L.t = L.timers[L.timers.length - 1];
    }
    let cells = '';
    for (let i = 0; i < v.size * v.size; i++) {
      const lit = L.showing && (v.ordered ? v.cells[L.step] === i : v.cells.includes(i));
      const tapN = L.taps.indexOf(i);
      const on = L.showing ? lit : tapN >= 0;
      cells += `<button class="mcell ${on ? (L.showing ? 'lit' : 'tap') : ''}" data-c="${i}">${!L.showing && v.ordered && tapN >= 0 ? tapN + 1 : ''}</button>`;
    }
    const status = m.me.done ? '' : L.showing ? (v.ordered ? 'Watch the order…' : 'Watch…') : `${v.ordered ? 'In order! ' : ''}Tap ${v.count - L.taps.length}`;
    el.innerHTML = `<div class="mem">
      <div class="qstats"><span>Level ${v.level}</span><span class="${v.ordered ? 'ordered' : ''}">${status}</span><span>${'♥'.repeat(Math.max(0, v.lives))}</span></div>
      <div class="mgrid" style="grid-template-columns:repeat(${v.size},1fr)">${cells}</div></div>`;
    el.onclick = e => {
      const c = e.target.closest('[data-c]');
      if (!c || L.showing || L.lock || m.me.done) return;
      const i = +c.dataset.c;
      if (L.taps.includes(i)) {
        // In order mode only the last tap can be undone
        if (!v.ordered) L.taps = L.taps.filter(x => x !== i);
        else if (L.taps[L.taps.length - 1] === i) L.taps.pop();
      } else L.taps.push(i);
      if (L.taps.length === v.count) { L.lock = true; act({ a: 'submit', cells: L.taps }); }
      renderGame();
    };
  };

  // ---------- Letter Hive
  R.hive = (el, v, m) => {
    L.typed = L.typed || '';
    if (!L.outer || [...L.outer].sort().join('') !== [...v.outer].sort().join('')) L.outer = v.outer.slice();
    const word = [...L.typed].map(ch => `<span class="${ch === v.center ? 'hc' : ''}">${esc(ch)}</span>`).join('');
    const cell = (ch, x, y, cls) => `<button class="hv ${cls}" data-l="${ch}" style="left:calc(50% + ${x}px - 36px);top:calc(50% + ${y}px - 36px)">${ch}</button>`;
    const ring = L.outer.map((ch, i) => { const a = (i * 60 - 90) * Math.PI / 180; return cell(ch, Math.round(Math.cos(a) * 86), Math.round(Math.sin(a) * 86), ''); }).join('');
    el.innerHTML = `
      ${m.me.done ? '' : `<div class="hiveword">${word || '&nbsp;'}</div>
      <div class="hivewrap">${ring}${cell(v.center, 0, 0, 'center')}</div>
      <div class="row3" style="margin-top:0"><button class="btn ghost" data-b="del">Delete</button><button class="btn ghost" data-b="shuf">Shuffle</button><button class="btn" data-b="go">Enter</button></div>`}
      <div class="kicker" style="text-align:center">${v.found.length} found</div>
      <div class="chips">${[...v.found].reverse().map(w => `<span class="chip ok">${esc(w.toUpperCase())}</span>`).join('')}</div>`;
    el.onclick = e => {
      const l = e.target.closest('[data-l]')?.dataset.l;
      const b = e.target.closest('[data-b]')?.dataset.b;
      if (l) hiveKey(l);
      else if (b) hiveKey(b);
    };
  };
  function hiveKey(k) {
    if (k === 'del') L.typed = L.typed.slice(0, -1);
    else if (k === 'shuf') L.outer = L.outer.map(x => [Math.random(), x]).sort((a, c) => a[0] - c[0]).map(x => x[1]);
    else if (k === 'go') { if (L.typed) { act({ a: 'word', word: L.typed }); L.typed = ''; } }
    else if (L.typed.length < 19) L.typed += k;
    renderGame();
  }
  R.hive.key = e => {
    const v = S.view, k = e.key.toLowerCase();
    if (k.length === 1 && (k === v.center || v.outer.includes(k))) hiveKey(k);
    else if (e.key === 'Backspace') hiveKey('del');
    else if (e.key === 'Enter') hiveKey('go');
  };
  R.hive.recap = v => `<div class="reveal">You found ${v.found.length} word${v.found.length === 1 ? '' : 's'}</div>
    ${v.best && v.best.length ? `<div class="kicker">Some you could have had</div><div class="chips">${v.best.map(w => `<span class="chip no">${esc(w.toUpperCase())}</span>`).join('')}</div>` : ''}`;

  // ---------- Letter Grid (drag to trace)
  const adjCell = (a, b, n) => a !== b && Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs((a % n) - (b % n)) <= 1;
  R.lettergrid = (el, v, m) => {
    L.path = L.path || [];
    el.innerHTML = `<div class="lgword" id="lgw">&nbsp;</div>
      <div class="lgboard ${v.n === 5 ? 'big' : ''}" id="lgb" style="grid-template-columns:repeat(${v.n},1fr)">${v.cells.map((c, i) => `<div class="lgc" data-i="${i}"><span>${c === 'qu' ? 'Qu' : c.toUpperCase()}</span></div>`).join('')}</div>
      <div class="kicker" style="text-align:center">${v.n === 5 ? 'Big board · 4+ letters · ' : ''}${v.found.length} found${m.me.done ? '' : ' · drag across letters'}</div>
      <div class="chips">${[...v.found].reverse().map(w => `<span class="chip ok">${esc(w.toUpperCase())}</span>`).join('')}</div>`;
    const board = el.querySelector('#lgb'), wordEl = el.querySelector('#lgw');
    const paint = () => {
      board.querySelectorAll('.lgc').forEach(c => c.classList.toggle('on', L.path.includes(+c.dataset.i)));
      wordEl.textContent = L.path.map(i => v.cells[i]).join('').toUpperCase() || '\u00a0';
    };
    paint();
    if (m.me.done) return;
    const hit = e => {
      const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.lgc');
      if (!c) return;
      const r = c.getBoundingClientRect();
      if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) > r.width * 0.42) return; // easier diagonals
      const i = +c.dataset.i, p = L.path;
      if (p.includes(i)) { if (p.length >= 2 && p[p.length - 2] === i) p.pop(); }
      else if (!p.length || adjCell(p[p.length - 1], i, v.n)) p.push(i);
      paint();
    };
    board.onpointerdown = e => { e.preventDefault(); try { board.setPointerCapture(e.pointerId); } catch { /* ok */ } L.drag = true; L.path = []; hit(e); };
    board.onpointermove = e => { if (L.drag) hit(e); };
    board.onpointerup = board.onpointercancel = () => {
      if (!L.drag) return;
      L.drag = false;
      const p = L.path;
      L.path = [];
      if (p.map(k => v.cells[k]).join('').length >= v.min) act({ a: 'word', path: p });
      else if (p.length > 1) toast(`${v.min}+ letters`);
      paint();
    };
  };
  R.lettergrid.recap = v => `<div class="reveal">You found ${v.found.length} word${v.found.length === 1 ? '' : 's'}</div>
    ${v.best && v.best.length ? `<div class="kicker">Longest you missed</div><div class="chips">${v.best.map(w => `<span class="chip no">${esc(w.toUpperCase())}</span>`).join('')}</div>` : ''}`;

  // ---------- Globe Hunt
  let MAP = null, mapLoading = false;
  function loadMap() {
    if (MAP || mapLoading) return;
    mapLoading = true;
    fetch('/map.json?v=2').then(r => r.json()).then(j => {
      MAP = j;
      MAP.search = j.countries.map(c => ({ id: c.id, name: c.name, keys: [c.name.toLowerCase(), ...c.aliases] }));
      renderGame();
    }).catch(() => { mapLoading = false; setTimeout(loadMap, 2000); });
  }
  loadMap();
  const heat = km => { // 0 km is red hot, 6000+ km is pale
    const t = Math.min(1, km / 6000), hot = [230, 30, 50], cold = [255, 233, 180];
    return `rgb(${hot.map((h, i) => Math.round(h + (cold[i] - h) * Math.sqrt(t))).join(',')})`;
  };
  const fmtKm = km => km === 0 ? 'touching' : `${km.toLocaleString('en-US')} km`;
  R.globe = (el, v, m) => {
    if (!MAP) { el.innerHTML = '<p class="muted" style="text-align:center">Loading map…</p>'; return; }
    if (!el.querySelector('.globe')) {
      el.innerHTML = `<div class="globe">
        <svg viewBox="0 0 ${MAP.w} ${MAP.h}" class="gmap">${MAP.countries.filter(c => c.d).map(c => `<path d="${c.d}" data-id="${c.id}"/>`).join('')}${
          MAP.countries.filter(c => c.dot).map(c => `<circle class="tiny" cx="${c.dot[0]}" cy="${c.dot[1]}" r="3.2" data-id="${c.id}"/>`).join('')}</svg>
        <div class="gsearch"><input id="gq" placeholder="Type a country" autocomplete="off" autocorrect="off" spellcheck="false"><div class="gsug" id="gsug"></div></div>
        <div class="glist" id="glist"></div></div>`;
      const input = el.querySelector('#gq'), sug = el.querySelector('#gsug');
      const guessed = () => new Set(S.view.guesses.map(g => g.id));
      const suggest = () => {
        const q = input.value.trim().toLowerCase();
        if (!q) { sug.innerHTML = ''; return; }
        const g = guessed();
        const starts = MAP.search.filter(s => !g.has(s.id) && s.keys.some(k => k.startsWith(q)));
        const has = MAP.search.filter(s => !g.has(s.id) && !starts.includes(s) && s.keys.some(k => k.includes(q)));
        sug.innerHTML = [...starts, ...has].slice(0, 5).map(s => `<button data-id="${s.id}">${esc(s.name)}</button>`).join('');
      };
      const pick = id => { act({ a: 'guess', id }); input.value = ''; sug.innerHTML = ''; };
      input.oninput = suggest;
      input.onkeydown = e => { if (e.key === 'Enter') { const b = sug.querySelector('button'); if (b) pick(+b.dataset.id); } };
      sug.onpointerdown = e => e.preventDefault(); // keep the keyboard open
      sug.onclick = e => { const b = e.target.closest('[data-id]'); if (b) { pick(+b.dataset.id); input.focus(); } };
    }
    const gm = new Map(v.guesses.map(g => [g.id, g]));
    el.querySelectorAll('.gmap [data-id]').forEach(p => {
      const id = +p.dataset.id, g = gm.get(id), hit = v.target && v.target.id === id;
      p.style.fill = hit ? '#3ddc97' : g ? heat(g.km) : '';
      if (p.tagName === 'circle') p.setAttribute('r', hit || g ? 6 : 3.2); // tiny countries grow once guessed
    });
    el.querySelector('.gsearch').style.display = m.me.done ? 'none' : '';
    el.querySelector('#glist').innerHTML =
      (v.target ? `<div class="gl hit"><span class="sw" style="background:#3ddc97"></span>${esc(v.target.name)}<b>${v.found ? 'Found!' : 'The answer'}</b></div>` : '') +
      [...v.guesses].filter(g => !g.hit).sort((a, b) => a.km - b.km).map(g =>
        `<div class="gl"><span class="sw" style="background:${heat(g.km)}"></span>${esc(g.name)}<b>${fmtKm(g.km)}</b></div>`).join('');
  };
  R.globe.recap = v => `<div class="reveal">It was <b>${esc(v.target ? v.target.name : '?')}</b></div>
    <div class="reveal muted">${v.found ? `You found it in ${v.guesses.length}` : `${v.guesses.length} guesses`}</div>`;

  // ---------- Rare Find
  const TIER_NAME = { c: 'Common', u: 'Uncommon', r: 'Rare', d: 'Deep cut' };
  const tierChip = a => `<span class="chip t-${a.jackpot ? 'jp' : a.tier}">${a.jackpot ? '💎 ' : ''}${esc(a.name)}</span>`;
  R.rarefind = (el, v, m) => {
    if (!el.querySelector('.rf')) {
      el.innerHTML = `<div class="rf">
        <div class="rfprompt">${esc(v.prompt)}</div>
        <form class="rfform" id="rff"><input id="rfq" placeholder="Type an answer" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"><button class="btn">Go</button></form>
        <div class="rflegend">${Object.entries(TIER_NAME).map(([t, n]) => `<span class="chip t-${t}">${n}</span>`).join('')}<span class="chip t-jp">💎 Jackpot</span></div>
        <div class="kicker" id="rfn" style="text-align:center"></div>
        <div class="chips" id="rflist"></div></div>`;
      const input = el.querySelector('#rfq');
      el.querySelector('#rff').onsubmit = e => {
        e.preventDefault();
        const t = input.value.trim();
        if (t) act({ a: 'answer', text: t });
        input.value = '';
        input.focus();
      };
    }
    el.querySelector('.rfform').style.display = m.me.done ? 'none' : '';
    el.querySelector('#rfn').textContent = `${v.found.length} found`;
    el.querySelector('#rflist').innerHTML = [...v.found].reverse().map(tierChip).join('');
  };
  R.rarefind.recap = v => `<div class="reveal">You found ${v.found.length}</div>
    ${v.jackpot ? `<div class="reveal">The jackpot was <b>💎 ${esc(v.jackpot)}</b></div>` : ''}
    ${v.missed && v.missed.length ? `<div class="kicker">Deep cuts nobody said</div><div class="chips">${v.missed.map(n => `<span class="chip t-d">${esc(n)}</span>`).join('')}</div>` : ''}`;

  // Laptop keyboard support (handy for testing)
  document.addEventListener('keydown', e => {
    if (!S || S.phase !== 'play' || S.me.done || e.target.tagName === 'INPUT') return;
    const k = S.game.key;
    if (k === 'wordhunt') {
      if (/^[a-z]$/i.test(e.key)) whKey(e.key.toLowerCase());
      else if (e.key === 'Backspace') whKey('⌫');
      else if (e.key === 'Enter') whKey('⏎');
    } else if (k === 'quickmath') {
      if (/^\d$/.test(e.key)) qmKey(e.key);
      else if (e.key === 'Backspace') qmKey('del');
      else if (e.key === 'Enter') qmKey('ok');
    } else if (R[k] && R[k].key) R[k].key(e);
  });

  $app.addEventListener('click', e => {
    const a = e.target.closest('[data-act]')?.dataset.act;
    if (!a) return;
    if (a === 'leave') { send({ t: 'leave' }); store.clear(); renderJoin(); }
    else send({ t: a });
  });

  function tick() {
    if (!S) return;
    const left = Math.max(0, Math.ceil((S.endsAt - (Date.now() + offset)) / 1000));
    document.querySelectorAll('[data-timer]').forEach(el => {
      el.textContent = !S.endsAt ? '' : el.dataset.timer === 'm' ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left;
      el.classList.toggle('low', S.phase === 'play' && left <= 10);
    });
  }
  setInterval(tick, 250);

  connect();
})();
