/* ==========================================================================
   Fondos por sección · capas decorativas (script clásico con defer, sin dependencias;
   funciona también abriendo la página con doble clic). Estilos: assets/css/efectos/fondos-secciones.css
   - Farmacia: vitrina de vidrio detrás de .fa-list (se reubica si cambia el tamaño).
   - Nosotros: luz de ventanal. Cuatro secciones reciben huellas aleatorias (se mueven solo con la sección a la vista).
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

  var no = document.getElementById("nosotros");
  if (no && !apagada("no")) capa(no, "fs-luz", [["div", "fs-luz__ventana"]]);

  /* ---------- Contacto: calles de Santa Rosa ---------- */
  var co = document.getElementById("contacto");
  if (co && !apagada("co")) {
    capa(co, "fs-mapa", [["div", "fs-mapa__calles"], ["span", "fs-mapa__punto"]]);
    // crédito de los datos (licencia ODbL): capa aparte, sin el desvanecido del mapa, para que se lea
    capa(co, "fs-osm", [["p", "fs-mapa__osm", "Calles: © colaboradores de OpenStreetMap"]]);
  }

  // Se sortea el recorrido una sola vez por carga. Al cambiar el ancho, las fuentes
  // o los filtros se vuelven a comprobar las zonas libres con la misma semilla.
  function huellas(host, key) {
    if (!host || apagada(key)) return;
    var strip = capa(host, "fs-huellas", []);
    host.appendChild(strip); // sobre la foto de Pulso, por debajo del contenido
    var seed = Math.floor(Math.random() * 4294967296);
    var avoid = "h1,h2,h3,h4,p,a,button,label,input,textarea,.sc-head,.fa-list,.fa-servicios,.pharma-info,.cat-grid,.cat-controls,.no-card,.no-foto,.co-grid,.co-agenda,.co-datos,.pu-txt,.pu-monitor,.fs-mapa__punto";
    var frame = 0;
    function plot() {
      frame = 0;
      var area = strip.getBoundingClientRect();
      var W = area.width, H = area.height;
      if (!W || !H) return;
      var obstacles = Array.from(host.querySelectorAll(avoid), function (e) {
        var b = e.getBoundingClientRect();
        if (!b.width || !b.height) return null;
        return [b.left-area.left, b.top-area.top, b.right-area.left, b.bottom-area.top];
      }).filter(Boolean);
      var state = seed;
      function rand() {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
      }
      // Se valida el recorrido entero, con margen para las esquinas al girar.
      function attempt(y, size, arc) {
        var sign = rand() < .5 ? 1 : -1;
        var step = size * (1.32 + .2 * rand());
        var max = Math.min(14, 1 + Math.floor((W - size * 2) / step));
        if (max < 5) return null;
        var count = 5 + Math.floor(rand() * (max - 4));
        var origin = size + rand() * Math.min((W - size * 2) - step * (count - 1), W * .16);
        var points = [];
        for (var i = 0; i < count; ++i) {
          var u = i / (count - 1), x = origin + i * step;
          if (sign < 0) x = W - x;
          var side = i % 2 ? -1 : 1;
          var cy = y + arc * Math.sin(u * Math.PI) + side * size * .12;
          var d = Math.max(24, Math.min(56, size * (.92 + rand() * .12)));
          var r = d * .71 + 2;
          if (cy < r || cy > H - r || obstacles.some(function (b) {
            return x+r > b[0] && cy+r > b[1] && x-r < b[2] && cy-r < b[3];
          })) return null;
          var angle = Math.atan2(arc * Math.PI * Math.cos(u * Math.PI), sign * step * (count-1));
          points.push([x, cy, d, angle * 180 / Math.PI + 90 + side * 7 + rand() * 14 - 7]);
        }
        return points;
      }
      var trail;
      for (var j = 0; !trail && j < 48; ++j) {
        var size = 24 + rand() * Math.min(32, W * .02);
        var y = key === "pq" ? 100 + rand() * (Math.min(700, H) * .42) :
          (j % 3 === 0 ? H - 28 - rand() * 50 : 28 + rand() * 80);
        trail = attempt(y, size, (rand() - .5) * Math.min(120, H * .14));
      }
      // En las pantallas más estrechas queda libre el margen de la sección.
      for (var top = 24; !trail && top < Math.min(240, H); top += 4) {
        trail = attempt(top, 24, rand() - .5);
      }
      var marks = trail || [];
      while (strip.children.length > marks.length) strip.lastChild.remove();
      marks.forEach(function (point, i) {
        var el = strip.children[i] || strip.appendChild(document.createElement("span"));
        el.className = "fs-huella";
        var x = point[0], y = point[1], d = point[2];
        el.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + d + "px;height:" + d +
          "px;transform:translate(-50%,-50%) rotate(" + point[3] + "deg);animation-delay:" + (i * .4) + "s";
      });
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(plot); }
    if ("ResizeObserver" in window) {
      var sizes = new ResizeObserver(schedule);
      sizes.observe(host);
      host.querySelectorAll(".sc-head,.fa-list,.no-titulo,.pu-lista,.pu-monitor,.co-grid,.co-agenda").forEach(function (node) { sizes.observe(node); });
    }
    if (document.fonts) document.fonts.ready.then(schedule);
    addEventListener("resize", schedule, { passive:true });
    addEventListener("load", schedule, { once:true });
    host.addEventListener("change", schedule);
    plot();
  }
  huellas(fa, "fa");
  huellas(document.querySelector(".fn-info"), "fa");
  huellas(document.querySelector(".fn-cat"), "fa");
  huellas(document.querySelector("#por-que-elegirnos .pu-in"), "pq");
  huellas(no, "no");
  huellas(co, "co");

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
