/*
 * Escáner: con la cámara lee el código de barras o QR de la etiqueta de un equipo
 * y dice si ese serial está en el inventario, si ya se usó en una orden, si fue retirado o transferido.
 * Usa BarcodeDetector (Chrome en Android). Si no está disponible, se puede escribir el serial a mano.
 */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var dlg = $('scDlg'), vid = $('scVid'), res = $('scRes'), man = $('scMan');
  var flujo = null, bucle = null, detector = null;

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function limpio(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function leer(c) { try { return JSON.parse(localStorage.getItem('inv:' + c) || '{}'); } catch (e) { return {}; } }
  function fmt(f) { var a = (f || '').split('-'); return a.length === 3 ? a[2] + '/' + a[1] + '/' + a[0] : (f || ''); }

  // Busca un serial en inventario, órdenes, retirados y transferencias.
  function buscar(crudo) {
    var s = limpio(crudo);
    if (s.length < 4) return null;
    var coincide = function (code) { var c = limpio(code); return c && (c === s || (s.length >= 8 && (c.indexOf(s) > -1 || s.indexOf(c) > -1) && Math.min(c.length, s.length) >= 8)); };
    var mats = leer('materiales'), ins = leer('instalaciones'), tr = leer('transferencias');
    var r = { leido: crudo, stock: [], usado: [], retirado: [], transf: [] };
    Object.keys(mats).forEach(function (k) { var m = mats[k]; if (coincide(m.code)) r.stock.push(m); });
    Object.keys(ins).forEach(function (k) {
      var o = ins[k];
      (o.materiales || []).forEach(function (m) { if (coincide(m.code)) r.usado.push({ o: o, m: m }); });
      (o.retirados || []).forEach(function (x) { if (coincide(x.code)) r.retirado.push({ o: o, x: x }); });
    });
    Object.keys(tr).forEach(function (k) { var t = tr[k]; (t.equipos || []).forEach(function (e) { if (coincide(e.code)) r.transf.push({ t: t, e: e }); }); });
    return r;
  }

  function pintar(r) {
    if (!r) { res.innerHTML = '<div class="scR scNo">Escribe o escanea un serial de al menos 4 caracteres.</div>'; return; }
    var h = '<div class="mut" style="margin-bottom:6px">Leído: <b style="font-family:ui-monospace,Menlo,monospace">' + esc(r.leido) + '</b></div>';
    var enStock = r.stock.filter(function (m) { return m.qty > 0; });
    if (enStock.length) h += '<div class="scR scSi">✅ <b>SÍ está en tu inventario</b>' + enStock.map(function (m) { return '<div>' + esc(m.name || 'Sin nombre') + ' · ' + esc(m.code) + ' · cantidad ' + m.qty + '</div>'; }).join('') + '</div>';
    else if (r.stock.length) h += '<div class="scR scCero">🟡 <b>Está registrado pero en 0</b>' + r.stock.map(function (m) { return '<div>' + esc(m.name || 'Sin nombre') + ' · ' + esc(m.code) + '</div>'; }).join('') + '</div>';
    else h += '<div class="scR scNo">❌ <b>NO está en tu inventario</b></div>';
    if (r.usado.length) h += '<div class="scR scInfo">🔧 <b>Usado en orden</b>' + r.usado.map(function (u) { return '<div>Orden ' + esc(u.o.orden) + ' · ' + esc(fmt(u.o.fecha)) + '<br><span class="mut">' + esc(u.o.direccion || '') + '</span></div>'; }).join('') + '</div>';
    if (r.retirado.length) h += '<div class="scR scInfo">📤 <b>Retirado de un cliente</b>' + r.retirado.map(function (u) { return '<div>' + esc(u.x.name) + ' · orden ' + esc(u.o.orden) + ' · ' + esc(fmt(u.o.fecha)) + '</div>'; }).join('') + '</div>';
    if (r.transf.length) h += '<div class="scR scInfo">🔁 <b>En transferencias</b>' + r.transf.map(function (u) { return '<div>' + esc(fmt(u.t.fecha)) + ' · ' + esc(u.t.origen.nombre) + ' → ' + esc(u.t.destino.nombre) + '</div>'; }).join('') + '</div>';
    res.innerHTML = h;
    if (navigator.vibrate) navigator.vibrate(enStock.length ? 80 : [60, 60, 60]);
  }

  function parar() {
    if (bucle) { clearTimeout(bucle); bucle = null; }
    if (flujo) { flujo.getTracks().forEach(function (t) { t.stop(); }); flujo = null; }
    vid.srcObject = null;
  }

  function escanear() {
    if (!flujo || !detector) return;
    detector.detect(vid).then(function (cs) {
      var c = (cs || []).map(function (x) { return x.rawValue; }).filter(function (v) { return v && limpio(v).length >= 6; });
      if (c.length) {
        // Una etiqueta puede tener varios códigos (serial, MAC, GPON SN): se usa el primero que esté en datos.
        var mejor = null;
        c.forEach(function (v) { var r = buscar(v); if (r && !mejor && (r.stock.length || r.usado.length || r.retirado.length || r.transf.length)) mejor = r; });
        pintar(mejor || buscar(c[0]));
        man.value = (mejor || { leido: c[0] }).leido;
        parar(); $('scOtra').style.display = 'block';
        return;
      }
      bucle = setTimeout(escanear, 250);
    }).catch(function () { bucle = setTimeout(escanear, 400); });
  }

  function iniciar() {
    $('scOtra').style.display = 'none';
    res.innerHTML = '';
    if (!('BarcodeDetector' in window)) {
      vid.style.display = 'none';
      res.innerHTML = '<div class="scR scCero">Este navegador no puede leer códigos con la cámara. Escribe el serial abajo.</div>';
      return;
    }
    vid.style.display = 'block';
    detector = detector || new BarcodeDetector();
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }).then(function (s) {
      flujo = s; vid.srcObject = s; vid.play(); escanear();
    }).catch(function () {
      vid.style.display = 'none';
      res.innerHTML = '<div class="scR scCero">No se pudo abrir la cámara. Dale permiso de cámara a la app, o escribe el serial abajo.</div>';
    });
  }

  $('scBtn').onclick = function () { man.value = ''; dlg.showModal(); iniciar(); };
  $('scOtra').onclick = iniciar;
  $('scX').onclick = function () { parar(); dlg.close(); };
  dlg.addEventListener('close', parar);
  $('scBuscar').onclick = function () { parar(); pintar(buscar(man.value)); };
  man.addEventListener('keydown', function (e) { if (e.key === 'Enter') $('scBuscar').click(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) parar(); });
})();
