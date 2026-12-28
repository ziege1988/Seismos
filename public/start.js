// Direkt nach einer Aktualisierung können kurz alte und neue Dateien gemischt ankommen. Startet die App deshalb nicht, lädt sie bis zu fünfmal neu.
addEventListener('error', function (e) {
  if (document.getElementById('app').childElementCount || (e.target !== window && e.target.tagName !== 'SCRIPT')) return;
  var n = 0; try { n = +sessionStorage.getItem('neustart') || 0; sessionStorage.setItem('neustart', n + 1); } catch (x) { return; }
  if (n < 5) setTimeout(function () { location.reload(); }, 1500 + n * 1500);
}, true);
addEventListener('load', function () { setTimeout(function () { if (document.getElementById('app').childElementCount) try { sessionStorage.removeItem('neustart'); } catch (x) {} }, 3000); });
