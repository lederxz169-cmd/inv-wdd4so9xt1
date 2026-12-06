/*
 * Candado de la app: pide una contraseña (PIN) al abrir y al volver después de un rato.
 * La contraseña no se guarda tal cual: solo un resumen (SHA-256 con sal) en localStorage.
 */
(function () {
  var K_HASH = 'inv:_pin', K_SAL = 'inv:_pinSal';
  var MINUTOS_BLOQUEO = 2; // si la app queda en segundo plano más de esto, se vuelve a bloquear
  var $ = function (i) { return document.getElementById(i); };
  var capa = $('candado'), tit = $('cTit'), sub = $('cSub'), p1 = $('cPin'), p2 = $('cPin2'), btn = $('cBtn'), err = $('cErr');
  var oculto = 0;

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function resumen(pin, sal) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(sal + ':' + pin)).then(hex); }
  function tienePin() { return !!localStorage.getItem(K_HASH); }
  function error(t) { err.textContent = t; err.style.display = t ? 'block' : 'none'; }

  function mostrar(modo) { // 'crear' | 'abrir'
    capa.dataset.modo = modo;
    p1.value = ''; p2.value = ''; error('');
    if (modo === 'crear') {
      tit.textContent = '🔒 Crea tu contraseña';
      sub.textContent = 'Se pedirá cada vez que abras la app. Mínimo 4 números.';
      p2.style.display = 'block'; btn.textContent = 'Guardar contraseña';
      $('cOlvide').style.display = 'none'; $('cCancelar').style.display = tienePin() ? 'block' : 'none';
    } else {
      tit.textContent = '🔒 Inventario bloqueado';
      sub.textContent = 'Escribe tu contraseña para entrar.';
      p2.style.display = 'none'; btn.textContent = 'Entrar';
      $('cOlvide').style.display = 'block'; $('cCancelar').style.display = 'none';
    }
    capa.style.display = 'flex';
    document.documentElement.classList.add('bloqueada');
    setTimeout(function () { p1.focus(); }, 50);
  }
  function ocultar() {
    capa.style.display = 'none';
    document.documentElement.classList.remove('bloqueada');
  }

  btn.onclick = function () {
    var pin = p1.value;
    if (capa.dataset.modo === 'crear') {
      if (pin.length < 4) return error('La contraseña debe tener al menos 4 números');
      if (pin !== p2.value) return error('Las dos contraseñas no coinciden');
      var sal = hex(crypto.getRandomValues(new Uint8Array(16)));
      resumen(pin, sal).then(function (h) {
        localStorage.setItem(K_SAL, sal); localStorage.setItem(K_HASH, h);
        ocultar();
      });
    } else {
      resumen(pin, localStorage.getItem(K_SAL) || '').then(function (h) {
        if (h === localStorage.getItem(K_HASH)) ocultar();
        else { error('Contraseña incorrecta'); p1.value = ''; p1.focus(); }
      });
    }
  };
  [p1, p2].forEach(function (el) { el.addEventListener('keydown', function (e) { if (e.key === 'Enter') btn.click(); }); });
  $('cCancelar').onclick = ocultar;

  $('cOlvide').onclick = function () {
    if (!confirm('Si olvidaste la contraseña, la única forma de entrar es BORRAR todos los datos de la app. Después los recuperas con "Restaurar respaldo". ¿Borrar todo?')) return;
    if (!confirm('¿Seguro? Se borrarán materiales, órdenes y transferencias de este celular.')) return;
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf('inv:') === 0) localStorage.removeItem(k); });
    localStorage.setItem('inv:_cargado', 'borrado');
    location.reload();
  };

  // Cambiar contraseña desde la app.
  var cambiar = $('cCambiar');
  if (cambiar) cambiar.onclick = function () { mostrar('crear'); };

  // Bloquear de nuevo si la app estuvo en segundo plano un rato.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { oculto = Date.now(); return; }
    if (tienePin() && oculto && Date.now() - oculto > MINUTOS_BLOQUEO * 60000) mostrar('abrir');
  });

  mostrar(tienePin() ? 'abrir' : 'crear');
})();
