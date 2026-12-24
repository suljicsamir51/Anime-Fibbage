// node provjera.js -> provjerava sva ručno pripremljena pitanja i izvore
// node provjera.js attack titan -> traži naslove u offline katalogu
const anime = require('./anime');
const fs = require('fs');
const opis = a => `ID ${a.id} | ${a.title} (${a.year || '?'}, ${a.type || '?'})`;
(async () => {
  const q = process.argv.slice(2).join(' ');
  if (q) {
    const list = await anime.search(q);
    return console.log(list.length ? list.map(opis).join('\n') : 'Nema u ugrađenoj bazi. Probaj kraći ili drugi naslov.');
  }
  let list;
  try { list = require('./data/questions.json'); } catch (e) { return console.log('Greška u questions.json:', e.message); }
  let errors = 0;
  for (const [i, p] of list.entries()) {
    const a = anime.get(p.odgovorId);
    const valid = p.pitanje && a && /^https:\/\//.test(p.izvor) && p.izvor.includes(String(p.odgovorId));
    if (!valid) errors++;
    console.log(`${i + 1}. ${valid ? 'OK   ' + opis(a) : 'GREŠKA: ' + JSON.stringify(p)}`);
  }
  console.log(`\nUkupno: ${list.length} | Ispravna pitanja: ${list.length - errors} | Greške: ${errors}`);
  if (errors) process.exitCode = 1;
})();
