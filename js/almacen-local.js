/*
 * Almacenamiento local de la app.
 * Reemplaza la base de datos de Claude (claude.use('db')) por localStorage del navegador,
 * con la misma forma: db.collection(nombre).doc(id).set(datos) / .delete() y .onSnapshot(cb).
 * También reemplaza claude.use('downloads') por una descarga normal del navegador.
 * Si más adelante se quiere un servidor o una base de datos real, solo hay que cambiar este archivo.
 */
(function () {
  var PREFIJO = 'inv:';
  var COLECCIONES = ['materiales', 'instalaciones', 'transferencias', 'entregas', 'receptores', 'notas', 'minimos', 'etiquetas', 'importados', 'importaciones', 'asistencia', 'asistencia_cfg'];
  var oyentes = {};

  function leer(nombre) {
    try { return JSON.parse(localStorage.getItem(PREFIJO + nombre) || '{}'); } catch (e) { return {}; }
  }
  function escribir(nombre, datos) {
    localStorage.setItem(PREFIJO + nombre, JSON.stringify(datos));
  }
  function foto(nombre) {
    var datos = leer(nombre);
    return {
      docs: Object.keys(datos).map(function (id) {
        return { id: id, data: function () { return JSON.parse(JSON.stringify(datos[id])); } };
      })
    };
  }
  function avisar(nombre) {
    (oyentes[nombre] || []).forEach(function (cb) { try { cb(foto(nombre)); } catch (e) { console.error(e); } });
  }

  // Primera vez: cargar los datos copiados de la app original.
  if (!localStorage.getItem(PREFIJO + '_cargado') && window.DATOS_INICIALES) {
    COLECCIONES.forEach(function (c) {
      if (window.DATOS_INICIALES[c]) escribir(c, window.DATOS_INICIALES[c]);
    });
    localStorage.setItem(PREFIJO + '_cargado', new Date().toISOString());
  }

  function coleccion(nombre) {
    return {
      doc: function (id) {
        return {
          set: function (datos) {
            var t = leer(nombre); t[id] = JSON.parse(JSON.stringify(datos)); escribir(nombre, t); avisar(nombre);
            return Promise.resolve();
          },
          delete: function () {
            var t = leer(nombre); delete t[id]; escribir(nombre, t); avisar(nombre);
            return Promise.resolve();
          }
        };
      },
      onSnapshot: function (cb) {
        (oyentes[nombre] = oyentes[nombre] || []).push(cb);
        setTimeout(function () { cb(foto(nombre)); }, 0);
        return function () { oyentes[nombre] = oyentes[nombre].filter(function (x) { return x !== cb; }); };
      }
    };
  }

  // Cambios hechos en otra pestaña.
  window.addEventListener('storage', function (e) {
    if (e.key && e.key.indexOf(PREFIJO) === 0) avisar(e.key.slice(PREFIJO.length));
  });

  var db = { collection: coleccion };
  var descargas = {
    save: function (o) {
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data]);
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = o.filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      return Promise.resolve();
    }
  };

  // Respaldo completo en JSON (todas las colecciones).
  window.respaldo = {
    exportar: function () {
      var r = { fecha: new Date().toISOString() };
      COLECCIONES.forEach(function (c) { r[c] = leer(c); });
      var f = new Date(), p = function (n) { return ('0' + n).slice(-2); };
      return descargas.save({ filename: 'respaldo-inventario-' + f.getFullYear() + p(f.getMonth() + 1) + p(f.getDate()) + '.json', data: JSON.stringify(r, null, 1) });
    },
    restaurar: function (texto) {
      var r = JSON.parse(texto);
      COLECCIONES.forEach(function (c) { if (r[c]) { escribir(c, r[c]); avisar(c); } });
    }
  };

  window.claude = {
    use: function (nombre) {
      if (nombre === 'db') return Promise.resolve(db);
      if (nombre === 'downloads') return Promise.resolve(descargas);
      return Promise.resolve(null);
    }
  };
})();
