/* ==========================================================================
   Fondos por sección · capas decorativas (script clásico con defer, sin dependencias;
   funciona también abriendo la página con doble clic). Estilos: assets/css/efectos/fondos-secciones.css
   - Farmacia: vitrina de vidrio detrás de .fa-list (se reubica si cambia el tamaño).
   - Nosotros: luz de ventanal + rastro de huellas que entra por la derecha (se mueven solo con la sección a la vista).
   - Contacto: calles de Santa Rosa + punto cobalto en la clínica.
   Comparar: ?sin-fondos (todo apagado) o ?sin-fondos=pq,fa,no,co (solo esas secciones).
   ========================================================================== */
(function () {
  "use strict";
  var html = document.documentElement;
  var todas = ["pq", "fa", "no", "co"];
  var m = /[?&]sin-fondos(?:=([^&#]*))?/.exec(location.search);
  var apagadas = m ? (m[1] ? decodeURIComponent(m[1]).split(",") : todas) : [];
  apagadas.forEach(function (k) { k = k.trim(); if (k) html.classList.add("fs-sin-" + k); });
  var apagada = function (k) { return apagadas.indexOf(k) >= 0; };

  var capas = [];
  function capa(seccion, clase, hijos) {
    var c = document.createElement("div");
    c.className = "fs-capa " + clase;
    c.setAttribute("aria-hidden", "true");
    hijos.forEach(function (h) {
      var e = document.createElement(h[0]);
      e.className = h[1];
      if (h[2]) e.textContent = h[2];
      c.appendChild(e);
    });
    seccion.insertBefore(c, seccion.firstChild);
    capas.push(c);
    return c;
  }

  /* ---------- Farmacia: vitrina detrás de las tarjetas ---------- */
  var fa = document.getElementById("farmacia");
  var lista = fa && fa.querySelector(".fa-list");
  if (fa && lista && !apagada("fa")) {
    var vit = capa(fa, "fs-vitrina", [["div", "fs-vitrina__vidrio"]]);
    var ubicar = function () {
      var s = fa.getBoundingClientRect(), l = lista.getBoundingClientRect();
      var envoltura = lista.closest(".sc-wrap") || lista.parentElement;
      var w = envoltura.getBoundingClientRect();
      var angosta = innerWidth < 760;
      var margen = angosta ? 0 : Math.min(40, Math.max(16, innerWidth * 0.02));
      var x = angosta ? 0 : w.left - s.left - margen;
      var ancho = angosta ? s.width : w.width + margen * 2;
      vit.style.setProperty("--fs-x", Math.round(x) + "px");
      vit.style.setProperty("--fs-w", Math.round(ancho) + "px");
      vit.style.setProperty("--fs-top", Math.round(l.top - s.top - (angosta ? 18 : 36)) + "px");
      vit.style.setProperty("--fs-alto", Math.round(l.height + (angosta ? 36 : 72)) + "px");
    };
    ubicar();
    if ("ResizeObserver" in window) {
      var ro = new ResizeObserver(function () { requestAnimationFrame(ubicar); });
      ro.observe(fa); ro.observe(lista);
    }
    addEventListener("resize", ubicar, { passive: true });
    addEventListener("load", ubicar, { once: true });
  }

  /* ---------- Nosotros: luz de ventana + rastro de huellas ----------
     (2026-12-10) Las huellas reemplazan a la rama con hojas. Un perro entra por la derecha y camina
     hacia el párrafo por la franja vacía de «Conócenos» (no pasa por detrás del texto). Hasta 14 huellas. El rastro se mide
     con el titular y el párrafo, así que se acomoda a cada ancho y al cambio de letra. */
  var no = document.getElementById("nosotros");
  if (no && !apagada("no")) {
    capa(no, "fs-luz", [["div", "fs-luz__ventana"]]);
    var MAX = 14, huellas = [];
    for (var i = 0; i < MAX; i++) huellas.push(["span", "fs-huella"]);
    var rastro = capa(no, "fs-huellas", huellas);       // va encima de la luz
    var titulo = no.querySelector(".no-titulo"), lede = no.querySelector(".sc-lede"), ceja = no.querySelector(".sc-eyebrow"), caja = no.querySelector(".sc-wrap");
    var trazar = function () {
      if (!titulo || !lede) return;
      var S = no.getBoundingClientRect(), t = titulo.getBoundingClientRect(), l = lede.getBoundingClientRect();
      var c = ceja ? ceja.getBoundingClientRect() : t, W = S.width;
      var alLado = l.left > t.right;                     // PC: párrafo a la derecha del titular
      // franja libre: desde la altura de «Conócenos» hasta el párrafo (PC) o el titular (tablet/teléfono)
      var arriba = Math.max(8, c.top - S.top - 20), abajo = (alLado ? l.top : t.top) - S.top - 8;
      var tam = Math.max(24, Math.min(56, W * 0.04, (abajo - arriba) * 0.72));
      var sep = tam * 0.22;                              // separación izquierda/derecha del rastro
      var xMin = (alLado ? l.left : c.right + 24) - S.left + tam * 0.6;
      var y0 = arriba + tam * 0.55 + sep, y1 = Math.max(y0, abajo - tam * 0.55 - sep);
      // en pantallas anchas el contenido queda centrado: el rastro empieza cerca de él y no en el borde,
      // y sus primeras huellas son más tenues (el perro viene de lejos)
      var borde = caja ? caja.getBoundingClientRect().right - S.left : W;
      var x0 = Math.min(W + tam * 0.35, borde + tam * 5), x1 = xMin, deLejos = x0 < W;
      // camino en curva suave (cuadrática), muestreado para repartir las huellas a igual distancia
      var cx = (x0 + x1) / 2, cy = Math.min(y1, (y0 + y1) / 2 + (y1 - y0) * 0.45);
      var pts = [], L = 0;
      for (var k = 0; k <= 120; k++) {
        var u = k / 120, v = 1 - u;
        var x = v * v * x0 + 2 * v * u * cx + u * u * x1, y = v * v * y0 + 2 * v * u * cy + u * u * y1;
        if (k) L += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1]);
        pts.push([x, y, L]);
      }
      var paso = tam * 1.25, n = Math.min(MAX, Math.floor(L / paso) + 1), j = 0;
      rastro.childNodes.forEach(function (e, i) {
        if (i >= n) { e.style.display = "none"; return; }
        var d = i * paso;
        while (j < pts.length - 2 && pts[j + 1][2] < d) j++;
        var a = pts[j], b = pts[j + 1], f = (d - a[2]) / Math.max(1e-6, b[2] - a[2]);
        var dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1;
        var lado = i % 2 ? 1 : -1;                       // izquierda, derecha, izquierda…
        var px = a[0] + dx * f - (dy / m) * sep * lado, py = a[1] + dy * f + (dx / m) * sep * lado;
        var giro = Math.atan2(dy, dx) * 180 / Math.PI + 90 + lado * 7 + ((i * 37) % 9 - 4);   // dedos hacia donde camina
        e.style.cssText = "display:block;left:" + px.toFixed(1) + "px;top:" + py.toFixed(1) + "px;width:" + tam.toFixed(1) +
          "px;height:" + tam.toFixed(1) + "px;transform:translate(-50%,-50%) rotate(" + giro.toFixed(1) + "deg);animation-delay:" + (i * 0.45).toFixed(2) +
          "s;--fs-f:" + (deLejos ? Math.min(1, (i + 1) / 3) : 1).toFixed(2);
      });
    };
    trazar();
    if ("ResizeObserver" in window) {
      var ro2 = new ResizeObserver(trazar);
      ro2.observe(no); if (titulo) ro2.observe(titulo); if (lede) ro2.observe(lede);
    }
    addEventListener("resize", trazar, { passive: true });
    addEventListener("load", trazar, { once: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(trazar);
  }

  /* ---------- Contacto: calles de Santa Rosa ---------- */
  var co = document.getElementById("contacto");
  if (co && !apagada("co")) {
    capa(co, "fs-mapa", [["div", "fs-mapa__calles"], ["span", "fs-mapa__punto"]]);
    // crédito de los datos (licencia ODbL): capa aparte, sin el desvanecido del mapa, para que se lea
    capa(co, "fs-osm", [["p", "fs-mapa__osm", "Calles: © colaboradores de OpenStreetMap"]]);
  }

  /* ---------- Las animaciones corren solo con la sección a la vista ---------- */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle("fs-vista", e.isIntersecting && e.intersectionRatio > 0); });
    }, { threshold: [0, 0.01] });
    capas.forEach(function (c) { io.observe(c); });
  } else {
    capas.forEach(function (c) { c.classList.add("fs-vista"); });
  }
})();
