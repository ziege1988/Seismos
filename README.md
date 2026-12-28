# Seismos

Private Web-App fürs iPhone: Aktivität von Campi Flegrei, Vesuv, Ätna und Stromboli aus offenen Messdaten.

- `public/` Oberfläche ohne Framework, Diagramme in `chart.js`
- `src/` Cloudflare Worker: `quellen.js` (Abruf), `cron.js` (Zeitplan), `regeln.js` (Ereignisse), `analyse.js` (Texte), `push.js`, `optionen.js` (Push-Einstellungen je Gerät), `ausfall.js` (veraltete Daten)
- `tools/paket.mjs` packt `public/` beim Bau in den Worker (`src/worker.js`)
- `migrations/` Datenbank (D1), jede Tabelle nach Vulkan getrennt
- `tools/seed.mjs` lädt Vergangenheitsdaten

Test: `npm test`. Lokal: `wrangler d1 migrations apply seismos --local`, dann `wrangler dev` mit `ACCESS_CODE=…` in `.dev.vars`.

Benötigte Secrets: `ACCESS_CODE`, `VAPID_PRIVATE` (JWK). Variablen: `VAPID_PUBLIC`, `VAPID_SUBJECT`.

Kartengrundlage: OpenStreetMap, lädt erst beim Öffnen der Karte.

Quellen: INGV (GOSSIP, FDSN/EIDA, Osservatorio Etneo, Osservatorio Vesuviano), garr.tv, NASA FIRMS und GIBS. Seismos ist keine amtliche Warnung.
