# Seismos

Private Web-App fürs iPhone: Aktivität von Campi Flegrei, Vesuv, Ätna, Stromboli und Laacher See aus offenen Messdaten.

- `public/` Oberfläche ohne Framework, Diagramme in `chart.js`
- `src/` Cloudflare Worker: `quellen.js` (Abruf), `cron.js` (Zeitplan), `regeln.js` (Ereignisse), `analyse.js` (Texte), `push.js`, `optionen.js` (Push-Einstellungen je Gerät), `ausfall.js` (veraltete Daten)
- `tools/paket.mjs` packt `public/` beim Bau in den Worker (`src/worker.js`)
- `migrations/` Datenbank (D1), jede Tabelle nach Vulkan getrennt
- `tools/profile.py` holt die Geländehöhen für den Querschnitt (SRTM über NASA GIBS)
- `tools/seed.mjs` lädt Vergangenheitsdaten

`public/staedte.js` enthält die echten bebauten Flächen der Städte (erzeugt mit `tools/staedte.py` aus OpenStreetMap). `public/raum.js` ist die 3D-Ansicht (WebGL ohne Bibliothek), `public/magma.js` enthält die vermuteten Magmaspeicher und die Tiefe des Erdmantels mit Quellen (nur Belegtes, Unbekanntes wird gestrichelt oder nur beschriftet), `public/koerper/` die gemessenen Körper für Ätna und Laacher See (erzeugt mit `tools/magma.py`).

Test: `npm test`. Lokal: `wrangler d1 migrations apply seismos --local`, dann `wrangler dev` mit `ACCESS_CODE=…` in `.dev.vars`.

Benötigte Secrets: `ACCESS_CODE`, `VAPID_PRIVATE` (JWK). Variablen: `VAPID_PUBLIC`, `VAPID_SUBJECT`.

Kartengrundlage: OpenStreetMap, lädt erst beim Öffnen der Karte.

Quellen: INGV (GOSSIP, FDSN/EIDA, Osservatorio Etneo, Osservatorio Vesuviano), Erdbebenstation Bensberg der Universität zu Köln (private Nutzung mit Quellenangabe frei), garr.tv, NASA FIRMS und GIBS. Seismos ist keine amtliche Warnung.

`src/forschung.js` sucht alle drei Monate bei Crossref und Zenodo nach neuen Studien und Messmodellen zu den Magmakammern (nur nach Titel gefiltert). Funde kommen als Push und als Info-Fenster auf der Startseite.

## Tablet in Home Assistant
`/tablet` ist die Querformat-Ansicht ohne Push. Nur diese Adresse darf eingebettet werden. In Home Assistant eine Ansicht vom Typ „Panel (eine Karte)“ anlegen und darin eine Webseiten-Karte:

```yaml
type: iframe
url: https://seismos.ziege-machmaeh.workers.dev/tablet
```

Der Zugangscode wird einmal auf dem Tablet eingegeben. Neue Daten kommen alle zehn Minuten, solange die Ansicht sichtbar ist. Gestaltung: `public/tablet.css`.
