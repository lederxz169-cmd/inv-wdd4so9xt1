/*
 * Capturas de las órdenes (prueba de que la orden ya se llenó en la otra aplicación).
 * Las fotos se guardan en IndexedDB del celular (no en localStorage, que tiene poco espacio).
 * Cada orden tiene los botones "Ver captura" y "Adjuntar / Cambiar captura".
 */
(function () {
  var BD = 'inv-capturas', TABLA = 'capturas', bd = null;
  window.CAPS = {}; // número de orden -> fecha de la captura

  function abrir() {
    return new Promise(function (ok, mal) {
      if (bd) return ok(bd);
      var r = indexedDB.open(BD, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(TABLA); };
      r.onsuccess = function () { bd = r.result; ok(bd); };
      r.onerror = function () { mal(r.error); };
    });
  }
  function op(modo, fn) {
    return abrir().then(function (d) {
      return new Promise(function (ok, mal) {
        var t = d.transaction(TABLA, modo), s = t.objectStore(TABLA), r = fn(s);
        t.oncomplete = function () { ok(r && r.result); };
        t.onerror = function () { mal(t.error); };
      });
    });
  }
  function avisar() { window.dispatchEvent(new Event('capturas')); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function hoy() { var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function fmt(f) { var p = (f || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : f; }

  // Cargar la lista de órdenes que ya tienen captura.
  op('readonly', function (s) { return s.getAll(); }).then(function (todas) {
    (todas || []).forEach(function (c) { if (c && c.orden) window.CAPS[c.orden] = c.fecha || ''; });
    avisar();
  }).catch(function () {});

  window.capHtml = function (v) {
    var o = v && v.orden; if (!o) return '';
    var hay = Object.prototype.hasOwnProperty.call(window.CAPS, o);
    return '<div class="row" style="margin-top:10px">' +
      (hay ? '<button data-cap="' + esc(o) + '">📷 Ver captura</button>' : '') +
      '<button data-capadd="' + esc(o) + '">' + (hay ? '🔄 Cambiar captura' : '📎 Adjuntar captura') + '</button></div>';
  };

  function ver(o) {
    op('readonly', function (s) { return s.get(o); }).then(function (c) {
      if (!c) return;
      var url = URL.createObjectURL(c.img);
      var host = document.querySelector('dialog[open]') || document.body;
      var d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.94);display:flex;flex-direction:column;align-items:center;padding:12px;overflow:auto';
      d.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;max-width:560px;color:#fff;margin-bottom:8px"><b>📷 Orden ' + esc(o) + (c.fecha ? ' · ' + esc(fmt(c.fecha)) : '') + '</b><button style="flex:0 0 auto">✕ Cerrar</button></div><img style="max-width:560px;width:100%;border-radius:10px">';
      d.querySelector('img').src = url;
      var cerrar = function () { URL.revokeObjectURL(url); d.remove(); };
      d.querySelector('button').onclick = cerrar;
      d.onclick = function (e) { if (e.target === d) cerrar(); };
      host.appendChild(d);
    });
  }

  function adjuntar(o) {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      var im = new Image(), u = URL.createObjectURL(f);
      im.onload = function () {
        URL.revokeObjectURL(u);
        var w = Math.min(900, im.width), h = Math.round(im.height * w / im.width), cv = document.createElement('canvas');
        cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h);
        cv.toBlob(function (blob) {
          var c = { orden: o, img: blob, fecha: hoy(), creada: Date.now() };
          op('readwrite', function (s) { return s.put(c, o); }).then(function () {
            window.CAPS[o] = c.fecha; avisar();
            var b = document.querySelector('dialog[open] [data-capadd="' + o + '"]');
            if (b) { b.textContent = '🔄 Cambiar captura'; if (!b.previousElementSibling) { var v = document.createElement('button'); v.setAttribute('data-cap', o); v.textContent = '📷 Ver captura'; b.parentNode.insertBefore(v, b); } }
            alert('Captura guardada en la orden ' + o);
          }).catch(function () { alert('No se pudo guardar la captura'); });
        }, 'image/jpeg', 0.75);
      };
      im.src = u;
    };
    inp.click();
  }

  // Guardar una captura que viene del archivo de la página de Claude (no reemplaza una que ya exista).
  window.capGuardar = function (o, dataUrl) {
    if (!o || !dataUrl || Object.prototype.hasOwnProperty.call(window.CAPS, o)) return Promise.resolve();
    return fetch(dataUrl).then(function (r) { return r.blob(); }).then(function (blob) {
      var c = { orden: o, img: blob, fecha: hoy(), creada: Date.now() };
      return op('readwrite', function (s) { return s.put(c, o); }).then(function () { window.CAPS[o] = c.fecha; avisar(); });
    }).catch(function () {});
  };

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cap]');
    if (b) { e.stopPropagation(); ver(b.getAttribute('data-cap')); return; }
    b = e.target.closest('[data-capadd]');
    if (b) { e.stopPropagation(); adjuntar(b.getAttribute('data-capadd')); }
  }, true);
})();
