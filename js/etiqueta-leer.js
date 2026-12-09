/*
 * Funciones puras para leer la etiqueta de una ONT (sin pantalla ni cámara).
 * Las usa js/etiqueta.js en el celular y también se pueden probar en el computador con Node.
 *
 * - Preparar la foto: escala de grises, contraste y blanco/negro adaptativo (la etiqueta es
 *   blanca sobre un equipo oscuro y eso confundía al lector).
 * - Girar la foto: las etiquetas se fotografían muchas veces de lado o al revés.
 * - Interpretar el texto, aunque el lector junte dos columnas en una sola línea.
 * - Completar los datos de las Skyworth de Claro a partir de la MAC.
 */
(function (raiz) {
  // ---------- Imagen (arreglos de grises, 1 byte por píxel) ----------

  // Estira el contraste entre el percentil 1 y 99.
  function contraste(g) {
    var hist = new Uint32Array(256), n = g.length, i;
    for (i = 0; i < n; i++) hist[g[i]]++;
    var lo = 0, hi = 255, acc = 0;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.01) { lo = i; break; } }
    acc = 0;
    for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= n * 0.01) { hi = i; break; } }
    var out = new Uint8Array(n), esc = hi > lo ? 255 / (hi - lo) : 1;
    for (i = 0; i < n; i++) { var v = (g[i] - lo) * esc; out[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
    return out;
  }

  // Blanco y negro con umbral local (media de una ventana). Separa bien el texto negro
  // de la etiqueta blanca aunque haya brillo del flash o sombra.
  function adaptativo(g, w, h, ventana, k) {
    var W = w + 1, I = new Float64Array(W * (h + 1)), x, y;
    for (y = 0; y < h; y++) {
      var s = 0;
      for (x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + s; }
    }
    var r = Math.max(4, Math.round(ventana / 2)), out = new Uint8Array(w * h);
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
        var cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = I[(y1 + 1) * W + x1 + 1] - I[y0 * W + x1 + 1] - I[(y1 + 1) * W + x0] + I[y0 * W + x0];
        out[y * w + x] = g[y * w + x] < (sum / cnt) * (1 - k) ? 0 : 255;
      }
    }
    return out;
  }

  // Gira en sentido horario 0, 90, 180 o 270 grados. Devuelve { g, w, h }.
  function rotar(g, w, h, grados) {
    grados = ((grados % 360) + 360) % 360;
    if (!grados) return { g: g, w: w, h: h };
    var out = new Uint8Array(w * h), x, y;
    if (grados === 180) { for (var i = 0, n = w * h; i < n; i++) out[n - 1 - i] = g[i]; return { g: out, w: w, h: h }; }
    var nw = h, nh = w;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var v = g[y * w + x];
      if (grados === 90) out[x * nw + (h - 1 - y)] = v;
      else out[(w - 1 - x) * nw + y] = v; // 270
    }
    return { g: out, w: nw, h: nh };
  }

  // Cuántas palabras de etiqueta aparecen: sirve para saber si la foto quedó derecha.
  var CLAVES = /(product|model|user|name|password|passw|ssid|wifi|mac|gpon|\bsn\b|\bip\b|power|fcc|serial|clave|usuario)/ig;
  function puntaje(texto) {
    var m = String(texto || '').match(CLAVES) || [], vistos = {};
    m.forEach(function (s) { vistos[s.toLowerCase()] = 1; });
    return Object.keys(vistos).length;
  }

  // ---------- Texto ----------

  function limpiarValor(v) { return String(v || '').replace(/^[\s:：=\-|.,;~]+/, '').replace(/[\s|.,;~]+$/, '').trim(); }

  // Corta las líneas antes de cada nombre de campo conocido: el lector junta las dos
  // columnas de la etiqueta ("Password: X   WiFi Password: Y") en una sola línea.
  function separarCampos(texto) {
    return String(texto || '')
      .replace(/[|]/g, ' ')
      .replace(/\s*@\s*/g, '@')
      // "WiFi Passwo" + salto de línea + "rd: clave" -> una sola línea
      .replace(/(P\s*a\s*s\s*s\s*w?\s*o?\s*r?)[ \t]*\r?\n+\s*(o?r?d\s*[:：;.])/ig, '$1$2')
      .replace(/((?:[WN][il1]\s*-?\s*F[il1]|WLAN|WPA2?|Network)\s*P\s*a\s*s\s*s\s*w?\s*o?\s*r?\s*d?)/ig, '\n$1')
      .replace(/(^|[^A-Za-z\n])(Pass\s*w\s*o\s*r\s*d)/ig, function (t, a, b, pos, todo) {
        // No separar "Password" de "WiFi Password".
        var antes = todo.slice(Math.max(0, pos - 12), pos + a.length);
        return /(?:[WN][il1]\s*-?\s*F[il1]|WLAN|WPA2?|Network)\s*$/i.test(antes) ? t : a + '\n' + b;
      })
      .replace(/\s(SSID|User\s*Name|GPON\s*SN|MAC|FCC\s*ID|DC\s*Power|Made\s*in|Model|IP\s*:)/ig, '\n$1')
      .replace(/\s(SN\s*[:：])/g, '\n$1');
  }

  function primero(lineas, re) {
    for (var i = 0; i < lineas.length; i++) {
      var m = lineas[i].match(re);
      if (m) {
        var v = limpiarValor(m[m.length - 1]);
        if (!v && lineas[i + 1]) v = limpiarValor(lineas[i + 1].split(' ')[0]);
        if (v) return v;
      }
    }
    return '';
  }

  // Quita ruido pegado al valor: solo deja el primer "token" plausible.
  function token(v) { var m = String(v || '').match(/[A-Za-z0-9@._\-#$%&*+!]+/); return m ? m[0] : ''; }

  // Una clave WiFi WPA tiene mínimo 8 caracteres. Si el lector la partió en dos
  // ("6 PuyM2du"), se juntan los pedazos; si queda más corta, no se toma.
  function claveWifi(v) {
    var partes = String(v || '').match(/[A-Za-z0-9@._\-#$%&*+!]+/g) || [];
    if (!partes.length) return '';
    if (partes[0].length >= 8) return partes[0];
    var junta = partes[0] + (partes[1] || '');
    return junta.length >= 8 && junta.length <= 63 ? junta : partes[0].length >= 6 ? partes[0] : '';
  }

  function interpretar(texto) {
    var t = separarCampos(texto);
    var L = t.split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var r = {}, ssids = [];
    L.forEach(function (l, i) {
      var m = l.match(/(?:SSID|WLAN ?Name|Wi-?Fi ?Name|Network ?Name|Nombre de (?:la )?red)\s*(?:\(?\s*(2[.,]4|5)\s*G?(?:Hz)?\s*\)?)?\s*[:：=;.]?\s*(.*)$/i);
      if (m) { var v = token(limpiarValor(m[2]) || limpiarValor(L[i + 1])); if (v) ssids.push({ v: v, b: m[1] || (/5\s*G/i.test(l) ? '5' : '') }); }
    });
    ssids.forEach(function (s) { if (s.b === '5' && !r.ssid5) r.ssid5 = s.v; else if (!r.ssid) r.ssid = s.v; else if (!r.ssid5 && s.v !== r.ssid) r.ssid5 = s.v; });

    // Clave WiFi: tolera errores típicos del lector ("NiFi", "Passwo rd", "Passwor g.").
    r.wifi = claveWifi(primero(L, /(?:[WN][il1]\s*-?\s*F[il1]\s*P\s*a\s*s\s*s\s*w?\s*o?\s*r?\s*d?|WLAN ?(?:Key|Pass\w*)|WPA2? ?(?:Key|PSK)|Network ?Key|\bPSK\b|Clave ?(?:WiFi|de red)|Contrase(?:ñ|n)a ?(?:WiFi|de red))\s*\S{0,2}?\s*[:：=;.]\s*(.*)$/i)
      || primero(L, /[WN][il1]\s*-?\s*F[il1]\s*P\s*a\s*s\s*s\w*\s+(.+)$/i));

    r.user = token(primero(L, /\b(?:User ?name|Usuario|Web ?User)\b\s*[:：=;.]?\s*(.*)$/i));
    if (/:\/\/|^www\./i.test(r.user)) r.user = '';

    // Contraseña del panel: "Password" que no sea la de WiFi.
    for (var i = 0; i < L.length; i++) {
      if (/(?:[WN][il1]\s*-?\s*F[il1]|wlan|wpa|network|psk|de red)\s*P?\s*a?\s*s\s*s/i.test(L[i])) continue;
      var m2 = L[i].match(/(?:Pass\s*w\s*o\s*r\s*d|Passwd|Pwd|Contrase(?:ñ|n)a|Clave)\s*[:：=;.]?\s*(.*)$/i);
      if (m2) { r.pass = token(limpiarValor(m2[1]) || limpiarValor(L[i + 1])); if (r.pass) break; }
    }

    var ip = t.match(/\b((?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\s?\.\s?(?:25[0-5]|2[0-4]\d|1?\d?\d)){3})\b/);
    if (ip) r.ip = ip[1].replace(/\s/g, '');
    var mac = t.match(/\b([0-9A-F]{2}(?:[:\-][0-9A-F]{2}){5})\b/i) || t.match(/MAC\s*(?:ADDR(?:ESS)?)?\s*[:：=;.]?\s*([0-9A-F]{12})\b/i);
    if (mac) r.mac = mac[1].toUpperCase();
    r.sn = primero(L, /(?:GPON ?SN|PON ?SN|S\/N|\bSN|Serial(?: ?No\.?| ?Number)?|N(?:ú|u)mero de serie)\s*[:：=;.]?\s*([A-Z0-9\-]{6,})/i);
    Object.keys(r).forEach(function (k) { if (!r[k]) delete r[k]; });
    return r;
  }

  // Junta lo leído en varios intentos: si un campo sale igual en dos lecturas gana ese valor;
  // si no, el de la lectura con más puntaje (va primero en la lista).
  // Para la clave WiFi: entre las lecturas del largo más común, se vota letra por letra.
  // Ej.: Ag2cUfdC, Ag2cufeC, Ag2cUfdC -> Ag2cUfdC
  function votarLetras(vals) {
    var largos = {}, L = 0;
    vals.forEach(function (v) { largos[v.length] = (largos[v.length] || 0) + 1; });
    Object.keys(largos).forEach(function (n) { n = +n; if (!L || largos[n] > largos[L] || (largos[n] === largos[L] && n === 8)) L = n; });
    var grupo = vals.filter(function (v) { return v.length === L; });
    if (grupo.length < 2) return vals[0];
    var out = '';
    for (var i = 0; i < L; i++) {
      var c = {}, mejor = grupo[0][i];
      grupo.forEach(function (v) { c[v[i]] = (c[v[i]] || 0) + 1; });
      Object.keys(c).forEach(function (x) { if (c[x] > c[mejor]) mejor = x; });
      out += mejor;
    }
    return out;
  }

  function combinar(lecturas) {
    var r = {}, campos = {};
    lecturas.forEach(function (l) { Object.keys(l).forEach(function (k) { (campos[k] = campos[k] || []).push(l[k]); }); });
    Object.keys(campos).forEach(function (k) {
      if (k === 'wifi') { r.wifi = votarLetras(campos.wifi); return; }
      var vals = campos[k], cuenta = {};
      vals.forEach(function (v) { cuenta[v] = (cuenta[v] || 0) + 1; });
      var mejor = vals[0];
      vals.forEach(function (v) { if (cuenta[v] > cuenta[mejor]) mejor = v; });
      r[k] = mejor;
    });
    return r;
  }

  // ---------- Skyworth GN543V de Claro ----------
  // En estas ONT el usuario, la contraseña del panel y el nombre de red salen de la MAC:
  //   MAC 30F947BF1CAA -> usuario Wifi@BF1CAA, contraseña W1f1s3t.1CAA, red CLARO-1CAA
  // La MAC se lee del código de barras (exacto), así que estos campos quedan sin errores.
  function hexMac(r) {
    var m = String(r.mac || '').replace(/[^0-9A-F]/gi, '').toUpperCase();
    return /^[0-9A-F]{12}$/.test(m) ? m : '';
  }
  function esSkyworth(r, texto) {
    return /skyworth|GN543V|SKYW/i.test(texto || '') || /^SKYW/i.test(r.sn || '') || /^wifi@/i.test(r.user || '') || /^W1f1s3t/i.test(r.pass || '');
  }
  function completarSkyworth(r, texto) {
    if (!esSkyworth(r, texto)) return r;
    // Los últimos 6 de la MAC son los mismos del serial (SKYWB8BF1CAA / 30F947BF1CAA).
    var mac = hexMac(r), sn = String(r.sn || '').toUpperCase().match(/^SKYW[0-9A-Z]{2}([0-9A-F]{6})$/);
    var us = String(r.user || '').match(/^wifi@([0-9A-F]{6})$/i);
    var u6 = (mac ? mac.slice(6) : sn ? sn[1] : us ? us[1] : '').toUpperCase();
    if (!u6) return r;
    var u4 = u6.slice(2);
    r.user = 'Wifi@' + u6;
    r.pass = 'W1f1s3t.' + u4;
    if (!r.ssid || /^CLAR/i.test(r.ssid)) r.ssid = 'CLARO-' + u4;
    if (!r.ip) r.ip = '192.168.1.1';
    r.modelo = 'Skyworth GN543V';
    return r;
  }

  // Cómo se lee una foto (lo mismo en el celular y en las pruebas):
  // 1) Para saber qué lado es arriba: blanco/negro (k 0.15), modo 11, girando 0/90/270/180.
  // 2) Ya derecha, más lecturas con otros ajustes para votar la clave WiFi.
  var GIRAR = { lado: 2000, k: 0.15, psm: '11' };
  var EXTRA = [{ lado: 2000, k: 0.08, psm: '11' }, { lado: 2000, k: 0.15, psm: '3' }, { lado: 2600, k: 0.1, psm: '11' }];

  var api = {
    GIRAR: GIRAR, EXTRA: EXTRA,
    contraste: contraste, adaptativo: adaptativo, rotar: rotar, puntaje: puntaje,
    separarCampos: separarCampos, interpretar: interpretar, combinar: combinar, completarSkyworth: completarSkyworth
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.EtiquetaLeer = api;
})(typeof window !== 'undefined' ? window : this);
