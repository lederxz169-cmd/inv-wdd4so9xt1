/*
 * Leer etiqueta de ONT/OLT: con una foto saca nombre de red (SSID), contraseña WiFi,
 * usuario y contraseña del panel, IP, GPON SN y MAC.
 * 1) Lee los códigos QR/barras de la foto (BarcodeDetector). El QR de WiFi trae SSID y clave exactos.
 * 2) Lee el texto con Tesseract.js (OCR). Necesita internet la primera vez para bajar el lector.
 * Todos los campos se pueden corregir a mano antes de copiarlos.
 */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var dlg = $('etDlg'), foto = $('etFoto'), prev = $('etPrev'), est = $('etEst'), campos = $('etCampos'), txt = $('etTxt');
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  var CAMPOS = [
    ['ssid', 'Nombre de red (SSID)'], ['ssid5', 'Red 5G (SSID)'], ['wifi', 'Contraseña WiFi'],
    ['user', 'Usuario del panel'], ['pass', 'Contraseña del panel'], ['ip', 'IP del panel'],
    ['sn', 'SN / GPON SN'], ['mac', 'MAC']
  ];

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function cargarScript(src) {
    return new Promise(function (ok, mal) {
      if (window.Tesseract) return ok();
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s);
    });
  }

  // ---------- Interpretar texto ----------
  function limpiarValor(v) { return String(v || '').replace(/^[\s:：=\-|]+/, '').replace(/[\s|]+$/, '').trim(); }
  function primero(lineas, re, grupo) {
    for (var i = 0; i < lineas.length; i++) {
      var m = lineas[i].match(re);
      if (m) {
        var v = limpiarValor(m[grupo || m.length - 1]);
        // Si la etiqueta está en una línea y el valor en la siguiente.
        if (!v && lineas[i + 1]) v = limpiarValor(lineas[i + 1]);
        if (v) return v;
      }
    }
    return '';
  }
  function interpretar(texto) {
    var L = texto.split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var r = {};
    var ssids = [];
    L.forEach(function (l, i) {
      var m = l.match(/(?:SSID|WLAN ?Name|Wi-?Fi ?Name|Network ?Name|Nombre de (?:la )?red)\s*(?:\(?\s*(2[.,]4|5)\s*G?(?:Hz)?\s*\)?)?\s*[:：=]?\s*(.*)$/i);
      if (m) { var v = limpiarValor(m[2]) || limpiarValor(L[i + 1]); if (v) ssids.push({ v: v, b: m[1] || (/5\s*G/i.test(l) ? '5' : '') }); }
    });
    ssids.forEach(function (s) { if (s.b === '5' && !r.ssid5) r.ssid5 = s.v; else if (!r.ssid) r.ssid = s.v; else if (!r.ssid5 && s.v !== r.ssid) r.ssid5 = s.v; });
    r.wifi = primero(L, /(?:WLAN ?Key|Wi-?Fi ?(?:Key|Password|Pass|Clave)|WPA2? ?(?:Key|PSK)?|Network ?Key|PSK|Clave ?(?:WiFi|de red)|Contrase(?:ñ|n)a ?(?:WiFi|de red))\s*[:：=]?\s*(.*)$/i);
    r.user = primero(L, /\b(?:User ?name|User|Usuario|Web ?User)\b\s*[:：=]?\s*(\S*)/i);
    if (/:\/\/|^www\./i.test(r.user)) r.user = '';
    // Contraseña del panel: línea con "Password" que no sea la de WiFi.
    for (var i = 0; i < L.length; i++) {
      if (/(wlan|wi-?fi|wpa|network|psk|red)/i.test(L[i])) continue;
      var m2 = L[i].match(/(?:Password|Passw(?:or)?d|Pwd|Contrase(?:ñ|n)a|Clave)\s*[:：=]?\s*(\S*)/i);
      if (m2) { r.pass = limpiarValor(m2[1]) || limpiarValor(L[i + 1]); if (r.pass) break; }
    }
    var ip = texto.match(/\b((?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})\b/);
    if (ip) r.ip = ip[1];
    var mac = texto.match(/\b([0-9A-F]{2}(?:[:\-][0-9A-F]{2}){5})\b/i) || texto.match(/MAC\s*(?:ADDR(?:ESS)?)?\s*[:：=]?\s*([0-9A-F]{12})\b/i);
    if (mac) r.mac = mac[1].toUpperCase();
    r.sn = primero(L, /(?:GPON ?SN|PON ?SN|S\/N|SN|Serial(?: ?No\.?| ?Number)?|N(?:ú|u)mero de serie)\s*[:：=]?\s*([A-Z0-9\-]{6,})/i);
    return r;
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

  function procesar(archivo) {
    var url = URL.createObjectURL(archivo);
    prev.src = url; prev.style.display = 'block';
    campos.innerHTML = ''; txt.textContent = '';
    var r = {};
    est.textContent = '🔎 Buscando códigos QR y de barras…';
    var codigos = (window.BarcodeDetector ? createImageBitmap(archivo).then(function (img) {
      return new BarcodeDetector().detect(img);
    }).catch(function () { return []; }) : Promise.resolve([])).then(function (cs) {
      var otros = [];
      (cs || []).forEach(function (c) { if (!leerQRWifi(c.rawValue, r)) otros.push(c.rawValue); });
      return otros;
    });
    codigos.then(function (otros) {
      est.textContent = '📖 Leyendo el texto de la etiqueta… (la primera vez tarda un poco más)';
      return cargarScript(TESS).then(function () {
        return Tesseract.recognize(archivo, 'eng', {
          logger: function (m) { if (m.status === 'recognizing text') est.textContent = '📖 Leyendo el texto… ' + Math.round(m.progress * 100) + '%'; }
        });
      }).then(function (o) {
        var texto = (o && o.data && o.data.text) || '';
        txt.textContent = texto + (otros.length ? '\n\nCódigos de barras: ' + otros.join(' | ') : '');
        var t = interpretar(texto + '\n' + otros.join('\n'));
        Object.keys(t).forEach(function (k) { if (t[k] && !r[k]) r[k] = t[k]; });
        // Un código de barras de 12 hex suele ser la MAC; uno largo alfanumérico, el SN.
        otros.forEach(function (v) {
          var c = v.replace(/[^A-Za-z0-9]/g, '');
          if (!r.mac && /^[0-9A-F]{12}$/i.test(c)) r.mac = c.toUpperCase().match(/../g).join(':');
          else if (!r.sn && /^[A-Z0-9]{8,20}$/i.test(c)) r.sn = c.toUpperCase();
        });
        est.textContent = Object.keys(r).length ? '✅ Listo. Revisa los datos y corrige si algo salió mal.' : '⚠️ No se pudo leer. Toma la foto más cerca, derecha y con buena luz.';
        mostrarCampos(r);
      }).catch(function () {
        est.textContent = Object.keys(r).length ? '⚠️ Solo se leyó el código QR (para leer el texto se necesita internet).' : '⚠️ No se pudo leer el texto. Revisa tu internet y vuelve a intentar.';
        mostrarCampos(r);
      });
    });
  }

  $('etBtn').onclick = function () { prev.style.display = 'none'; campos.innerHTML = ''; txt.textContent = ''; est.textContent = 'Toma una foto de la etiqueta, derecha y con buena luz.'; pintarNotas(); dlg.showModal(); };
  $('etX').onclick = function () { dlg.close(); };
  $('etTomar').onclick = function () { foto.click(); };
  foto.onchange = function () { var f = this.files[0]; if (f) procesar(f); this.value = ''; };

  window.__etiquetaInterpretar = interpretar; // para pruebas
})();
