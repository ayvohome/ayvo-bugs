'use strict';
/* =====================================================================
   Ayvo Bugs, Server-Logik (lokal über server.js, auf Vercel über api/index.js)
   Öffentlich:  /  /meldung/<geheimer Link>  POST /api/melden  POST /api/stand
   Admin:       /admin mit /api/admin/...    (Passwort)
   ===================================================================== */
const crypto = require('crypto'), S = require('./speicher'), A = require('./auth'), M = require('./meldungen'), H = require('./seiten');
const { Halt, jetzt } = M;
const MAX_MELDUNGEN = 2000, MAX_BILD = 1e6, TAG = 86400e3, AUFHEBEN = 90 * TAG;

const KOPF = {
  'Content-Security-Policy': "default-src 'none'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin',
};
function sende(res, status, body, extra = {}) { res.statusCode = status; for (const [k, v] of Object.entries({ ...KOPF, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...extra })) res.setHeader(k, v); res.end(body); }
const json = (res, status, o, extra) => sende(res, status, JSON.stringify(o), { 'Content-Type': 'application/json; charset=utf-8', ...extra });

async function rohBody(req, grenze) {
  const zuGross = () => new Halt(413, 'Das ist zu groß.'); if (Number(req.headers['content-length']) > grenze) throw zuGross();
  let v; try { v = req.body; } catch { throw new Halt(400, 'Ungültige Anfrage.'); }
  if (v !== undefined && v !== null) { const b = Buffer.isBuffer(v) ? v : Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)); if (b.length > grenze) throw zuGross(); return b; }
  const teile = []; let n = 0; for await (const c of req) { n += c.length; if (n > grenze) throw zuGross(); teile.push(c); } return Buffer.concat(teile);
}
const alsJson = b => { try { const o = JSON.parse(b.toString('utf8') || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch { } throw new Halt(400, 'Kein gültiges JSON.'); };
/* Nur Anfragen von der eigenen Seite dürfen etwas auslösen */
function eigeneSeite(req) { let h = ''; try { h = new URL(req.headers.origin).host; } catch { } if (!h || h !== req.headers.host || req.headers['x-ayvo'] !== '1') throw new Halt(403, 'Fremde Seite.'); }

/* 90 Tage nach Abschluss: Kontakt und Bilder weg. Läuft bei jeder Änderung und beim Öffnen der Seite mit. */
const alt = m => m.zuAm && Date.parse(m.zuAm) < Date.now() - AUFHEBEN && (m.kontakt || m.bilder.length);
async function aendere(fn) {
  let weg = []; const r = await S.aendere(async d => { weg = []; const e = await fn(d); for (const m of d.meldungen) if (alt(m)) { weg.push(...m.bilder); m.bilder = []; m.kontakt = ''; } return e; });
  await S.loesche(weg); return r;
}
/* Bremse im Speicher: gilt für alle Server-Instanzen zusammen */
function bremse(d, art, ip, ms, jeIp, alle, text) { const x = d.spuren.filter(s => s.art === art && s.t > Date.now() - ms); if (x.length >= alle || x.filter(s => s.ip === ip).length >= jeIp) throw new Halt(429, text); }

/* ---------- Öffentlich: melden ---------- */
async function melden(req, res) {
  eigeneSeite(req); if (A.zuViel('melden' + A.ip(req), 15, 600e3)) throw new Halt(429, 'Zu viele Versuche. Bitte warte ein paar Minuten.');
  const o = alsJson(await rohBody(req, 4.3e6)), ip = A.spur(req);
  if (o.firma !== '') throw new Halt(400, 'Das hat nicht geklappt. Bitte lade die Seite neu.'); // unsichtbares Feld, das nur Bots ausfüllen
  const passt = d => { if (!d.einstellungen.offen) throw new Halt(403, 'Gerade kann man keine Fehler melden.'); if (d.meldungen.length >= MAX_MELDUNGEN) throw new Halt(503, 'Gerade geht es nicht. Bitte versuche es später noch mal.'); bremse(d, 'melden', ip, TAG / 24, 5, 100, 'Du hast gerade schon mehrere Fehler gemeldet. Bitte warte eine Stunde.'); bremse(d, 'melden', ip, TAG, 20, 400, 'Für heute sind es genug Meldungen. Bitte versuche es morgen noch mal.'); };
  const m = M.neu(o), roh = Array.isArray(o.bilder) ? o.bilder : []; if (roh.length > 3) throw new Halt(400, 'Höchstens 3 Bilder.');
  const bilder = roh.map(b => { if (typeof b !== 'string' || b.length > MAX_BILD * 4 / 3 + 8) throw new Halt(413, 'Ein Bild ist zu groß.'); return M.sauberesJpg(Buffer.from(b, 'base64')); });
  passt(await S.hole(true)); const token = crypto.randomBytes(24).toString('base64url'); m.token = A.sha(token); let nr;
  try {
    for (const b of bilder) m.bilder.push(await S.legeAb(b));
    nr = await aendere(d => { passt(d); m.nr = d.naechste++; d.meldungen.unshift(m); d.spuren.push({ art: 'melden', ip, t: Date.now() }); return m.nr; });
  } catch (e) { await S.loesche(m.bilder); throw e; }
  json(res, 200, { ok: true, nr, link: '/meldung/' + token });
}

/* ---------- Öffentlich: Wie weit seid ihr? ---------- Ayvo OS fragt damit nach den Meldungen, die dieses Gerät selbst geschickt hat.
   Nötig ist der geheime Link jeder Meldung. Zurück kommen nur Status und die Antwort vom Team. */
async function stand(req, res) {
  eigeneSeite(req); if (A.zuViel('stand' + A.ip(req), 60, 600e3)) throw new Halt(429, 'Zu viele Anfragen. Bitte kurz warten.');
  const o = alsJson(await rohBody(req, 2e3)), links = (Array.isArray(o.links) ? o.links : []).filter(l => typeof l === 'string' && /^[\w-]{32}$/.test(l)).slice(0, 10), alle = links.length ? (await S.hole()).meldungen : [];
  json(res, 200, { ok: true, stand: links.map(link => { const m = alle.find(x => x.token === A.sha(link)); return m ? { link, status: m.status, antwort: m.antwort } : { link, status: 'weg', antwort: '' }; }) });
}

/* ---------- Verwaltung (nur nach der Anmeldung) ---------- */
async function verwaltung(req, res, weg, body) {
  const W = req.method, notiere = (d, was) => d.log.push({ am: jetzt(), wer: 'admin', was }), finde = (d, id) => d.meldungen.find(m => m.id === id) || (() => { throw new Halt(404, 'Diese Meldung gibt es nicht.'); })();
  if (W === 'GET' && weg === 'meldungen') return json(res, 200, { ok: true, meldungen: (await S.hole(true)).meldungen.map(M.kurz), ...M.LISTEN });
  if (W === 'GET' && weg === 'einstellungen') return json(res, 200, { ok: true, einstellungen: (await S.hole(true)).einstellungen });
  if (W === 'PUT' && weg === 'einstellungen') {
    const o = alsJson(body), e = { offen: o.offen === true, hinweis: M.zeile(o.hinweis, 160) };
    await aendere(d => { d.einstellungen = e; notiere(d, 'Einstellungen geändert, Formular ' + (e.offen ? 'offen' : 'zu')); }); return json(res, 200, { ok: true, einstellungen: e });
  }
  let m = /^bild\/([\w-]{22})$/.exec(weg);
  if (m && W === 'GET') { if (!(await S.hole(true)).meldungen.some(x => x.bilder.includes(m[1]))) throw new Halt(404, 'Dieses Bild gibt es nicht.'); const b = await S.holeBild(m[1]); if (!b) throw new Halt(404, 'Dieses Bild gibt es nicht.'); return json(res, 200, { ok: true, bild: b.toString('base64') }); }
  m = /^meldungen\/([0-9a-f]{16})$/.exec(weg); if (!m) throw new Halt(404, 'Unbekannt.');
  if (W === 'GET') return json(res, 200, { ok: true, meldung: M.voll(finde(await S.hole(true), m[1])), ...M.LISTEN });
  if (W === 'PATCH') { const o = alsJson(body); return json(res, 200, { ok: true, meldung: M.voll(await aendere(d => { const x = finde(d, m[1]); notiere(d, `#${x.nr}: ${M.aendern(x, o)}`); return x; })) }); }
  if (W === 'DELETE') { const x = await aendere(d => { const y = finde(d, m[1]); d.meldungen = d.meldungen.filter(z => z !== y); notiere(d, `#${y.nr}: Gelöscht`); return y; }); await S.loesche(x.bilder); return json(res, 200, { ok: true }); }
  throw new Halt(405, 'Das geht hier nicht.');
}

/* ---------- Admin: Anmeldung, dann Verwaltung ---------- */
async function admin(req, res, weg) {
  const W = req.method, ip = A.ip(req); if (W !== 'GET') eigeneSeite(req);
  if (weg === 'login' && W === 'POST') {
    if (!A.eingerichtet()) throw new Halt(503, 'Es ist noch kein Passwort eingerichtet.');
    const text = 'Zu viele Versuche. Bitte warte 15 Minuten.', spur = A.spur(req), zu = d => bremse(d, 'login', spur, 900e3, 5, 200, text); if (A.zuViel('login' + ip, 12, 900e3)) throw new Halt(429, text);
    const o = alsJson(await rohBody(req, 4e3)); zu(await S.hole(true)); const ok = await A.passwortStimmt(o.passwort);
    await aendere(d => { zu(d); if (!ok) d.spuren.push({ art: 'login', ip: spur, t: Date.now() }); d.log.push({ am: jetzt(), wer: ok ? 'admin' : 'unbekannt', was: ok ? 'Angemeldet' : 'Falsches Passwort' }); });
    if (!ok) throw new Halt(401, 'Das Passwort stimmt nicht.'); return json(res, 200, { ok: true }, { 'Set-Cookie': A.sitzung() });
  }
  if (weg === 'logout' && W === 'POST') return json(res, 200, { ok: true }, { 'Set-Cookie': A.abmelden() });
  if (!A.istAdmin(req, 0) || !A.istAdmin(req, (await S.hole(true)).sitzungAb)) throw new Halt(401, 'Bitte anmelden.');
  if (A.zuViel('admin' + ip, 900, 600e3)) throw new Halt(429, 'Zu viele Anfragen. Bitte kurz warten.');
  if (weg === 'protokoll' && W === 'GET') return json(res, 200, { ok: true, log: (await S.hole()).log.slice(-100).reverse() });
  if (weg === 'alle-abmelden' && W === 'POST') { await aendere(d => { d.sitzungAb = Date.now() + 1; d.log.push({ am: jetzt(), wer: 'admin', was: 'Alle Geräte abgemeldet' }); }); return json(res, 200, { ok: true }, { 'Set-Cookie': A.abmelden() }); }
  return verwaltung(req, res, weg, W === 'GET' ? Buffer.alloc(0) : await rohBody(req, 5e4));
}

async function handle(req, res) {
  let p = '/';
  try {
    const url = new URL(req.url, 'http://x'), GET = req.method === 'GET'; p = url.pathname;
    if (p === '/admin' && GET) return sende(res, 200, H.admin());
    if (p.startsWith('/api/admin/')) return await admin(req, res, p.slice(11));
    if (p === '/api/melden' && req.method === 'POST') return await melden(req, res);
    if (p === '/api/stand' && req.method === 'POST') return await stand(req, res);
    if (!GET && req.method !== 'HEAD') throw new Halt(405, 'Das geht hier nicht.');
    if (A.zuViel('lesen' + A.ip(req), 300, 300e3)) throw new Halt(429, 'Zu viele Anfragen. Bitte kurz warten.');
    if (p === '/robots.txt') return sende(res, 200, 'User-agent: *\nDisallow: /admin\nDisallow: /meldung/\n', { 'Content-Type': 'text/plain; charset=utf-8' });
    if (p === '/') { let d = await S.hole(); if (d.meldungen.some(alt)) { await aendere(() => { }); d = await S.hole(); } const wo = url.searchParams.get('wo'); return sende(res, 200, H.start(d.einstellungen, Object.hasOwn(M.BEREICHE, wo || '') ? wo : '')); }
    const l = /^\/meldung\/([\w-]{32})$/.exec(p), m = l && (await S.hole(true)).meldungen.find(x => x.token === A.sha(l[1])); if (m) return sende(res, 200, H.meldung(m));
    throw new Halt(404, l ? 'Diese Meldung gibt es nicht oder sie wurde gelöscht.' : 'Diese Seite gibt es nicht.');
  } catch (e) {
    const status = e instanceof Halt ? e.status : 500, text = e instanceof Halt ? e.message : 'Da ist etwas schiefgelaufen. Bitte gleich noch mal versuchen.'; if (!(e instanceof Halt)) console.error('[fehler]', e);
    if (res.headersSent) return res.end();
    if (p.startsWith('/api/')) return json(res, status, { ok: false, error: text }); sende(res, status, H.hinweis(status === 404 ? 'Nicht gefunden' : 'Das hat nicht geklappt', text));
  }
}
module.exports = { handle };
