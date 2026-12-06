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
      var r = indexedDB.open(BD, 2);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains(TABLA)) d.createObjectStore(TABLA);
        if (!d.objectStoreNames.contains('fotos')) d.createObjectStore('fotos', { keyPath: 'id', autoIncrement: true }).createIndex('orden', 'orden');
      };
      r.onsuccess = function () { bd = r.result; ok(bd); };
      r.onerror = function () { mal(r.error); };
    });
  }
  function op(modo, fn, tabla) {
    return abrir().then(function (d) {
      return new Promise(function (ok, mal) {
        var t = d.transaction(tabla || TABLA, modo), s = t.objectStore(tabla || TABLA), r = fn(s);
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

/*
 * Fotos de los equipos de cada orden (varias por orden), tomadas con la cámara o elegidas de la galería.
 * Se guardan en IndexedDB (tabla "fotos"), unidas al número de orden.
 */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  function abrir() {
    return new Promise(function (ok, mal) {
      var r = indexedDB.open('inv-capturas', 2);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('capturas')) d.createObjectStore('capturas');
        if (!d.objectStoreNames.contains('fotos')) d.createObjectStore('fotos', { keyPath: 'id', autoIncrement: true }).createIndex('orden', 'orden');
      };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { mal(r.error); };
    });
  }
  function tx(modo, fn) {
    return abrir().then(function (d) {
      return new Promise(function (ok, mal) {
        var t = d.transaction('fotos', modo), r = fn(t.objectStore('fotos'));
        t.oncomplete = function () { ok(r && r.result); d.close(); };
        t.onerror = function () { mal(t.error); d.close(); };
      });
    });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function deOrden(o) { return tx('readonly', function (s) { return s.index('orden').getAll(String(o)); }); }

  window.FOTOS_N = {};
  tx('readonly', function (s) { return s.getAll(); }).then(function (a) {
    (a || []).forEach(function (f) { window.FOTOS_N[f.orden] = (window.FOTOS_N[f.orden] || 0) + 1; });
    window.dispatchEvent(new Event('capturas'));
  }).catch(function () {});

  // Bloque que va dentro del detalle de cada orden.
  window.fotosHtml = function (v) {
    var o = v && v.orden; if (!o) return '';
    return '<div style="margin-top:12px;font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--ac)">📸 FOTOS DE EQUIPOS (' + (window.FOTOS_N[o] || 0) + ')</div>' +
      '<div data-fotos="' + esc(o) + '" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px"></div>' +
      '<div class="row" style="margin-top:8px"><button data-foto-cam="' + esc(o) + '">📸 Tomar foto</button><button data-foto-gal="' + esc(o) + '">🖼️ De la galería</button></div>';
  };

  function pintar(el) {
    var o = el.getAttribute('data-fotos');
    el.setAttribute('data-hecho', o);
    (el._urls || []).forEach(function (u) { URL.revokeObjectURL(u); }); el._urls = [];
    if (!o) { el.innerHTML = ''; return; }
    deOrden(o).then(function (fs) {
      if (el.getAttribute('data-fotos') !== o) return;
      el.innerHTML = (fs || []).map(function (f) {
        var u = URL.createObjectURL(f.img); el._urls.push(u);
        return '<img data-foto-ver="' + f.id + '" src="' + u + '" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;border:1px solid var(--bd);cursor:pointer">';
      }).join('') || '<div class="mut" style="grid-column:1/-1;font-size:13px">Sin fotos todavía.</div>';
    });
  }
  function repintar(o) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-fotos]'), function (el) { if (!o || el.getAttribute('data-fotos') === o) pintar(el); });
  }
  // Cada vez que aparece un bloque de fotos en pantalla, se llenan sus miniaturas.
  new MutationObserver(function () {
    Array.prototype.forEach.call(document.querySelectorAll('[data-fotos]'), function (el) {
      if (el.getAttribute('data-hecho') !== el.getAttribute('data-fotos')) pintar(el);
    });
  }).observe(document.body, { childList: true, subtree: true });

  function guardar(o, file) {
    var im = new Image(), u = URL.createObjectURL(file);
    im.onload = function () {
      URL.revokeObjectURL(u);
      var k = Math.min(1, 1280 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k);
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h);
      cv.toBlob(function (blob) {
        tx('readwrite', function (s) { return s.add({ orden: String(o), img: blob, creada: Date.now() }); }).then(function () {
          window.FOTOS_N[o] = (window.FOTOS_N[o] || 0) + 1; repintar(o); window.dispatchEvent(new Event('capturas'));
        }).catch(function () { alert('No se pudo guardar la foto'); });
      }, 'image/jpeg', 0.72);
    };
    im.src = u;
  }
  function pedir(o, camara) {
    if (!o) { alert('Escribe primero el número de orden'); return; }
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; if (camara) inp.setAttribute('capture', 'environment');
    if (!camara) inp.multiple = true;
    inp.onchange = function () { Array.prototype.forEach.call(inp.files, function (f) { guardar(o, f); }); };
    inp.click();
  }
  function ver(id) {
    tx('readonly', function (s) { return s.get(id); }).then(function (f) {
      if (!f) return;
      var u = URL.createObjectURL(f.img), host = document.querySelector('dialog[open]') || document.body, d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.94);display:flex;flex-direction:column;align-items:center;padding:12px;overflow:auto';
      d.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;max-width:560px;color:#fff;margin-bottom:8px"><b>📸 Orden ' + esc(f.orden) + ' · ' + new Date(f.creada).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '</b><span style="display:flex;gap:6px"><button class="d" data-b>🗑️ Borrar</button><button data-c>✕ Cerrar</button></span></div><img style="max-width:560px;width:100%;border-radius:10px">';
      d.querySelector('img').src = u;
      var cerrar = function () { URL.revokeObjectURL(u); d.remove(); };
      d.querySelector('[data-c]').onclick = cerrar;
      d.querySelector('[data-b]').onclick = function () {
        if (!confirm('¿Borrar esta foto?')) return;
        tx('readwrite', function (s) { return s.delete(id); }).then(function () {
          window.FOTOS_N[f.orden] = Math.max(0, (window.FOTOS_N[f.orden] || 1) - 1); cerrar(); repintar(f.orden); window.dispatchEvent(new Event('capturas'));
        });
      };
      d.onclick = function (e) { if (e.target === d) cerrar(); };
      host.appendChild(d);
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-foto-cam],[data-foto-gal],[data-foto-ver],#fFormCam,#fFormGal');
    if (!b) return;
    e.stopPropagation();
    if (b.id === 'fFormCam' || b.id === 'fFormGal') return pedir(($('nOrden').value || '').trim(), b.id === 'fFormCam');
    if (b.hasAttribute('data-foto-ver')) return ver(+b.getAttribute('data-foto-ver'));
    pedir(b.getAttribute('data-foto-cam') || b.getAttribute('data-foto-gal'), b.hasAttribute('data-foto-cam'));
  }, true);

  // Bloque de fotos en el formulario de la orden (antes del botón Guardar).
  function enFormulario() {
    var btn = $('nBtn'); if (!btn || $('fForm')) return;
    var box = document.createElement('div');
    box.id = 'fForm';
    box.style.cssText = 'border:1px dashed var(--bd);border-radius:8px;padding:8px;margin-bottom:8px';
    box.innerHTML = '<h2>📸 Fotos de equipos</h2><div class="mut" style="font-size:13px;margin-bottom:6px">Quedan guardadas en esta orden (según el número de orden).</div><div id="fFormGrid" data-fotos="" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"></div><div class="row" style="margin-top:8px"><button id="fFormCam">📸 Tomar foto</button><button id="fFormGal">🖼️ De la galería</button></div>';
    btn.parentNode.insertBefore(box, btn);
    var sync = function () { var g = $('fFormGrid'), v = ($('nOrden').value || '').trim(); if (g.getAttribute('data-fotos') !== v) { g.setAttribute('data-fotos', v); pintar(g); } };
    $('nOrden').addEventListener('input', sync);
    setInterval(sync, 800); // por si el número cambia al editar o limpiar el formulario
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enFormulario); else enFormulario();
})();
