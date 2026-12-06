/*
 * Asistencia: entrada y salida con huella, horas extra y su valor.
 * Horario: 6:30 a 2:30. Horas extra desde las 2:30 hasta las 4:30 (lo que pase de 4:30 no se cuenta).
 * Valor de la hora = salario / horas del mes (210 con la jornada de 42 h). Extra diurna = hora x 1,25.
 * Domingos y festivos: recargo (90 % desde el 1-jul-2026, Ley 2466 de 2025); es un cálculo aproximado y se puede ajustar en Ajustes.
 * Datos: colecciones "asistencia" (un documento por día, id AAAA-MM-DD) y "asistencia_cfg" (documento "cfg").
 */
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var DIAS = {}, CFG = { salario: 1850000, horasMes: 210, inicio: '06:30', fin: '14:30', limite: '16:30', recargo: 90, festivos: ['2026-12-08', '2026-12-25'] };
  var col = null, ccol = null;

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
  function p2(n) { return ('0' + n).slice(-2); }
  function hoyId(d) { d = d || new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function hm(ms) { if (!ms) return '--:--'; var d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ':' + p2(m) + (h < 12 ? ' a.m.' : ' p.m.'); }
  function min(hhmm) { var a = String(hhmm).split(':'); return (+a[0]) * 60 + (+a[1] || 0); }
  function minDe(ms) { var d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); }
  function dur(m) { m = Math.round(m); return Math.floor(m / 60) + ' h ' + p2(m % 60) + ' min'; }
  function plata(v) { return '$ ' + Math.round(v).toLocaleString('es-CO'); }
  function fecha(id) { var d = new Date(id + 'T12:00:00'); return d.toLocaleDateString('es-CO', { weekday: 'short', day: '2-digit', month: 'short' }); }
  function aviso(t, err) { var m = $('msg'); if (!m) return alert(t); m.textContent = t; m.className = err ? 'err' : ''; m.style.display = 'block'; clearTimeout(aviso.t); aviso.t = setTimeout(function () { m.style.display = 'none'; }, 3500); }
  function esDomFes(id, d) { return new Date(id + 'T12:00:00').getDay() === 0 || (CFG.festivos || []).indexOf(id) > -1 || !!(d && d.festivo); }
  function valorHora() { return (+CFG.salario || 0) / (+CFG.horasMes || 210); }

  // Cálculo de un día.
  function calc(id, d) {
    var r = { extra: 0, ord: 0, domfes: esDomFes(id, d), valor: 0 };
    if (!d || !d.entrada || !d.salida) return r;
    var e = minDe(d.entrada), s = minDe(d.salida), ini = min(CFG.inicio), fin = min(CFG.fin), lim = min(CFG.limite);
    r.extra = Math.max(0, Math.min(s, lim) - Math.max(e, fin));
    r.ord = Math.max(0, Math.min(s, fin) - Math.max(e, ini));
    var h = valorHora(), rec = (+CFG.recargo || 0) / 100;
    r.valorExtra = r.extra / 60 * h * (1.25 + (r.domfes ? rec : 0));
    r.valorDom = r.domfes ? r.ord / 60 * h * (1 + rec) : 0;
    r.valor = r.valorExtra + r.valorDom;
    return r;
  }

  // ---------- Huella (WebAuthn: usa la huella o el bloqueo de pantalla del celular) ----------
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function huella() {
    return Promise.resolve().then(function () {
      if (!window.PublicKeyCredential || !navigator.credentials) throw { sin: true };
      return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }).then(function (ok) {
      if (!ok) throw { sin: true };
      var ch = crypto.getRandomValues(new Uint8Array(32));
      if (CFG.credId) {
        return navigator.credentials.get({ publicKey: { challenge: ch, timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: unb64(CFG.credId), transports: ['internal'] }] } }).then(function () { return 'huella'; });
      }
      return navigator.credentials.create({ publicKey: { challenge: ch, rp: { name: 'Asistencia' }, user: { id: new TextEncoder().encode('asistencia-jhon'), name: 'Jhon Leder Palacios', displayName: 'Jhon Leder Palacios' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } })
        .then(function (c) { CFG.credId = b64(c.rawId); guardarCfg(); return 'huella'; });
    }).catch(function (e) {
      if (e && (e.sin || e.name === 'NotSupportedError' || e.name === 'SecurityError')) {
        if (confirm('Este celular no permite confirmar con huella aquí. ¿Marcar sin huella?')) return 'manual';
        throw { cancelado: true };
      }
      throw { cancelado: true, msg: 'No se confirmó la huella. Intenta de nuevo.' };
    });
  }

  // ---------- Guardar ----------
  function guardarDia(id, d) { if (col) return col.doc(id).set(d); DIAS[id] = d; pintar(); return Promise.resolve(); }
  function borrarDia(id) { if (col) return col.doc(id).delete(); delete DIAS[id]; pintar(); return Promise.resolve(); }
  function guardarCfg() { if (ccol) ccol.doc('cfg').set(CFG); }

  function marcar() {
    var id = hoyId(), d = Object.assign({ fecha: id }, DIAS[id] || {}), ahora = Date.now();
    var cual = !d.entrada ? 'entrada' : !d.salida ? 'salida' : null;
    if (!cual) {
      if (!confirm('Ya marcaste entrada y salida hoy. ¿Cambiar la salida a esta hora?')) return;
      cual = 'salida';
    }
    if (cual === 'salida' && minDe(ahora) < min(CFG.fin) && !confirm('Todavía no son las ' + hm(new Date(id + 'T' + CFG.fin + ':00').getTime()) + '. ¿Marcar la salida de todas formas?')) return;
    huella().then(function (metodo) {
      d[cual] = ahora; d[cual === 'entrada' ? 'metodoE' : 'metodoS'] = metodo;
      return guardarDia(id, d).then(function () { aviso((cual === 'entrada' ? '✅ Entrada' : '✅ Salida') + ' marcada: ' + hm(ahora) + (metodo === 'huella' ? ' 👆' : ' (sin huella)')); });
    }).catch(function (e) { if (e && e.msg) aviso(e.msg, true); });
  }

  function editar(id) {
    var d = Object.assign({ fecha: id }, DIAS[id] || {});
    var dlg = document.createElement('dialog');
    var t = function (ms) { if (!ms) return ''; var x = new Date(ms); return p2(x.getHours()) + ':' + p2(x.getMinutes()); };
    dlg.innerHTML = '<h2 style="color:var(--tx);font-size:17px;margin:0 0 8px">✏️ ' + esc(fecha(id)) + '</h2>' +
      '<label class="mut">Fecha</label><input id="aeF" type="date" value="' + esc(id) + '" style="margin-bottom:8px">' +
      '<div class="row"><div style="flex:1"><label class="mut">Entrada</label><input id="aeE" type="time" value="' + t(d.entrada) + '"></div><div style="flex:1"><label class="mut">Salida</label><input id="aeS" type="time" value="' + t(d.salida) + '"></div></div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin:10px 0"><input id="aeFe" type="checkbox" style="width:auto"' + (d.festivo ? ' checked' : '') + '> Es festivo (los domingos se cuentan solos)</label>' +
      '<div class="mut" style="font-size:12px;margin-bottom:10px">Las horas cambiadas a mano quedan marcadas como ✍️ editadas.</div>' +
      '<div class="row"><button class="p" id="aeOk">Guardar</button>' + (DIAS[id] ? '<button class="d" id="aeDel">Borrar día</button>' : '') + '<button id="aeX">Cancelar</button></div>';
    document.body.appendChild(dlg); dlg.showModal();
    var cerrar = function () { dlg.close(); dlg.remove(); };
    dlg.querySelector('#aeX').onclick = cerrar;
    if (DIAS[id]) dlg.querySelector('#aeDel').onclick = function () { if (confirm('¿Borrar el registro de este día?')) borrarDia(id).then(cerrar); };
    dlg.querySelector('#aeOk').onclick = function () {
      var nf = $('aeF').value, e = $('aeE').value, s = $('aeS').value;
      if (!nf || !e) return alert('Escribe al menos la fecha y la hora de entrada');
      var ms = function (hh) { return hh ? new Date(nf + 'T' + hh + ':00').getTime() : null; };
      var n = { fecha: nf, entrada: ms(e), salida: ms(s), festivo: $('aeFe').checked, metodoE: d.entrada === ms(e) ? d.metodoE : 'editado', metodoS: !s ? null : d.salida === ms(s) ? d.metodoS : 'editado' };
      if (n.salida && n.salida <= n.entrada) return alert('La salida debe ser después de la entrada');
      var p = nf !== id && DIAS[id] ? borrarDia(id) : Promise.resolve();
      p.then(function () { return guardarDia(nf, n); }).then(cerrar);
    };
  }

  // ---------- Pantalla ----------
  function crearVista() {
    var tabs = document.querySelector('.tabs') || ($('tTr') && $('tTr').parentNode); if (!tabs || $('tAs')) return;
    var st = document.createElement('style');
    st.textContent = '.tabs4 button{font-size:11.5px;padding:10px 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';
    document.head.appendChild(st);
    var b = document.createElement('button'); b.id = 'tAs'; b.textContent = '⏰ Asistencia'; tabs.appendChild(b);
    tabs.classList.add('tabs4');
    var v = document.createElement('div'); v.id = 'vAs'; v.style.display = 'none';
    v.innerHTML =
      '<div class="card" style="text-align:center"><div id="asReloj" style="font-size:40px;font-weight:800;letter-spacing:.02em">--:--</div><div id="asFecha" class="mut" style="margin-bottom:10px"></div>' +
      '<div class="row" style="margin-bottom:10px"><div class="stat" style="flex:1"><div class="mut" style="font-size:12px">ENTRADA</div><b id="asE" style="font-size:18px">--:--</b></div><div class="stat" style="flex:1"><div class="mut" style="font-size:12px">SALIDA</div><b id="asS" style="font-size:18px">--:--</b></div><div class="stat" style="flex:1"><div class="mut" style="font-size:12px">EXTRA HOY</div><b id="asX" style="font-size:18px">0 h</b></div></div>' +
      '<button class="p" id="asBtn" style="width:100%;font-size:18px;padding:16px">👆 Marcar entrada</button>' +
      '<div class="mut" style="font-size:12px;margin-top:8px" id="asHor"></div></div>' +
      '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 style="margin:0">Resumen del mes</h2><input id="asMes" type="month" style="width:auto"></div><div id="asRes" style="margin-top:10px"></div></div>' +
      '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h2 style="margin:0">Días</h2><button id="asAdd">+ Agregar día</button></div><div id="asLista" style="margin-top:8px"></div></div>' +
      '<div class="card"><details><summary style="font-weight:700;cursor:pointer">⚙️ Ajustes de cálculo</summary>' +
      '<label class="mut">Salario mensual</label><input id="cfSal" type="number" inputmode="numeric">' +
      '<label class="mut">Horas al mes (210 con jornada de 42 h/semana)</label><input id="cfHm" type="number" inputmode="numeric">' +
      '<div class="row"><div style="flex:1"><label class="mut">Entrada</label><input id="cfIni" type="time"></div><div style="flex:1"><label class="mut">Salida</label><input id="cfFin" type="time"></div><div style="flex:1"><label class="mut">Extras hasta</label><input id="cfLim" type="time"></div></div>' +
      '<label class="mut">Recargo domingo/festivo (%)</label><input id="cfRec" type="number" inputmode="numeric">' +
      '<div class="mut" style="font-size:12px;margin:6px 0" id="cfHora"></div>' +
      '<div class="row"><button class="p" id="cfOk">Guardar ajustes</button><button id="cfHu">👆 Registrar huella de nuevo</button></div></details></div>';
    var ultima = document.getElementById('vTr');
    ultima.parentNode.insertBefore(v, ultima.nextSibling);

    var otras = ['tInv', 'tIns', 'tTr'], vistas = ['vInv', 'vIns', 'vTr'];
    b.onclick = function () {
      vistas.forEach(function (x) { if ($(x)) $(x).style.display = 'none'; });
      otras.forEach(function (x) { if ($(x)) $(x).className = ''; });
      b.className = 'on'; v.style.display = 'block'; pintar();
    };
    otras.forEach(function (x) { if ($(x)) $(x).addEventListener('click', function () { v.style.display = 'none'; b.className = ''; }); });

    $('asBtn').onclick = marcar;
    $('asAdd').onclick = function () { editar(hoyId()); };
    $('asMes').value = hoyId().slice(0, 7);
    $('asMes').onchange = pintar;
    $('cfOk').onclick = function () {
      CFG.salario = +$('cfSal').value || CFG.salario; CFG.horasMes = +$('cfHm').value || CFG.horasMes;
      CFG.inicio = $('cfIni').value || CFG.inicio; CFG.fin = $('cfFin').value || CFG.fin; CFG.limite = $('cfLim').value || CFG.limite;
      CFG.recargo = $('cfRec').value === '' ? CFG.recargo : +$('cfRec').value;
      guardarCfg(); pintar(); aviso('Ajustes guardados');
    };
    $('cfHu').onclick = function () { if (confirm('¿Registrar la huella de nuevo? La próxima vez que marques te la pedirá para registrarla.')) { delete CFG.credId; guardarCfg(); aviso('Listo: la próxima marca registra la huella'); } };
    setInterval(reloj, 1000); reloj();
  }

  function reloj() {
    if (!$('asReloj')) return;
    var d = new Date();
    $('asReloj').textContent = (d.getHours() % 12 || 12) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) + (d.getHours() < 12 ? ' a.m.' : ' p.m.');
    $('asFecha').textContent = d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    var id = hoyId(), x = DIAS[id];
    if (x && x.entrada && !x.salida) { var r = calc(id, Object.assign({}, x, { salida: Date.now() })); $('asX').textContent = dur(r.extra); }
  }

  function pintar() {
    if (!$('vAs')) return;
    var id = hoyId(), x = DIAS[id] || {};
    $('asE').textContent = hm(x.entrada); $('asS').textContent = hm(x.salida);
    $('asX').textContent = dur(calc(id, x).extra);
    $('asBtn').textContent = !x.entrada ? '👆 Marcar entrada' : !x.salida ? '👆 Marcar salida' : '✅ Día completo (tocar para cambiar salida)';
    var h = valorHora();
    $('asHor').textContent = 'Horario ' + CFG.inicio + ' a ' + CFG.fin + ' · extras hasta ' + CFG.limite + ' · hora extra ' + plata(h * 1.25);
    $('cfSal').value = CFG.salario; $('cfHm').value = CFG.horasMes; $('cfIni').value = CFG.inicio; $('cfFin').value = CFG.fin; $('cfLim').value = CFG.limite; $('cfRec').value = CFG.recargo;
    $('cfHora').textContent = 'Hora ordinaria: ' + plata(h) + ' · hora extra diurna (×1,25): ' + plata(h * 1.25) + ' · domingo/festivo: +' + CFG.recargo + ' %';

    var mes = $('asMes').value || id.slice(0, 7);
    var ids = Object.keys(DIAS).filter(function (k) { return k.slice(0, 7) === mes; }).sort().reverse();
    var tot = { dias: 0, extra: 0, vExtra: 0, dom: 0, vDom: 0 };
    var filas = ids.map(function (k) {
      var d = DIAS[k], r = calc(k, d);
      if (d.entrada) tot.dias++;
      tot.extra += r.extra; tot.vExtra += r.valorExtra || 0;
      if (r.domfes) { tot.dom++; tot.vDom += r.valorDom; }
      var met = function (m) { return m === 'huella' ? '👆' : m === 'editado' ? '✍️' : m === 'manual' ? '✋' : ''; };
      return '<div data-dia="' + k + '" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:9px 0;border-top:1px solid var(--bd);cursor:pointer">' +
        '<div style="min-width:0"><b>' + esc(fecha(k)) + '</b>' + (r.domfes ? ' <span style="font-size:11px;padding:1px 6px;border-radius:99px;background:var(--ac);color:var(--act)">Dom/Fest</span>' : '') +
        '<div class="mut" style="font-size:13px">' + hm(d.entrada) + ' ' + met(d.metodoE) + ' → ' + hm(d.salida) + ' ' + met(d.metodoS) + '</div></div>' +
        '<div style="text-align:right;white-space:nowrap"><b>' + (r.extra ? '+' + dur(r.extra) : '—') + '</b><div class="mut" style="font-size:12px">' + (r.valor ? plata(r.valor) : '') + '</div></div></div>';
    });
    $('asLista').innerHTML = filas.join('') || '<div class="empty">Aún no hay días registrados este mes.</div>';
    Array.prototype.forEach.call($('asLista').querySelectorAll('[data-dia]'), function (el) { el.onclick = function () { editar(el.getAttribute('data-dia')); }; });
    $('asRes').innerHTML =
      '<div class="row"><div class="stat" style="flex:1"><div class="mut" style="font-size:12px">DÍAS</div><b>' + tot.dias + '</b></div><div class="stat" style="flex:1"><div class="mut" style="font-size:12px">HORAS EXTRA</div><b>' + dur(tot.extra) + '</b></div></div>' +
      '<div style="margin-top:10px;font-size:14px">' +
      '<div style="display:flex;justify-content:space-between;padding:4px 0"><span>Valor horas extra</span><b>' + plata(tot.vExtra) + '</b></div>' +
      (tot.dom ? '<div style="display:flex;justify-content:space-between;padding:4px 0"><span>Domingos/festivos (' + tot.dom + ') aprox.</span><b>' + plata(tot.vDom) + '</b></div>' : '') +
      '<div style="display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid var(--bd);margin-top:4px"><span>Total adicional estimado</span><b style="color:var(--ac)">' + plata(tot.vExtra + tot.vDom) + '</b></div></div>' +
      '<div class="mut" style="font-size:12px;margin-top:6px">Cálculo aproximado para comparar con tu comprobante de nómina.</div>';
  }

  function iniciar() {
    crearVista();
    window.claude.use('db').then(function (db) {
      col = db.collection('asistencia'); ccol = db.collection('asistencia_cfg');
      ccol.onSnapshot(function (s) { s.docs.forEach(function (d) { if (d.id === 'cfg') CFG = Object.assign(CFG, d.data()); }); pintar(); });
      col.onSnapshot(function (s) { var o = {}; s.docs.forEach(function (d) { var v = d.data(); if (v) o[d.id] = v; }); DIAS = o; pintar(); });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
