# Anime Fibbage
Bez baze podataka: sobe i bodovi su u RAM-u servera. Anime podaci dolaze sa Jikan (MAL) API-ja, a ako on ne radi, sa AniList-a. Ako ne rade ni jedan ni drugi, koristi se `data/anime.json` (uploaduj i folder `data`). Izvor rezervne baze: [anime-offline-database](https://github.com/manami-project/anime-offline-database), licenca ODbL 1.0.

## Lokalno
Instaliraj Node.js 18+, zatim `npm install` i `npm start`, pa otvori http://localhost:3000

## GitHub
Napravi novi repository i uploaduj sve fajlove i folder `public` (bez `node_modules`). `server.js` mora biti u korijenu.

## Render
New > Web Service > poveži repository. Runtime: Node. Build: `npm install`. Start: `npm start`. Koristi samo 1 instancu.
Svaki novi commit pokreće deploy (i briše aktivne sobe).

## Igra
Streamer klikne "Kreiraj sobu" i šalje igračima link `https://tvoja-app.onrender.com/?room=KOD`.
Streamer i admin ekran su vezani za browser u kojem je soba kreirana.

## Bodovanje
Dva tima: Host protiv Chata. Bodovi chata su zbir bodova svih igrača u sobi. Godine se ne prikazuju na karticama s odgovorima.

## Update: Anime Fibbage refresh

- Anime lookup now searches the local catalogue immediately and ranks exact/prefix title matches first. Remote fallback searches no longer wait behind the long-running catalogue import queue.
- Search starts after two characters and uses a shorter response delay.
- The answer reveal is faster and uses a flip-style card animation with distinct correct (green) and incorrect (red) states.
- Replaced harsh oscillator beeps with short, softer synthesized UI chimes.
- The host can use **Back to lobby** after a finished match; this clears the round history and scores while keeping the room and players.
- Refreshed the layout, scoreboard, lobby, cards, timer, and host settings panel with a dark purple/orange visual theme.

## Nove sitnice
Emoji reakcije, obavijesti o ulasku/izlasku, avatari, napredak slanja odgovora, lično gašenje zvuka, kopiranje linka, pretraga strelicama, najbolji blefer na kraju, latice i animacije.

## Update: manje štekanja, izlazak iz sobe, cozy izgled

- Najviše 10 emojija na ekranu. Host u Settings može izabrati 0, 5, 10 ili 20.
- Dugme ✨ gore desno gasi animacije samo na tvom uređaju.
- Igrač ima **Leave room**, host ima **Close room** (gasi sobu za sve). Bodovi igrača koji izađe ostaju chatu.
- Manje animacija, bez blura i 3D nagiba karti, pri otkrivanju se mijenja samo jedna karta, brža pretraga na serveru.

## Pitanja i provjera izvora

- `data/questions.json` sadrži 45 ručno pripremljena, teža anime pitanja. Baza uključuje 25 pozicija sa MyAnimeList Top Anime liste za snapshot od 23. decembra 2026, popularnost, omiljene likove i provjerene industrijske rekorde. Svako pitanje ima ID odgovora iz offline kataloga i izvor koji se prikazuje igračima/hostu tokom runde. Izvori mogu biti MyAnimeList, Guinness World Records, Parrot Analytics i drugi relevantni izdavači.
- Nakon što se potroše ručno pripremljena pitanja, igra nastavlja koristiti automatska pitanja o najbolje ocijenjenim animeima iz MAL/AniList kataloga.
- Prije objave pokreni `node provjera.js`. Skripta provjerava da li svaki odgovor postoji u offline katalogu i da li svaki unos ima tekst, naziv izvora i HTTPS link. Pitanja koja koriste dnevni MAL ranking imaju datum snapshot-a u tekstu jer se pozicije mijenjaju.
- Offline katalog sadrži 3.000 anime unosa; online API-ji se koriste za osvježavanje i dodatnu pretragu.
