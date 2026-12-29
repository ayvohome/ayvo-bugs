'use strict';
/* Admin-Login (Passwort nur als scrypt-Hash in ADMIN_PASSWORD_HASH), Sitzung und Bremse */
const crypto = require('crypto'), { promisify } = require('util');
const { key } = require('./speicher'), scrypt = promisify(crypto.scrypt), DAUER = 8 * 3600;
const gleich = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b), sha = b => crypto.createHash('sha256').update(b).digest('hex');
const HASH = () => String(process.env.ADMIN_PASSWORD_HASH || '');

async function passwortStimmt(pw) {
  const [art, salz, soll] = HASH().split('$'); if (art !== 'scrypt' || !salz || !soll || typeof pw !== 'string') return false;
  const s = Buffer.from(soll, 'hex'); return s.length === 32 && gleich(s, await scrypt(pw.slice(0, 200), Buffer.from(salz, 'hex'), 32));
}

/* Sitzung: unterschriebenes Cookie. Neues Passwort oder "Alle abmelden" macht alte ungültig. */
const sicher = () => !!process.env.VERCEL || process.env.HTTPS_AN === '1';
const NAME = () => (sicher() ? '__Host-' : '') + 'ayvo_bugs';
const siegel = s => crypto.createHmac('sha256', key('sitzung')).update(s + HASH()).digest();
const cookie = (wert, alter) => `${NAME()}=${wert}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${alter}${sicher() ? '; Secure' : ''}`;
function sitzung(dauer = DAUER) { const p = [Date.now(), Date.now() + dauer * 1000, crypto.randomBytes(12).toString('base64url')].join('.'); return cookie(p + '.' + siegel(p).toString('base64url'), dauer); }
const abmelden = () => cookie('', 0);
function istAdmin(req, ab) {
  const c = String(req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(NAME() + '=')); if (!c || !HASH()) return false;
  const [seit, bis, z, s] = c.slice(NAME().length + 1).split('.'); if (!s || !(Number(bis) > Date.now()) || !(Number(seit) >= ab)) return false;
  return gleich(siegel([seit, bis, z].join('.')), Buffer.from(s, 'base64url'));
}

/* Schnelle Bremse je Server-Instanz. Die feste Bremse (Login, Melden) steht im Speicher, siehe app.js. */
const topf = new Map();
function zuViel(wer, n, ms) {
  const t = Date.now(); let e = topf.get(wer); if (!e || t > e.bis) topf.set(wer, e = { n: 0, bis: t + ms });
  if (topf.size > 20000) for (const [k, v] of topf) if (t > v.bis) topf.delete(k);
  return ++e.n > n;
}
const ip = req => (process.env.VERCEL && req.headers['x-real-ip']) || req.socket?.remoteAddress || '?';
/* Die IP-Adresse selbst wird nie gespeichert, nur dieser Fingerabdruck, höchstens 24 Stunden */
const spur = req => crypto.createHmac('sha256', key('spur')).update(ip(req)).digest('base64url').slice(0, 22);
module.exports = { passwortStimmt, sitzung, abmelden, istAdmin, zuViel, ip, spur, sha, eingerichtet: () => !!HASH() };
