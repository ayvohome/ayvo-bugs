'use strict';
/* Läuft bei jedem Bauen: prüft, ob der echte Speicher schreiben, überschreiben und Bilder ablegen kann. Ändert keine Meldungen. */
const S = require('../src/speicher');
(async () => {
  for (const n of [1, 2]) await S.aendere(d => { d.log.push({ am: new Date().toISOString(), wer: 'system', was: 'Speicher geprüft, Schritt ' + n }); });
  const d = await S.hole(true); if (d.log.at(-1).was !== 'Speicher geprüft, Schritt 2') throw new Error('Stand passt nicht');
  const b = await S.legeAb(Buffer.from('test')); if (String(await S.holeBild(b)) !== 'test') throw new Error('Bild passt nicht'); await S.loesche([b]);
  console.log('[speicher-test] OK, Meldungen: ' + d.meldungen.length);
})().catch(e => { console.error('[speicher-test] FEHLER', e.name, e.message); process.exit(1); });
