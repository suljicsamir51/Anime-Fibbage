// Anime podaci: Jikan (MAL), a ako ne radi, AniList. Sve se drži samo u RAM-u.
const offline = require('./data/anime.json'), byId = new Map(offline.map(a => [a.id, a]));
const curatedQuestions = require('./data/questions.json');
const pool = new Map(byId), cache = new Map();
let source = 'offline', api = 'jikan', chain = Promise.resolve();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// jedan zahtjev po jedan, zbog limita API-ja
function queued(fn) {
  const p = chain.then(fn);
  chain = p.catch(() => {}).then(() => sleep(api === 'jikan' ? 1100 : 2200));
  return p;
}
async function json(url, opt = {}) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const jikan = a => ({ id: a.mal_id, title: a.title, alt: [a.title_english, ...(a.title_synonyms || [])].filter(Boolean),
  year: a.year || a.aired?.prop?.from?.year, season: a.season, type: a.type?.toUpperCase(), genres: (a.genres || []).map(g => g.name),
  score: a.score, rank: a.rank, poster: a.images?.jpg?.large_image_url });
const anilist = a => ({ id: a.idMal, title: a.title.romaji, alt: [a.title.english, ...a.synonyms].filter(Boolean),
  year: a.seasonYear || a.startDate.year, season: a.season?.toLowerCase(), type: a.format, genres: a.genres,
  score: a.averageScore / 10, poster: a.coverImage.large });

async function fetchList({ page = 1, q }) {
  if (api === 'jikan') {
    const url = q ? `https://api.jikan.moe/v4/anime?sfw=true&limit=15&q=${encodeURIComponent(q)}`
      : `https://api.jikan.moe/v4/top/anime?sfw=true&page=${page}`;
    return (await json(url)).data.map(jikan);
  }
  const query = `query($page:Int,$q:String){Page(page:$page,perPage:50){media(type:ANIME,isAdult:false,search:$q,sort:${q ? 'SEARCH_MATCH' : 'SCORE_DESC'}){idMal title{romaji english} synonyms seasonYear startDate{year} season format genres averageScore coverImage{large}}}}`;
  const d = await json('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { page, q } }) });
  return d.data.Page.media.filter(a => a.idMal).map(anilist);
}

// Igra odmah radi iz data/anime.json; kad API proradi, prelazi na svježe podatke.
async function load() {
  for (const name of ['jikan', 'anilist']) {
    api = name;
    const fresh = new Map();
    let fails = 0;
    for (let page = 1; page <= (api === 'jikan' ? 120 : 80) && fails < 3;) {
      try {
        const list = await queued(() => fetchList({ page }));
        list.forEach(a => { if (!fresh.has(a.id)) fresh.set(a.id, { ...a, rank: a.rank || fresh.size + 1 }); });
        page++; fails = 0;
        if (fresh.size >= 200) {
          if (source !== api) { pool.clear(); source = api; }
          fresh.forEach((a, id) => pool.set(id, a));
        }
      } catch (e) { console.log('Loading', api, page, e.message); await sleep(5000 * ++fails); }
    }
    if (source === api) return console.log(`Loaded ${pool.size} anime (${source})`);
  }
  console.log('APIs unavailable, using the offline list.');
  setTimeout(load, 6e5);
}

const norm = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const titleCache = new WeakMap();
function titlesOf(a) {
  let t = titleCache.get(a);
  if (!t) titleCache.set(a, t = [a.title, ...a.alt].map(norm));
  return t;
}
async function search(q) {
  q = norm(String(q).slice(0, 80));
  if (q.length < 2) return [];
  const catalog = [...new Map([...byId, ...pool]).values()];
  const score = a => {
    let best = 0;
    for (const t of titlesOf(a)) {
      if (t === q) best = Math.max(best, 1000);
      else if (t.startsWith(q)) best = Math.max(best, 700 - t.length / 10);
      else if (t.includes(q)) best = Math.max(best, 450 - t.indexOf(q) - t.length / 20);
      else {
        const words = t.split(' ');
        if (q.split(' ').every(w => words.some(x => x.startsWith(w)))) best = Math.max(best, 250 - t.length / 20);
      }
    }
    return best;
  };
  const local = catalog.map(a => ({ a, score: score(a) })).filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.a.score || 0) - (a.a.score || 0))
    .slice(0, 15).map(x => x.a);
  // Lokalni katalog se pretražuje odmah. API se poziva samo ako nema lokalnog pogotka,
  // i ne čeka red masovnog učitavanja stotina stranica.
  if (local.length || source === 'offline') return local;
  if (!cache.has(q)) {
    if (cache.size > 500) cache.clear();
    cache.set(q, fetchList({ q }).then(extra => {
      extra.forEach(a => { if (a.id) pool.set(a.id, a); });
      return extra;
    }).catch(() => { cache.delete(q); return []; }));
  }
  return (await cache.get(q)).slice(0, 15);
}

// Pitanje: najbolje ocijenjen anime unutar filtera. Pool se puni po ocjeni, pa je odgovor tačan i dok se još učitava.
function question(used) {
  const curated = curatedQuestions.filter(q => !used.has(q.odgovorId) && byId.has(q.odgovorId));
  if (curated.length) {
    const q = curated[Math.floor(Math.random() * curated.length)];
    return { text: q.pitanje, answer: byId.get(q.odgovorId), source: q.izvor, sourceLabel: q.izvorNaziv, curated: true };
  }
  const all = [...pool.values()].sort((a, b) => (b.score || 0) - (a.score || 0)), options = [];
  for (const a of all) {
    if (!a.year) continue;
    const y = a.year, add = (text, f) => options.push({ text, f });
    add(`from ${y}`, x => x.year === y);
    if (a.type === 'MOVIE') add(`movie from ${y}`, x => x.year === y && x.type === 'MOVIE');
    if (a.type === 'TV') add(`TV series from ${y}`, x => x.year === y && x.type === 'TV');
    if (a.season) add(`from the ${a.season} ${y} season`, x => x.year === y && x.season === a.season);
    a.genres.forEach(g => add(`in the ${g} genre from ${y}`, x => x.year === y && x.genres.includes(g)));
  }
  while (options.length) {
    const o = options.splice(Math.random() * options.length | 0, 1)[0];
    const [best, second] = all.filter(o.f);
    const text = `Which anime ${o.text} has the highest ${{ jikan: 'MAL', anilist: 'AniList', offline: 'average' }[source]} score?`;
    if (second && best.score > second.score && !used.has(best.id)) return { text, answer: best, source: `https://myanimelist.net/anime/${best.id}`, sourceLabel: source === 'anilist' ? 'Anime entry (MyAnimeList); score data from AniList' : 'Anime entry (MyAnimeList)', curated: false };
  }
}
const get = id => pool.get(id) || byId.get(id);
module.exports = { get, pool, load, search, question, getSource: () => source };
