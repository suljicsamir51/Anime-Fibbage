const $ = id => document.getElementById(id), socket = io();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rnd = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const cid = localStorage.cid || (localStorage.cid = rnd());
let code = new URLSearchParams(location.search).get('room') || '', S, end = 0, deb, audio, lastPhase, lastSec;
$('code').value = code; $('name').value = localStorage.name || '';
const msg = t => { $('msg').textContent = t || ''; };
const send = (ev, data, cb) => socket.emit(ev, data, r => { msg(r.error); cb?.(r); });
function home() { code = ''; S = null; history.replaceState(0, '', '/'); $('home').hidden = false; $('game').hidden = true; }
function entered(r) {
  if (r.code) { code = r.code; history.replaceState(0, '', '?room=' + code); }
  else { if (r.gone) home(); $('home').hidden = !!S; }
}
function beep(f, d = .15) {
  if (!audio || !S?.settings.sound) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = f; g.gain.value = .08; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + d);
}
document.addEventListener('pointerdown', () => { audio ||= new AudioContext(); });
socket.on('connect', () => {
  $('load').hidden = true; msg();
  if (code && localStorage.name !== undefined) send('join', { cid, code, name: localStorage.name }, entered);
  else $('home').hidden = false;
});
socket.on('disconnect', () => { $('load').hidden = false; });
socket.on('kicked', () => { home(); msg('The host removed you from the room.'); });
$('create').onclick = () => { localStorage.name ??= ''; send('create', { cid }, entered); };
$('join').onclick = () => { localStorage.name = $('name').value.trim(); send('join', { cid, code: $('code').value.trim(), name: localStorage.name }, entered); };

$('q').oninput = () => {
  clearTimeout(deb); $('results').innerHTML = '';
  const q = $('q').value.trim();
  if (q.length < 4) return;
  deb = setTimeout(() => send('search', { q }, r => {
    if (q !== $('q').value.trim()) return;
    $('results').innerHTML = (r.list || []).map(a => `<button data-id="${a.id}"><img src="${esc(a.poster)}" alt=""><span>${esc(a.title)}<small>${a.year || ''}</small></span></button>`).join('') || '<p>No matches. Try another title.</p>';
  }), S.settings.debounce);
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const { a, v, id } = b.dataset;
  if (id) send('submit', { id: +id, q: $('q').value }, r => { if (!r.error) beep(700); });
  if (a) { if (['kick', 'end', 'reset', 'skip', 'restart'].includes(a) && !confirm('Are you sure?')) return; send('cmd', { a, v: a === 'pick' ? +v : v }); }
});
document.addEventListener('change', e => { if (e.target.dataset.s) send('cmd', { a: e.target.dataset.s, v: e.target.value }); });

const btn = (a, label, v = '') => `<button data-a="${a}" data-v="${v}">${label}</button>`;
const select = (key, list, unit) => `<select data-s="${key}">${list.map(x => `<option value="${x}" ${S.settings[key] === x ? 'selected' : ''}>${x} ${unit}</option>`).join('')}</select>`;
// update the DOM only when content changes, to avoid flicker
const put = (el, html) => { if (el._h !== html) el.innerHTML = el._h = html; };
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
  shown = first || !s.settings.anim || matchMedia('(prefers-reduced-motion: reduce)').matches ? s.options.length : 0;
  if (shown < s.options.length) flip = setInterval(() => {
    if (S.paused) return;
    shown++; const last = shown >= S.options.length;
    beep(last ? 1050 : 300 + shown * 80, last ? .6 : .15);
    if (last) clearInterval(flip);
    render();
  }, 1500);
}
socket.on('state', s => {
  if (s.phase === 'reveal' && lastPhase !== 'reveal') { S = s; reveal(s); }
  if (s.phase !== 'reveal') clearInterval(flip);
  S = s; end = Date.now() + s.left;
  if (s.phase !== lastPhase) { msg(); $('q').value = ''; $('results').innerHTML = ''; if (s.phase !== 'reveal') beep(500, .4); lastPhase = s.phase; }
  render();
});
function render() {
  const s = S, hiding = s.phase === 'reveal' && shown < s.options.length;
  $('home').hidden = true; $('game').hidden = false; $('game').className = `${s.settings.anim ? 'anim' : ''} ${s.admin ? 'host' : ''} ${s.phase}`;
  $('top').textContent = '';
  $('top').innerHTML = `<span>Room <b>${s.code || 'hidden'}</b></span><span>Round <b>${s.round}/${s.settings.rounds}</b></span><span>Players <b>${s.players.length}/25</b></span>${s.paused ? '<span class="paused">Paused</span>' : ''}`;
  $('question').textContent = s.phase === 'lobby' ? (s.admin ? 'Waiting for players' : `Hi ${s.me}, waiting for the host`) : s.phase === 'end' ? 'Game over' : s.question;
  $('search').hidden = !(s.phase === 'submit' && !s.admin && !s.mine && !s.paused);
  put($('lobby'), s.phase === 'lobby' ? `${s.admin ? `<div class="join">${join(s)}</div>` : ''}<div class="chips">${s.players.map(p => `<span>${esc(p.name)}</span>`).join('')}</div>` : '');
  const ranked = [...s.players].sort((a, b) => b.score - a.score), place = p => 1 + ranked.filter(x => x.score > p.score).length;
  put($('podium'), s.phase === 'end' ? ranked.slice(0, 3).map((p, i) => `<div class="step s${i + 1}"><b>${esc(p.name)}</b><span>${p.score}</span><i>${place(p)}</i></div>`).join('') + '<div class="confetti">' + Array.from({ length: 40 }, (_, i) => `<u style="--x:${(i * 37) % 100};--d:${(i % 10) / 3}s;--h:${i * 47}"></u>`).join('') + '</div>' : '');
  const order = s.options.map((o, i) => i).sort((a, b) => !!s.options[a].correct - !!s.options[b].correct);
  put($('stage'), s.phase === 'submit' && s.mine ? `<p class="sent">Locked in: <b>${esc(s.mine)}</b></p>` : s.options.map((o, i) => {
    const up = s.phase === 'reveal' && order.indexOf(i) < shown, fresh = up && order.indexOf(i) === shown - 1;
    const can = s.admin && s.phase === 'choose';
    return `<${can ? 'button data-a="pick" data-v="' + i + '"' : 'div'} class="card ${up && o.correct ? 'correct' : ''} ${fresh ? 'fresh' : ''} ${o.picked ? 'picked' : ''}"><img src="${esc(o.poster)}" alt=""><h3>${esc(o.title)}</h3><p>${o.year || ''}</p>${
      up ? `<p>${{ jikan: 'MAL', anilist: 'AniList', offline: 'Score' }[s.source]} ${o.score || '?'}, rank #${o.rank || '?'}</p><p>${o.correct ? 'Correct answer' : 'Bluff by ' + esc(o.author)}</p>${o.picked ? '<p class="tag">Host\'s pick</p>' : ''}`
      : s.phase === 'reveal' ? `<p class="wait">?</p>${o.picked ? '<p class="tag">Host\'s pick</p>' : ''}` : ''}</${can ? 'button' : 'div'}>`;
  }).join(''));
  const t = s.settings, playing = ['submit', 'choose', 'reveal'].includes(s.phase);
  const sw = (key, label, on) => `<button class="switch" role="switch" aria-checked="${!!on}" data-a="${key}">${label}<i></i></button>`;
  const row = (label, key, list, unit) => `<label>${label}${select(key, list, unit)}</label>`;
  put($('admin'), !s.admin ? '' : [
    ['lobby', 'end'].includes(s.phase) ? btn('start', s.phase === 'end' ? 'Play again' : 'Start game') : '',
    s.phase === 'reveal' ? btn('next', s.round >= t.rounds ? 'Show winner' : 'Next round') : '',
    playing ? btn(s.paused ? 'resume' : 'pause', s.paused ? 'Resume' : 'Pause') : '',
    fold('opts', '⚙ Settings', `<div class="panel">
      ${row('Rounds', 'rounds', [5, 10], 'rounds')}${row('Answer time', 'seconds', [30, 45, 60, 90], 'sec')}${row('Search delay', 'debounce', [500, 700, 1000], 'ms')}
      ${sw('lateJoin', 'Allow late join', t.lateJoin)}${sw('auto', 'Auto next round', t.auto)}${sw('sound', 'Sound', t.sound)}${sw('anim', 'Animations', t.anim)}
      ${sw('lock', 'Lock room', s.locked)}${sw('code', 'Hide room code', s.hideCode)}
      <div class="danger">${['submit', 'choose'].includes(s.phase) ? btn('restart', 'Restart round') + btn('skip', 'Skip question') : ''}${btn('reset', 'Reset scores')}${playing ? btn('end', 'End game') : ''}</div>
      <p>${s.loaded} anime loaded (${s.source})</p></div>`)].join(''));
  if (hiding) return; // scores and history only after the last card
  put($('board'), `<h3>Scoreboard</h3><table><tr class="streamer"><td>Host</td><td>${s.adminScore}</td>${s.admin ? '<td></td>' : ''}</tr>${[...s.players].sort((a, b) => b.score - a.score).map((p, i) =>
    `<tr><td>${i + 1}. ${esc(p.name)}${p.on ? '' : ' (offline)'}${p.sent && s.phase === 'submit' ? ' ✓' : ''}</td><td>${p.score}</td>${s.admin ? `<td><button class="kick" data-a="kick" data-v="${p.id}" aria-label="Remove ${esc(p.name)}" title="Remove player">✕</button></td>` : ''}</tr>`).join('')}</table>`);
  put($('history'), s.history.length ? fold('hist', 'Round history', s.history.map(h => `<p>${h.round}. ${esc(h.question)} ${h.answer ? `Answer: ${esc(h.answer)}. Picked: ${esc(h.picked)}.` : ''} ${esc(h.result)}</p>`).join('')) : '');
}
setInterval(() => {
  const active = S && (S.phase === 'submit' || (S.phase === 'reveal' && S.left));
  const sec = active ? Math.ceil((S.paused ? S.left : Math.max(0, end - Date.now())) / 1000) : '';
  $('time').style.setProperty('--p', sec === '' ? 0 : Math.min(100, sec * 1e5 / S.total));
  $('time').textContent = sec; $('time').className = sec && sec <= 10 ? 'low' : '';
  if (sec !== lastSec && sec && sec <= 5 && !S.paused) beep(440);
  lastSec = sec;
}, 250);
$('home').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') $('join').click(); });
