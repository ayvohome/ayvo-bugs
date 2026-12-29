'use strict';
/* Was eine Meldung enthalten darf */
const crypto = require('crypto');
class Halt extends Error { constructor(status, text) { super(text); this.status = status; } }
const BEREICHE = { website: 'Website', shop: 'Shop', marketplace: 'Marketplace', partner: 'Partnerseite', ki: 'Ayvo KI', desktop: 'Ayvo Desktop', geraet: 'Ayvo-Gerät', discord: 'Discord', anderes: 'Etwas anderes' };
const SCHWERE = { klein: 'Kleinigkeit', stoert: 'Stört', schlimm: 'Geht gar nicht' };
const STATUS = { neu: 'Neu', arbeit: 'In Arbeit', behoben: 'Behoben', zu: 'Geschlossen' };
const LISTEN = { bereiche: BEREICHE, schweren: SCHWERE, status: STATUS };
const zeile = (s, n) => (typeof s === 'string' ? s : '').replace(/[\x00-\x1f\x7f\u200b\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n);
const absatz = (s, n) => (typeof s === 'string' ? s : '').replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f\u200b\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, n);
const aus = (liste, v, text) => { if (typeof v !== 'string' || !Object.hasOwn(liste, v)) throw new Halt(400, text); return v; };
const jetzt = () => new Date().toISOString();

function neu(o) {
  const m = { bereich: aus(BEREICHE, o.bereich, 'Bitte auswählen, wo der Fehler ist.'), schwere: aus(SCHWERE, o.schwere, 'Bitte auswählen, wie sehr der Fehler stört.'), titel: zeile(o.titel, 100), text: absatz(o.text, 3000), schritte: absatz(o.schritte, 1500), geraet: zeile(o.geraet, 150), kontakt: zeile(o.kontakt, 100) };
  if (m.titel.length < 4) throw new Halt(400, 'Bitte eine kurze Überschrift schreiben.');
  if (m.text.length < 10) throw new Halt(400, 'Bitte in ein, zwei Sätzen beschreiben, was passiert ist.');
  return { id: crypto.randomBytes(8).toString('hex'), am: jetzt(), geaendert: jetzt(), status: 'neu', antwort: '', antwortAm: '', notiz: '', zuAm: '', bilder: [], ...m };
}
/* Änderungen vom Team: nur diese Felder */
function aendern(m, o) {
  const was = [];
  if (o.status !== undefined) { aus(STATUS, o.status, 'Unbekannter Status.'); if (o.status !== m.status) { m.status = o.status; m.zuAm = ['behoben', 'zu'].includes(o.status) ? jetzt() : ''; was.push('Status ' + STATUS[o.status]); } }
  if (o.schwere !== undefined) m.schwere = aus(SCHWERE, o.schwere, 'Unbekannte Schwere.');
  if (o.bereich !== undefined) m.bereich = aus(BEREICHE, o.bereich, 'Unbekannter Bereich.');
  if (o.notiz !== undefined) m.notiz = absatz(o.notiz, 2000);
  if (o.antwort !== undefined) { const a = absatz(o.antwort, 2000); if (a !== m.antwort) { m.antwort = a; m.antwortAm = a ? jetzt() : ''; was.push('Antwort geändert'); } }
  m.geaendert = jetzt(); return was.join(', ') || 'Geändert';
}
/* Nur JPG: die Website wandelt jedes Bild vorher um. Zusatzdaten (Standort, Kamera) fliegen hier noch einmal raus. */
function sauberesJpg(b) {
  const F = () => new Halt(400, 'Ein Bild ist beschädigt. Bitte noch mal auswählen.');
  if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8) throw F();
  const teile = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) throw F(); const art = b[i + 1]; if (art === 0xff) { i++; continue; }
    if (art === 0xda) { const ende = b.lastIndexOf(Buffer.from([0xff, 0xd9])); if (ende < i) throw F(); teile.push(b.subarray(i, ende + 2)); return Buffer.concat(teile); }
    const len = b.readUInt16BE(i + 2); if (len < 2 || i + 2 + len > b.length) throw F();
    if (art >= 0xc0 && art <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(art) && (len < 8 || b.readUInt16BE(i + 5) > 4000 || b.readUInt16BE(i + 7) > 4000)) throw F();
    if (!(art >= 0xe1 && art <= 0xef) && art !== 0xfe) teile.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  throw F();
}
const kurz = m => ({ id: m.id, nr: m.nr, titel: m.titel, bereich: m.bereich, schwere: m.schwere, status: m.status, am: m.am, bilder: m.bilder.length, antwort: !!m.antwort });
const voll = m => { const { token, ...r } = m; return r; };
module.exports = { Halt, LISTEN, BEREICHE, SCHWERE, STATUS, zeile, absatz, neu, aendern, sauberesJpg, kurz, voll, jetzt };
