(() => {
  const $app = document.getElementById('app');
  let ws, S = null, offset = 0, built = '';
  const rows = new Map();      // player id -> leaderboard row elements
  const shown = new Map();     // player id -> score currently displayed (for count-up)
  const seenChips = new Set(); // lobby chips already animated in

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const send = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const sorted = () => [...S.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
    // sessionStorage keeps this TV's room through a refresh, but a new tab gets a new room
    ws.onopen = () => send({ t: 'host', room: sessionStorage.getItem('bf_room'), key: sessionStorage.getItem('bf_key') });
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === 'hosted') { sessionStorage.setItem('bf_room', m.room); sessionStorage.setItem('bf_key', m.key); return; }
      if (m.t !== 'state') return;
      offset = m.now - Date.now();
      S = m;
      window.BBTheme.applyTheme(m.theme);
      render();
    };
    ws.onclose = () => setTimeout(connect, 1500);
  }
  // Free hosting sleeps after 15 quiet minutes; a visit every 5 keeps it awake while the TV is open
  setInterval(() => fetch('/healthz', { cache: 'no-store' }).catch(() => {}), 5 * 60 * 1000);

  const BUILD = {
    lobby: () => `
      <div class="lobby">
        <div class="lobby-left">
          <h1 class="logo">Brain Fart</h1>
          <p class="tag">${S.online ? 'Scan to join, or go to the link and type the code.' : 'Scan to join. Same Wi-Fi as this computer.'}</p>
          <div class="qr"><img id="qr" alt="Join QR code"></div>
          <div class="url">${esc(S.playUrl)}</div>
          <div class="rcode">Code <b>${esc(S.room)}</b></div>
        </div>
        <div class="lobby-right">
          <h2>Players <span id="pc" class="muted"></span></h2>
          <div id="chips" class="chips-tv"></div>
          <div class="lineup" id="lineup"></div>
          <div class="roundsel">Rounds <button data-rounds="-1">−</button><b id="rc"></b><button data-rounds="1">+</button></div>
          <div class="themesel" id="themes"></div>
          <button class="btn" id="startBtn" data-act="start">Start game</button>
          <p class="hint">Space starts. 👑 can also start from their phone.</p>
        </div>
      </div>`,
    intro: () => `
      <div class="intro">
        <div class="kicker">Round ${S.round} of ${S.rounds}</div>
        <h1 class="gtitle pop">${esc(S.game.title)}</h1>
        <p class="howto">${esc(S.game.howto)}</p>
        <div class="count" data-timer="s"></div>
      </div>`,
    play: () => `
      <div class="play">
        <header class="tvbar">
          <div><div class="kicker">Round ${S.round} of ${S.rounds}</div><h2>${esc(S.game.title)}</h2></div>
          <div class="bigtimer" data-timer="m"></div>
        </header>
        <div class="board" id="board"></div>
        <p class="hint">Points land live. Finish faster for a bigger bonus. Join code <b>${esc(S.room)}</b></p>
      </div>`,
    results: () => `
      <div class="results">
        <h1>Round ${S.round} results</h1>
        <div class="board" id="board"></div>
        <p class="hint" style="font-size:1.8vw">Next: <b>${esc(S.next || 'Final scores')}</b> in <span data-timer="s"></span></p>
      </div>`,
    final: () => `<div class="final"><h1>Final scores</h1><div id="fin"></div><button class="btn" data-act="again">Play again</button></div>`,
  };

  const UPDATE = {
    lobby() {
      const chips = document.getElementById('chips');
      chips.innerHTML = S.players.length
        ? S.players.map(p => {
          const isNew = !seenChips.has(p.id); seenChips.add(p.id);
          return `<div class="pchip ${p.connected ? '' : 'off'} ${isNew ? 'new' : ''}"><span class="pdot" style="background:${p.color}"></span>${esc(p.name)}${p.vip ? ' 👑' : ''}<button class="x" data-kick="${p.id}" title="Remove">✕</button></div>`;
        }).join('')
        : '<p class="muted">Waiting for players…</p>';
      document.getElementById('pc').textContent = S.players.length ? `(${S.players.length})` : '';
      document.getElementById('lineup').innerHTML = S.lineup.map(g =>
        `<button class="${g.on ? 'on' : ''}" data-toggle="${g.key}" title="Tap to switch on or off">${esc(g.title)}<small>${esc(g.tag || '')}</small></button>`).join('');
      document.getElementById('rc').textContent = S.rounds;
      document.getElementById('themes').innerHTML = window.BBTheme.THEMES.map(t =>
        `<button class="${t.key === S.theme ? 'on' : ''}" data-theme-pick="${t.key}" title="${esc(t.label)}"><span>${t.icon}</span>${esc(t.label)}</button>`).join('');
      document.getElementById('startBtn').disabled = !S.players.length;
      const qr = document.getElementById('qr');
      if (S.qrReady && qr.dataset.room !== S.room) { qr.dataset.room = S.room; qr.src = `/qr.svg?room=${encodeURIComponent(S.room)}`; }
    },
    play: updateBoard,
    results: updateBoard,
    final() {
      const ps = sorted();
      const pod = (p, n) => p ? `<div class="pod p${n}"><div class="nm"><span class="pdot" style="background:${p.color}"></span>${esc(p.name)}</div><div class="psc">${p.score}</div><div class="blk">${n}</div></div>` : '';
      const hist = S.history || [];
      // Per-game table: one row per player, one column per game, best score per game highlighted
      const tops = hist.map(h => Math.max(0, ...Object.values(h.pts)));
      const table = hist.length ? `
        <table class="breakdown">
          <thead><tr><th></th>${hist.map(h => `<th>${esc(h.title)}</th>`).join('')}<th>Total</th></tr></thead>
          <tbody>${ps.map((p, r) => `<tr>
            <td class="who"><span class="rk">${r + 1}</span><span class="pdot" style="background:${p.color}"></span>${esc(p.name)}</td>
            ${hist.map((h, i) => { const v = h.pts[p.id]; return v == null ? '<td class="na">–</td>' : `<td class="${v > 0 && v === tops[i] ? 'top' : ''}">${v}</td>`; }).join('')}
            <td class="sum">${p.score}</td></tr>`).join('')}</tbody>
        </table>` : '';
      document.getElementById('fin').innerHTML = `
        <div class="podium ${hist.length ? 'short' : ''}">${pod(ps[1], 2)}${pod(ps[0], 1)}${pod(ps[2], 3)}</div>
        ${table || `<div class="rest">${ps.slice(3).map((p, i) => `<div class="pchip">${i + 4}. <span class="pdot" style="background:${p.color}"></span>${esc(p.name)} · ${p.score}</div>`).join('')}</div>`}`;
    },
  };

  function render() {
    const key = `${S.room}:${S.phase}:${S.round}`;
    if (key !== built) {
      built = key;
      rows.clear();
      $app.innerHTML = BUILD[S.phase]();
    }
    if (UPDATE[S.phase]) UPDATE[S.phase]();
    tick();
  }

  function progHTML(p) {
    const g = p.progress;
    if (!g) return '';
    const vis = g.marks && g.marks.length
      ? `<div class="minimarks">${g.marks.map(m => `<div class="mm">${[...m].map(c => `<i class="${c}"></i>`).join('')}</div>`).join('')}</div>`
      : `<div class="pbar"><i style="width:${Math.round(g.pct * 100)}%"></i></div>`;
    return `<div class="ptext">${p.done ? '✓ ' : ''}${esc(g.text)}</div>${vis}`;
  }

  function updateBoard() {
    const board = document.getElementById('board');
    if (!board) return;
    const ps = sorted();
    const H = Math.max(52, Math.min(100, (board.clientHeight || window.innerHeight * .6) / Math.max(ps.length, 1)));
    const seen = new Set();
    ps.forEach((p, i) => {
      seen.add(p.id);
      let r = rows.get(p.id);
      if (!r) {
        const el = document.createElement('div');
        el.className = 'lrow';
        el.innerHTML = '<div class="rank"></div><span class="pdot"></span><div class="pname"></div><div class="prog"></div><div class="rpts"></div><div class="total"></div>';
        el.style.top = `${i * H}px`;
        board.appendChild(el);
        r = { el, rank: el.children[0], dot: el.children[1], name: el.children[2], prog: el.children[3], rpts: el.children[4], total: el.children[5], lastRound: p.roundScore };
        if (!shown.has(p.id)) shown.set(p.id, p.score);
        r.total.textContent = shown.get(p.id);
        rows.set(p.id, r);
      }
      r.target = p.score;
      r.el.style.top = `${i * H}px`;
      r.el.style.height = `${H - 10}px`;
      r.el.classList.toggle('done', !!p.done && S.phase === 'play');
      r.el.classList.toggle('off', !p.connected);
      r.rank.textContent = i + 1;
      r.dot.style.background = p.color;
      r.name.textContent = p.name + (p.connected ? '' : ' (away)');
      const ph = progHTML(p);
      if (r.prog.innerHTML !== ph) r.prog.innerHTML = ph;
      r.rpts.textContent = p.roundScore ? `+${p.roundScore}` : '';
      if (p.roundScore > r.lastRound) { r.rpts.classList.remove('bump'); void r.rpts.offsetWidth; r.rpts.classList.add('bump'); }
      r.lastRound = p.roundScore;
    });
    for (const [id, r] of rows) if (!seen.has(id)) { r.el.remove(); rows.delete(id); }
  }

  // Count scores up smoothly
  (function anim() {
    for (const [id, r] of rows) {
      const t = r.target ?? 0;
      let d = shown.get(id) ?? t;
      if (d !== t) {
        const step = Math.max(1, Math.ceil(Math.abs(t - d) * 0.12));
        d += Math.sign(t - d) * Math.min(step, Math.abs(t - d));
        shown.set(id, d);
        r.total.textContent = d;
      }
    }
    requestAnimationFrame(anim);
  })();

  function tick() {
    if (!S) return;
    const left = Math.max(0, Math.ceil((S.endsAt - (Date.now() + offset)) / 1000));
    document.querySelectorAll('[data-timer]').forEach(el => {
      el.textContent = !S.endsAt ? '' : el.dataset.timer === 'm' ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left;
      el.classList.toggle('low', S.phase === 'play' && left <= 10);
    });
  }
  setInterval(tick, 250);

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }

  document.addEventListener('click', e => {
    const k = e.target.closest('[data-kick]');
    if (k) return send({ t: 'kick', id: k.dataset.kick });
    const tg = e.target.closest('[data-toggle]');
    if (tg) return send({ t: 'toggle', key: tg.dataset.toggle });
    const th = e.target.closest('[data-theme-pick]');
    if (th) return send({ t: 'theme', theme: th.dataset.themePick });
    const rd = e.target.closest('[data-rounds]');
    if (rd) return send({ t: 'rounds', d: Number(rd.dataset.rounds) });
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act;
    if (a === 'fs') return fullscreen();
    if (a === 'end' && !confirm('End the game and show final scores?')) return;
    send({ t: a });
  });
  document.addEventListener('keydown', e => {
    if (!S) return;
    if (e.key === ' ') { e.preventDefault(); if (S.phase === 'lobby') send({ t: 'start' }); else if (S.phase === 'final') send({ t: 'again' }); }
    else if (e.key === 'ArrowRight' || e.key === 'n') send({ t: 'skip' });
    else if (e.key === 'f') fullscreen();
  });
  window.addEventListener('resize', () => { if (S && (S.phase === 'play' || S.phase === 'results')) updateBoard(); });

  connect();
})();
