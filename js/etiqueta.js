/*
 * Leer etiqueta de ONT/OLT: con una foto saca nombre de red (SSID), contraseña WiFi,
 * usuario y contraseña del panel, IP, GPON SN y MAC.
 * 1) Lee los códigos QR/barras de la foto (BarcodeDetector). El QR de WiFi trae SSID y clave exactos;
 *    el código de barras trae la MAC y el SN exactos.
 * 2) Lee el texto con Tesseract.js (OCR), con la foto preparada y girada por js/etiqueta-leer.js.
 *    Necesita internet la primera vez para bajar el lector.
 * 3) En las Skyworth de Claro, usuario, contraseña del panel y red se calculan de la MAC.
 * Todos los campos se pueden corregir a mano antes de copiarlos.
 */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var dlg = $('etDlg'), foto = $('etFoto'), prev = $('etPrev'), est = $('etEst'), campos = $('etCampos'), txt = $('etTxt');
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  var CAMPOS = [
    ['ssid', 'Nombre de red (SSID)'], ['ssid5', 'Red 5G (SSID)'], ['wifi', 'Contraseña WiFi'],
    ['user', 'Usuario del panel'], ['pass', 'Contraseña del panel'], ['ip', 'IP del panel'],
    ['sn', 'SN / GPON SN'], ['mac', 'MAC'], ['modelo', 'Modelo']
  ];

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function cargarScript(src) {
    return new Promise(function (ok, mal) {
      if (window.Tesseract) return ok();
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s);
    });
  }

  // QR de WiFi: WIFI:T:WPA;S:MiRed;P:clave;;
  function leerQRWifi(v, r) {
    var m = /^WIFI:/i.test(v) && v;
    if (!m) return false;
    var campo = function (k) { var x = v.match(new RegExp('(?:^|;|:)' + k + ':((?:\\\\.|[^;])*)', 'i')); return x ? x[1].replace(/\\(.)/g, '$1') : ''; };
    if (campo('S')) r.ssid = r.ssid && r.ssid !== campo('S') ? r.ssid : campo('S');
    if (campo('P')) r.wifi = campo('P');
    return true;
  }

  // ---------- Pantalla ----------
  function mostrarCampos(r) {
    campos.innerHTML = CAMPOS.map(function (c) {
      return '<div class="etF"><label>' + c[1] + '</label><div class="row" style="margin:0"><input data-k="' + c[0] + '" value="' + esc(r[c[0]] || '') + '" placeholder="—" autocapitalize="off" spellcheck="false"><button data-cp="' + c[0] + '" style="flex:0 0 70px">Copiar</button></div></div>';
    }).join('') + '<div class="row" style="margin-top:10px"><button id="etTodo">📋 Copiar todo</button><button id="etInv">📦 ¿Está en inventario?</button></div><button id="etGuardar" class="p" style="width:100%">💾 Guardar como nota</button>';
    Array.prototype.forEach.call(campos.querySelectorAll('button[data-cp]'), function (b) {
      b.onclick = function () { copiar(campos.querySelector('input[data-k="' + b.getAttribute('data-cp') + '"]').value, b); };
    });
    $('etTodo').onclick = function () {
      var t = CAMPOS.map(function (c) { var v = campos.querySelector('input[data-k="' + c[0] + '"]').value; return v ? c[1] + ': ' + v : ''; }).filter(Boolean).join('\n');
      copiar(t, $('etTodo'));
    };
    $('etGuardar').onclick = function () {
      var d = {}; CAMPOS.forEach(function (c) { var v = campos.querySelector('input[data-k="' + c[0] + '"]').value.trim(); if (v) d[c[0]] = v; });
      if (!Object.keys(d).length) { est.textContent = 'No hay datos para guardar.'; return; }
      var n = leerNotas(), id = 'n' + Date.now();
      n[id] = { creada: Date.now(), datos: d };
      guardarNotas(n); pintarNotas();
      est.textContent = '✅ Nota guardada. La ves abajo en "Notas guardadas".';
      $('etNotas').open = true; $('etNotas').scrollIntoView({ behavior: 'smooth' });
    };
    $('etInv').onclick = function () {
      var v = campos.querySelector('input[data-k="mac"]').value || campos.querySelector('input[data-k="sn"]').value;
      if (!v) { est.textContent = 'No hay MAC ni SN para buscar.'; return; }
      dlg.close(); $('scDlg').showModal(); $('scMan').value = v; $('scBuscar').click();
    };
  }
  function copiar(t, b) {
    if (!t) return;
    var ok = function () { var o = b.textContent; b.textContent = '✔'; setTimeout(function () { b.textContent = o; }, 1200); };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok, function () { prompt('Copia el texto:', t); });
    else prompt('Copia el texto:', t);
  }

  // ---------- Notas guardadas ----------
  function leerNotas() { try { return JSON.parse(localStorage.getItem('inv:etiquetas') || '{}'); } catch (e) { return {}; } }
  function guardarNotas(n) { localStorage.setItem('inv:etiquetas', JSON.stringify(n)); }
  function textoNota(d) { return CAMPOS.map(function (c) { return d[c[0]] ? c[1] + ': ' + d[c[0]] : ''; }).filter(Boolean).join('\n'); }
  function pintarNotas() {
    var n = leerNotas(), ids = Object.keys(n).sort(function (a, b) { return n[b].creada - n[a].creada; });
    $('etNotasN').textContent = ids.length;
    $('etLista').innerHTML = ids.length ? ids.map(function (id) {
      var x = n[id], f = new Date(x.creada);
      return '<div class="etNota"><div class="mut" style="font-size:12px">📅 ' + f.toLocaleDateString('es-CO') + ' · 🕐 ' + f.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) + '</div>'
        + '<pre>' + esc(textoNota(x.datos)) + '</pre>'
        + '<div class="row" style="margin:6px 0 0"><button data-nc="' + id + '">📋 Copiar</button>' + (navigator.share ? '<button data-ns="' + id + '">📤 Enviar</button>' : '') + '<button class="d" data-nd="' + id + '">🗑️ Eliminar</button></div></div>';
    }).join('') : '<div class="empty">No hay notas guardadas.</div>';
    Array.prototype.forEach.call($('etLista').querySelectorAll('button[data-nc]'), function (b) { b.onclick = function () { copiar(textoNota(leerNotas()[b.getAttribute('data-nc')].datos), b); }; });
    Array.prototype.forEach.call($('etLista').querySelectorAll('button[data-ns]'), function (b) { b.onclick = function () { navigator.share({ text: textoNota(leerNotas()[b.getAttribute('data-ns')].datos) }).catch(function () {}); }; });
    Array.prototype.forEach.call($('etLista').querySelectorAll('button[data-nd]'), function (b) { b.onclick = function () {
      if (!confirm('¿Eliminar esta nota?')) return;
      var m = leerNotas(); delete m[b.getAttribute('data-nd')]; guardarNotas(m); pintarNotas();
    }; });
  }
  $('etBorrarTodas').onclick = function () { if (confirm('¿Eliminar TODAS las notas guardadas?')) { guardarNotas({}); pintarNotas(); } };
  window.addEventListener('storage', function (e) { if (e.key === 'inv:etiquetas') pintarNotas(); });

  // ---------- Leer la foto ----------
  // La foto se pasa a grises, se mejora el contraste y se pasa a blanco y negro (EtiquetaLeer).
  // Como muchas fotos quedan de lado o al revés, primero se busca el lado derecho y luego
  // se lee varias veces con distintos ajustes para votar la clave WiFi letra por letra.
  var E = window.EtiquetaLeer, worker = null;

  function cargarImagen(archivo) {
    if (window.createImageBitmap) return createImageBitmap(archivo);
    return new Promise(function (ok, mal) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = mal; i.src = URL.createObjectURL(archivo); });
  }
  // Grises con el lado más largo en "lado" píxeles.
  function grises(img, lado) {
    var w0 = img.width, h0 = img.height, s = lado / Math.max(w0, h0);
    var w = Math.round(w0 * s), h = Math.round(h0 * s);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
    for (var i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000;
    return { g: E.contraste(g), w: w, h: h };
  }
  function lienzo(R) {
    var c = document.createElement('canvas'); c.width = R.w; c.height = R.h;
    var x = c.getContext('2d'), im = x.createImageData(R.w, R.h);
    for (var i = 0, j = 0; i < R.g.length; i++, j += 4) { im.data[j] = im.data[j + 1] = im.data[j + 2] = R.g[i]; im.data[j + 3] = 255; }
    x.putImageData(im, 0, 0);
    return c;
  }
  function obtenerLector() {
    if (worker) return Promise.resolve(worker);
    return cargarScript(TESS).then(function () { return Tesseract.createWorker('eng'); }).then(function (w) { worker = w; return w; });
  }

  function procesar(archivo) {
    var url = URL.createObjectURL(archivo);
    prev.src = url; prev.style.display = 'block';
    campos.innerHTML = ''; txt.textContent = '';
    var r = {}, barras = {};
    est.textContent = '🔎 Buscando códigos QR y de barras…';
    var codigos = (window.BarcodeDetector ? createImageBitmap(archivo).then(function (img) {
      return new BarcodeDetector().detect(img);
    }).catch(function () { return []; }) : Promise.resolve([])).then(function (cs) {
      var otros = [];
      (cs || []).forEach(function (c) { if (!leerQRWifi(c.rawValue, r)) otros.push(c.rawValue); });
      // Un código de barras de 12 hex es la MAC; uno largo alfanumérico, el SN. Son exactos.
      otros.forEach(function (v) {
        var c = v.replace(/[^A-Za-z0-9]/g, '');
        if (!barras.mac && /^[0-9A-F]{12}$/i.test(c)) barras.mac = c.toUpperCase().match(/../g).join(':');
        else if (!barras.sn && /^[A-Z0-9]{8,20}$/i.test(c)) barras.sn = c.toUpperCase();
      });
      return otros;
    });

    var img, cache = {}, textos = [], giro = 0;
    function leer(aj, rot) {
      var G = cache[aj.lado] || (cache[aj.lado] = grises(img, aj.lado));
      var b = E.adaptativo(G.g, G.w, G.h, Math.round(Math.max(G.w, G.h) / 40), aj.k);
      return worker.setParameters({ tessedit_pageseg_mode: aj.psm }).then(function () {
        return worker.recognize(lienzo(E.rotar(b, G.w, G.h, rot)));
      }).then(function (o) { return (o && o.data && o.data.text) || ''; });
    }

    codigos.then(function (otros) {
      est.textContent = '📖 Preparando el lector… (la primera vez necesita internet y tarda un poco más)';
      return Promise.all([obtenerLector(), cargarImagen(archivo)]).then(function (x) {
        img = x[1];
        // 1) Buscar el lado derecho de la foto.
        var giros = [0, 90, 270, 180], mejor = null, i = 0;
        function siguiente() {
          if (i >= giros.length || (mejor && mejor.p >= 6)) return Promise.resolve();
          var rot = giros[i++];
          est.textContent = '🔄 Buscando el lado derecho de la foto… (' + i + ' de 4)';
          return leer(E.GIRAR, rot).then(function (t) {
            var p = E.puntaje(t);
            if (!mejor || p > mejor.p) mejor = { rot: rot, p: p, t: t };
            return siguiente();
          });
        }
        return siguiente().then(function () {
          giro = mejor.rot; textos.push(mejor.t);
          // 2) Más lecturas ya derecha, para la clave WiFi.
          var j = 0;
          function extra() {
            if (j >= E.EXTRA.length || mejor.p < 3) return Promise.resolve();
            var aj = E.EXTRA[j++];
            est.textContent = '📖 Leyendo la clave WiFi… (' + j + ' de ' + E.EXTRA.length + ')';
            return leer(aj, giro).then(function (t) { textos.push(t); return extra(); });
          }
          return extra();
        }).then(function () { return otros; });
      });
    }).then(function (otros) {
      var todo = textos.join('\n');
      txt.textContent = textos.map(function (t, i) { return '— Lectura ' + (i + 1) + ' —\n' + t; }).join('\n') + (otros.length ? '\n\nCódigos de barras: ' + otros.join(' | ') : '');
      var t = E.combinar(textos.map(E.interpretar));
      Object.keys(t).forEach(function (k) { if (t[k] && !r[k]) r[k] = t[k]; });
      Object.keys(barras).forEach(function (k) { r[k] = barras[k]; }); // el código de barras manda
      var sky = !!E.completarSkyworth(r, todo + '\n' + otros.join('\n')).modelo;
      var exacto = !!(barras.mac || barras.sn);
      est.innerHTML = Object.keys(r).length
        ? '✅ Listo. Revisa los datos.' + (sky ? (exacto ? '<br>🔒 Skyworth: usuario, contraseña del panel y red salen del código de barras (exactos).' : '<br>ℹ️ Skyworth: usuario, contraseña del panel y red calculados del texto leído; revísalos.') : '')
          + (r.wifi ? '<br>⚠️ <b>Compara la clave WiFi con la etiqueta</b> antes de dársela al cliente.' : '<br>⚠️ No se leyó la clave WiFi: toma la foto más cerca, con buena luz y sin brillo del flash.')
        : '⚠️ No se pudo leer. Toma la foto más cerca, con buena luz y sin brillo del flash.';
      mostrarCampos(r);
    }).catch(function () {
      est.textContent = Object.keys(r).length ? '⚠️ Solo se leyó el código QR (para leer el texto se necesita internet).' : '⚠️ No se pudo leer el texto. Revisa tu internet y vuelve a intentar.';
      Object.keys(barras).forEach(function (k) { r[k] = barras[k]; });
      if (E) E.completarSkyworth(r, '');
      mostrarCampos(r);
    });
  }

  $('etBtn').onclick = function () { prev.style.display = 'none'; campos.innerHTML = ''; txt.textContent = ''; est.textContent = 'Toma una foto de la etiqueta, derecha y con buena luz.'; pintarNotas(); dlg.showModal(); };
  $('etX').onclick = function () { dlg.close(); };
  $('etTomar').onclick = function () { foto.click(); };
  foto.onchange = function () { var f = this.files[0]; if (f) procesar(f); this.value = ''; };

  window.__etiquetaInterpretar = E.interpretar; // para pruebas
})();
