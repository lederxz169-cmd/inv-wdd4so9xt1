/* Instalación como app en el celular (PWA). */
(function () {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('Service worker no registrado', e); });
    });
  }

  // Pedir al navegador que no borre los datos guardados cuando falte espacio.
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then(function (ya) { if (!ya) navigator.storage.persist(); });
  }

  var btn = document.getElementById('instalar');
  var ayuda = document.getElementById('instalarAyuda');
  var enApp = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (enApp || !btn) return;

  var aviso = null;
  // Android / Chrome: el navegador avisa que se puede instalar.
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    aviso = e;
    btn.style.display = 'block';
  });
  btn.onclick = function () {
    if (!aviso) return;
    aviso.prompt();
    aviso.userChoice.then(function () { aviso = null; btn.style.display = 'none'; });
  };
  window.addEventListener('appinstalled', function () { btn.style.display = 'none'; ayuda.style.display = 'none'; });

  // iPhone (Safari) no tiene botón de instalar: se explica cómo hacerlo.
  var esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (esIOS && ayuda) {
    ayuda.textContent = '📲 Para instalarla: toca Compartir (el cuadro con la flecha) y luego "Agregar a pantalla de inicio".';
    ayuda.style.display = 'block';
  }
})();
