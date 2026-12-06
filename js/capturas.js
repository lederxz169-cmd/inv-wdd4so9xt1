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
 * Fotos de los equipos de cada orden, con su nombre: ONT, Deco 1, Deco 2, Dongle 1, Access point 1...
 * Los espacios salen solos según los equipos de la orden; también se puede agregar "Otra foto" con el nombre que se quiera.
 * Se guardan en IndexedDB (tabla "fotos"), unidas al número de orden. Si se toma otra foto en el mismo espacio, reemplaza la anterior.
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
  function avisar() { window.dispatchEvent(new Event('capturas')); }

  // Espacios de foto según los equipos: [{name, qty}] -> ['ONT', 'Deco 1', 'Deco 2', ...]
  window.fotoEspacios = function (mats) {
    var c = { ONT: 0, Deco: 0, Dongle: 0, 'Access point': 0 };
    (mats || []).forEach(function (m) {
      var n = String(m.name || '').trim().toUpperCase(), q = parseInt(m.qty, 10) || 1;
      if (/^ONT\b/.test(n)) c.ONT += q; else if (/^DECO\b/.test(n)) c.Deco += q;
      else if (/^DONGLE\b/.test(n)) c.Dongle += q; else if (/ACCES+ ?POINT/.test(n)) c['Access point'] += q;
    });
    var r = [];
    Object.keys(c).forEach(function (k) {
      for (var i = 1; i <= c[k]; i++) r.push(k === 'ONT' ? (c[k] > 1 ? 'ONT ' + i : 'ONT') : k + ' ' + i);
    });
    return r;
  };

  window.FOTOS_N = {};
  tx('readonly', function (s) { return s.getAll(); }).then(function (a) {
    (a || []).forEach(function (f) { window.FOTOS_N[f.orden] = (window.FOTOS_N[f.orden] || 0) + 1; });
    avisar();
  }).catch(function () {});

  // Bloque dentro del detalle de cada orden. mats: materiales con nombre.
  window.fotosHtml = function (v, mats) {
    var o = v && v.orden; if (!o) return '';
    return '<div style="margin-top:12px;font-size:12px;font-weight:700;letter-spacing:.04em;color:var(--ac)">📸 FOTOS DE EQUIPOS (' + (window.FOTOS_N[o] || 0) + ')</div>' +
      '<div data-fotos="' + esc(o) + '" data-esp="' + esc(window.fotoEspacios(mats || v.materiales).join('|')) + '" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:6px"></div>';
  };

  var CASILLA = 'aspect-ratio:1;border-radius:8px;cursor:pointer;position:relative;overflow:hidden;';
  function pintar(el) {
    var o = el.getAttribute('data-fotos'), esp = (el.getAttribute('data-esp') || '').split('|').filter(Boolean), llave = o + '#' + esp.join('|');
    el.setAttribute('data-hecho', llave);
    if (!o) { el.innerHTML = '<div class="mut" style="grid-column:1/-1;font-size:13px">Escribe el número de orden para tomar las fotos.</div>'; return; }
    deOrden(o).then(function (fs) {
      if (el.getAttribute('data-hecho') !== llave) return;
      (el._urls || []).forEach(function (u) { URL.revokeObjectURL(u); }); el._urls = [];
      var por = {}; (fs || []).forEach(function (f) { var e = f.etiqueta || 'Foto'; if (!por[e] || por[e].creada < f.creada) por[e] = f; });
      var todas = esp.slice(); Object.keys(por).forEach(function (e) { if (todas.indexOf(e) < 0) todas.push(e); });
      el.innerHTML = todas.map(function (e) {
        var f = por[e];
        if (f) {
          var u = URL.createObjectURL(f.img); el._urls.push(u);
          return '<div data-foto-ver="' + f.id + '" style="' + CASILLA + 'border:1px solid var(--bd)"><img src="' + u + '" style="width:100%;height:100%;object-fit:cover;display:block"><span style="position:absolute;left:0;right:0;bottom:0;padding:3px 4px;font-size:11px;font-weight:700;color:#fff;background:rgba(0,0,0,.65);text-align:center">✅ ' + esc(e) + '</span></div>';
        }
        return '<div data-foto-tomar="' + esc(o) + '" data-et="' + esc(e) + '" style="' + CASILLA + 'border:1px dashed var(--ac);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:12px;font-weight:700;text-align:center;padding:4px"><span style="font-size:22px">📸</span>' + esc(e) + '</div>';
      }).join('') + '<div data-foto-otra="' + esc(o) + '" style="' + CASILLA + 'border:1px dashed var(--bd);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:12px;text-align:center" class="mut"><span style="font-size:22px">➕</span>Otra foto</div>';
    });
  }
  function repintar(o) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-fotos]'), function (el) { if (!o || el.getAttribute('data-fotos') === o) pintar(el); });
  }
  function revisar() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-fotos]'), function (el) {
      var llave = el.getAttribute('data-fotos') + '#' + (el.getAttribute('data-esp') || '').split('|').filter(Boolean).join('|');
      if (el.getAttribute('data-hecho') !== llave) pintar(el);
    });
  }
  new MutationObserver(revisar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-fotos', 'data-esp'] });

  function comprimir(file, listo) {
    var im = new Image(), u = URL.createObjectURL(file);
    im.onload = function () {
      URL.revokeObjectURL(u);
      var k = Math.min(1, 1280 / Math.max(im.width, im.height)), w = Math.round(im.width * k), h = Math.round(im.height * k);
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h);
      cv.toBlob(listo, 'image/jpeg', 0.72);
    };
    im.src = u;
  }
  // Guarda una foto en un espacio; si ya había una con ese nombre, la reemplaza.
  window.fotoGuardar = function (o, etiqueta, blob, sinReemplazar) {
    o = String(o);
    return deOrden(o).then(function (fs) {
      var viejas = (fs || []).filter(function (f) { return (f.etiqueta || 'Foto') === etiqueta; });
      if (sinReemplazar && viejas.length) return; // al importar: si ya hay foto en ese espacio, se deja la del celular
      return tx('readwrite', function (s) {
        viejas.forEach(function (f) { s.delete(f.id); });
        return s.add({ orden: o, etiqueta: etiqueta, img: blob, creada: Date.now() });
      }).then(function () {
        window.FOTOS_N[o] = (window.FOTOS_N[o] || 0) + 1 - viejas.length; repintar(o); avisar();
      });
    });
  };
  function pedir(o, etiqueta) {
    if (!o) { alert('Escribe primero el número de orden'); return; }
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files[0]; if (!f) return;
      comprimir(f, function (blob) { window.fotoGuardar(o, etiqueta, blob).catch(function () { alert('No se pudo guardar la foto'); }); });
    };
    inp.click();
  }
  function ver(id) {
    tx('readonly', function (s) { return s.get(id); }).then(function (f) {
      if (!f) return;
      var et = f.etiqueta || 'Foto', u = URL.createObjectURL(f.img), host = document.querySelector('dialog[open]') || document.body, d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.94);display:flex;flex-direction:column;align-items:center;padding:12px;overflow:auto';
      d.innerHTML = '<div style="width:100%;max-width:560px;color:#fff;margin-bottom:8px"><b>📸 ' + esc(et) + ' · Orden ' + esc(f.orden) + '</b><div style="font-size:12px;opacity:.8">' + new Date(f.creada).toLocaleString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</div><div style="display:flex;gap:6px;margin-top:8px"><button data-r>🔄 Cambiar</button><button class="d" data-b>🗑️ Borrar</button><button data-c>✕ Cerrar</button></div></div><img style="max-width:560px;width:100%;border-radius:10px">';
      d.querySelector('img').src = u;
      var cerrar = function () { URL.revokeObjectURL(u); d.remove(); };
      d.querySelector('[data-c]').onclick = cerrar;
      d.querySelector('[data-r]').onclick = function () { cerrar(); pedir(f.orden, et); };
      d.querySelector('[data-b]').onclick = function () {
        if (!confirm('¿Borrar la foto de ' + et + '?')) return;
        tx('readwrite', function (s) { return s.delete(id); }).then(function () {
          window.FOTOS_N[f.orden] = Math.max(0, (window.FOTOS_N[f.orden] || 1) - 1); cerrar(); repintar(f.orden); avisar();
        });
      };
      d.onclick = function (e) { if (e.target === d) cerrar(); };
      host.appendChild(d);
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-foto-tomar],[data-foto-otra],[data-foto-ver]');
    if (!b) return;
    e.stopPropagation();
    if (b.hasAttribute('data-foto-ver')) return ver(+b.getAttribute('data-foto-ver'));
    if (b.hasAttribute('data-foto-tomar')) return pedir(b.getAttribute('data-foto-tomar'), b.getAttribute('data-et'));
    var o = b.getAttribute('data-foto-otra'); if (!o) return pedir('', '');
    var n = prompt('¿De qué es la foto? (ej: Deco 4, Roseta, Caja)', 'Otra foto');
    if (n && n.trim()) pedir(o, n.trim());
  }, true);

  // Bloque de fotos en el formulario de la orden (antes del botón Guardar).
  function enFormulario() {
    var btn = $('nBtn'); if (!btn || $('fForm')) return;
    var box = document.createElement('div');
    box.id = 'fForm';
    box.style.cssText = 'border:1px dashed var(--bd);border-radius:8px;padding:8px;margin-bottom:8px';
    box.innerHTML = '<h2>📸 Fotos de equipos</h2><div class="mut" style="font-size:13px;margin-bottom:6px">Los espacios salen según los equipos que agregues (ONT, Deco 1, Deco 2...). Toca uno para tomar la foto.</div><div id="fFormGrid" data-fotos="" data-esp="" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"></div>';
    btn.parentNode.insertBefore(box, btn);
    var sync = function () {
      var g = $('fFormGrid'), v = ($('nOrden').value || '').trim(), mats = [];
      Array.prototype.forEach.call(document.querySelectorAll('#nLines .ln'), function (n) {
        var row = n.closest('.row') || n.parentNode, q = row && row.querySelector('.lq');
        mats.push({ name: n.value, qty: q && q.value ? q.value : 1 });
      });
      var esp = window.fotoEspacios(mats).join('|');
      if (g.getAttribute('data-fotos') !== v) g.setAttribute('data-fotos', v);
      if (g.getAttribute('data-esp') !== esp) g.setAttribute('data-esp', esp);
    };
    $('nOrden').addEventListener('input', sync);
    setInterval(sync, 700);
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', enFormulario); else enFormulario();
})();
