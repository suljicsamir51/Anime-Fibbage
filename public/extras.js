// Sitnice: atmosfera, reakcije, obavijesti, tastatura. Igra radi i bez ovog fajla.
(() => {
const el = (tag, props = {}, parent = document.body) => parent.appendChild(Object.assign(document.createElement(tag), props));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || (S && !S.settings.anim);
const faces = ['🦊','🐼','🐸','🐙','🦉','🐺','🐯','🐰','🐲','🦄','🐧','🐱'];
const face = n => faces[[...n].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7) % faces.length];

const petals = el('div', { id: 'petals', ariaHidden: 'true' });
for (let i = 0; i < 16; i++) el('i', {}, petals).style.cssText = `left:${(i * 61) % 100}%;animation-duration:${11 + i % 7 * 2}s;animation-delay:-${i * 1.7}s;scale:${.6 + (i % 4) / 6}`;

const toasts = el('div', { id: 'toasts', role: 'status' });
const toast = text => { const t = el('p', { textContent: text }, toasts); setTimeout(() => t.remove(), 3200); while (toasts.children.length > 3) toasts.firstChild.remove(); };

const mute = el('button', { id: 'mute', type: 'button' });
const label = () => { mute.textContent = localStorage.mute ? '🔇' : '🔊'; mute.ariaLabel = localStorage.mute ? 'Turn my sound on' : 'Mute my sound'; };
mute.onclick = () => { localStorage.mute = localStorage.mute ? '' : '1'; label(); }; label();

const progress = el('div', { id: 'progress', hidden: true }); $('question').after(progress);
const reacts = el('div', { id: 'reacts' }); $('stage').after(reacts);
for (const e of ['😂','🔥','😱','👏','🤔','💜']) el('button', { type: 'button', textContent: e, ariaLabel: 'React ' + e, onclick: () => socket.emit('react', { e }, () => {}) }, reacts);
socket.on('react', ({ e, name }) => {
  const f = el('div', { className: 'float', textContent: e });
  el('small', { textContent: name }, f); f.style.left = 8 + Math.random() * 80 + '%';
  setTimeout(() => f.remove(), 2600);
});

let prev, dealTimer;
socket.on('state', s => {
  if (prev && prev.code === s.code) {
    const before = prev.players.map(p => p.name), now = s.players.map(p => p.name);
    now.filter(n => !before.includes(n)).forEach(n => toast(`${face(n)} ${n} joined`));
    before.filter(n => !now.includes(n)).forEach(n => toast(`${n} left the room`));
  }
  if (prev?.phase !== s.phase) {
    document.body.classList.add('deal'); clearTimeout(dealTimer);
    dealTimer = setTimeout(() => document.body.classList.remove('deal'), 900);
    if (s.phase === 'submit' && !s.admin) navigator.vibrate?.(60);
    if (prev) scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  }
  const sent = s.players.filter(p => p.sent).length, total = s.players.filter(p => p.on).length;
  progress.hidden = s.phase !== 'submit';
  progress.innerHTML = `<span>${sent} of ${total} bluffs locked in</span><i style="--w:${total ? Math.min(1, sent / total) * 100 : 0}%"></i>`;
  document.body.classList.toggle('calm', !s.settings.anim);
  reacts.hidden = false; prev = s;
});

// avatari i dugme za link
const watch = (id, fn) => new MutationObserver(fn).observe($(id), { childList: true });
watch('lobby', () => {
  $('lobby').querySelectorAll('.chips span').forEach(c => c.dataset.face = face(c.textContent));
  const box = $('lobby').querySelector('.join strong');
  if (box) el('button', { type: 'button', textContent: 'Copy invite link', onclick: async () => {
    try { await navigator.clipboard.writeText(`${location.origin}/?room=${S.code}`); toast('Invite link copied'); }
    catch { toast('Couldn’t copy. Share the room code instead.'); }
  } }, box.parentElement);
});

// bodovi se odbrojavaju
const last = {};
watch('versus', () => $('versus').querySelectorAll('.team').forEach(t => {
  const b = t.querySelector('b'), key = t.classList.contains('host') ? 'host' : 'chat', to = +b.textContent, from = last[key] ?? to;
  last[key] = to;
  if (to <= from || calm()) return;
  t.classList.add('bump'); let start;
  const step = now => { start ??= now; const p = Math.min(1, (now - start) / 800); b.textContent = Math.round(from + (to - from) * p); if (p < 1) requestAnimationFrame(step); };
  b.textContent = from; requestAnimationFrame(step);
}));

// poruka kad se otkriju sve karte
let announced;
watch('stage', () => {
  if (!S || S.phase !== 'reveal' || $('stage').querySelector('.wait') || announced === S.round) return;
  announced = S.round;
  const pick = S.options.find(o => o.picked);
  if (!pick) return;
  if (!S.admin && !pick.correct && pick.author === S.me) toast('🎉 You fooled the host! +1000');
  else toast(pick.correct ? '🎯 The host found the right answer' : `🃏 ${pick.author} fooled the host`);
  const won = h => h.result?.startsWith('Host') ? 'Host' : h.result?.startsWith('Chat') ? 'Chat' : '';
  const side = won(S.history.at(-1) || {}); let n = 0;
  while (side && n < S.history.length && won(S.history.at(-1 - n)) === side) n++;
  if (n > 1) toast(`🔥 ${side}: ${n} in a row`);
});

// nagrada na kraju
watch('winner', () => {
  const banner = $('winner').querySelector('.banner'); if (!banner) return;
  const count = {};
  S.history.forEach(h => { const n = h.result?.match(/^Chat \+\d+ \((.*)\)$/)?.[1]; if (n) count[n] = (count[n] || 0) + 1; });
  const best = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  if (best) el('small', { textContent: `🏆 Best bluffer: ${best[0]} (fooled the host ${best[1]}×)` }, banner);
});

// pretraga tastaturom i indikator
$('q').addEventListener('input', () => { if ($('q').value.trim().length > 1) $('results').innerHTML = '<p class="loading">Searching…</p>'; });
$('search').addEventListener('keydown', e => {
  const list = [...$('results').querySelectorAll('button')], i = list.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' && list.length) { e.preventDefault(); list[Math.min(i + 1, list.length - 1)].focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); (list[i - 1] || $('q')).focus(); }
  if (e.key === 'Escape') { $('q').value = ''; $('results').innerHTML = ''; $('q').focus(); }
  if (e.key === 'Enter' && e.target === $('q')) list[0]?.focus();
});

// 3D nagib karte pod mišem
if (matchMedia('(hover: hover)').matches) {
  $('stage').addEventListener('pointermove', e => {
    const c = e.target.closest('button.card'); if (!c || calm()) return;
    const r = c.getBoundingClientRect();
    c.style.transform = `perspective(800px) rotateY(${((e.clientX - r.left) / r.width - .5) * 9}deg) rotateX(${(.5 - (e.clientY - r.top) / r.height) * 9}deg) translateY(-6px)`;
  });
  $('stage').addEventListener('pointerout', e => { const c = e.target.closest('button.card'); if (c && !c.contains(e.relatedTarget)) c.style.transform = ''; });
}
document.addEventListener('error', e => { if (e.target.tagName === 'IMG') { e.target.removeAttribute('src'); e.target.classList.add('noimg'); } }, true);
setInterval(() => { const t = $('time').textContent; document.title = t && S?.phase === 'submit' ? `${t}s · Anime Fibbage` : 'Anime Fibbage'; }, 500);
})();
