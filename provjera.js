// node provjera.js              -> provjerava sva pitanja iz data/pitanja.json
// node provjera.js attack titan -> traži naslove i pokazuje njihov ID
const anime = require('./anime');
const opis = a => `ID ${a.id} | ${a.title} (${a.year || '?'}, ${a.type || '?'})`;
(async () => {
  const q = process.argv.slice(2).join(' ');
  if (q) {
    const list = await anime.search(q);
    return console.log(list.length ? list.map(opis).join('\n') : 'Nema u ugrađenoj bazi. Probaj kraći ili drugi naslov.');
  }
  let list;
  try { list = require('./data/pitanja.json'); } catch (e) { return console.log('Greška u pitanja.json:', e.message); }
  for (const [i, p] of list.entries()) {
    const a = anime.find(p.odgovor);
    console.log(`${i + 1}. ${!p.pitanje ? 'FALI TEKST PITANJA' : a ? 'OK   ' + opis(a) : 'NIJE PRONAĐEN: ' + p.odgovor}`);
  }
})();
