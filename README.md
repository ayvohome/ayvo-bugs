# Ayvo Bugs 1.0

Website zum Melden von Fehlern, mit eigenem Admin-Panel (`/admin`).

## Was passiert
1. Jemand füllt das Formular aus (`/`). Mit `/?wo=shop` ist der Bereich schon ausgewählt, gut für Links von anderen Seiten (Werte: `BEREICHE` in `src/meldungen.js`).
2. Die Person bekommt eine Nummer und einen geheimen Link. Dort sieht sie Status und Antwort des Teams.
3. Das Team bearbeitet die Meldung in `/admin`.

## Aufbau
- `src/app.js` Routen und Regeln, `src/meldungen.js` Felder und Bildprüfung, `src/seiten.js` Seiten
- `src/auth.js` Login und Sitzung, `src/speicher.js` verschlüsselte Daten (Vercel Blob oder `data/`)
- `public/` CSS und JS, kein Build. `store.css` und `admin.css` sind gleich wie im Marketplace, `bugs.css` ergänzt.

## Sicherheit und Datenschutz
- Texte, Kontakt und Bilder liegen verschlüsselt (AES-256-GCM). Kontakt und Bilder werden 90 Tage nach Abschluss gelöscht.
- IP-Adressen werden nie gespeichert, nur ein Fingerabdruck für höchstens 24 Stunden (Bremse).
- Grenzen: 5 Meldungen pro Stunde und 20 am Tag je Anschluss, 100 pro Stunde und 400 am Tag insgesamt, 5 falsche Passwörter in 15 Minuten.
- Bilder: nur JPG, höchstens 3 mit je 1 MB, Zusatzdaten wie der Standort werden entfernt.

## Variablen
- `APP_SECRET` nie ändern, sonst sind die Daten unlesbar
- `ADMIN_PASSWORD_HASH` von `node scripts/passwort.js "Passwort"`
- `BLOB_READ_WRITE_TOKEN` setzt Vercel

## Starten und prüfen
`npm install`, `npm start` (http://localhost:8099), `npm run check`, `npm test`
