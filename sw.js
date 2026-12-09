/*
 * Service worker: guarda la app en el celular para que abra sin internet.
 * Al cambiar cualquier archivo de la app, subir el número de VERSION para que el celular baje la nueva.
 */
var VERSION = 'inventario-v19';
var ARCHIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/estilos.css',
  './js/app.js',
  './js/almacen-local.js',
  './js/datos-iniciales.js',
  './js/instalar.js',
  './js/candado.js',
  './js/escaner.js',
  './js/etiqueta-leer.js',
  './js/etiqueta.js',
  './js/importar.js',
  './js/capturas.js',
  './js/asistencia.js',
  './iconos/icono-180.png',
  './iconos/icono-192.png',
  './iconos/icono-512.png',
  './iconos/icono-192-maskable.png',
  './iconos/icono-512-maskable.png'
];
var EXCEL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(ARCHIVOS).then(function () {
      // La librería de Excel se intenta guardar, pero si falla la app igual se instala.
      return c.add(new Request(EXCEL, { mode: 'no-cors' })).catch(function () {});
    });
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Primero la red (para tener siempre lo último); si no hay internet, lo guardado.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r && (r.ok || r.type === 'opaque')) {
      var copia = r.clone();
      caches.open(VERSION).then(function (c) { c.put(e.request, copia); });
    }
    return r;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (r) {
      return r || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined);
    });
  }));
});
