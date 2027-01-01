'use strict';
/* Baut die Seiten auf dem Server. Jeder Text geht durch esc(). Kein Inline-CSS, kein Inline-JS. */
const { icon } = require('./icons'), { BEREICHE, SCHWERE } = require('./meldungen'), V = require('../package.json').version;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const absaetze = s => esc(s).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
const tag = s => new Date(s).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });

const seite = (titel, text, inhalt, { skript = 'melden', klasse = '', bots = true } = {}) => `<!doctype html>
<html lang="de" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titel)}</title><meta name="description" content="${esc(text)}">${bots ? '' : '<meta name="robots" content="noindex, nofollow">'}
<meta property="og:title" content="${esc(titel)}"><meta property="og:description" content="${esc(text)}"><meta name="theme-color" content="#000000">
<link rel="icon" href="/geist.svg" type="image/svg+xml"><link rel="stylesheet" href="/store.css?v=${V}"><link rel="stylesheet" href="/admin.css?v=${V}"><link rel="stylesheet" href="/bugs.css?v=${V}">
<script src="/${skript}.js?v=${V}"></script></head><body class="${klasse}">${inhalt}</body></html>`;
const kopf = () => `<a class="skip" href="#inhalt">Zum Inhalt</a><header class="kopf"><div class="kopf-in"><a class="marke" href="/"><img src="/geist.svg" alt="" width="34" height="34"><b>AYVO</b><span>Bugs</span></a>
<nav aria-label="Hauptmenü"><a href="https://ayvo-home.eu">Ayvo</a><a href="https://ayvo-os.vercel.app">Ayvo OS</a><a href="https://shop.ayvo-home.eu">Shop</a><a href="https://marketplace.ayvo-home.eu">Marketplace</a><a href="https://partner.ayvo-home.eu">Partner</a><a href="https://ayvo-home.eu/support">Support</a></nav><button class="rund" type="button" data-hell aria-label="Hell oder dunkel">${icon('sonne')}</button></div></header>`;
const fuss = () => `<footer class="fuss"><div class="fuss-in"><div class="fuss-reihe"><p>Danke, dass du Ayvo besser machst.</p><div><a href="https://ayvo-home.eu">Website</a><a href="https://ayvo-home.eu/impressum">Impressum</a><a href="https://ayvo-home.eu/datenschutz">Datenschutz</a><a href="/admin" rel="nofollow">Team-Login</a></div></div><p class="riesig" aria-hidden="true">AYVO</p></div></footer>`;
const auswahl = (name, liste, an) => Object.entries(liste).map(([k, v]) => `<label><input type="radio" name="${name}" value="${k}" required${k === an ? ' checked' : ''}><span>${v}</span></label>`).join('');

const start = (e, wo) => seite('Fehler melden | Ayvo', 'Etwas funktioniert nicht? Melde den Fehler hier direkt an das Ayvo-Team.', `${e.hinweis ? `<p class="hinweis">${esc(e.hinweis)}</p>` : ''}${kopf()}<main id="inhalt" class="melde">
<section class="blau"><h1>Fehler gefunden?</h1><p>Sag uns kurz, was los ist. Das geht direkt an das Ayvo-Team, und du siehst über deinen eigenen Link, wie es weitergeht.</p><img src="/geist.svg" alt="" width="190" height="190"></section>
${e.offen ? `<form class="kasten formular" id="f" novalidate>
<fieldset><legend>Wo ist der Fehler?</legend><div class="pillen">${auswahl('bereich', BEREICHE, wo)}</div></fieldset>
<fieldset><legend>Wie sehr stört er?</legend><div class="pillen drei-p">${auswahl('schwere', SCHWERE)}</div></fieldset>
<label class="feld">Überschrift<input name="titel" maxlength="100" required placeholder="Licht geht nach dem Update nicht aus"></label>
<label class="feld">Was ist passiert?<textarea name="text" maxlength="3000" required></textarea></label>
<label class="feld">Wie kommt man zu dem Fehler? <small>Freiwillig. Schritt für Schritt hilft am meisten.</small><textarea name="schritte" maxlength="1500"></textarea></label>
<div class="feld"><span id="bt">Bilder</span><small>Freiwillig, bis zu 3. Bitte keine Passwörter oder privaten Daten zeigen.</small><label class="ablage" id="ablage"><input type="file" id="datei" accept="image/*" multiple aria-labelledby="bt">${icon('laden')}<span>Bild auswählen, hierher ziehen oder einfügen</span></label><div class="kleinbilder" id="bilder"></div></div>
<div class="paar"><label class="feld">Dein Gerät<input name="geraet" maxlength="150"></label><label class="feld">Kontakt für Rückfragen<input name="kontakt" maxlength="100" placeholder="E-Mail oder Discord, freiwillig" autocomplete="off"></label></div>
<label class="falle" aria-hidden="true">Firma<input name="firma" tabindex="-1" autocomplete="off"></label>
<p class="fehler" role="alert" id="fehler"></p><button class="knopf" id="ab">Fehler melden</button>
<p class="klein-t">Nur das Ayvo-Team sieht deine Meldung. Kontakt und Bilder löschen wir 90 Tage, nachdem der Fehler erledigt ist.</p><noscript><p class="fehler">Bitte JavaScript einschalten, sonst lässt sich das Formular nicht abschicken.</p></noscript></form>` : '<div class="kasten formular zu"><h2>Gerade geschlossen</h2><p>Im Moment nehmen wir keine Meldungen an. Schau bald wieder vorbei.</p></div>'}
<section class="kasten formular fertig" id="fertig" tabindex="-1" hidden><span class="haken-g">${icon('check')}</span><h2>Danke, Meldung <span id="nr"></span> ist da.</h2><p>Heb dir diesen Link auf. Nur damit siehst du, was daraus wird und ob das Team dir geantwortet hat.</p><label class="feld">Dein Link<input id="link" readonly></label><div class="reihe"><button class="knopf klein" type="button" id="kopier">Link kopieren</button><a class="knopf klein zweit" id="auf" href="/">Meldung ansehen</a><button class="link" type="button" id="noch">Noch einen Fehler melden</button></div></section></main>${fuss()}`);

function meldung(m) {
  const i = { neu: 0, arbeit: 1, behoben: 2, zu: 2 }[m.status], stufen = ['Angekommen', 'In Arbeit', m.status === 'zu' ? 'Geschlossen' : 'Behoben'];
  return seite(`Meldung #${m.nr} | Ayvo`, 'Stand deiner Meldung', `${kopf()}<main id="inhalt" class="detail stand"><p class="wann-g">Meldung #${m.nr} vom ${tag(m.am)}</p><h1>${esc(m.titel)}</h1>
<ol class="stufen">${stufen.map((s, n) => `<li class="${n <= i ? 'an' : ''}"${n === i ? ' aria-current="step"' : ''}><i>${n <= i ? icon('check') : ''}</i>${s}</li>`).join('')}</ol>
${m.antwort ? `<section class="kasten antwort"><h2>Antwort vom Team</h2><div class="lang">${absaetze(m.antwort)}</div><p class="wann-g">${tag(m.antwortAm)}</p></section>` : `<p class="lang">${m.zuAm ? 'Diese Meldung ist abgeschlossen. Danke für deine Hilfe.' : 'Noch keine Antwort. Wenn das Team etwas schreibt, steht es hier.'}</p>`}
<section class="deins"><h2>Deine Beschreibung</h2><p class="wann-g">${BEREICHE[m.bereich]}, ${SCHWERE[m.schwere]}</p><div class="lang">${absaetze(m.text)}</div></section><a class="knopf klein zweit" href="/">Noch einen Fehler melden</a></main>${fuss()}`, { bots: false });
}
const hinweis = (titel, text) => seite(titel + ' | Ayvo', text, `<main id="inhalt" class="meldung"><img src="/geist.svg" alt="" width="120" height="120"><h1>${esc(titel)}</h1><p>${esc(text)}</p><a class="knopf" href="/">Fehler melden</a></main>`, { bots: false });
const admin = () => seite('Admin | Ayvo Bugs', 'Admin-Panel', '<div id="app"><p class="lade">Lädt</p></div><noscript>Bitte JavaScript einschalten.</noscript>', { skript: 'admin', klasse: 'p-admin', bots: false });
module.exports = { start, meldung, hinweis, admin };
