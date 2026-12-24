const $ = id => document.getElementById(id), socket = io();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const cid = localStorage.cid || (localStorage.cid = rnd());
let code = new URLSearchParams(location.search).get('room') || '', S, end = 0, deb, audio, lastPhase, lastSec;
$('code').value = code; $('name').value = localStorage.name || '';
const still = () => !!localStorage.lite || !S?.settings.anim || matchMedia('(prefers-reduced-motion: reduce)').matches;
const msg = t => { $('msg').textContent = t || ''; };
const send = (ev, data, cb) => socket.emit(ev, data, r => { msg(r.error); cb?.(r); });
function home() {
  code = ''; S = null; lastPhase = lastSec = undefined; clearInterval(flip);
  history.replaceState(0, '', '/'); $('q').value = ''; $('results').innerHTML = '';
  $('home').hidden = false; $('game').hidden = true;
  document.dispatchEvent(new Event('leftroom'));
}
function entered(r) {
  if (r.code) { code = r.code; history.replaceState(0, '', '?room=' + code); }
  else { if (r.gone) home(); $('home').hidden = !!S; }
}
function tone(freq, start, duration, volume = .035, type = 'sine') {
  if (!audio) return;
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, audio.currentTime + start);
  gain.gain.setValueAtTime(.0001, audio.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(volume, audio.currentTime + start + .025);
  gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + start + duration);
  osc.connect(gain).connect(audio.destination); osc.start(audio.currentTime + start); osc.stop(audio.currentTime + start + duration + .03);
}
function beep(kind = 'tap') {
  if (!audio || !S?.settings.sound || localStorage.mute) return;
  const sounds = {
    tap: [[660, 0, .11, .025], [880, .045, .14, .018]],
    reveal: [[523, 0, .2, .025], [659, .08, .24, .025], [784, .16, .34, .025]],
    card: [[440, 0, .12, .018], [587, .05, .16, .02]],
    tick: [[740, 0, .07, .012]],
    success: [[523, 0, .2, .025], [659, .1, .24, .025], [784, .2, .4, .03]]
  };
  (sounds[kind] || sounds.tap).forEach(([f, t, d, v]) => tone(f, t, d, v));
}
document.addEventListener('pointerdown', () => { audio ||= new AudioContext(); });
socket.on('connect', () => {
  $('load').hidden = true; msg();
  if (code && localStorage.name !== undefined) send('join', { cid, code, name: localStorage.name }, entered);
  else $('home').hidden = false;
});
socket.on('disconnect', () => { $('load').hidden = false; });
socket.on('kicked', () => { home(); msg('The host removed you from the room.'); });
socket.on('left', ({ closed }) => { home(); if (closed) msg('The host closed the room.'); });
function leave() {
  const text = S.admin ? 'Close the room? Everyone will be sent out.' : 'Leave this room?';
  if (confirm(text)) send('leave', {}, r => { if (!r.error) home(); });
}
$('create').onclick = () => { localStorage.name ??= ''; send('create', { cid }, entered); };
$('join').onclick = () => { localStorage.name = $('name').value.trim(); send('join', { cid, code: $('code').value.trim(), name: localStorage.name }, entered); };

$('q').oninput = () => {
  clearTimeout(deb); $('results').innerHTML = '';
  const q = $('q').value.trim();
  if (q.length < 2) return;
  deb = setTimeout(() => send('search', { q }, r => {
    if (q !== $('q').value.trim()) return;
    $('results').innerHTML = (r.list || []).map(a => `<button data-id="${a.id}"><img src="${esc(a.poster)}" alt="" loading="lazy" decoding="async"><span>${esc(a.title)}<small>${a.year || ''}</small></span></button>`).join('') || '<p>No matches. Try another title.</p>';
  }), Math.min(250, S?.settings.debounce || 250));
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const { a, v, id } = b.dataset;
  if ('leave' in b.dataset) return leave();
  if (id) send('submit', { id: +id, q: $('q').value }, r => { if (!r.error) beep('tap'); });
  if (a) { if (['kick', 'end', 'reset', 'lobby', 'skip', 'restart'].includes(a) && !confirm('Are you sure?')) return; send('cmd', { a, v: a === 'pick' ? +v : v }); }
});
document.addEventListener('change', e => { if (e.target.dataset.s) send('cmd', { a: e.target.dataset.s, v: e.target.value }); });

const btn = (a, label, v = '') => `<button data-a="${a}" data-v="${v}">${label}</button>`;
const select = (key, list, unit) => `<select data-s="${key}">${list.map(x => `<option value="${x}" ${S.settings[key] === x ? 'selected' : ''}>${x} ${unit}</option>`).join('')}</select>`;
// update the DOM only when content changes, to avoid flicker
const put = (el, html) => { if (el._h !== html) el.innerHTML = el._h = html; };
// mijenja samo karte koje su se promijenile, da se posteri ne učitavaju iznova
function putCards(el, cards) {
  if (el.children.length !== cards.length) el.innerHTML = cards.join('');
  else cards.forEach((html, i) => { if (el._c[i] !== html) el.children[i].outerHTML = html; });
  el._c = cards;
}
let shown = 0, flip, open = {};
document.addEventListener('toggle', e => { if (e.target.id) open[e.target.id] = e.target.open; }, true);
const fold = (id, title, body) => `<details id="${id}" ${open[id] ? 'open' : ''}><summary>${title}</summary>${body}</details>`;
function join(s) {
  if (!s.code) return '<h3>Room code is hidden</h3>';
  const url = `${location.origin}/?room=${s.code}`, qr = qrcode(0, 'M');
  qr.addData(url); qr.make();
  return `<div class="qr">${qr.createSvgTag({ cellSize: 6, margin: 12, scalable: true })}</div><div><p>Scan the code or open ${esc(location.host)}</p><strong>${s.code}</strong></div>`;
}
function reveal(s) {
  const first = lastPhase === undefined;
  clearInterval(flip);
  shown = first || still() ? s.options.length : 0;
  if (shown < s.options.length) flip = setInterval(() => {
    if (S.paused) return;
    shown++; const last = shown >= S.options.length;
    beep(last ? 'success' : 'card');
    if (last) clearInterval(flip);
    render();
  }, 650);
}
socket.on('state', s => {
  if (s.phase === 'reveal' && lastPhase !== 'reveal') { S = s; reveal(s); }
  if (s.phase !== 'reveal') clearInterval(flip);
  S = s; end = Date.now() + s.left;
  if (s.phase !== lastPhase) { msg(); $('q').value = ''; $('results').innerHTML = ''; if (s.phase === 'reveal') beep('reveal'); else if (s.phase === 'choose') beep('tap'); lastPhase = s.phase; }
  render();
});
function render() {
  const s = S, hiding = s.phase === 'reveal' && shown < s.options.length;
  $('home').hidden = true; $('game').hidden = false; $('game').className = `${still() ? '' : 'anim'} ${s.admin ? 'host' : ''} ${s.phase}`;
  put($('top'), `<span>Room <b>${s.code || 'hidden'}</b></span><span>Round <b>${s.round}/${s.settings.rounds}</b></span><span>Players <b>${s.players.length}/25</b></span>${s.paused ? '<span class="paused">Paused</span>' : ''}<button type="button" class="leave" data-leave>${s.admin ? 'Close room' : 'Leave room'}</button>`);
  $('question').textContent = s.phase === 'lobby' ? (s.admin ? 'Waiting for players' : `Hi ${s.me}, waiting for the host`) : s.phase === 'end' ? 'Game over' : s.question;
  $('proof').hidden = !s.questionSource || !['submit', 'choose', 'reveal'].includes(s.phase);
  $('proof').innerHTML = s.questionSource ? `Fact check: <a href="${esc(s.questionSource)}" target="_blank" rel="noopener noreferrer">${esc(s.questionSourceLabel || 'Open source')}</a>` : '';
  $('search').hidden = !(s.phase === 'submit' && !s.admin && !s.mine && !s.paused);
  put($('lobby'), s.phase === 'lobby' ? `${s.admin ? `<div class="join">${join(s)}</div>` : ''}<div class="chips">${s.players.map(p => `<span>${esc(p.name)}</span>`).join('')}</div>` : '');
  const ranked = [...s.players].sort((a, b) => b.score - a.score), place = p => 1 + ranked.filter(x => x.score > p.score).length;
  put($('podium'), s.phase === 'end' ? ranked.slice(0, 3).map((p, i) => `<div class="step s${i + 1}"><b>${esc(p.name)}</b><span>${p.score}</span><i>${place(p)}</i></div>`).join('') + '<div class="confetti">' + Array.from({ length: 24 }, (_, i) => `<u style="--x:${(i * 37) % 100};--d:${(i % 10) / 3}s;--h:${i * 47}"></u>`).join('') + '</div>' : '');
  const order = s.options.map((o, i) => i).sort((a, b) => !!s.options[a].correct - !!s.options[b].correct);
  putCards($('stage'), s.phase === 'submit' && s.mine ? [`<p class="sent">Locked in: <b>${esc(s.mine)}</b></p>`] : s.options.map((o, i) => {
    const up = s.phase === 'reveal' && order.indexOf(i) < shown, fresh = up && order.indexOf(i) === shown - 1;
    const can = s.admin && s.phase === 'choose';
    return `<${can ? 'button data-a="pick" data-v="' + i + '"' : 'div'} class="card ${up && o.correct ? 'correct' : ''} ${up && !o.correct ? 'incorrect' : ''} ${fresh ? 'fresh' : ''} ${o.picked ? 'picked' : ''}"><img src="${esc(o.poster)}" alt="" decoding="async"><h3>${esc(o.title)}</h3>${
      up ? `<p>${{ jikan: 'MAL', anilist: 'AniList', offline: 'Score' }[s.source]} ${o.score || '?'}, rank #${o.rank || '?'}</p><p>${o.correct ? 'Correct answer' : 'Bluff by ' + esc(o.author)}</p>${o.picked ? '<p class="tag">Host\'s pick</p>' : ''}`
      : s.phase === 'reveal' ? `<p class="wait">?</p>${o.picked ? '<p class="tag">Host\'s pick</p>' : ''}` : ''}</${can ? 'button' : 'div'}>`;
  }));
  const t = s.settings, playing = ['submit', 'choose', 'reveal'].includes(s.phase);
  const sw = (key, label, on) => `<button class="switch" role="switch" aria-checked="${!!on}" data-a="${key}">${label}<i></i></button>`;
  const row = (label, key, list, unit) => `<label>${label}${select(key, list, unit)}</label>`;
  put($('admin'), !s.admin ? '' : [
    s.phase === 'lobby' ? btn('start', 'Start game') : s.phase === 'end' ? btn('start', 'Play again') + btn('lobby', 'Back to lobby') : '',
    s.phase === 'reveal' ? btn('next', s.round >= t.rounds ? 'Show winner' : 'Next round') : '',
    playing ? btn(s.paused ? 'resume' : 'pause', s.paused ? 'Resume' : 'Pause') : '',
    fold('opts', '⚙ Settings', `<div class="panel">
      ${row('Rounds', 'rounds', [5, 10], 'rounds')}${row('Answer time', 'seconds', [30, 45, 60, 90], 'sec')}${row('Search response', 'debounce', [150, 250, 400], 'ms')}${row('Max emojis on screen', 'emojis', [0, 5, 10, 20], '')}
      ${sw('lateJoin', 'Allow late join', t.lateJoin)}${sw('auto', 'Auto next round', t.auto)}${sw('sound', 'Sound', t.sound)}${sw('anim', 'Animations', t.anim)}
      ${sw('lock', 'Lock room', s.locked)}${sw('code', 'Hide room code', s.hideCode)}
      <div class="danger">${['submit', 'choose'].includes(s.phase) ? btn('restart', 'Restart round') + btn('skip', 'Skip question') : ''}${btn('reset', 'Reset scores')}${playing ? btn('end', 'End game') : ''}</div>
      <p>${s.loaded} anime loaded (${s.source})</p></div>`)].join(''));
  if (hiding) return; // scores and history only after the last card
  const host = s.adminScore, chat = s.chatScore, share = host + chat ? Math.round(host / (host + chat) * 100) : 50;
  const lead = host > chat ? 'host' : chat > host ? 'chat' : '';
  const side = (key, label, score) => `<div class="team ${key} ${lead === key ? 'lead' : ''}"><span>${label}</span><b>${score}</b></div>`;
  put($('versus'), s.phase === 'lobby' ? '' : `${side('host', 'Host', host)}<em>VS</em>${side('chat', `Chat (${s.players.length})`, chat)}<div class="meter"><i></i></div>`);
  $('versus').style.setProperty('--share', Math.max(4, Math.min(96, share)) + '%');
  put($('winner'), s.phase !== 'end' ? '' : `<div class="banner ${lead}">${lead === 'host' ? 'Host wins!' : lead === 'chat' ? 'Chat wins!' : 'It’s a draw!'}<small>${host} : ${chat}</small></div>`);
  put($('board'), `<h3>Chat players</h3><table>${[...s.players].sort((a, b) => b.score - a.score).map((p, i) =>
    `<tr><td>${i + 1}. ${esc(p.name)}${p.on ? '' : ' (offline)'}${p.sent && s.phase === 'submit' ? ' ✓' : ''}</td><td>${p.score}</td>${s.admin ? `<td><button class="kick" data-a="kick" data-v="${p.id}" aria-label="Remove ${esc(p.name)}" title="Remove player">✕</button></td>` : ''}</tr>`).join('')}</table>`);
  put($('history'), s.history.length ? fold('hist', 'Round history', s.history.map(h => `<p>${h.round}. ${esc(h.question)} ${h.answer ? `Answer: ${esc(h.answer)}. Picked: ${esc(h.picked)}.` : ''} ${esc(h.result)} ${h.source ? `<a href="${esc(h.source)}" target="_blank" rel="noopener noreferrer">Source</a>` : ''}</p>`).join('')) : '');
}
setInterval(() => {
  const active = S && (S.phase === 'submit' || (S.phase === 'reveal' && S.left));
  const sec = active ? Math.ceil((S.paused ? S.left : Math.max(0, end - Date.now())) / 1000) : '';
  if (sec === lastSec) return;
  $('time').style.setProperty('--p', sec === '' ? 0 : Math.min(100, sec * 1e5 / S.total));
  $('time').textContent = sec; $('time').className = sec && sec <= 10 ? 'low' : '';
  if (sec && sec <= 5 && !S.paused) beep('tick');
  lastSec = sec;
}, 250);
$('home').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') $('join').click(); });
