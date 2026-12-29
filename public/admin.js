/* Ayvo Bugs, Admin-Panel. Jeder Text wird vor dem Einsetzen entschärft (esc). */
(function () {
  'use strict';
  var W = document.documentElement, hell = 'dark'; try { hell = localStorage.getItem('ayvo.theme') || 'dark'; } catch (e) { } W.setAttribute('data-theme', hell === 'light' ? 'light' : 'dark');
  var seite = 'meldungen', geaendert = false, drin = false, nummer = 0, F = { q: '', status: 'offen', bereich: '' }, app;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var zeit = function (s) { return new Date(s).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }); };
  var optionen = function (l, an) { return Object.keys(l).map(function (k) { return '<option value="' + esc(k) + '"' + (k === an ? ' selected' : '') + '>' + esc(l[k]) + '</option>'; }).join(''); };

  function api(m, weg, body) {
    return fetch('/api/admin/' + weg, { method: m, credentials: 'same-origin', headers: m === 'GET' ? {} : { 'x-ayvo': '1', 'Content-Type': 'application/json' }, body: m === 'GET' ? undefined : JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return { error: 'Der Server antwortet gerade nicht.' }; }).then(function (o) { if (r.status === 401 && weg !== 'login') login(drin ? 'Bitte neu anmelden.' : ''); if (!o.ok) throw new Error(o.error || 'Fehler'); return o; }); });
  }
  var tt; function toast(t, schlecht) { var e = $('.toast') || document.body.appendChild(document.createElement('div')); e.className = 'toast' + (schlecht ? ' schlecht' : ''); e.setAttribute('role', 'status'); e.textContent = t; clearTimeout(tt); tt = setTimeout(function () { e.remove(); }, schlecht ? 6000 : 2800); }
  var fehler = function (e) { if (drin) toast(e.message, true); };
  function fenster(html, klasse) { return new Promise(function (ok) { var d = document.createElement('dialog'); d.className = klasse || ''; d.innerHTML = html; document.body.appendChild(d); d.onclose = function () { ok(d.returnValue === 'ja'); d.remove(); }; d.showModal(); }); }
  function frage(titel, text, ja) { return fenster('<h2>' + esc(titel) + '</h2><p>' + esc(text) + '</p><form method="dialog" class="reihe"><button class="knopf klein zweit" value="">Abbrechen</button><button class="knopf klein rot" value="ja">' + esc(ja) + '</button></form>'); }
  function warte(k, p) { k.disabled = true; return p.catch(fehler).then(function () { k.disabled = false; }); }

  function login(text) {
    drin = false; app.innerHTML = '<div class="login"><form><img src="/geist.svg" alt="" width="84" height="84"><h1>Bugs Admin</h1><p>' + esc(text || 'Melde dich mit dem Ayvo-Passwort an.') + '</p><label class="feld">Passwort<input type="password" name="pw" autocomplete="current-password" required maxlength="200"></label><p class="fehler" role="alert"></p><button class="knopf">Anmelden</button><a class="zurueck" href="/">Zur Website</a></form></div>';
    var f = $('form', app); f.pw.focus();
    f.onsubmit = function (e) { e.preventDefault(); var k = $('button', f); k.disabled = true; api('POST', 'login', { passwort: f.pw.value }).then(route).catch(function (x) { $('.fehler', f).textContent = x.message; k.disabled = false; f.pw.select(); }); };
  }
  function route() {
    var h = location.hash.slice(1).split('/'); seite = ['einstellungen', 'protokoll'].indexOf(h[0]) >= 0 ? h[0] : 'meldungen'; geaendert = false; var n = ++nummer;
    var lade = { meldungen: h[0] === 'meldung' ? 'meldungen/' + encodeURIComponent(h[1] || '') : 'meldungen', einstellungen: 'einstellungen', protokoll: 'protokoll' }[seite];
    return api('GET', lade).then(function (o) {
      if (n !== nummer) return; drin = true;
      app.innerHTML = '<div class="rahmen"><nav class="leiste" aria-label="Admin"><a class="marke" href="/" target="_blank" rel="noopener"><img src="/geist.svg" alt="" width="32" height="32"><b>AYVO</b><span>Bugs</span></a>' + [['meldungen', 'Meldungen'], ['einstellungen', 'Einstellungen'], ['protokoll', 'Protokoll']].map(function (t) { return '<button data-s="' + t[0] + '"' + (t[0] === seite ? ' aria-current="page"' : '') + '>' + t[1] + '</button>'; }).join('') + '<button class="ab" id="ab">Abmelden</button></nav><main id="m"></main></div>';
      $$('[data-s]').forEach(function (b) { b.onclick = function () { gehe(b.dataset.s); }; }); $('#ab').onclick = function () { api('POST', 'logout').then(function () { login('Du bist abgemeldet.'); }).catch(fehler); };
      (o.meldung ? eine : { meldungen: liste, einstellungen: einstellungen, protokoll: protokoll }[seite])($('#m'), o); scrollTo(0, 0);
    }).catch(function (e) { if (n !== nummer) return; if (/^meldung\//.test(location.hash.slice(1)) && drin) { fehler(e); gehe('meldungen'); } else if (drin) fehler(e); else if (!$('.login')) login(e.message); });
  }
  function gehe(z) { if ('#' + z === location.hash) route(); else location.hash = z; }

  function liste(m, o) {
    var L = o.meldungen, zahl = function (s) { return L.filter(function (x) { return x.status === s; }).length; };
    m.innerHTML = '<div class="oben"><div><h1>Meldungen</h1><p>' + zahl('neu') + ' neu, ' + zahl('arbeit') + ' in Arbeit, ' + L.length + ' insgesamt</p></div></div><div class="filter"><label class="feld"><input type="search" id="q" placeholder="Suchen" aria-label="Suchen"></label><label class="feld"><select id="fs" aria-label="Status"><option value="offen">Offene</option><option value="">Alle</option>' + optionen(o.status, '') + '</select></label><label class="feld"><select id="fb" aria-label="Bereich"><option value="">Alle Bereiche</option>' + optionen(o.bereiche, '') + '</select></label></div><div id="l"></div>';
    var q = $('#q'), s = $('#fs'), b = $('#fb'); q.value = F.q; s.value = F.status; b.value = F.bereich;
    function zeige() {
      F = { q: q.value, status: s.value, bereich: b.value }; var w = F.q.toLowerCase().trim();
      var x = L.filter(function (y) { return (!F.status || (F.status === 'offen' ? y.status === 'neu' || y.status === 'arbeit' : y.status === F.status)) && (!F.bereich || y.bereich === F.bereich) && (!w || ('#' + y.nr + ' ' + y.titel).toLowerCase().indexOf(w) >= 0); });
      $('#l').innerHTML = x.length ? '<div class="zeilen">' + x.map(function (y) { return '<button class="zeile" data-id="' + esc(y.id) + '"><span class="nr">#' + esc(y.nr) + '</span><span><b>' + esc(y.titel) + '</b><small><span class="w-' + esc(y.schwere) + '">' + esc(o.schweren[y.schwere]) + '</span>, ' + esc(o.bereiche[y.bereich]) + ', ' + zeit(y.am) + (y.bilder ? ', ' + y.bilder + (y.bilder === 1 ? ' Bild' : ' Bilder') : '') + '</small></span><span class="marke-s s-' + esc(y.status) + '">' + esc(o.status[y.status]) + '</span></button>'; }).join('') + '</div>' : '<p class="nichts">' + (L.length ? 'Hier ist gerade nichts.' : 'Noch keine Meldungen. Sobald jemand einen Fehler meldet, steht er hier.') + '</p>';
      $$('.zeile', m).forEach(function (z) { z.onclick = function () { gehe('meldung/' + z.dataset.id); }; });
    }
    q.oninput = s.onchange = b.onchange = zeige; zeige();
  }
  function eine(m, o) {
    var x = o.meldung;
    m.innerHTML = '<div class="oben"><div><button class="link" id="zurueck">Alle Meldungen</button><h1>' + esc(x.titel) + '</h1><p>#' + esc(x.nr) + ' vom ' + zeit(x.am) + '</p></div></div><div class="spalten"><div class="stapel"><section class="kasten"><h2>Was ist passiert</h2><div class="lang">' + esc(x.text).replace(/\n/g, '<br>') + '</div>' + (x.schritte ? '<h2>So kommt man zu dem Fehler</h2><div class="lang">' + esc(x.schritte).replace(/\n/g, '<br>') + '</div>' : '') + (x.bilder.length ? '<div class="gross" id="b"></div>' : '') + '</section><section class="kasten"><dl class="angaben"><dt>Gerät</dt><dd>' + esc(x.geraet || 'Keine Angabe') + '</dd><dt>Kontakt</dt><dd>' + esc(x.kontakt || 'Keine Angabe') + '</dd></dl></section></div>' +
      '<form class="kasten"><label class="feld">Status<select name="status">' + optionen(o.status, x.status) + '</select></label><div class="paar"><label class="feld">Bereich<select name="bereich">' + optionen(o.bereiche, x.bereich) + '</select></label><label class="feld">Schwere<select name="schwere">' + optionen(o.schweren, x.schwere) + '</select></label></div><label class="feld">Antwort <small>Steht auf der Status-Seite der Person, die gemeldet hat.</small><textarea name="antwort" maxlength="2000"></textarea></label><label class="feld">Interne Notiz <small>Sieht nur das Team.</small><textarea name="notiz" maxlength="2000"></textarea></label><div class="reihe"><button class="knopf klein">Speichern</button><button class="knopf klein rot" type="button" id="weg">Löschen</button></div></form></div>';
    var f = $('form', m); f.antwort.value = x.antwort; f.notiz.value = x.notiz; f.oninput = function () { geaendert = true; };
    f.onsubmit = function (e) { e.preventDefault(); var v = {}; ['status', 'bereich', 'schwere', 'antwort', 'notiz'].forEach(function (n) { if (f[n].value !== x[n]) v[n] = f[n].value; }); warte($('button', f), api('PATCH', 'meldungen/' + x.id, v).then(function (r) { x = r.meldung; geaendert = false; toast('Gespeichert.'); })); };
    $('#zurueck').onclick = function () { gehe('meldungen'); };
    $('#weg').onclick = function () { frage('Meldung löschen?', '#' + x.nr + ' ist danach für immer weg, auch die Bilder.', 'Löschen').then(function (j) { if (j) return api('DELETE', 'meldungen/' + x.id).then(function () { geaendert = false; toast('Gelöscht.'); gehe('meldungen'); }); }).catch(fehler); };
    var kasten = $('#b'); x.bilder.forEach(function (n, i) { var k = document.createElement('button'), b = document.createElement('img'); k.type = 'button'; k.hidden = true; b.alt = 'Bild ' + (i + 1) + ', vergrößern'; k.appendChild(b); kasten.appendChild(k); api('GET', 'bild/' + n).then(function (r) { b.src = 'data:image/jpeg;base64,' + r.bild; k.hidden = false; k.onclick = function () { fenster('<img alt="Bild ' + (i + 1) + '" src="' + esc(b.src) + '"><form method="dialog"><button class="knopf klein zweit" value="">Schließen</button></form>', 'bild'); }; }).catch(fehler); });
  }
  function einstellungen(m, o) {
    m.innerHTML = '<div class="oben"><div><h1>Einstellungen</h1></div></div><div class="spalten"><form class="kasten"><label class="haken"><input type="checkbox" name="offen">Man kann Fehler melden</label><label class="feld">Hinweisleiste <small>Steht oben auf der Website. Leer heißt keine.</small><input name="hinweis" maxlength="160"></label><div class="reihe"><button class="knopf klein">Speichern</button></div></form><section class="kasten"><h2>Geräte</h2><p>Du wirst nach 8 Stunden von selbst abgemeldet.</p><div class="reihe"><button class="knopf klein zweit" id="alle">Alle Geräte abmelden</button></div></section></div>';
    var f = $('form', m); f.offen.checked = o.einstellungen.offen; f.hinweis.value = o.einstellungen.hinweis; f.oninput = function () { geaendert = true; };
    f.onsubmit = function (e) { e.preventDefault(); warte($('button', f), api('PUT', 'einstellungen', { offen: f.offen.checked, hinweis: f.hinweis.value }).then(function () { geaendert = false; toast('Gespeichert.'); })); };
    $('#alle').onclick = function () { frage('Alle Geräte abmelden?', 'Auch dieses hier. Danach musst du dich neu anmelden.', 'Abmelden').then(function (j) { if (j) return api('POST', 'alle-abmelden').then(function () { login('Alle Geräte sind abgemeldet.'); }); }).catch(fehler); };
  }
  function protokoll(m, o) { m.innerHTML = '<div class="oben"><div><h1>Protokoll</h1><p>Wer hat wann was gemacht.</p></div></div><ul class="log">' + o.log.map(function (l) { return '<li><time>' + zeit(l.am) + '</time><span>' + esc(l.was) + '</span><small>' + esc(l.wer) + '</small></li>'; }).join('') + '</ul>'; }

  window.addEventListener('beforeunload', function (e) { if (geaendert) e.preventDefault(); });
  var alt = location.hash, zurueck = false;
  window.addEventListener('hashchange', function () {
    if (zurueck) { zurueck = false; return; } if (!drin) return; var neu = location.hash; if (!geaendert) { alt = neu; return route(); }
    zurueck = true; location.hash = alt; frage('Nicht gespeichert', 'Deine Änderungen gehen verloren.', 'Verwerfen').then(function (j) { if (j) { geaendert = false; gehe(neu.slice(1) || 'meldungen'); } });
  });
  document.addEventListener('DOMContentLoaded', function () { app = $('#app'); route(); });
})();
