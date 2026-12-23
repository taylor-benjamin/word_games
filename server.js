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
const MAX_ROOMS = 200;
const ROOM_IDLE_MS = 20 * 60 * 1000; // a room with nobody connected is deleted after this
const THEMES = ['night', 'sea', 'desert', 'tundra', 'arctic', 'jungle', 'city', 'space', 'halloween'];
const COLORS = ['#ff5d8f', '#ffcc33', '#3ddc97', '#4cc9f0', '#b388ff', '#ff9f1c',
  '#f9f871', '#00f5d4', '#ff8fab', '#9bf6ff', '#a3e635', '#ffc6ff'];
// Consonants only, so a room code can never spell a word
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

// ---------- Address the phones will use
// On Render, RENDER_EXTERNAL_URL is set automatically. PUBLIC_URL overrides it for any other host.
// At home, it is this computer's Wi-Fi address.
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
const ONLINE = !!(process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL);
const BASE_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://${lanIp()}:${PORT}`).replace(/\/+$/, '');
const PLAY_URL = `${BASE_URL}/play`;
const joinUrl = code => `${PLAY_URL}?room=${code}`;

// ---------- Static files
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = url.pathname;
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (p === '/qr.svg') {
    const room = rooms.get(String(url.searchParams.get('room') || '').toUpperCase());
    if (!room || !room.qr) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES['.svg'], 'Cache-Control': 'no-store' });
    return res.end(room.qr);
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

// ---------- Rooms: one per TV, each with its own code, players and game
const rooms = new Map(); // code -> room

function newCode() {
  for (let tries = 0; tries < 1000; tries++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
function createRoom() {
  if (rooms.size >= MAX_ROOMS) sweepRooms(0);
  if (rooms.size >= MAX_ROOMS) return null;
  const code = newCode();
  if (!code) return null;
  const room = {
    code, key: crypto.randomBytes(16).toString('hex'), // key lets the same TV take its room back after a refresh
    qr: '', lastSeen: Date.now(),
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
  rooms.set(code, room);
  QRCode.toString(joinUrl(code), { type: 'svg', margin: 1, color: { dark: '#0b1026', light: '#ffffff' } })
    .then(s => { room.qr = s; sendHosts(room); });
  return room;
}
const isEmpty = room => !room.hosts.size && ![...room.players.values()].some(p => p.connected);
function sweepRooms(idleMs = ROOM_IDLE_MS) {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (!isEmpty(room)) { room.lastSeen = now; continue; }
    if (now - room.lastSeen >= idleMs) { clearTimeout(room.timer); rooms.delete(code); }
  }
}

const safeSend = (ws, s) => { if (ws && ws.readyState === 1) ws.send(s); };
const vipId = room => { for (const p of room.players.values()) if (p.connected) return p.id; return null; };
const rankOf = (room, p) => 1 + [...room.players.values()].filter(q => q.score > p.score).length;
const inRound = room => room.game && (room.phase === 'intro' || room.phase === 'play' || room.phase === 'results');

function common(room) {
  return {
    now: Date.now(), phase: room.phase, endsAt: room.endsAt, theme: room.theme, room: room.code,
    round: room.roundIdx + 1, rounds: room.order.length || roundCount(room),
    game: room.game && { key: room.game.key, title: room.game.title, howto: room.game.howto, seconds: room.game.seconds },
  };
}
function hostPayload(room) {
  const vip = vipId(room);
  const nextKey = room.phase === 'results' ? room.order[room.roundIdx + 1] : null;
  return JSON.stringify({
    t: 'state', ...common(room), joinUrl: joinUrl(room.code), playUrl: PLAY_URL, qrReady: !!room.qr, online: ONLINE,
    lineup: ORDER.map(k => ({ key: k, title: GAMES[k].title, tag: GAMES[k].tag, on: room.enabled.has(k) })),
    history: room.phase === 'final' ? room.history : null,
    next: nextKey ? GAMES[nextKey].title : null,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, color: p.color, score: p.score, roundScore: p.roundScore,
      connected: p.connected, done: p.done, vip: p.id === vip,
      progress: inRound(room) && room.phase !== 'intro' && p.st ? room.game.progress(room.shared, p.st) : null,
    })),
  });
}
function playerPayload(room, p, flash) {
  return JSON.stringify({
    t: 'you', ...common(room), flash: flash || null, count: room.players.size,
    breakdown: room.phase === 'final' ? room.history.map(h => {
      const top = Math.max(0, ...Object.values(h.pts));
      const mine = h.pts[p.id];
      return { title: h.title, pts: mine ?? null, best: mine != null && mine > 0 && mine === top };
    }) : null,
    me: { id: p.id, name: p.name, color: p.color, score: p.score, roundScore: p.roundScore, rank: rankOf(room, p), vip: p.id === vipId(room), done: p.done },
    view: inRound(room) && room.phase !== 'intro' && p.st ? room.game.view(room.shared, p.st, room.phase !== 'play') : null,
  });
}
function sendHosts(room) { const s = hostPayload(room); for (const ws of room.hosts) safeSend(ws, s); }
function sendPlayer(room, p, flash) { if (p.ws) safeSend(p.ws, playerPayload(room, p, flash)); }
function broadcast(room) { sendHosts(room); for (const p of room.players.values()) sendPlayer(room, p); }

// ---------- Game flow
function setPhase(room, phase, ms, then) {
  clearTimeout(room.timer);
  room.timer = null;
  room.phase = phase;
  room.endsAt = ms ? Date.now() + ms : 0;
  if (ms) room.timer = setTimeout(() => then(room), ms);
  broadcast(room);
}
function prepPlayer(room, p) { p.st = room.game.init(room.shared); p.done = false; p.roundScore = 0; }
function award(p, pts) {
  pts = Math.round(pts || 0);
  if (!pts) return;
  p.score += pts;
  p.roundScore += pts;
}
const roundCount = room => Math.max(1, Math.min(room.rounds, room.enabled.size));
function startGame(room) {
  room.order = shuffle([...room.enabled]).slice(0, roundCount(room));
  room.history = [];
  room.roundIdx = -1;
  for (const p of room.players.values()) { p.score = 0; p.roundScore = 0; }
  nextRound(room);
}
function nextRound(room) {
  room.roundIdx++;
  if (room.roundIdx >= room.order.length) return finish(room);
  room.game = GAMES[room.order[room.roundIdx]];
  room.shared = room.game.setup();
  for (const p of room.players.values()) prepPlayer(room, p);
  setPhase(room, 'intro', INTRO_MS, beginPlay);
}
function beginPlay(room) { setPhase(room, 'play', room.game.seconds * 1000, endRound); }
function endRound(room) {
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
  setPhase(room, 'results', RESULTS_MS, nextRound);
}
function finish(room) { room.game = null; room.shared = null; setPhase(room, 'final', 0); }
function toLobby(room) {
  room.game = null; room.shared = null; room.roundIdx = -1; room.order = [];
  for (const [id, p] of room.players) {
    if (!p.connected) { room.players.delete(id); continue; }
    p.score = 0; p.roundScore = 0; p.st = null; p.done = false;
  }
  setPhase(room, 'lobby', 0);
}
function checkAllDone(room) {
  if (room.phase !== 'play') return;
  const active = [...room.players.values()].filter(p => p.connected && p.st);
  if (active.length && active.every(p => p.done)) {
    clearTimeout(room.timer);
    room.endsAt = Math.min(room.endsAt, Date.now() + 1500);
    room.timer = setTimeout(() => endRound(room), 1500);
    sendHosts(room);
  }
}

// ---------- Messages
function freeColor(room) {
  const used = new Set([...room.players.values()].map(p => p.color));
  return COLORS.find(c => !used.has(c)) || COLORS[rint(COLORS.length)];
}
function rint(n) { return Math.floor(Math.random() * n); }
const err = (ws, msg, code) => safeSend(ws, JSON.stringify({ t: 'err', msg, code: code || null }));

function onHost(ws, m) {
  if (ws.room) return; // this screen already has a room
  let room = rooms.get(String(m.room || '').toUpperCase());
  if (!room || typeof m.key !== 'string' || m.key.length !== room.key.length ||
      !crypto.timingSafeEqual(Buffer.from(m.key), Buffer.from(room.key))) {
    room = createRoom();
    if (!room) return err(ws, 'The server is busy. Try again in a few minutes.');
  }
  ws.role = 'host';
  ws.room = room;
  room.hosts.add(ws);
  safeSend(ws, JSON.stringify({ t: 'hosted', room: room.code, key: room.key }));
  safeSend(ws, hostPayload(room));
}

function onJoin(ws, m) {
  const room = rooms.get(String(m.room || '').toUpperCase().trim());
  if (!room) return err(ws, m.room ? 'No game with that code. Check the TV.' : 'Enter the code on the TV', 'noroom');
  if (ws.room && ws.room !== room) return;
  let p = m.id ? room.players.get(String(m.id)) : null;
  if (!p) {
    const name = String(m.name || '').replace(/[^\p{L}\p{N} _.!?'-]/gu, '').trim().slice(0, 12);
    if (!name) return err(ws, 'Pick a name');
    if (room.players.size >= MAX_PLAYERS) return err(ws, 'Game is full');
    const used = new Set([...room.players.values()].map(q => q.name.toLowerCase()));
    let nm = name, n = 2;
    while (used.has(nm.toLowerCase())) nm = `${name.slice(0, 10)}${n++}`;
    p = { id: crypto.randomUUID(), name: nm, color: freeColor(room), score: 0, roundScore: 0, st: null, done: false, ws: null, connected: false };
    room.players.set(p.id, p);
    if (room.game && (room.phase === 'intro' || room.phase === 'play')) prepPlayer(room, p);
  }
  if (p.ws && p.ws !== ws) { p.ws.player = null; try { p.ws.close(); } catch { /* gone */ } }
  p.ws = ws;
  p.connected = true;
  ws.player = p;
  ws.room = room;
  safeSend(ws, JSON.stringify({ t: 'joined', id: p.id, room: room.code }));
  broadcast(room); // VIP and player count change for everyone
}

function removePlayer(room, p, notice) {
  if (p.ws) { safeSend(p.ws, JSON.stringify({ t: 'kicked', msg: notice || '' })); p.ws.player = null; }
  room.players.delete(p.id);
  broadcast(room);
  checkAllDone(room);
}

function onAct(room, p, m) {
  if (!p || room.phase !== 'play' || !p.st || p.done) return;
  const ctx = { bonus: max => Math.round((max * Math.max(0, room.endsAt - Date.now())) / (room.game.seconds * 1000)) };
  let res;
  try { res = room.game.act(room.shared, p.st, m, ctx) || {}; } catch (e) { console.error(e); return; }
  award(p, res.points);
  if (res.done) p.done = true;
  sendPlayer(room, p, res.flash);
  sendHosts(room);
  checkAllDone(room);
}

function onMessage(ws, m) {
  if (m.t === 'host') return onHost(ws, m);
  if (m.t === 'join') return onJoin(ws, m);
  const room = ws.room;
  if (!room) return;
  const isHost = ws.role === 'host';
  const p = ws.player;
  const isVip = p && p.id === vipId(room);
  switch (m.t) {
    case 'leave': if (p) { p.ws = null; removePlayer(room, p); ws.player = null; ws.room = null; } break;
    case 'kick': if (isHost) { const q = room.players.get(String(m.id)); if (q) removePlayer(room, q, 'Removed by the host'); } break;
    case 'start': if ((isHost || isVip) && room.phase === 'lobby' && room.players.size) startGame(room); break;
    case 'toggle':
      if (isHost && room.phase === 'lobby' && GAMES[m.key]) {
        if (room.enabled.has(m.key)) { if (room.enabled.size > 1) room.enabled.delete(m.key); } else room.enabled.add(m.key);
        broadcast(room);
      }
      break;
    case 'theme':
      if (isHost && THEMES.includes(m.theme)) { room.theme = m.theme; broadcast(room); }
      break;
    case 'rounds':
      if (isHost && room.phase === 'lobby') { room.rounds = Math.max(1, Math.min(room.enabled.size, roundCount(room) + (m.d | 0))); broadcast(room); }
      break;
    case 'skip':
      if (!isHost) break;
      if (room.phase === 'intro') beginPlay(room);
      else if (room.phase === 'play') endRound(room);
      else if (room.phase === 'results') nextRound(room);
      break;
    case 'end': if (isHost && room.phase !== 'lobby' && room.phase !== 'final') finish(room); break;
    case 'again': if ((isHost || isVip) && room.phase === 'final') toLobby(room); break;
    case 'act': if (p) onAct(room, p, m); break;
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
    const room = ws.room;
    if (!room) return;
    room.hosts.delete(ws);
    room.lastSeen = Date.now();
    const p = ws.player;
    if (p && p.ws === ws) { p.ws = null; p.connected = false; sendHosts(room); checkAllDone(room); }
  });
});
// Drop sockets from phones that went to sleep, and rooms nobody is using
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.alive === false) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
  sweepRooms();
}, 15000).unref();

server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is busy. Close the other copy or run with PORT=3001.`);
  else console.error(e);
  process.exit(1);
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log('\n  Brain Fart is running');
    console.log(`  TV screen:   ${ONLINE ? BASE_URL : `http://localhost:${PORT}`}`);
    console.log(`  Phones join: ${PLAY_URL}\n`);
    if (process.platform === 'win32' && !process.env.NO_OPEN && !ONLINE) {
      require('child_process').exec(`start "" "http://localhost:${PORT}"`);
    }
  });
}

module.exports = { server, rooms, PLAY_URL, _sweep: sweepRooms };
