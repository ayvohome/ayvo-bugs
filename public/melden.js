/* Hell/Dunkel sofort setzen, danach das Formular. Bilder werden im Browser verkleinert und als JPG neu gespeichert (ohne Standort). */
(function () {
  'use strict';
  var W = document.documentElement, t = 'dark', $ = function (i) { return document.getElementById(i); };
  try { t = localStorage.getItem('ayvo.theme') || 'dark'; } catch (e) { }
  W.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
  function geraet() {
    var u = navigator.userAgent, os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
    var b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : '';
    return [os, b, screen.width + ' x ' + screen.height].filter(Boolean).join(', ');
  }
  function lesen(f) { return new Promise(function (ok, no) { var b = new Image(), u = URL.createObjectURL(f); b.onload = function () { URL.revokeObjectURL(u); ok(b); }; b.onerror = function () { URL.revokeObjectURL(u); no(new Error('„' + (f.name || 'Das Bild') + '“ lässt sich nicht öffnen. Nimm am besten einen Screenshot oder ein JPG.')); }; b.src = u; }); }
  function kleiner(f) {
    return lesen(f).then(function (b) {
      var max = 1800, c, d;
      for (var q = 0.85; ; q -= 0.12) {
        var z = Math.min(1, max / Math.max(b.naturalWidth, b.naturalHeight)); c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.naturalWidth * z)); c.height = Math.max(1, Math.round(b.naturalHeight * z));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); d = c.toDataURL('image/jpeg', q);
        if (d.length < 1.25e6 || max < 500) return d; max *= 0.8; if (q < 0.5) q = 0.62;
      }
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    var k = document.querySelector('[data-hell]'), f = $('f'), bilder = [];
    if (k) k.onclick = function () { var n = W.getAttribute('data-theme') === 'light' ? 'dark' : 'light'; W.setAttribute('data-theme', n); try { localStorage.setItem('ayvo.theme', n); } catch (e) { } };
    if (!f) return; f.geraet.value = geraet();
    var sag = function (s) { $('fehler').textContent = s || ''; };
    function zeige() {
      $('bilder').textContent = ''; $('ablage').hidden = bilder.length >= 3;
      bilder.forEach(function (d, i) { var w = document.createElement('div'), b = document.createElement('img'), x = document.createElement('button'), s = document.createElement('span'); b.src = d; b.alt = 'Bild ' + (i + 1); x.type = 'button'; x.setAttribute('aria-label', 'Bild ' + (i + 1) + ' entfernen'); s.textContent = '×'; x.appendChild(s); x.onclick = function () { bilder.splice(i, 1); zeige(); }; w.appendChild(b); w.appendChild(x); $('bilder').appendChild(w); });
    }
    function nimm(liste) {
      var l = [].slice.call(liste).filter(function (x) { return /^image\//.test(x.type); }); if (!l.length) return; sag(bilder.length + l.length > 3 ? 'Höchstens 3 Bilder.' : '');
      l.reduce(function (p, x) { return p.then(function () { if (bilder.length < 3) return kleiner(x).then(function (d) { if (bilder.length < 3) bilder.push(d); zeige(); }); }); }, Promise.resolve()).catch(function (e) { sag(e.message); });
    }
    $('datei').onchange = function () { nimm(this.files); this.value = ''; };
    var a = $('ablage'); a.ondragover = function (e) { e.preventDefault(); a.classList.add('drueber'); }; a.ondragleave = function () { a.classList.remove('drueber'); }; a.ondrop = function (e) { e.preventDefault(); a.classList.remove('drueber'); nimm(e.dataTransfer.files); };
    document.addEventListener('paste', function (e) { if (!f.hidden && e.clipboardData && e.clipboardData.files.length) nimm(e.clipboardData.files); });
    f.oninput = function (e) { e.target.removeAttribute('aria-invalid'); };
    f.onsubmit = function (e) {
      e.preventDefault(); sag('');
      var halt = function (el, s) { sag(s); if (el.type !== 'radio') el.setAttribute('aria-invalid', 'true'); el.focus(); el.scrollIntoView({ block: 'center' }); };
      if (!f.bereich.value) return halt(f.bereich[0], 'Bitte auswählen, wo der Fehler ist.'); if (!f.schwere.value) return halt(f.schwere[0], 'Bitte auswählen, wie sehr der Fehler stört.');
      if (f.titel.value.trim().length < 4) return halt(f.titel, 'Bitte eine kurze Überschrift schreiben.'); if (f.text.value.trim().length < 10) return halt(f.text, 'Bitte in ein, zwei Sätzen beschreiben, was passiert ist.');
      var o = { bilder: bilder.map(function (d) { return d.slice(d.indexOf(',') + 1); }) }; ['bereich', 'schwere', 'titel', 'text', 'schritte', 'geraet', 'kontakt', 'firma'].forEach(function (n) { o[n] = f[n].value; });
      var b = $('ab'); b.disabled = true; b.textContent = 'Wird gesendet';
      fetch('/api/melden', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'x-ayvo': '1' }, body: JSON.stringify(o) })
        .then(function (r) { return r.json().catch(function () { return { error: 'Der Server antwortet gerade nicht. Bitte gleich noch mal versuchen.' }; }); }, function () { throw new Error('Keine Verbindung. Dein Text ist noch da, versuch es gleich noch mal.'); })
        .then(function (r) { if (!r.ok) throw new Error(r.error); $('nr').textContent = '#' + r.nr; $('link').value = location.origin + r.link; $('auf').href = r.link; f.hidden = true; $('fertig').hidden = false; $('fertig').focus(); $('fertig').scrollIntoView({ block: 'center' }); })
        .catch(function (x) { sag(x.message); }).then(function () { b.disabled = false; b.textContent = 'Fehler melden'; });
    };
    $('link').onclick = function () { this.select(); };
    $('kopier').onclick = function () { var k = this, da = function () { k.textContent = 'Kopiert'; setTimeout(function () { k.textContent = 'Link kopieren'; }, 2000); }; navigator.clipboard ? navigator.clipboard.writeText($('link').value).then(da, function () { $('link').select(); }) : $('link').select(); };
    $('noch').onclick = function () { var g = f.geraet.value, ko = f.kontakt.value; f.reset(); f.geraet.value = g; f.kontakt.value = ko; bilder = []; zeige(); $('fertig').hidden = true; f.hidden = false; f.titel.focus(); scrollTo(0, 0); };
  });
})();
