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
  else if (r.gone) home();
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
socket.on('kicked', () => { home(); msg('Admin te izbacio iz sobe.'); });
$('create').onclick = () => { localStorage.name ??= ''; send('create', { cid }, entered); };
$('join').onclick = () => { localStorage.name = $('name').value.trim(); send('join', { cid, code: $('code').value.trim(), name: localStorage.name }, entered); };

$('q').oninput = () => {
  clearTimeout(deb); $('results').innerHTML = '';
  const q = $('q').value.trim();
  if (q.length < 4) return;
  deb = setTimeout(() => send('search', { q }, r => {
    if (q !== $('q').value.trim()) return;
    $('results').innerHTML = (r.list || []).map(a => `<button data-id="${a.id}"><img src="${esc(a.poster)}" alt=""><span>${esc(a.title)} (${a.year || '?'}), MAL ID ${a.id}</span></button>`).join('') || 'Nema rezultata.';
  }), S.settings.debounce);
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const { a, v, id } = b.dataset;
  if (id) send('submit', { id: +id, q: $('q').value }, r => { if (!r.error) beep(700); });
  if (a) { if (['kick', 'end', 'reset', 'skip', 'restart'].includes(a) && !confirm('Sigurno?')) return; send('cmd', { a, v: a === 'pick' ? +v : v }); }
});
document.addEventListener('change', e => { if (e.target.dataset.s) send('cmd', { a: e.target.dataset.s, v: e.target.value }); });

const btn = (a, label, v = '') => `<button data-a="${a}" data-v="${v}">${label}</button>`;
const select = (key, list, unit) => `<select data-s="${key}">${list.map(x => `<option value="${x}" ${S.settings[key] === x ? 'selected' : ''}>${x} ${unit}</option>`).join('')}</select>`;
socket.on('state', s => {
  S = s; end = Date.now() + s.left;
  if (s.phase !== lastPhase) { msg(); $('q').value = ''; $('results').innerHTML = ''; beep(s.phase === 'reveal' ? 900 : 500, .4); lastPhase = s.phase; }
  $('home').hidden = true; $('game').hidden = false; $('game').className = s.settings.anim ? 'anim' : '';
  $('top').textContent = `Soba: ${s.code || 'sakrivena'} | Runda ${s.round}/${s.settings.rounds} | Igrača ${s.players.length}/25${s.paused ? ' | Pauza' : ''}`;
  $('question').textContent = s.phase === 'lobby' ? (s.admin ? 'Čekamo igrače' : `Zdravo ${s.me}, čekamo streamera`) : s.phase === 'end' ? 'Kraj igre' : s.question;
  $('search').hidden = !(s.phase === 'submit' && !s.admin && !s.mine && !s.paused);
  $('stage').innerHTML = s.phase === 'submit' && s.mine ? `Poslano: ${esc(s.mine)}` : s.options.map((o, i) =>
    `<div class="card ${o.correct ? 'correct' : ''} ${o.picked ? 'picked' : ''}"><img src="${esc(o.poster)}" alt=""><h3>${esc(o.title)}</h3><p>${o.year || ''}</p>${
      s.phase === 'reveal' ? `<p>${esc(s.source === 'jikan' ? 'MAL' : 'AniList')} ${o.score || '?'}, rank #${o.rank || '?'}</p><p>${o.correct ? 'Tačan odgovor' : 'Napisao: ' + esc(o.author)}</p>${o.picked ? '<p>Streamerov izbor</p>' : ''}`
      : s.admin ? btn('pick', 'Izaberi', i) : ''}</div>`).join('');
  const t = s.settings, on = x => x ? 'uključeno' : 'isključeno';
  $('admin').innerHTML = !s.admin ? '' : [
    ['lobby', 'end'].includes(s.phase) ? btn('start', 'Start game') : '',
    s.phase === 'reveal' ? btn('next', s.round >= t.rounds ? 'Prikaži pobjednika' : 'Sljedeća runda') : '',
    s.paused ? btn('resume', 'Nastavi') : btn('pause', 'Pauza'), btn('restart', 'Restart runde'), btn('skip', 'Preskoči'), btn('end', 'Završi igru'), btn('reset', 'Resetuj bodove'),
    '<br>', btn('lock', s.locked ? 'Otključaj sobu' : 'Zaključaj sobu'), btn('code', s.hideCode ? 'Prikaži kod' : 'Sakrij kod'),
    btn('lateJoin', 'Late join: ' + on(t.lateJoin)), btn('auto', 'Auto start: ' + on(t.auto)), btn('sound', 'Zvuk: ' + on(t.sound)), btn('anim', 'Animacije: ' + on(t.anim)),
    '<br>', select('rounds', [5, 10], 'rundi'), select('seconds', [30, 45, 60, 90], 's za odgovor'), select('debounce', [500, 700, 1000], 'ms pretraga'),
    `<p>Učitano anime: ${s.loaded}</p>`].join('');
  $('board').innerHTML = `<table><tr><td>Streamer</td><td>${s.adminScore}</td></tr></table><table>${[...s.players].sort((a, b) => b.score - a.score).map((p, i) =>
    `<tr><td>${i + 1}. ${esc(p.name)}${p.on ? '' : ' (offline)'}${p.sent && s.phase === 'submit' ? ' ✓' : ''}</td><td>${p.score}</td>${s.admin ? `<td>${btn('kick', 'Kick', p.id)}</td>` : ''}</tr>`).join('')}</table>`;
  $('history').innerHTML = s.history.length ? '<h3>Historija rundi</h3>' + s.history.map(h => `<p>${h.round}. ${esc(h.question)} ${h.answer ? `Tačno: ${esc(h.answer)}. Izabrano: ${esc(h.picked)}.` : ''} ${esc(h.result)}</p>`).join('') : '';
});
setInterval(() => {
  const active = S && (S.phase === 'submit' || (S.phase === 'reveal' && S.left));
  const sec = active ? Math.ceil((S.paused ? S.left : Math.max(0, end - Date.now())) / 1000) : '';
  $('time').textContent = sec; $('time').className = sec && sec <= 10 ? 'low' : '';
  if (sec !== lastSec && sec && sec <= 5 && !S.paused) beep(440);
  lastSec = sec;
}, 250);
