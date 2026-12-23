'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { GAMES, ORDER, shuffle } = require('./games');
const { MAP_JSON } = require('./geo');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const INTRO_MS = 7000;
const RESULTS_MS = 9000;
const MAX_PLAYERS = 12;
const THEMES = ['night', 'sea', 'desert', 'tundra', 'arctic', 'jungle', 'city', 'space', 'halloween'];
const COLORS = ['#ff5d8f', '#ffcc33', '#3ddc97', '#4cc9f0', '#b388ff', '#ff9f1c',
  '#f9f871', '#00f5d4', '#ff8fab', '#9bf6ff', '#a3e635', '#ffc6ff'];

// ---------- Network address the phones will use
function lanIp() {
  if (process.env.HOST_IP) return process.env.HOST_IP;
  const found = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if ((a.family === 'IPv4' || a.family === 4) && !a.internal) found.push({ name, addr: a.address });
    }
  }
  const rank = c =>
    (/^192\.168\./.test(c.addr) ? 3 : /^10\./.test(c.addr) ? 2 : /^172\.(1[6-9]|2\d|3[01])\./.test(c.addr) ? 1 : 0) -
    (/vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Bluetooth/i.test(c.name) ? 5 : 0);
  found.sort((a, b) => rank(b) - rank(a));
  return found[0] ? found[0].addr : 'localhost';
}
const IP = lanIp();
const JOIN_URL = `http://${IP}:${PORT}/play`;
let QR_SVG = '';
QRCode.toString(JOIN_URL, { type: 'svg', margin: 1, color: { dark: '#0b1026', light: '#ffffff' } })
  .then(s => { QR_SVG = s; });

// ---------- Static files
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};
const server = http.createServer((req, res) => {
  let p = new URL(req.url, 'http://x').pathname;
  if (p === '/qr.svg') {
    res.writeHead(200, { 'Content-Type': TYPES['.svg'], 'Cache-Control': 'no-store' });
    return res.end(QR_SVG);
  }
  if (p === '/map.json') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' });
    return res.end(MAP_JSON);
  }
  if (p === '/') p = '/host.html';
  else if (p === '/play' || p === '/play/') p = '/play.html';
  const file = path.join(PUBLIC, path.normalize(p).replace(/^[\\/]+/, ''));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- Room state (one room: the TV)
const room = {
  phase: 'lobby', // lobby | intro | play | results | final
  players: new Map(),
  hosts: new Set(),
  order: [], roundIdx: -1,
  game: null, shared: null,
  endsAt: 0, timer: null,
  history: [], // [{ title, pts: { playerId: points } }] per finished round
  enabled: new Set(ORDER), // games the host left switched on
  rounds: 99, // capped at the number of games switched on, so every game plays by default
  theme: 'night',

};

const safeSend = (ws, s) => { if (ws && ws.readyState === 1) ws.send(s); };
const vipId = () => { for (const p of room.players.values()) if (p.connected) return p.id; return null; };
const rankOf = p => 1 + [...room.players.values()].filter(q => q.score > p.score).length;
const inRound = () => room.game && (room.phase === 'intro' || room.phase === 'play' || room.phase === 'results');

function common() {
  return {
    now: Date.now(), phase: room.phase, endsAt: room.endsAt, theme: room.theme,
    round: room.roundIdx + 1, rounds: room.order.length || roundCount(),
    game: room.game && { key: room.game.key, title: room.game.title, howto: room.game.howto, seconds: room.game.seconds },
  };
}
function hostPayload() {
  const vip = vipId();
  const nextKey = room.phase === 'results' ? room.order[room.roundIdx + 1] : null;
  return JSON.stringify({
    t: 'state', ...common(), joinUrl: JOIN_URL,
    lineup: ORDER.map(k => ({ key: k, title: GAMES[k].title, tag: GAMES[k].tag, on: room.enabled.has(k) })),
    history: room.phase === 'final' ? room.history : null,
    next: nextKey ? GAMES[nextKey].title : null,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, score: p.score, roundScore: p.roundScore,
      connected: p.connected, done: p.done, vip: p.id === vip,
      progress: inRound() && room.phase !== 'intro' && p.st ? room.game.progress(room.shared, p.st) : null,
    })),
  });
}
function playerPayload(p, flash) {
  return JSON.stringify({
    t: 'you', ...common(), flash: flash || null, count: room.players.size,
    breakdown: room.phase === 'final' ? room.history.map(h => {
      const top = Math.max(0, ...Object.values(h.pts));
      const mine = h.pts[p.id];
      return { title: h.title, pts: mine ?? null, best: mine != null && mine > 0 && mine === top };
    }) : null,
    me: { id: p.id, name: p.name, color: p.color, score: p.score, roundScore: p.roundScore, rank: rankOf(p), vip: p.id === vipId(), done: p.done },
    view: inRound() && room.phase !== 'intro' && p.st ? room.game.view(room.shared, p.st, room.phase !== 'play') : null,
  });
}
function sendHosts() { const s = hostPayload(); for (const ws of room.hosts) safeSend(ws, s); }
function sendPlayer(p, flash) { if (p.ws) safeSend(p.ws, playerPayload(p, flash)); }
function broadcast() { sendHosts(); for (const p of room.players.values()) sendPlayer(p); }

// ---------- Game flow
function setPhase(phase, ms, then) {
  clearTimeout(room.timer);
  room.timer = null;
  room.phase = phase;
  room.endsAt = ms ? Date.now() + ms : 0;
  if (ms) room.timer = setTimeout(then, ms);
  broadcast();
}
function prepPlayer(p) { p.st = room.game.init(room.shared); p.done = false; p.roundScore = 0; }
function award(p, pts) {
  pts = Math.round(pts || 0);
  if (!pts) return;
  p.score += pts;
  p.roundScore += pts;
}
const roundCount = () => Math.max(1, Math.min(room.rounds, room.enabled.size));
function startGame() {
  room.order = shuffle([...room.enabled]).slice(0, roundCount());
  room.history = [];
  room.roundIdx = -1;
  for (const p of room.players.values()) { p.score = 0; p.roundScore = 0; }
  nextRound();
}
function nextRound() {
  room.roundIdx++;
  if (room.roundIdx >= room.order.length) return finish();
  room.game = GAMES[room.order[room.roundIdx]];
  room.shared = room.game.setup();
  for (const p of room.players.values()) prepPlayer(p);
  setPhase('intro', INTRO_MS, beginPlay);
}
function beginPlay() { setPhase('play', room.game.seconds * 1000, endRound); }
function endRound() {
  if (room.phase !== 'play') return;
  for (const p of room.players.values()) {
    if (p.st && !p.done) {
      try { award(p, room.game.timeUp(room.shared, p.st)); } catch (e) { console.error(e); }
      p.done = true;
    }
  }
  // Remember everyone's points for this game, for the breakdown at the end
  room.history.push({
    title: room.game.title,
    pts: Object.fromEntries([...room.players.values()].map(p => [p.id, p.roundScore])),
  });
  setPhase('results', RESULTS_MS, nextRound);
}
function finish() { room.game = null; room.shared = null; setPhase('final', 0); }
function toLobby() {
  room.game = null; room.shared = null; room.roundIdx = -1; room.order = [];
  for (const [id, p] of room.players) {
    if (!p.connected) { room.players.delete(id); continue; }
    p.score = 0; p.roundScore = 0; p.st = null; p.done = false;
  }
  setPhase('lobby', 0);
}
function checkAllDone() {
  if (room.phase !== 'play') return;
  const active = [...room.players.values()].filter(p => p.connected && p.st);
  if (active.length && active.every(p => p.done)) {
    clearTimeout(room.timer);
    room.endsAt = Math.min(room.endsAt, Date.now() + 1500);
    room.timer = setTimeout(endRound, 1500);
    sendHosts();
  }
}

// ---------- Messages
function freeColor() {
  const used = new Set([...room.players.values()].map(p => p.color));
  return COLORS.find(c => !used.has(c)) || COLORS[rint(COLORS.length)];
}
function rint(n) { return Math.floor(Math.random() * n); }

function onJoin(ws, m) {
  let p = m.id ? room.players.get(String(m.id)) : null;
  if (!p) {
    const name = String(m.name || '').replace(/[^\p{L}\p{N} _.!?'-]/gu, '').trim().slice(0, 12);
    if (!name) return safeSend(ws, JSON.stringify({ t: 'err', msg: 'Pick a name' }));
    if (room.players.size >= MAX_PLAYERS) return safeSend(ws, JSON.stringify({ t: 'err', msg: 'Game is full' }));
    const used = new Set([...room.players.values()].map(q => q.name.toLowerCase()));
    let nm = name, n = 2;
    while (used.has(nm.toLowerCase())) nm = `${name.slice(0, 10)}${n++}`;
    p = { id: crypto.randomUUID(), name: nm, color: freeColor(), score: 0, roundScore: 0, st: null, done: false, ws: null, connected: false };
    room.players.set(p.id, p);
    if (room.game && (room.phase === 'intro' || room.phase === 'play')) prepPlayer(p);
  }
  if (p.ws && p.ws !== ws) { p.ws.player = null; try { p.ws.close(); } catch { /* gone */ } }
  p.ws = ws;
  p.connected = true;
  ws.player = p;
  safeSend(ws, JSON.stringify({ t: 'joined', id: p.id }));
  broadcast(); // VIP and player count change for everyone
}

function removePlayer(p, notice) {
  if (p.ws) { safeSend(p.ws, JSON.stringify({ t: 'kicked', msg: notice || '' })); p.ws.player = null; }
  room.players.delete(p.id);
  broadcast();
  checkAllDone();
}

function onAct(p, m) {
  if (!p || room.phase !== 'play' || !p.st || p.done) return;
  const ctx = { bonus: max => Math.round((max * Math.max(0, room.endsAt - Date.now())) / (room.game.seconds * 1000)) };
  let res;
  try { res = room.game.act(room.shared, p.st, m, ctx) || {}; } catch (e) { console.error(e); return; }
  award(p, res.points);
  if (res.done) p.done = true;
  sendPlayer(p, res.flash);
  sendHosts();
  checkAllDone();
}

function onMessage(ws, m) {
  const isHost = ws.role === 'host';
  const p = ws.player;
  const isVip = p && p.id === vipId();
  switch (m.t) {
    case 'host': ws.role = 'host'; room.hosts.add(ws); safeSend(ws, hostPayload()); break;
    case 'join': onJoin(ws, m); break;
    case 'leave': if (p) { p.ws = null; removePlayer(p); ws.player = null; } break;
    case 'kick': if (isHost) { const q = room.players.get(String(m.id)); if (q) removePlayer(q, 'Removed by the host'); } break;
    case 'start': if ((isHost || isVip) && room.phase === 'lobby' && room.players.size) startGame(); break;
    case 'toggle':
      if (isHost && room.phase === 'lobby' && GAMES[m.key]) {
        if (room.enabled.has(m.key)) { if (room.enabled.size > 1) room.enabled.delete(m.key); } else room.enabled.add(m.key);
        broadcast();
      }
      break;
    case 'theme':
      if (isHost && THEMES.includes(m.theme)) { room.theme = m.theme; broadcast(); }
      break;
    case 'rounds':
      if (isHost && room.phase === 'lobby') { room.rounds = Math.max(1, Math.min(room.enabled.size, roundCount() + (m.d | 0))); broadcast(); }
      break;
    case 'skip':
      if (!isHost) break;
      if (room.phase === 'intro') beginPlay();
      else if (room.phase === 'play') endRound();
      else if (room.phase === 'results') nextRound();
      break;
    case 'end': if (isHost && room.phase !== 'lobby' && room.phase !== 'final') finish(); break;
    case 'again': if ((isHost || isVip) && room.phase === 'final') toLobby(); break;
    case 'act': onAct(p, m); break;
  }
}

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
wss.on('connection', ws => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m && typeof m === 'object') onMessage(ws, m);
  });
  ws.on('close', () => {
    room.hosts.delete(ws);
    const p = ws.player;
    if (p && p.ws === ws) { p.ws = null; p.connected = false; sendHosts(); checkAllDone(); }
  });
});
// Drop sockets from phones that went to sleep
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.alive === false) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 15000);

server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is busy. Close the other copy or run with PORT=3001.`);
  else console.error(e);
  process.exit(1);
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log('\n  Brain Brawl is running');
    console.log(`  TV screen:   http://localhost:${PORT}`);
    console.log(`  Phones join: ${JOIN_URL}\n`);
    if (process.platform === 'win32' && !process.env.NO_OPEN) {
      require('child_process').exec(`start "" "http://localhost:${PORT}"`);
    }
  });
}

module.exports = { server, room, JOIN_URL };
