'use strict';
const test = require('node:test'), assert = require('assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const salz = crypto.randomBytes(16), PW = 'test-passwort';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bugs-')); process.env.ADMIN_PASSWORD_HASH = `scrypt$${salz.toString('hex')}$${crypto.scryptSync(PW, salz, 32).toString('hex')}`; process.env.VERCEL = '1'; process.env.APP_SECRET = 'x'.repeat(40);
const { handle } = require('../src/app'), S = require('../src/speicher'), M = require('../src/meldungen');
let srv, B, cookie = '', ipNr = 1;
test.before(async () => { srv = http.createServer(handle); await new Promise(r => srv.listen(0, r)); B = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => { srv.close(); srv.closeAllConnections(); fs.rmSync(process.env.DATA_DIR, { recursive: true }); });
const hol = (p, o = {}) => fetch(B + p, { redirect: 'manual', ...o });
const JPG = Buffer.concat([Buffer.from('ffd8', 'hex'), Buffer.from('ffe10010', 'hex'), Buffer.from('GEHEIMER-ORT!!'), Buffer.from('ffc0000b080010001001011100', 'hex'), Buffer.from('ffda0008010100003f00', 'hex'), Buffer.alloc(80, 7), Buffer.from('ffd9', 'hex'), Buffer.from('<script>angehaengt')]);
const GUT = { bereich: 'shop', schwere: 'schlimm', titel: '<img src=x onerror=alert(1)>', text: 'Beim Klick auf <b>Kaufen</b> passiert nichts.', schritte: '1. Klicken', geraet: 'iPhone', kontakt: 'max#1', firma: '', bilder: [] };
const melde = async (o = {}, ip = '9.9.9.' + ipNr++, h = {}) => { const r = await hol('/api/melden', { method: 'POST', headers: { origin: B, 'x-ayvo': '1', 'content-type': 'application/json', 'x-real-ip': ip, ...h }, body: JSON.stringify({ ...GUT, ...o }) }); return { s: r.status, o: await r.json() }; };
const admin = async (m, p, body, mehr = {}) => { const r = await hol('/api/admin/' + p, { method: m, headers: { cookie, ...(m === 'GET' ? {} : { origin: B, 'x-ayvo': '1' }), ...mehr }, body: m === 'GET' ? undefined : JSON.stringify(body || {}) }); return { r, s: r.status, o: await r.json() }; };

let LINK, ID;
test('Melden: kommt an, Link zeigt den Stand, Text ist entschärft', async () => {
  const r = await melde({ bilder: [JPG.toString('base64')], id: 'x', status: 'behoben', notiz: 'fremd' }); assert.equal(r.s, 200, r.o.error); assert.equal(r.o.nr, 1); LINK = r.o.link; assert.match(LINK, /^\/meldung\/[\w-]{32}$/);
  const s = await hol(LINK), t = await s.text(); assert.equal(s.status, 200); assert.ok(!t.includes('<img src=x') && t.includes('&lt;img src=x')); assert.match(t, /noindex/); assert.ok(!t.includes('max#1')); assert.equal(s.headers.get('referrer-policy'), 'no-referrer'); assert.equal(s.headers.get('cache-control'), 'no-store');
  const d = await S.hole(true), m = d.meldungen[0]; ID = m.id; assert.equal(m.status, 'neu'); assert.equal(m.notiz, ''); assert.ok(!LINK.includes(m.token)); assert.ok(!JSON.stringify(d).includes('9.9.9.'));
  const b = await S.holeBild(m.bilder[0]); assert.ok(!b.includes('GEHEIM') && !b.includes('script')); assert.equal(b.subarray(-2).toString('hex'), 'ffd9');
  for (const f of fs.readdirSync(process.env.DATA_DIR, { recursive: true })) { const p = path.join(process.env.DATA_DIR, f); if (fs.statSync(p).isFile()) assert.ok(!fs.readFileSync(p).includes('Kaufen')); }
  assert.equal((await hol('/meldung/' + 'a'.repeat(32))).status, 404); assert.equal((await hol('/meldung/' + ID)).status, 404);
});
test('Melden: falsche Eingaben werden abgelehnt', async () => {
  for (const [o, s] of [[{ firma: 'Bot' }, 400], [{ firma: undefined }, 400], [{ bereich: '__proto__' }, 400], [{ schwere: ['klein'] }, 400], [{ titel: 'x' }, 400], [{ text: { a: 1 } }, 400], [{ bilder: ['AAAA'] }, 400], [{ bilder: [Buffer.from('<svg onload=alert(1)>'.padEnd(200)).toString('base64')] }, 400], [{ bilder: [1] }, 413], [{ bilder: ['A'.repeat(1.5e6)] }, 413], [{ bilder: Array(4).fill(JPG.toString('base64')) }, 400]]) assert.equal((await melde(o)).s, s, JSON.stringify(o).slice(0, 60));
  assert.equal((await melde({}, '8.8.8.8', { origin: 'https://boese.de' })).s, 403); assert.equal((await melde({}, '8.8.8.8', { 'x-ayvo': '' })).s, 403); assert.equal((await melde({ text: 'a'.repeat(5e6) })).s, 413);
  const kaputt = Buffer.from(JPG); for (let i = 0; i < 2000; i++) { const b = Buffer.from(kaputt); b[crypto.randomInt(b.length)] = crypto.randomInt(256); try { M.sauberesJpg(b); } catch (e) { assert.equal(e.constructor.name, 'Halt', e.stack); } }
  assert.equal((await S.hole(true)).meldungen.length, 1); assert.equal(fs.readdirSync(path.join(process.env.DATA_DIR, 'bild')).length, 1, 'keine Reste');
});
test('Melden: Bremse je Anschluss, auch gleichzeitig', async () => {
  const r = await Promise.all(Array.from({ length: 8 }, () => melde({ titel: 'Viele auf einmal' }, '7.7.7.7'))); assert.equal(r.filter(x => x.s === 200).length, 5); assert.equal(r.filter(x => x.s === 429).length, 3);
  assert.equal(new Set((await S.hole(true)).meldungen.map(m => m.nr)).size, 6);
});
test('Ohne Anmeldung geht nichts, Login-Bremse hält', async () => {
  for (const [m, p] of [['GET', 'meldungen'], ['GET', 'meldungen/' + ID], ['PATCH', 'meldungen/' + ID], ['DELETE', 'meldungen/' + ID], ['GET', 'protokoll'], ['GET', 'einstellungen'], ['PUT', 'einstellungen'], ['POST', 'alle-abmelden']]) assert.equal((await admin(m, p)).s, 401, p);
  const l = (pw, ip) => admin('POST', 'login', { passwort: pw }, { 'x-real-ip': ip }); assert.equal((await admin('POST', 'login', { passwort: PW }, { origin: 'https://boese.de' })).s, 403);
  const r = await Promise.all(Array.from({ length: 9 }, () => l('falsch', '6.6.6.6'))); assert.equal(r.filter(x => x.s === 401).length, 5); assert.equal((await l(PW, '6.6.6.6')).s, 429);
  const g = await l(PW, '6.6.6.7'), c = g.r.headers.get('set-cookie'); assert.equal(g.s, 200); assert.match(c, /^__Host-ayvo_bugs=.*HttpOnly; SameSite=Strict.*Secure/); cookie = c.split(';')[0];
  assert.equal((await admin('GET', 'meldungen', null, { cookie: cookie.slice(0, -2) + 'AA' })).s, 401); const t = cookie.split('.'); t[1] = String(Date.now() + 9e9); assert.equal((await admin('GET', 'meldungen', null, { cookie: t.join('.') })).s, 401);
});
test('Admin: bearbeiten, Antwort erscheint, Notiz bleibt intern', async () => {
  const l = (await admin('GET', 'meldungen')).o; assert.equal(l.meldungen.length, 6); assert.ok(!JSON.stringify(l).includes('token'));
  const v = (await admin('GET', 'meldungen/' + ID)).o; assert.equal(v.meldung.kontakt, 'max#1'); assert.equal(v.meldung.token, undefined); assert.equal((await admin('GET', 'bild/' + v.meldung.bilder[0])).s, 200); assert.equal((await admin('GET', 'bild/' + 'a'.repeat(22))).s, 404); assert.equal((await admin('GET', 'bild/..%2fdaten.enc')).s, 404);
  assert.equal((await admin('PATCH', 'meldungen/' + ID, { status: 'toString' })).s, 400); const p = await admin('PATCH', 'meldungen/' + ID, { status: 'arbeit', antwort: 'Danke <i>dir</i>', notiz: 'intern-xy', nr: 99, token: 'x' }); assert.equal(p.s, 200); assert.equal(p.o.meldung.nr, 1);
  const t = await (await hol(LINK)).text(); assert.ok(t.includes('Danke &lt;i&gt;dir') && !t.includes('intern-xy'));
  assert.equal((await admin('PATCH', 'meldungen/' + ID, { status: 'neu' }, { origin: 'https://boese.de' })).s, 403);
});
test('Formular schließen', async () => {
  assert.equal((await admin('PUT', 'einstellungen', { offen: false, hinweis: '<b>Pause</b>' })).s, 200); const t = await (await hol('/')).text(); assert.ok(t.includes('Gerade geschlossen') && t.includes('&lt;b&gt;Pause')); assert.equal((await melde()).s, 403); await admin('PUT', 'einstellungen', { offen: true });
  const w = await (await hol('/?wo=shop')).text(); assert.match(w, /value="shop" required checked/); assert.equal((await hol('/?wo=__proto__')).status, 200);
});
test('Nach 90 Tagen sind Kontakt und Bilder weg, Löschen räumt auf', async () => {
  await S.aendere(d => { d.meldungen.find(m => m.id === ID).zuAm = new Date(Date.now() - 91 * 86400e3).toISOString(); }); assert.equal((await hol('/')).status, 200);
  const m = (await S.hole(true)).meldungen.find(x => x.id === ID); assert.equal(m.kontakt, ''); assert.deepEqual(m.bilder, []); assert.equal(fs.readdirSync(path.join(process.env.DATA_DIR, 'bild')).length, 0); assert.ok(m.text);
  assert.equal((await admin('DELETE', 'meldungen/' + ID)).s, 200); assert.equal((await hol(LINK)).status, 404);
});
test('Alle abmelden, Kopfzeilen, falsche Wege', async () => {
  const c = cookie; assert.equal((await admin('POST', 'alle-abmelden')).s, 200); cookie = c; assert.equal((await admin('GET', 'meldungen')).s, 401);
  const r = await hol('/'); for (const k of ['strict-transport-security', 'permissions-policy', 'cross-origin-opener-policy', 'cross-origin-embedder-policy', 'cross-origin-resource-policy', 'x-frame-options']) assert.ok(r.headers.get(k), k); assert.doesNotMatch(r.headers.get('content-security-policy'), /unsafe/);
  assert.equal((await hol('/', { method: 'POST' })).status, 405); assert.equal((await hol('/%E0%A4%A')).status, 404); for (const w of ['/api/gibtsnicht', '/api/panel/meldungen', '/admin/zentrale']) assert.equal((await hol(w)).status, 404, w);
});
test('Stand: nur mit geheimem Link, nur Status und Antwort', async () => {
  const r = await melde({ kontakt: 'geheim@example.org' }), l = r.o.link.split('/').pop(), frag = (links, h = { origin: B, 'x-ayvo': '1' }) => hol('/api/stand', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify({ links }) }); await S.aendere(d => { const m = d.meldungen.find(x => x.nr === r.o.nr); m.status = 'behoben'; m.antwort = 'Ist repariert.'; m.notiz = 'intern'; });
  const a = await (await frag([l, 'x'.repeat(32), 'kurz', 7])).json(); assert.deepEqual(a.stand, [{ link: l, status: 'behoben', antwort: 'Ist repariert.' }, { link: 'x'.repeat(32), status: 'weg', antwort: '' }]); assert.equal((await frag([l], {})).status, 403); assert.deepEqual((await (await frag('quatsch')).json()).stand, []);
});
