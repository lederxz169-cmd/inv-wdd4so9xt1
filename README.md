# Inventario de materiales

App de Jhon Leder Palacios para llevar el inventario de materiales de instalación de fibra (FTTH): stock, órdenes de trabajo, transferencias entre técnicos y entrega de equipos retirados con huella.

Es una copia de la app que estaba en Claude, sacada el 5 de diciembre de 2026. La app original sigue igual.

## Qué trae

- **Inventario**: stock por código, agrupado por nombre; alerta de stock bajo; importar y exportar Excel; respaldo completo en JSON.
- **Instalación**: órdenes (Instalación Trío/Banda, Mantenimiento, Traslado Trío/Banda) con materiales, ítems, devoluciones y equipos retirados. Al guardar se descuenta el stock.
- **Transferencia**: equipos entre técnicos. Si el origen es Jhon Leder Palacios se resta; si es otro técnico se suma.
- **Equipos retirados**: lista de lo retirado a clientes y entrega con huella (WebAuthn).

## Datos

Por privacidad, este repositorio no trae datos. Se cargan desde la app con **Restaurar respaldo** (archivo JSON).
Todo se guarda en el navegador (localStorage).
Usa **Exportar respaldo** con frecuencia: si se borran los datos del navegador se pierde lo que no esté respaldado.

## Cómo abrirla

Desde esta carpeta:

```
python3 -m http.server 8000
```

y abrir http://localhost:8000. La huella solo funciona en `localhost` o con `https`.

## Instalarla en el celular

Es una app web instalable (PWA): se instala desde el navegador, queda con su ícono en la pantalla de inicio, abre a pantalla completa y funciona sin internet.

Para instalarla, la carpeta tiene que estar publicada en una dirección `https` (el celular no la instala desde un archivo zip). La forma gratis más simple es **GitHub Pages**:

1. Crear un repositorio en GitHub y subir el contenido de esta carpeta.
2. En el repositorio: Settings → Pages → "Deploy from a branch" → rama `main`, carpeta `/ (root)`.
3. Abrir en el celular la dirección que da GitHub (algo como `https://usuario.github.io/inventario-materiales/`).
4. **Android (Chrome):** tocar el botón "📲 Instalar en el celular" de la app, o el menú ⋮ → "Instalar app".
   **iPhone (Safari):** Compartir → "Agregar a pantalla de inicio".

En Claude Code se le puede pedir: "súbela a GitHub Pages".

Importante: los datos quedan guardados **en cada celular**, no en la nube. Si la instalas en dos teléfonos, cada uno tiene sus propios datos. Usa "Exportar respaldo" para pasar datos de uno a otro o guardarlos.

Cuando se cambie algún archivo de la app, subir el número de `VERSION` en `sw.js` para que los celulares descarguen la versión nueva.

## Estructura

```
index.html               pantalla
css/estilos.css          estilos (paleta oscura con rojo)
js/app.js                lógica de la app
js/almacen-local.js      guardado de datos (localStorage) y descargas
js/datos-iniciales.js    datos copiados de la app original
js/instalar.js           botón de instalar y registro del modo sin internet
js/etiqueta.js           pantalla de "Leer etiqueta de ONT"
js/etiqueta-leer.js      preparar y girar la foto, interpretar el texto, datos Skyworth desde la MAC
sw.js                    service worker (funciona sin internet)
manifest.webmanifest     nombre, colores e íconos de la app instalada
iconos/                  íconos de la app
```

Para cambiar dónde se guardan los datos (un servidor, Firebase, SQLite…), solo hay que reemplazar `js/almacen-local.js`: la app usa `db.collection(nombre).doc(id).set()/delete()` y `onSnapshot()`.

## Ideas para seguir en Claude Code

- Guardar los datos en un servidor para usarla en varios equipos.
- Leer el correo y registrar ingresos y transferencias automáticamente.
