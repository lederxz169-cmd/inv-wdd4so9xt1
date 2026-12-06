/*
 * Importar movimientos: archivo JSON que genera cada día la tarea que revisa el correo.
 * Formato:
 * { "tipo": "movimientos-inventario", "version": 1, "generado": "ISO",
 *   "movimientos": [ { "id": "gmail:<id>:<n>", "tipo": "ingreso" | "transferencia", "fecha": "YYYY-MM-DD",
 *       "correo": { "asunto": "...", "fecha": "..." },
 *       "efecto": "suma" | "resta",                (solo transferencias)
 *       "origen": { "nombre", "cedula" }, "destino": { "nombre", "cedula" },   (solo transferencias)
 *       "items": [ { "code", "name", "qty" } ] } ] }
 * También acepta, desde la página de Claude (botón "Pasar al celular"):
 *   { "tipo": "orden", "id": "claude:orden:<n>", "fecha", "orden": {documento de la orden}, "captura": "data:image/jpeg;base64,..." }
 *   Las órdenes y transferencias que ya estén en el celular se omiten; nada de lo que ya hay se borra.
 * Antes de aplicar muestra una tabla para revisar; no duplica movimientos ya importados; se puede deshacer.
 */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var SERIAL = /^(ONT|DECO|DECO CARDLESS|DONGLE.*|ACCES POINT|ACCESS POINT)$/i;
  var dlg = $('imDlg'), cuerpo = $('imCuerpo'), plan = null, db = null;

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function safeId(code) { return code.replace(/[^A-Za-z0-9_.~:@+-]/g, function (c) { return '_' + c.charCodeAt(0).toString(16) + '_'; }).slice(0, 180); }
  function norm(c) { return String(c || '').trim().toUpperCase(); }
  function leer(c) { try { return JSON.parse(localStorage.getItem('inv:' + c) || '{}'); } catch (e) { return {}; } }
  function escribir(c, v) { localStorage.setItem('inv:' + c, JSON.stringify(v)); }
  function fmt(f) { var a = (f || '').split('-'); return a.length === 3 ? a[2] + '/' + a[1] + '/' + a[0] : (f || ''); }
  function aviso(t, err) { var m = $('msg'); m.textContent = t; m.className = err ? 'err' : ''; m.style.display = 'block'; clearTimeout(aviso.t); aviso.t = setTimeout(function () { m.style.display = 'none'; }, 3500); }
  window.claude.use('db').then(function (d) { db = d; });

  // Dónde aparece un serial (para avisar repetidos).
  function dondeSerial(code) {
    var c = norm(code), r = [];
    var mats = leer('materiales'), m = mats[safeId(c)];
    if (m) r.push('en inventario (cantidad ' + m.qty + ')');
    var ins = leer('instalaciones');
    Object.keys(ins).forEach(function (k) {
      (ins[k].materiales || []).forEach(function (x) { if (norm(x.code) === c) r.push('usado en orden ' + ins[k].orden); });
      (ins[k].retirados || []).forEach(function (x) { if (norm(x.code) === c) r.push('retirado en orden ' + ins[k].orden); });
    });
    return r;
  }
  // Material sin serial: se empareja por nombre con un código que ya exista.
  function destinoCodigo(it) {
    var mats = leer('materiales'), c = norm(it.code), nm = norm(it.name);
    if (mats[safeId(c)]) return c;
    if (nm && !SERIAL.test(nm)) {
      var best = null;
      Object.keys(mats).forEach(function (k) { var m = mats[k]; if (norm(m.name) === nm && (!best || m.qty > best.qty)) best = m; });
      if (best) return best.code;
    }
    return c;
  }

  function armarPlan(datos) {
    var hechos = leer('importados'), mats = leer('materiales');
    var stock = {}; Object.keys(mats).forEach(function (k) { stock[mats[k].code] = mats[k].qty; });
    var filas = [], fotos = [], dias = [], asisP = leer('asistencia'), omitidos = 0, insP = leer('instalaciones'), trP = leer('transferencias');
    function firmaTr(t) { return [t.fecha, (t.origen || {}).cedula, (t.destino || {}).cedula, (t.equipos || t.items || []).map(function (e) { return norm(e.code) + 'x' + e.qty; }).sort().join(',')].join('|'); }
    var firmas = {}; Object.keys(trP).forEach(function (k) { firmas[firmaTr(trP[k])] = 1; });
    (datos.movimientos || []).forEach(function (mv, i) {
      var ya = !!hechos[mv.id];
      if (mv.tipo === 'asistencia') { var dd = mv.dia || {}; if (!ya && dd.fecha && !asisP[dd.fecha]) dias.push(mv); return; }
      if (mv.tipo === 'foto') { if (!ya && mv.img && mv.orden) fotos.push(mv); return; }
      if (mv.tipo === 'orden') {
        var o = mv.orden || {};
        var existe = !o.orden || Object.keys(insP).some(function (k) { return String(insP[k].orden) === String(o.orden); });
        if (ya || existe) { omitidos++; return; }
        var lst = (o.materiales || []).concat(o.devoluciones || []);
        if (!lst.length) { filas.push({ mv: i, it: 0, mov: mv, code: '', name: 'Orden sin materiales', qty: 0, signo: 0, avisos: [], marcar: true, antes: null, despues: null }); return; }
        lst.forEach(function (it, j) {
          var qty = parseInt(it.qty, 10) || 0, code = destinoCodigo(it);
          var f = { mv: i, it: j, mov: mv, code: code, name: it.name || (mats[safeId(code)] || {}).name || '', qty: qty, signo: -1, avisos: [], marcar: true };
          var antes = stock.hasOwnProperty(code) ? stock[code] : null;
          if (antes === null) f.avisos.push(['🆕', 'No existe en tu inventario']);
          var despues = (antes || 0) - qty;
          if (despues < 0) f.avisos.push(['🔴', 'Quedaría en negativo']);
          f.antes = antes; f.despues = despues; stock[code] = despues;
          filas.push(f);
        });
        return;
      }
      if (!ya && mv.tipo === 'transferencia' && firmas[firmaTr(mv)]) { omitidos++; return; }
      if (ya && String(mv.id).indexOf('claude:') === 0) { omitidos++; return; }
      var signo = (mv.tipo === 'transferencia' || mv.tipo === 'ajuste') && mv.efecto === 'resta' ? -1 : 1;
      (mv.items || []).forEach(function (it, j) {
        var qty = parseInt(it.qty, 10) || 0, code = destinoCodigo(it), serial = SERIAL.test(norm(it.name));
        var f = { mv: i, it: j, mov: mv, code: code, name: it.name || (mats[safeId(code)] || {}).name || '', qty: qty, signo: signo, avisos: [], marcar: true };
        var antes = stock.hasOwnProperty(code) ? stock[code] : null;
        if (ya) { f.avisos.push(['🔵', 'Ya importado antes']); f.marcar = false; }
        if (signo > 0 && serial) { var d = dondeSerial(it.code); if (d.length) { f.avisos.push(['⚠️', 'Serial repetido: ' + d.join(', ')]); f.marcar = false; } }
        if (antes === null) f.avisos.push(['🆕', signo > 0 ? 'Código nuevo, se va a crear' : 'No existe en tu inventario']);
        var despues = (antes || 0) + signo * qty;
        if (signo < 0 && despues < 0) f.avisos.push(['🔴', 'Quedaría en negativo']);
        if (!qty) { f.avisos.push(['🔴', 'Cantidad inválida']); f.marcar = false; }
        f.antes = antes; f.despues = despues;
        if (f.marcar) stock[code] = despues;
        filas.push(f);
      });
    });
    return { datos: datos, filas: filas, fotos: fotos, dias: dias, omitidos: omitidos };
  }

  function pintarPlan() {
    var F = plan.filas;
    var om = plan.omitidos ? '<div class="mut" style="margin-bottom:8px">🔵 ' + plan.omitidos + ' orden(es) o movimiento(s) ya estaban en el celular y se omiten. Lo que ya tienes no se borra.</div>' : '';
    if (plan.fotos.length) om += '<div style="margin-bottom:8px">📸 Se van a agregar <b>' + plan.fotos.length + '</b> foto(s) de equipos a sus órdenes.</div>';
    if (plan.dias.length) om += '<div style="margin-bottom:8px">⏰ Se van a agregar <b>' + plan.dias.length + '</b> día(s) de asistencia (los días que ya tienes en el celular no se tocan).</div>';
    if (!F.length && !plan.fotos.length && !plan.dias.length) { cuerpo.innerHTML = om + '<div class="empty">No hay nada nuevo para pasar al celular.</div>'; return; }
    var h = om + '<div class="mut" style="margin-bottom:8px">Revisa y desmarca lo que no quieras importar. Nada se aplica hasta que toques <b>Importar</b>.</div>';
    var ultimo = -1;
    F.forEach(function (f, n) {
      var mv = f.mov;
      if (f.mv !== ultimo) {
        ultimo = f.mv;
        var tit = mv.tipo === 'orden'
          ? '🧾 Orden ' + esc((mv.orden || {}).orden) + ' · ' + esc((mv.orden || {}).tipo || 'Instalación') + ((mv.orden || {}).direccion ? ' · 📍 ' + esc(mv.orden.direccion) : '') + (mv.captura ? ' · 📷' : '')
          : mv.tipo === 'transferencia'
          ? '🔁 Transferencia · ' + esc((mv.origen || {}).nombre || '?') + ' → ' + esc((mv.destino || {}).nombre || '?') + ' (' + (mv.efecto === 'resta' ? 'resta' : 'suma') + ')'
          : mv.tipo === 'ajuste' ? '✏️ Ajuste de inventario (resta)' : '➕ Ingreso de material';
        h += '<div class="imMov"><div style="font-weight:700">' + tit + '</div><div class="mut" style="font-size:12px">📅 ' + esc(fmt(mv.fecha)) + ' · ✉️ ' + esc((mv.correo || {}).asunto || 'sin asunto') + (mv.correo && mv.correo.fecha ? ' (' + esc(mv.correo.fecha) + ')' : '') + '</div>' + (mv.tipo === 'orden' ? '<div class="mut" style="font-size:12px">Desmarca un material si no quieres que se descuente del stock.</div>' : '') + '</div>';
      }
      h += '<label class="imFila"><input type="checkbox" data-f="' + n + '"' + (f.marcar ? ' checked' : '') + ' style="width:auto;padding:0">'
        + '<span style="flex:1;min-width:0"><b>' + esc(f.name || 'Sin nombre') + '</b><br><span class="mut" style="font-family:ui-monospace,Menlo,monospace">' + esc(f.code) + '</span>'
        + f.avisos.map(function (a) { return '<br><span style="font-size:12px">' + a[0] + ' ' + esc(a[1]) + '</span>'; }).join('') + '</span>'
        + (f.signo === 0 ? '<span class="mut">—</span>' : '<span style="text-align:right;white-space:nowrap"><b>' + (f.signo > 0 ? '+' : '−') + f.qty + '</b><br><span class="mut" style="font-size:12px">' + (f.antes === null ? 'nuevo' : f.antes) + ' → ' + f.despues + '</span></span>') + '</label>';
    });
    h += '<div class="row" style="margin-top:12px"><button id="imNo">❌ Cancelar</button><button class="p" id="imSi">✅ Importar</button></div>';
    cuerpo.innerHTML = h;
    $('imNo').onclick = function () { dlg.close(); };
    $('imSi').onclick = aplicar;
  }

  function aplicar() {
    if (!db) return aviso('Espera un momento y vuelve a intentar', true);
    var marcadas = plan.filas.filter(function (f, n) { var c = cuerpo.querySelector('input[data-f="' + n + '"]'); return c && c.checked; });
    if (!marcadas.length && !plan.fotos.length && !plan.dias.length) return aviso('No hay nada marcado para importar', true);
    var fotoIds = {};
    plan.dias.forEach(function (mv) { fotoIds[mv.id] = 1; db.collection('asistencia').doc(mv.dia.fecha).set(mv.dia); });
    plan.fotos.forEach(function (mv) {
      fotoIds[mv.id] = 1;
      if (window.fotoGuardar) fetch(mv.img).then(function (r) { return r.blob(); }).then(function (b) { return window.fotoGuardar(mv.orden, mv.etiqueta || 'Foto', b, true); }).catch(function () {});
    });
    var col = db.collection('materiales'), tcol = db.collection('transferencias');
    var mats = leer('materiales'), cambios = {}, trIds = [], movIds = {}, ahora = Date.now();
    // Stock.
    marcadas.forEach(function (f) {
      movIds[f.mov.id] = 1;
      if (!f.signo || !f.code) return;
      var id = safeId(f.code), ex = mats[id];
      if (!cambios[f.code]) cambios[f.code] = { code: f.code, existia: !!ex, delta: 0 };
      cambios[f.code].delta += f.signo * f.qty;
      mats[id] = { code: f.code, name: (ex && ex.name) || f.name || '', qty: (ex ? ex.qty : 0) + f.signo * f.qty, updated: ahora };
      col.doc(id).set(mats[id]);
      movIds[f.mov.id] = 1;
    });
    // Transferencias: un registro por movimiento, solo con lo marcado.
    var porMov = {};
    marcadas.forEach(function (f) { if (f.mov.tipo === 'transferencia') (porMov[f.mv] = porMov[f.mv] || []).push(f); });
    Object.keys(porMov).forEach(function (k, i) {
      var fs = porMov[k], mv = fs[0].mov, id = 't' + (ahora + i);
      tcol.doc(id).set({ fecha: mv.fecha, origen: mv.origen || { nombre: '', cedula: '' }, destino: mv.destino || { nombre: '', cedula: '' },
        equipos: fs.map(function (f) { return { code: f.code, name: f.name, qty: f.qty }; }), efecto: mv.efecto === 'resta' ? 'resta' : 'suma', created: ahora + i, importado: mv.id });
      trIds.push(id);
    });
    // Órdenes que vienen de la página de Claude: se crean completas (con su captura si la trae).
    var icol = db.collection('instalaciones'), insIds = [], vistas = {};
    marcadas.forEach(function (f) { if (f.mov.tipo === 'orden') vistas[f.mv] = f.mov; });
    Object.keys(vistas).forEach(function (k, i) {
      var mv = vistas[k], o = JSON.parse(JSON.stringify(mv.orden || {})), id = 'i' + (ahora + 500 + i);
      o.created = ahora + 500 + i; o.importado = mv.id;
      icol.doc(id).set(o); insIds.push(id);
      if (mv.captura && window.capGuardar) window.capGuardar(o.orden, mv.captura);
    });
    // Historial para deshacer.
    var hechos = leer('importados'), imps = leer('importaciones'), impId = 'm' + ahora;
    Object.keys(movIds).forEach(function (m) { hechos[m] = { fecha: ahora, importacion: impId }; });
    Object.keys(fotoIds).forEach(function (m) { hechos[m] = { fecha: ahora, importacion: impId }; });
    imps[impId] = { fecha: ahora, archivo: plan.nombre || '', movimientos: Object.keys(movIds), cambios: Object.keys(cambios).map(function (c) { return cambios[c]; }), transferencias: trIds, instalaciones: insIds, filas: marcadas.length };
    escribir('importados', hechos); escribir('importaciones', imps);
    dlg.close(); pintarHistorial();
    aviso('Importado: ' + marcadas.length + ' línea(s) de ' + Object.keys(movIds).length + ' movimiento(s)' + (plan.fotos.length ? ' y ' + plan.fotos.length + ' foto(s)' : '') + (plan.dias.length ? ' y ' + plan.dias.length + ' día(s) de asistencia' : ''));
  }

  function deshacer(impId) {
    var imps = leer('importaciones'), im = imps[impId];
    if (!im || !db) return;
    if (!confirm('¿Deshacer esta importación? El stock vuelve a como estaba y se borran sus transferencias y órdenes.')) return;
    var col = db.collection('materiales'), tcol = db.collection('transferencias'), mats = leer('materiales'), ahora = Date.now();
    im.cambios.forEach(function (c) {
      var id = safeId(c.code), ex = mats[id];
      if (!ex) return;
      var q = ex.qty - c.delta;
      if (!c.existia && q === 0) col.doc(id).delete();
      else col.doc(id).set({ code: ex.code, name: ex.name || '', qty: q, updated: ahora });
    });
    im.transferencias.forEach(function (t) { tcol.doc(t).delete(); });
    (im.instalaciones || []).forEach(function (t) { db.collection('instalaciones').doc(t).delete(); });
    var hechos = leer('importados'); im.movimientos.forEach(function (m) { delete hechos[m]; }); escribir('importados', hechos);
    delete imps[impId]; escribir('importaciones', imps);
    pintarHistorial(); aviso('Importación deshecha');
  }

  function pintarHistorial() {
    var imps = leer('importaciones'), ids = Object.keys(imps).sort(function (a, b) { return imps[b].fecha - imps[a].fecha; });
    $('imHistN').textContent = ids.length;
    $('imHist').innerHTML = ids.length ? ids.map(function (id) {
      var im = imps[id], f = new Date(im.fecha);
      return '<div class="item"><div class="info"><div class="code" style="font-size:14px">📥 ' + f.toLocaleDateString('es-CO') + ' ' + f.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) + '</div><div class="nm">' + im.movimientos.length + ' movimiento(s) · ' + im.filas + ' línea(s)' + (im.archivo ? ' · ' + esc(im.archivo) : '') + '</div></div><button class="d" data-u="' + id + '">↩️ Deshacer</button></div>';
    }).join('') : '<div class="empty">Aún no has importado movimientos.</div>';
    Array.prototype.forEach.call($('imHist').querySelectorAll('button[data-u]'), function (b) { b.onclick = function () { deshacer(b.getAttribute('data-u')); }; });
  }

  function abrirArchivo(f) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var txt = r.result;
        if (/\.zip$/i.test(f.name)) {
          var z = XLSX.CFB.read(new Uint8Array(txt), { type: 'array' }), ent = null;
          z.FileIndex.forEach(function (e, i) { if (!ent && /\.json$/i.test(z.FullPaths[i] || e.name) && e.content && e.content.length) ent = e; });
          txt = new TextDecoder('utf-8').decode(ent.content instanceof Uint8Array ? ent.content : new Uint8Array(ent.content));
        } else txt = new TextDecoder('utf-8').decode(new Uint8Array(txt));
        var d = JSON.parse(txt);
        if (d.tipo !== 'movimientos-inventario' || !Array.isArray(d.movimientos)) {
          if (d.materiales && d.instalaciones) return aviso('Ese archivo es un RESPALDO completo: usa "Restaurar respaldo"', true);
          return aviso('Ese archivo no es de movimientos', true);
        }
        plan = armarPlan(d); plan.nombre = f.name; pintarPlan(); dlg.showModal();
      } catch (e) { aviso('No se pudo leer el archivo de movimientos', true); }
    };
    r.readAsArrayBuffer(f);
  }

  $('imBtn').onclick = function () { $('imFile').click(); };
  $('imFile').onchange = function () { var f = this.files[0]; if (f) abrirArchivo(f); this.value = ''; };
  $('imX').onclick = function () { dlg.close(); };
  pintarHistorial();
  window.addEventListener('storage', function (e) { if (e.key === 'inv:importaciones') pintarHistorial(); });
})();
