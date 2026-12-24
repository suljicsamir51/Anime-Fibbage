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
