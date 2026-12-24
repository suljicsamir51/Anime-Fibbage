const express = require('express'), http = require('http'), { Server } = require('socket.io');
const anime = require('./anime');
const app = express(), server = http.createServer(app), io = new Server(server);
app.get('/qr.js', (req, res) => res.sendFile(require.resolve('qrcode-generator')));
app.use(express.static(__dirname + '/public'));
const rooms = new Map();
const validCid = c => typeof c === 'string' && /^[a-f0-9]{32}$/.test(c);
// kad su svi spojeni igrači poslali, ne čekaj istek vremena
function maybeChoose(room) {
  const on = [...room.players].filter(([, p]) => p.on);
  if (room.phase === 'submit' && room.paused == null && room.fakes.size && on.length && on.every(([k]) => room.fakes.has(k))) return choose(room);
  sync(room);
}
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);

function view(room, cid) {
  const admin = cid === room.admin, me = room.players.get(cid), reveal = room.phase === 'reveal' || room.phase === 'end';
  return {
    code: admin && room.hideCode ? null : room.code, admin, phase: room.phase, round: room.round, paused: room.paused != null,
    left: room.paused ?? Math.max(0, room.endsAt - Date.now()), settings: room.settings, locked: room.locked, hideCode: room.hideCode,
    question: room.q?.text, questionSource: room.q?.source, questionSourceLabel: room.q?.sourceLabel, total: room.total, source: anime.getSource(), loaded: anime.pool.size,
    players: [...room.players].map(([id, p]) => ({ id: admin ? id : undefined, name: p.name, score: p.score, on: p.on, sent: room.fakes.has(id) })),
    adminScore: room.adminScore, chatScore: [...room.players.values()].reduce((sum, p) => sum + p.score, room.leftScore), mine: room.fakes.get(cid)?.anime.title, me: me?.name,
    options: ['choose', 'reveal'].includes(room.phase) ? room.options.map(o => ({
      title: o.anime.title.replace(/\s*\((19|20)\d\d\)/g, ''), poster: o.anime.poster,
      ...(reveal && { correct: o.correct, author: o.author, picked: o.anime.id === room.picked, score: o.anime.score, rank: o.anime.rank })
    })) : [],
    history: room.history
  };
}
function sync(room) {
  room.touched = Date.now();
  for (const s of io.sockets.sockets.values()) if (s.data.code === room.code) s.emit('state', view(room, s.data.cid));
}
function timer(room, ms, fn) {
  clearTimeout(room.t); room.after = fn; room.endsAt = Date.now() + ms; room.paused = null;
  room.t = setTimeout(fn, ms);
}
function stop(room) { clearTimeout(room.t); room.endsAt = 0; room.paused = null; }
function startRound(room, repeat) {
  const q = anime.question(room.used);
  if (!q) return 'The anime list is still loading. Try again in a few seconds.';
  if (!repeat) room.round++;
  room.used.add(q.answer.id);
  Object.assign(room, { q, phase: 'submit', fakes: new Map(), options: [], picked: null });
  room.total = room.settings.seconds * 1000;
  timer(room, room.total, () => choose(room));
  sync(room);
}
function choose(room) {
  stop(room);
  const fakes = shuffle([...room.fakes.values()]).slice(0, 3);
  const taken = new Set([room.q.answer.id, ...[...room.fakes.values()].map(f => f.anime.id)]);
  // random popuna: najmanje 1 fake, najviše onoliko koliko ima igrača (do 3)
  const need = Math.max(1, Math.min(3, room.players.size));
  for (const a of shuffle([...anime.pool.values()])) {
    if (fakes.length >= need) break;
    if (!taken.has(a.id)) fakes.push({ anime: a, author: 'Random' });
  }
  room.options = shuffle([{ anime: room.q.answer, correct: true }, ...fakes]);
  room.phase = 'choose'; sync(room);
}
function pick(room, i) {
  const o = room.options[i];
  if (room.paused != null) return { error: 'Resume the game first.' };
  if (room.phase !== 'choose' || !o) return;
  room.picked = o.anime.id; room.phase = 'reveal';
  let result = 'Nobody scored';
  if (o.correct) { room.adminScore += 1000; result = 'Host +1000'; }
  else { const p = room.players.get(o.cid); if (p) { p.score += 1000; result = `Chat +1000 (${p.name})`; } }
  room.history.push({ round: room.round, question: room.q.text, answer: room.q.answer.title, picked: o.anime.title, result, source: room.q.source });
  if (room.settings.auto) timer(room, room.total = 15000, () => next(room));
  sync(room);
}
function next(room) {
  if (room.round >= room.settings.rounds) { stop(room); room.phase = 'end'; return sync(room); }
  return startRound(room);
}
function reset(room) {
  stop(room); room.adminScore = room.leftScore = 0; room.players.forEach(p => p.score = 0);
  Object.assign(room, { phase: 'lobby', round: 0, history: [], q: null, options: [], fakes: new Map(), pending: new Set(), used: new Set() });
}

function command(room, a, v) {
  const s = room.settings;
  if (a === 'start' && ['lobby', 'end'].includes(room.phase)) {
    if (!room.players.size) return 'You need at least one player.';
    reset(room); return startRound(room);
  }
  if (a === 'next' && room.phase === 'reveal' && room.paused == null) return next(room);
  if (a === 'pause' && room.endsAt && room.paused == null) { room.paused = Math.max(0, room.endsAt - Date.now()); clearTimeout(room.t); }
  if (a === 'resume' && room.paused != null) timer(room, room.paused, room.after);
  else if (a === 'resume') return;
  if (['restart', 'skip'].includes(a) && ['submit', 'choose'].includes(room.phase)) {
    if (a === 'skip') { room.history.push({ round: room.round, question: room.q.text, result: 'Skipped' }); return next(room); }
    return startRound(room, true);
  }
  if (a === 'end') { stop(room); room.phase = 'end'; }
  if (a === 'reset') { room.adminScore = room.leftScore = 0; room.players.forEach(p => p.score = 0); }
  if (a === 'lobby') reset(room);
  if (a === 'lock') room.locked = !room.locked;
  if (a === 'code') room.hideCode = !room.hideCode;
  if (['lateJoin', 'auto', 'sound', 'anim'].includes(a)) s[a] = !s[a];
  if (a === 'rounds' && [5, 10].includes(+v)) s.rounds = +v;
  if (a === 'seconds' && [30, 45, 60, 90].includes(+v)) s.seconds = +v;
  if (a === 'debounce' && [150, 250, 400].includes(+v)) s.debounce = +v;
  if (a === 'emojis' && [0, 5, 10, 20].includes(+v)) s.emojis = +v;
  if (a === 'kick' && room.players.has(v)) {
    room.banned.add(v); room.banned.add('n:' + room.players.get(v).name.toLowerCase());
    room.players.delete(v); room.fakes.delete(v);
    for (const x of io.sockets.sockets.values()) if (x.data.code === room.code && x.data.cid === v) { x.data.code = null; x.emit('kicked'); }
    return maybeChoose(room);
  }
  sync(room);
}

io.on('connection', socket => {
  const on = (ev, fn) => socket.on(ev, async (d, ack) => {
    if (typeof ack !== 'function') return;
    try { ack(await fn(d || {}) || {}); } catch (e) { console.error(e); ack({ error: 'Server error.' }); }
  });
  const enter = (room, cid) => { socket.data = { code: room.code, cid }; setImmediate(sync, room); return { code: room.code }; };
  const current = () => rooms.get(socket.data.code);

  on('create', ({ cid }) => {
    if (!validCid(cid)) return { error: 'Invalid request.' };
    if (rooms.size >= 200) return { error: 'The server is full.' };
    let code; do code = Math.random().toString(36).slice(2, 7).toUpperCase(); while (rooms.has(code) || code.length < 5);
    const room = { code, admin: cid, players: new Map(), banned: new Set(), locked: false, hideCode: false,
      settings: { rounds: 5, seconds: 45, debounce: 250, emojis: 10, lateJoin: true, auto: false, sound: true, anim: true } };
    reset(room); rooms.set(code, room);
    return enter(room, cid);
  });
  on('join', ({ cid, code, name }) => {
    const room = rooms.get(String(code).toUpperCase());
    if (!room) return { error: 'That room doesn’t exist.', gone: true };
    if (!validCid(cid)) return { error: 'Invalid request.' };
    if (cid === room.admin) return enter(room, cid);
    name = String(name || '').trim().slice(0, 20);
    let p = room.players.get(cid);
    if (room.banned.has(cid) || (!p && room.banned.has('n:' + name.toLowerCase()))) return { error: 'You were removed from this room.', gone: true };
    if (!p) {
      if (!name) return { error: 'Enter a username.' };
      if (room.locked) return { error: 'This room is locked.' };
      if (room.players.size >= 25) return { error: 'The room is full (25/25).' };
      if (room.phase !== 'lobby' && !room.settings.lateJoin) return { error: 'Joining mid-game is turned off.' };
      if ([...room.players.values()].some(x => x.name.toLowerCase() === name.toLowerCase())) return { error: 'That username is taken.' };
      room.players.set(cid, p = { name, score: 0 });
    }
    p.on = true;
    return enter(room, cid);
  });
  on('cmd', ({ a, v }) => {
    const room = current();
    if (!room || socket.data.cid !== room.admin) return { error: 'Only the host can do that.' };
    if (a === 'pick') return pick(room, v);
    const error = command(room, a, v);
    return error && { error };
  });
  // igrač izlazi iz sobe, a ako izlazi host, soba se gasi za sve
  on('leave', () => {
    const room = current(), cid = socket.data.cid;
    if (!room) return;
    const host = cid === room.admin;
    for (const x of io.sockets.sockets.values()) {
      if (x.data.code !== room.code || (!host && x.data.cid !== cid)) continue;
      x.data.code = null;
      if (x !== socket) x.emit('left', { closed: host });
    }
    if (host) { stop(room); rooms.delete(room.code); return; }
    room.leftScore += room.players.get(cid)?.score || 0; // bodovi ostaju chatu
    room.players.delete(cid); room.fakes.delete(cid);
    maybeChoose(room);
  });
  let last = 0;
  on('search', async ({ q }) => {
    if (!current() || Date.now() - last < 120) return { list: [] };
    last = Date.now();
    return { list: (await anime.search(q)).map(({ id, title, year, poster }) => ({ id, title, year, poster })) };
  });
  on('submit', async ({ id, q }) => {
    const room = current(), cid = socket.data.cid;
    const open = () => room && room.phase === 'submit' && room.paused == null && room.players.has(cid);
    if (!open()) return { error: 'You can’t submit right now.' };
    if (room.fakes.has(cid) || room.pending.has(cid)) return { error: 'You already submitted an answer.' };
    const round = room.q; room.pending.add(cid);
    try {
      const numericId = Number(id);
      const a = anime.get(numericId) || (await anime.search(q)).find(x => x.id === numericId);
      if (!open() || room.q !== round) return { error: 'Time’s up.' };
      if (!a) return { error: 'Unknown anime.' };
      if (a.id === room.q.answer.id) return { error: 'That’s the correct answer. Pick a different one.' };
      if ([...room.fakes.values()].some(f => f.anime.id === a.id)) return { error: 'Someone already picked that anime.' };
      room.fakes.set(cid, { anime: a, author: room.players.get(cid).name, cid });
      maybeChoose(room);
    } finally { room.pending.delete(cid); }
  });
  let lastReact = 0;
  on('react', ({ e }) => {
    const room = current(), cid = socket.data.cid;
    if (!room || !['😂', '🔥', '😱', '👏', '🤔', '💜'].includes(e) || Date.now() - lastReact < 700) return;
    if (cid !== room.admin && !room.players.has(cid)) return;
    lastReact = Date.now();
    for (const x of io.sockets.sockets.values()) if (x.data.code === room.code) x.emit('react', { e, name: room.players.get(cid)?.name || 'Host' });
  });
  socket.on('disconnect', () => {
    const room = current(), p = room?.players.get(socket.data.cid);
    if (p) { p.on = [...io.sockets.sockets.values()].some(s => s.data.code === room.code && s.data.cid === socket.data.cid); maybeChoose(room); }
  });
});
// brisanje soba u kojima 2 sata nema nikakve aktivnosti
setInterval(() => rooms.forEach((r, c) => { if (Date.now() - r.touched > 72e5) { stop(r); rooms.delete(c); } }), 6e5);
anime.load();
server.listen(process.env.PORT || 3000, () => console.log('Server running'));
