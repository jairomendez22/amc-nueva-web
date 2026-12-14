/* [ZOOM] (2026-12-03, prototipo en servicios-zoom/): bloques marcados [ZOOM]: la foto se acerca dentro de
   su marco según dónde esté en pantalla. No cambian rizos, rutas ni tamaño de las huellas.
   ------------------------------------------------------------
   Servicios (prototipo): rastro de huellas que se dibuja al hacer scroll.
   Dos modos:
   - Horizontal (GSAP + ScrollTrigger, sin «reducir movimiento» y con pantalla de al menos
     MIN_H px de alto visible): la sección se fija y la pista avanza de lado mientras bajas.
   - Vertical (respaldo): zigzag de arriba abajo. Con «reducir movimiento» todas las
     huellas se ven quietas.
   En los dos, el camino se calcula con la posición real de cada foto y se rehace si cambia
   el tamaño. Cada tramo se revela según cuánto avanzaste dentro de él (no por la posición
   de cada huella): así los rizos se dibujan huella por huella y no aparecen de golpe. */
(function () {
  "use strict";

  var sec = document.getElementById("servicios");
  if (!sec) return;
  var track = sec.querySelector(".sv-track");
  var svg = sec.querySelector(".sv-trail");
  var layer = svg && svg.querySelector(".sv-trail__paws");
  var head = sec.querySelector(".sv-head");
  var hint = sec.querySelector(".sv-hint");
  var endTitle = sec.querySelector(".sv-end h3");
  var items = Array.prototype.slice.call(sec.querySelectorAll(".sv-item"));
  var header = document.getElementById("header");
  if (!track || !layer || !head || !endTitle || !items.length) return;

  var docEl = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var tactile = window.matchMedia("(hover: none), (pointer: coarse)");
  var stableHeight;
  function viewHeight() { return tactile.matches && stableHeight || window.innerHeight; }
  var wide = window.matchMedia("(min-width: 760px)");
  var gsap = window.gsap, ST = window.ScrollTrigger;
  var MIN_H = 600;                     /* alto mínimo (px) para el modo horizontal; medido con huellas-h.mjs */
  docEl.classList.add("js-sv");

  /* ---------- Fotos: en horizontal quedan a la derecha, fuera de pantalla, y la carga diferida del
     navegador las pediría tarde. Se piden todas en cuanto la persona empieza a bajar o cuando el
     hero ya terminó de cargar (para no competir con él). ---------- */
  var eagerDone = false;
  function eagerImgs() {
    if (eagerDone) return;
    eagerDone = true;
    sec.querySelectorAll("img[loading='lazy']").forEach(function (im) { im.loading = "eager"; });
  }
  window.addEventListener("scroll", eagerImgs, { once: true, passive: true });
  window.addEventListener("load", function () {
    if ("requestIdleCallback" in window) requestIdleCallback(eagerImgs, { timeout: 4000 });
    else setTimeout(eagerImgs, 2500);
  });

  /* ---------- Utilidades ---------- */
  var trackBox;
  function box(el) {
    var r = el.getBoundingClientRect();
    return { l: r.left - trackBox.left, t: r.top - trackBox.top, r: r.right - trackBox.left, b: r.bottom - trackBox.top, w: r.width, h: r.height };
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(p, q) { return Math.hypot(q.x - p.x, q.y - p.y); }
  function isLeft(it) { return it.classList.contains("sv-item--left"); }
  function fig(it) { return box(it.querySelector(".sv-fig")); }
  function vw() { return docEl.clientWidth; }

  /* ---------- Puntos de salida y llegada ---------- */
  /* Vertical: sale por la esquina interior de abajo y llega por el borde de arriba */
  function outV(it) {
    var f = fig(it), row = box(it);
    if (wide.matches) return { x: isLeft(it) ? f.r - f.w * 0.16 : f.l + f.w * 0.16, y: f.b, gap: row.b };
    return { x: row.l + row.w * (isLeft(it) ? 0.3 : 0.7), y: row.b, gap: row.b };
  }
  function inV(it) {
    var f = fig(it), row = box(it);
    if (wide.matches) return { x: isLeft(it) ? f.r - f.w * 0.36 : f.l + f.w * 0.3, y: f.t, gap: row.t };   /* lejos del sticker */
    return { x: isLeft(it) ? f.l + f.w * 0.45 : f.r - f.w * 0.55, y: f.t, gap: row.t };
  }
  /* Horizontal: sale por el borde derecho y llega por el borde izquierdo
     (las de arriba salen por abajo del costado; las de abajo, por arriba) */
  function outH(it) { var f = fig(it); return { x: f.r, y: f.t + f.h * (isLeft(it) ? 0.8 : 0.2) }; }
  function inH(it) { var f = fig(it); return { x: f.l, y: f.t + f.h * (isLeft(it) ? 0.62 : 0.38) }; }

  /* ---------- Rizo ----------
     Un lazo limpio, como el de una «ℓ» cursiva: el camino llega en recta al cruce K, da una vuelta
     de 270° sobre una circunferencia de radio r y vuelve a pasar por K en ángulo recto.
     Se arma en un marco propio (f = hacia donde avanza, u = hacia donde se levanta el lazo),
     así sirve igual de pie (horizontal y PC vertical) que de costado (teléfono vertical).
     La vuelta completa, de K a K, mide un número par de pasos y K cae justo entre dos huellas
     en las dos pasadas: en el cruce quedan cuatro huellas en cuadro, sin que ninguna pise a otra. */
  var SQ = Math.SQRT1_2, R2 = 1 + Math.SQRT2;
  var LOOP = 2 + 1.5 * Math.PI;                 /* largo de la vuelta (de K a K), en radios */
  function at(P, v, k) { return { x: P.x + v.x * k, y: P.y + v.y * k }; }
  function polyLen(p) { for (var s = 0, i = 1; i < p.length; i++) s += dist(p[i - 1], p[i]); return s; }
  function lean(d, P, Q) {                       /* dirección a medio camino entre d y la cuerda P→Q */
    var l = dist(P, Q) || 1, x = d.x + (Q.x - P.x) / l, y = d.y + (Q.y - P.y) / l, n = Math.hypot(x, y) || 1;
    return { x: x / n, y: y / n };
  }
  function knotR(want, step) { return 2 * Math.max(3, Math.round(want * LOOP / (2 * step))) * step / LOOP; }

  /* Curva suave de P0 (saliendo hacia d0) a P1 (llegando hacia d1), muestreada cada ~2 px.
     Las asas no pasan de lo que la cuerda avanza en esa dirección: la curva nunca retrocede. */
  function bez(out, P0, d0, P1, d1, k) {
    var cx = P1.x - P0.x, cy = P1.y - P0.y, ch = Math.hypot(cx, cy), hk = ch * (k || 0.42);
    var p0 = cx * d0.x + cy * d0.y, p1 = cx * d1.x + cy * d1.y;
    var h0 = p0 > 0 ? Math.min(hk, p0 * 0.8) : hk, h1 = p1 > 0 ? Math.min(hk, p1 * 0.8) : hk;
    var c1 = at(P0, d0, h0), c2 = at(P1, d1, -h1), n = Math.max(8, Math.ceil(ch * 0.7));
    for (var k = out.length ? 1 : 0; k <= n; k++) {
      var t = k / n, v = 1 - t, a = v * v * v, b = 3 * v * v * t, c = 3 * v * t * t, d = t * t * t;
      out.push({ x: a * P0.x + b * c1.x + c * c2.x + d * P1.x, y: a * P0.y + b * c1.y + c * c2.y + d * P1.y });
    }
  }

  /* Margen de cada punta (inicio y final): si el camino toca la foto en diagonal, la huella
     (girada y corrida a un lado) queda más cerca del borde; se aleja lo justo para no tocarlo. */
  function ends(poly, step, side, size, horiz) {
    var last = poly.length - 1;
    function m(p, k, dir) {
      while (k > 0 && k < last && dist(p, poly[k]) < 8) k += dir;
      var a = Math.atan2(poly[k].y - p.y, poly[k].x - p.x), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      if (!horiz) { var t = c; c = s; s = t; }        /* en vertical, el borde de la foto es horizontal */
      return Math.max(step * 0.6, (size / 2 * (c + s) + 3 + side * s) / Math.max(c, 0.35));
    }
    return [m(poly[0], 1, 1), m(poly[last], last - 1, -1)];
  }

  /* Tramo con rizo: polilínea densa + dónde cae el primer paso por K (para fijar las huellas) */
  function loopLeg(leg, horiz, step, side, size, pawR, rMin, rMax) {
    var O = leg.O, I = leg.I, a = step * 0.8, A = items[leg.i], fa = fig(A), fb = fig(items[leg.i + 1]);
    var f, u, K, r, down = { x: 0, y: 1 }, dO = down, dI = down;
    if (horiz) {
      /* de pie, en el hueco entre las dos fotos, sin subir más que la foto de arriba */
      var G = I.x - O.x, top = Math.min(fa.t, fb.t), bot = Math.max(fa.b, fb.b);
      r = knotR(Math.min(clamp(G * 0.19, rMin, rMax), (bot - top - 2 * pawR - a) / R2), step);
      f = dO = dI = { x: 1, y: 0 }; u = { x: 0, y: -1 };
      var kx = O.x + G * 0.5, run = kx - a * SQ - O.x;
      K = { x: kx, y: Math.max(Math.min(O.y, I.y) - run * 0.3 - a * SQ, top + r * R2 + pawR) };
    } else {
      var g0 = Math.max(O.gap, O.y), g1 = Math.min(I.gap, I.y), H = g1 - g0, s = I.x >= O.x ? 1 : -1;
      if (wide.matches) {
        /* PC: de pie, a mitad del cruce de lado a lado, centrado en la franja libre entre filas */
        f = { x: s, y: 0 }; u = { x: 0, y: -1 };
        r = knotR(clamp(H * 0.18, rMin, rMax), step);
        var need = r * R2 + pawR + a * SQ + step;
        K = { x: lerp(O.x, I.x, 0.6), y: g0 + (H - need) / 2 + r * R2 + pawR };
      } else {
        /* teléfono: de costado; el camino sigue bajando y el lazo se abre hacia el lado de su foto.
           La salida y la llegada se alinean con el lazo, para entrar y salir sin eses. */
        var row = box(A);
        s = isLeft(A) ? 1 : -1;
        f = down; u = { x: -s, y: 0 };
        r = knotR(clamp(H * 0.21, rMin, rMax), step);
        K = { x: (s > 0 ? row.l : row.r) + s * (r * R2 + pawR + 10), y: (g0 + g1) / 2 };
        O = { x: K.x + s * (a * SQ + (K.y - a * SQ - g0) * 0.3), y: O.y };
        I = { x: clamp(K.x + s * (a * SQ + (g1 - K.y - a * SQ) * 0.45), fb.l + fb.w * 0.15, fb.r - fb.w * 0.15), y: I.y };
      }
    }
    var u1 = { x: (f.x + u.x) * SQ, y: (f.y + u.y) * SQ }, u2 = { x: (f.x - u.x) * SQ, y: (f.y - u.y) * SQ };
    function make(sh) {
      var k0 = at(K, f, sh), C = at(k0, u, r * Math.SQRT2), P = at(k0, u1, -a), Q = at(k0, u2, a), out = [];
      /* en horizontal, sale y llega a la foto a medio camino entre lo horizontal y la cuerda:
         si hay mucho desnivel (teléfono), la cola baja en diagonal y no gira de golpe al final */
      if (horiz) bez(out, O, lean(dO, O, P), P, u1);
      else if (f.y) bez(out, O, dO, P, u1);
      else {
        /* PC vertical: baja, gira un cuarto de vuelta amplio y entra al cruce como en horizontal */
        var rw = Math.min(r * 1.1, Math.abs(P.x - O.x) * 0.5), W = { x: O.x + f.x * rw, y: P.y + Math.abs(P.x - O.x - f.x * rw) * 0.3 };
        out.push(O); if (W.y - rw > O.y + 1) out.push({ x: O.x, y: W.y - rw });
        bez(out, out[out.length - 1], dO, W, f);
        bez(out, W, f, P, u1);
      }
      var knot = polyLen(out) + a;
      out.push(at(k0, u1, r));                                         /* recta que cruza K */
      for (var k = 1, n = Math.ceil(r * 2.4); k <= n; k++) {          /* vuelta de 270° */
        var ph = 1.5 * Math.PI * k / n, c = Math.cos(ph), sn = Math.sin(ph);
        out.push({ x: C.x + r * (c * u2.x + sn * u1.x), y: C.y + r * (c * u2.y + sn * u1.y) });
      }
      out.push(Q);                                                     /* vuelve a cruzar K */
      bez(out, Q, u2, I, horiz ? lean(dI, Q, I) : dI);
      return { pts: out, knot: knot };
    }
    /* Correr el rizo (hasta 0,6 pasos) para que el rastro empiece y termine igual de lejos de cada foto:
       se prueban 17 posiciones y se queda la que deja los dos márgenes más parejos y cortos */
    var best = null;
    for (var it = -8; it <= 8; it++) {
      var sh = it * step * 0.075, L = make(sh), tot = polyLen(L.pts);
      L.mm = ends(L.pts, step, side, size, horiz);
      var s0 = L.knot + step / 2; s0 -= Math.floor((s0 - L.mm[0]) / step) * step;
      var end = tot - s0 - Math.floor((tot - L.mm[1] - s0) / step) * step;
      L.score = Math.max(s0 - L.mm[0], end - L.mm[1]) + Math.abs(sh) * 0.02;   /* parejos y cortos */
      if (!best || L.score < best.score) best = L;
    }
    return best;
  }

  /* Vertical sin rizo. De lado a lado: baja, hace una loma y cae. Casi vertical: una S suave,
     siempre bajando (antes llevaba un vaivén extra que, en franjas bajas, se volvía zigzag). */
  function legV(O, I) {
    var g0 = Math.max(O.gap, O.y), g1 = Math.min(I.gap, I.y), G = g1 - g0, down = { x: 0, y: 1 }, out = [];
    if (Math.abs(I.x - O.x) <= 220) { bez(out, O, down, I, down, 0.56); return out; }   /* sale y llega bien vertical */
    return spline([{ x: O.x, y: O.y }, { x: O.x, y: g0 + G * 0.16 }, { x: lerp(O.x, I.x, 0.3), y: g0 + G * 0.62 },
                   { x: lerp(O.x, I.x, 0.64), y: g0 + G * 0.3 }, { x: I.x, y: g1 - G * 0.16 }, { x: I.x, y: I.y }]);
  }

  /* Horizontal sin rizo: ola suave que pasa de largo y vuelve. Con mucho desnivel o poco ancho para el
     paso (teléfono, tablet) la ola se volvía zigzag; ahí va una S suave. */
  function legH(O, I, step) {
    var G = I.x - O.x, dy = I.y - O.y;
    if (Math.abs(dy) > G * 0.5 || G < step * 4.2) { var d = lean({ x: 1, y: 0 }, O, I), out = []; bez(out, O, d, I, d); return out; }
    var mid = lerp(O.y, I.y, 0.5), A = clamp(G * 0.14, 28, 80) * (dy >= 0 ? 1 : -1);
    return spline([{ x: O.x, y: O.y }, { x: O.x + G * 0.16, y: O.y }, { x: O.x + G * 0.36, y: mid + A },
                   { x: O.x + G * 0.64, y: mid - A }, { x: I.x - G * 0.16, y: I.y }, { x: I.x, y: I.y }]);
  }

  /* Primer tramo (horizontal): sale de «Sigue las huellas →», pasa por debajo del texto
     hasta dejar atrás el bloque del título y recién ahí sube hacia la primera foto. */
  function routeIntro(O, clearX, I) {
    var vx = Math.min(Math.max(clearX, O.x + 30), I.x - 50), G = I.x - vx;
    return [{ x: O.x, y: O.y }, { x: lerp(O.x, vx, 0.5), y: O.y + 4 }, { x: vx, y: O.y + 6 },
            { x: vx + G * 0.55, y: lerp(O.y, I.y, 0.62) }, { x: I.x - Math.min(60, G * 0.22), y: I.y }, { x: I.x, y: I.y }];
  }

  /* Curva suave por esos puntos (Catmull-Rom centrípeta) muestreada cada ~3 px */
  function spline(P) {
    var n = P.length, out = [];
    function at(i) {
      if (i < 0) return { x: 2 * P[0].x - P[1].x, y: 2 * P[0].y - P[1].y };
      if (i >= n) return { x: 2 * P[n - 1].x - P[n - 2].x, y: 2 * P[n - 1].y - P[n - 2].y };
      return P[i];
    }
    for (var i = 0; i < n - 1; i++) {
      var p0 = at(i - 1), p1 = P[i], p2 = P[i + 1], p3 = at(i + 2);
      var d1 = Math.sqrt(dist(p0, p1)) || 1e-3, d2 = Math.sqrt(dist(p1, p2)) || 1e-3, d3 = Math.sqrt(dist(p2, p3)) || 1e-3;
      var a1 = 2 * d1 * d1 + 3 * d1 * d2 + d2 * d2, a2 = 2 * d3 * d3 + 3 * d3 * d2 + d2 * d2;
      var c1 = { x: (d1 * d1 * p2.x - d2 * d2 * p0.x + a1 * p1.x) / (3 * d1 * (d1 + d2)),
                 y: (d1 * d1 * p2.y - d2 * d2 * p0.y + a1 * p1.y) / (3 * d1 * (d1 + d2)) };
      var c2 = { x: (d3 * d3 * p1.x - d2 * d2 * p3.x + a2 * p2.x) / (3 * d3 * (d3 + d2)),
                 y: (d3 * d3 * p1.y - d2 * d2 * p3.y + a2 * p2.y) / (3 * d3 * (d3 + d2)) };
      var steps = Math.max(8, Math.ceil(dist(p1, p2) / 3));
      for (var k = i ? 1 : 0; k <= steps; k++) {
        var t = k / steps, u = 1 - t;
        out.push({ x: u * u * u * p1.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p2.x,
                   y: u * u * u * p1.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p2.y });
      }
    }
    return out;
  }

  /* Huellas cada `step` px, alternando pie izquierdo y derecho a cada lado de la línea, con los dedos
     hacia donde camina (cada pie un poco abierto hacia afuera, como un perro de verdad).
     Sin `knot` se reparten de punta a punta; con `knot` (tramo con rizo) el paso es exacto y
     las huellas quedan a medio paso del cruce. */
  function pawsAlong(poly, step, side, base, list, idx, knot, mm) {
    var L = [0];
    for (var i = 1; i < poly.length; i++) L.push(L[i - 1] + dist(poly[i - 1], poly[i]));
    var total = L[L.length - 1], m0 = mm[0], m1 = mm[1], s0 = m0, st = step, n;
    if (knot == null) { n = Math.max(1, Math.round((total - m0 - m1) / step)); st = (total - m0 - m1) / n; }
    else { s0 = knot + step / 2; s0 -= Math.floor((s0 - m0) / step) * step; n = Math.floor((total - m1 - s0) / step); }
    for (var k = 0, j = 0; k <= n; k++) {
      var s = s0 + k * st;
      while (j < L.length - 2 && L[j + 1] < s) j++;
      var p = poly[j], q = poly[j + 1], f = (s - L[j]) / ((L[j + 1] - L[j]) || 1);
      var a = Math.atan2(q.y - p.y, q.x - p.x), sgn = (idx + k) % 2 ? 1 : -1;
      list.push({
        s: base + s,
        x: lerp(p.x, q.x, f) - Math.sin(a) * side * sgn,
        y: lerp(p.y, q.y, f) + Math.cos(a) * side * sgn,
        r: a * 180 / Math.PI + 90 + sgn * 5
      });
    }
    return total;
  }

  /* ---------- [ZOOM] La foto se acerca dentro de su marco según dónde esté en pantalla ----------
     Entra a ZMAX× y llega a 1× cuando el centro de su marco pasa por el centro de la pantalla (después
     se queda en 1×). El marco (.sv-fig) no cambia de tamaño ni de lugar: el rastro, que se ancla a los
     marcos, no se mueve. Solo transform (scale), nada de width/height.
     Nitidez: por foto, ancho mostrado × zoom × densidad de pantalla ≤ píxeles reales del archivo
     elegido; si no alcanza, esa foto hace menos zoom (nunca menos de 1×).
     Horizontal: se calcula con el avance real de la pista (ya suavizado por scrub) y, mientras la sección
     sube a la pantalla (antes de fijarse), también con ese acercamiento: así la 1.ª foto hace su zoom.
     Vertical: con el scroll, y un suavizado corto propio. «Reducir movimiento»: sin zoom. */
  var ZMAX = 1.15;                          /* = el 115 % de .sv--zoom .sv-fig img.sv-z en el css */
  var zImgs = items.map(function (it) { return it.querySelector(".sv-fig img"); });
  var zFig = [], zCap = [], zCur = [], zEnd = [], zSub = [], zBase = 0, zOn = false;

  /* ---------- [APARICIÓN] (2026-12-04) El marco entero (foto, fondo y sombra) aparece con el scroll ----------
     Con el mismo avance p del zoom: oculto mientras p ≥ 1 (el marco aún no entra a la pantalla), se descubre
     entre p = 1 y p = RV1 (bastante antes del centro; el zoom sigue hasta 1×) y al terminar no le queda estilo
     en línea. Reversible: si se vuelve atrás, se vuelve a ocultar.
     Cortina con clip-path (no opacidad ni un segundo scale: nítido y sin capas), perpendicular al movimiento
     (si no, su borde queda fuera de pantalla) y desde el lado que mira al rastro: en horizontal, las fotos de
     arriba se abren desde abajo y las de abajo desde arriba; en vertical, desde el lado de adentro. Una foto que
     ya está en pantalla con la pista en 0 (la 1.ª en PC) se descubre mientras la sección SUBE: movimiento vertical,
     así que su cortina va de lado, desde la izquierda (por ahí le llega el rastro).
     Medidas en % del marco (no se quedan viejas si cambia el tamaño). La sombra crece con la cortina (RM:
     márgenes que la contienen), así nunca se ve sombra sin foto. Sin JS o con «reducir movimiento»: sin recorte. */
  var RV1 = 0.5, ZSUB = 0.75;
  var RM = [18, 44, 72, 44];                /* arriba, derecha, abajo, izquierda (px): sombra 0 26px 60px -20px */
  var rFigs = items.map(function (it) { return it.querySelector(".sv-fig"); });
  var rCur = [];
  function rAt(p, end) {                    /* 0 = oculto (p ≥ 1) … 1 = completo (p ≤ end) */
    var t = clamp((1 - p) / (1 - end), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function rSet(i, r) {
    var el = rFigs[i];
    if (!el) return;
    r = r > 0.999 ? 1 : r < 0.001 ? 0 : r;
    if (rCur[i] !== undefined && (r === rCur[i] || (r > 0 && r < 1 && Math.abs(r - rCur[i]) < 0.002))) return;
    rCur[i] = r;
    if (r === 1) { el.style.clipPath = ""; return; }
    var left = isLeft(items[i]), side = mode === "h" ? (zSub[i] ? "l" : left ? "b" : "t") : (left ? "r" : "l");
    var k = (1 - r) * 100, ins = [-RM[0], -RM[1], -RM[2], -RM[3]].map(function (m) { return (m * r).toFixed(1) + "px"; });
    var fixed = [-RM[0] + "px", -RM[1] + "px", -RM[2] + "px", -RM[3] + "px"];
    /* lado cercano: la sombra crece con r; lado lejano: avanza de 100 % a -margen; lados de costado: margen completo */
    var near = { t: 0, r: 1, b: 2, l: 3 }[side], far = (near + 2) % 4, out = fixed.slice();
    out[near] = ins[near];
    out[far] = "calc(" + k.toFixed(2) + "% - " + (RM[far] * r).toFixed(1) + "px)";
    el.style.clipPath = "inset(" + out.join(" ") + ")";
  }
  function srcW(im) {                       /* ancho real (px) del archivo que usa la foto, según su srcset */
    var set = im.getAttribute("srcset");
    if (!set) return im.complete ? im.naturalWidth : 0;
    var cur = im.currentSrc, best = 0, hit = 0;
    set.split(",").forEach(function (c) {
      var p = c.trim().split(/\s+/), w = parseInt(p[1], 10) || 0;
      if (w > best) best = w;
      if (cur && new URL(p[0], document.baseURI).href === cur) hit = w;
    });
    return hit || best;                     /* todavía sin cargar: el más grande (se recalcula al cargar) */
  }
  function zCapFor(i) {
    // En táctiles la cortina se conserva, pero el zoom no cambia el encuadre durante el gesto.
    if (tactile.matches) return 1;
    var im = zImgs[i], f = zFig[i], rw = im ? srcW(im) : 0;
    if (!f || !rw || !f.w) return 1;
    var ar = (+im.getAttribute("height") || 1) / (+im.getAttribute("width") || 1);
    var need = Math.max(f.w / rw, f.h / (rw * ar)) * (window.devicePixelRatio || 1);
    return clamp(1 / need, 1, ZMAX);
  }
  function zBuild() {                       /* se llama desde build(): marcos en coordenadas de la pista */
    zFig = items.map(function (it) { var f = fig(it); return { cx: f.l + f.w / 2, cy: f.t + f.h / 2, w: f.w, h: f.h, t: f.t }; });
    zCap = zFig.map(function (f, i) { return zCapFor(i); });
    zBase = trackBox.left + trackX();       /* borde izquierdo de la pista sin el desplazamiento */
    /* [APARICIÓN] fin de la ventana de lado: una foto que ya está en pantalla con la pista en 0 (la 1.ª, junto al
       título) cuenta como entrada de lado y se descubre entera mientras la sección sube a la pantalla */
    /* bien adentro de la pantalla con la pista en 0 (p < ZSUB). Si apenas asoma (820×1180: p 0,87, 16 % a la vista),
       sigue el camino normal: así se descubre a la vista al avanzar de lado, no casi fuera de pantalla */
    zSub = zFig.map(function (f) { return mode === "h" && zP(zBase + f.cx, f.w, vw()) < ZSUB; });
    zEnd = zFig.map(function (f, i) {
      var p0 = zP(zBase + f.cx, f.w, vw());
      return zSub[i] ? Math.min(0.97, Math.max(RV1, p0 + 0.02)) : RV1;
    });
    rCur = [];                              /* volver a aplicar con el modo y las medidas nuevas */
  }
  function zP(pos, size, view) {           /* 1 = el marco recién entra; 0 = su centro llegó al centro. pos: centro en pantalla */
    return clamp((pos - view / 2) / (view / 2 + size / 2), 0, 1);
  }
  function zAt(i, p) {
    p = p * p * (3 - 2 * p);                 /* arranca y llega suave */
    return 1 + (zCap[i] - 1) * p;
  }
  function zSet(i, v) {
    if (zCur[i] !== undefined && Math.abs(v - zCur[i]) < 0.0004) return;
    zCur[i] = v;
    /* con zoom, la foto va maquetada ZMAX veces más grande (.sv-z en el css) y se achica a v/ZMAX: así Safari la pinta
       nítida (agrandarla con scale > 1 la ablanda). En reposo vuelve a su maqueta normal sin transform. */
    var im = zImgs[i];
    if (v <= 1.0004) { im.classList.remove("sv-z"); im.style.transform = ""; }
    else { im.classList.add("sv-z"); im.style.transform = "scale(" + (v / ZMAX).toFixed(5) + ")"; }
  }
  function zClear() {
    zOn = false; zCur = []; pT = []; pCur = []; rCur = [];
    sec.classList.remove("sv--zoom");
    zImgs.forEach(function (im) { if (im) { im.style.transform = ""; im.classList.remove("sv-z"); } });
    rFigs.forEach(function (el) { if (el) el.style.clipPath = ""; });   /* [APARICIÓN] */
  }
  function zStart() {
    zOn = !reduce.matches && zImgs.every(Boolean);
    sec.classList.toggle("sv--zoom", zOn);
  }
  function zoomH() {
    if (!zOn || !zFig.length) return;
    var x0 = zBase - trackX(), w = vw(), vh = viewHeight(), st = tween && tween.scrollTrigger;
    var D = st ? st.start - window.scrollY : 0;   /* px que le faltan a la sección para fijarse */
    for (var i = 0; i < zFig.length; i++) {
      /* acercamiento, por marco: 1 cuando su borde de arriba asoma por abajo de la pantalla, 0 al fijarse */
      var a = D > 0 ? clamp(D / Math.max(1, vh - zFig[i].t), 0, 1) : 0, px = zP(x0 + zFig[i].cx, zFig[i].w, w);
      zSet(i, zAt(i, Math.max(px, a)));
      rSet(i, Math.min(rAt(px, zEnd[i]), rAt(a, RV1)));               /* [APARICIÓN] */
    }
  }
  var zPendH = 0;
  function zScrollH() {                     /* antes de fijarse la pista no avanza: el zoom sigue al scroll */
    if (zPendH || mode !== "h") return;
    var st = tween && tween.scrollTrigger;
    if (!st || window.scrollY > st.start + 2) return;
    zPendH = requestAnimationFrame(function () { zPendH = 0; zoomH(); });
  }
  var zRaf = 0, zLast = 0, pT = [], pCur = [];
  function zTargetsV() {
    var top = track.getBoundingClientRect().top, vh = viewHeight();
    for (var i = 0; i < zFig.length; i++) pT[i] = zP(top + zFig[i].cy, zFig[i].h, vh);
  }
  function zApplyV(i, p) { zSet(i, zAt(i, p)); rSet(i, rAt(p, RV1)); }
  /* vertical: el avance p se acerca al del scroll con un suavizado corto (y de él salen zoom y aparición).
     Se suaviza p aparte del valor que se escribe: antes, con pasos menores que el umbral de zSet, el valor
     guardado no avanzaba y el bucle de requestAnimationFrame no terminaba nunca. */
  function zTickV(now) {
    zRaf = 0;
    if (!zOn || mode !== "v" || !zFig.length) return;
    var dt = zLast ? Math.min(0.05, (now - zLast) / 1000) : 1 / 60, k = 1 - Math.exp(-dt / 0.12), busy = false;
    zLast = now;
    zTargetsV();
    for (var i = 0; i < zFig.length; i++) {
      var c = pCur[i] === undefined ? pT[i] : pCur[i], d = pT[i] - c;
      if (Math.abs(d) < 0.001) c = pT[i]; else { c += d * k; busy = true; }
      pCur[i] = c;
      zApplyV(i, c);
    }
    if (busy) zRaf = requestAnimationFrame(zTickV); else zLast = 0;
  }
  function zKickV() { if (zOn && mode === "v" && !zRaf) zRaf = requestAnimationFrame(zTickV); }
  function zSnapV() { if (!zOn || !zFig.length) return; zTargetsV(); for (var i = 0; i < zFig.length; i++) { pCur[i] = pT[i]; zApplyV(i, pT[i]); } }
  /* al cargar (o cambiar) el archivo de una foto, recalcular su tope de nitidez */
  zImgs.forEach(function (im, i) {
    if (!im) return;
    im.addEventListener("load", function () {
      if (!zFig[i]) return;
      zCap[i] = zCapFor(i);
      zCur[i] = undefined;
      if (mode === "h") zoomH(); else zSnapV();
    });
  });

  /* ---------- Construcción del rastro ---------- */
  var mode = "v";
  var paws = [], pawS = [], conns = [], itemL = [], shown = 0, D = 0, total = 0;

  function build() {
    trackBox = track.getBoundingClientRect();
    var horiz = mode === "h", small = !wide.matches;
    var size = small ? 21 : 27, step = small ? 34 : 44, side = small ? 7 : 10;
    var pawR = size * 0.71 + side;                    /* media caja de una huella girada, con su desvío */
    var rMin = small ? 38 : 56, rMax = small ? 52 : 84;
    svg.setAttribute("viewBox", "0 0 " + trackBox.width.toFixed(1) + " " + trackBox.height.toFixed(1));

    var legs = [], last = items.length - 1, i;
    if (horiz) {
      var hb = box(hint && hint.offsetWidth ? hint : head), hd = box(head), eb = box(endTitle), i0 = inH(items[0]);
      /* [TÍTULO] tramo título → primera foto solo si hay sitio (≥ 80 px). En el teléfono el título va pegado
         a la foto y las huellas caían sobre las letras: ahí el rastro empieza en la primera foto. */
      if (i0.x - (hb.r + 16) >= 80) legs.push({ O: { x: hb.r + 16, y: hb.t + hb.h / 2 }, I: i0, intro: hd.r + 24 });
      for (i = 0; i < last; i++) legs.push({ O: outH(items[i]), I: inH(items[i + 1]), loop: items[i].hasAttribute("data-loop"), i: i });
      legs.push({ O: outH(items[last]), I: { x: eb.l - 20, y: eb.t + eb.h / 2 }, loop: false });
    } else {
      var hv = box(head), ev = box(endTitle);
      legs.push({ O: { x: hv.l + hv.w / 2, y: hv.b + 16, gap: hv.b + 16 }, I: inV(items[0]), loop: false });
      for (i = 0; i < last; i++) legs.push({ O: outV(items[i]), I: inV(items[i + 1]), loop: items[i].hasAttribute("data-loop"), i: i });
      legs.push({ O: outV(items[last]), I: { x: ev.l + ev.w / 2, y: ev.t - 18, gap: ev.t - 18 }, loop: false });
    }

    var list = [], base = 0;
    conns = [];
    legs.forEach(function (leg) {
      var poly, knot = null, mm;
      if (leg.loop) { var L = loopLeg(leg, horiz, step, side, size, pawR, rMin, rMax); poly = L.pts; knot = L.knot; mm = L.mm; }
      else {
        poly = leg.intro ? spline(routeIntro(leg.O, leg.intro, leg.I)) : horiz ? legH(leg.O, leg.I, step) : legV(leg.O, leg.I);
        mm = ends(poly, step, side, size, horiz);
        /* [TÍTULO] el tramo título → foto ahora es corto y llega a la foto todavía curvo: ends() mide la dirección
           en los últimos px (recta) y la última huella rozaba la foto 0–3 px. Se aparta un poco más. */
        if (leg.intro) mm[1] += 10;
      }
      var len = pawsAlong(poly, step, side, base, list, list.length, knot, mm);
      conns.push({ s0: base, s1: base + len, a0: horiz ? leg.O.x : leg.O.y, a1: horiz ? leg.I.x : leg.I.y });
      base += len;
    });
    total = base;

    /* Red de seguridad: si alguna huella cayera encima de otra ya puesta (centros a menos de una huella),
       se omite, como si el perro pisara sobre su propio rastro. Con los rizos bien armados no pasa. */
    var kept = [], min2 = size * size;
    for (var a = 0; a < list.length; a++) {
      var pa = list[a], free = true;
      for (var b = kept.length - 1; b >= 0; b--) {
        var dx = pa.x - kept[b].x, dy = pa.y - kept[b].y;
        if (dx * dx + dy * dy < min2) { free = false; break; }
      }
      if (free) kept.push(pa);
    }
    list = kept;
    itemL = items.map(function (it) { return box(it).l; });
    zBuild();                                                        /* [ZOOM] */

    var h = size / 2, html = "";
    for (var k = 0; k < list.length; k++) {
      var p = list[k];
      html += '<g transform="translate(' + p.x.toFixed(1) + " " + p.y.toFixed(1) + ") rotate(" + p.r.toFixed(1) + ')">' +
              '<use class="sv-paw" href="#svPaw" x="' + -h + '" y="' + -h + '" width="' + size + '" height="' + size + '"/></g>';
    }
    layer.innerHTML = html;
    paws = Array.prototype.slice.call(layer.querySelectorAll(".sv-paw"));
    pawS = list.map(function (p) { return p.s; });
    shown = 0;

    /* Al rehacer, mostrar sin animación lo que ya se había recorrido */
    sec.classList.add("sv--instant");
    D = target();
    apply(D);
    requestAnimationFrame(function () { requestAnimationFrame(function () { sec.classList.remove("sv--instant"); }); });
  }

  /* ---------- Cuánto rastro mostrar ---------- */
  var tween = null;
  function trackX() { return gsap ? -(+gsap.getProperty(track, "x") || 0) : 0; }
  function maxX() { return Math.max(0, track.scrollWidth - vw()); }

  function target() {
    if (reduce.matches) return total;
    var pen;
    if (mode === "h") {
      /* El «lápiz» va al 62 % del ancho; al acercarse al final baja hasta el borde derecho,
         para que el rastro siempre termine. */
      var cur = trackX(), w = vw(), left = maxX() - cur;
      pen = cur + w * (0.62 + 0.38 * clamp(1 - left / (w * 0.6), 0, 1));
    } else {
      var vh = viewHeight(), se = document.scrollingElement || docEl;
      var rest = se.scrollHeight - vh - window.scrollY;
      pen = vh * ((wide.matches ? 0.7 : 0.74) + 0.3 * clamp(1 - rest / (vh * 0.6), 0, 1)) - track.getBoundingClientRect().top;
    }
    var t = 0;
    for (var i = 0; i < conns.length; i++) {
      var c = conns[i];
      if (pen >= c.a1) { t = c.s1; continue; }
      t = pen > c.a0 ? c.s0 + (pen - c.a0) / (c.a1 - c.a0) * (c.s1 - c.s0) : c.s0;
      break;
    }
    return t;
  }
  function apply(d) {
    while (shown < paws.length && pawS[shown] <= d) paws[shown++].classList.add("is-on");
    while (shown > 0 && pawS[shown - 1] > d) paws[--shown].classList.remove("is-on");
  }

  /* ---------- Modo horizontal ---------- */
  function setHdr() {
    /* borde de abajo real de la cabecera (fija). Antes se restaban 16 px sin «scrolled» porque al bajar se
       achicaba; la cabecera de vidrio (2026-12-04) mide lo mismo arriba y abajo (68 px) y restar metía las fotos
       4 px bajo ella. Medir el borde sirve para cualquier cabecera: si se achica al bajar, solo deja más aire. */
    var h = header ? Math.ceil(header.getBoundingClientRect().bottom) : 72;
    sec.style.setProperty("--hdr", Math.max(48, h) + "px");
  }
  function moveH() {
    if (mode !== "h") return;
    zoomH();                                                         /* [ZOOM] */
    if (!paws.length) return;
    D = target();
    apply(D);
    var cur = trackX(), w = vw();
    for (var i = 0; i < items.length; i++) {
      if (itemL[i] < cur + w * 0.9) items[i].classList.add("is-in");
    }
  }
  /* Con teclado: al enfocar un enlace de un servicio que está fuera de pantalla, llevar el scroll hasta él */
  function onFocusH(e) {
    if (!tween || !tween.scrollTrigger) return;
    var el = e.target.closest(".sv-item, .sv-head, .sv-end");
    if (!el) return;
    function go(tarde) {
      if (!tween || !tween.scrollTrigger) return;
      if (tarde && !el.contains(document.activeElement)) return;   /* el foco ya pasó a otro servicio (Tab sostenido) */
      sec.scrollLeft = 0;
      var st = tween.scrollTrigger, mx = maxX(), b = el.getBoundingClientRect(), t = track.getBoundingClientRect();
      var want = clamp(b.left - t.left + b.width / 2 - vw() / 2, 0, mx);
      /* salto instantáneo: es una acción de teclado (no se anima) y la pista igual se desliza suave por su scrub */
      window.scrollTo({ top: st.start + (mx ? want / mx : 0) * (st.end - st.start), behavior: "instant" });
    }
    go();
    /* Safari/WebKit cortaba el viaje (con scroll-behavior: smooth) y además mueve la vista hacia el elemento
       enfocado DESPUÉS de focusin (medido: los enlaces quedaban fuera de pantalla, también antes del zoom).
       Repetirlo dos cuadros después lo deja en su sitio; en Chrome y Firefox apunta al mismo lugar. */
    requestAnimationFrame(function () { requestAnimationFrame(function () { go(true); }); });
  }

  function setupH() {
    mode = "h";
    zStart();                                                        /* [ZOOM] */
    sec.classList.add("sv--h");
    setHdr();
    ST.addEventListener("refreshInit", setHdr);
    /* La sección queda fija con position: sticky dentro de una pista tan alta como el recorrido
       (antes: pin de GSAP con position: fixed). El navegador la mantiene en su sitio sin depender
       del hilo principal: sin el salto de un cuadro al fijarse/soltarse (anticipatePin) y sin
       los «layout shifts» que Chrome contaba en ese cambio (CLS ≈ 1,6 en PC y 2,0 en móvil). */
    var pista = document.createElement("div");
    pista.className = "sv-pista";
    sec.parentNode.insertBefore(pista, sec);
    pista.appendChild(sec);
    var anchoPista;
    function medirPista() {
      if (tactile.matches && anchoPista === vw()) return;
      anchoPista = vw();
      pista.style.height = (sec.offsetHeight + maxX()) + "px";
    }
    function fuentesListas() { anchoPista = null; }
    if (document.fonts) document.fonts.ready.then(fuentesListas);
    medirPista();
    ST.addEventListener("refreshInit", medirPista);
    tween = gsap.to(track, {
      x: function () { return -maxX(); },
      ease: "none",
      onUpdate: moveH,
      scrollTrigger: {
        id: "servicios",
        trigger: pista, start: "top top", end: function () { return "+=" + maxX(); },
        scrub: 0.7, invalidateOnRefresh: true,
        onRefresh: function () { build(); moveH(); }
      }
    });
    sec.addEventListener("focusin", onFocusH);
    window.addEventListener("scroll", zScrollH, { passive: true });  /* [ZOOM] */
    return function () {
      sec.removeEventListener("focusin", onFocusH);
      window.removeEventListener("scroll", zScrollH);                /* [ZOOM] */
      ST.removeEventListener("refreshInit", setHdr);
      ST.removeEventListener("refreshInit", medirPista);
      if (pista.parentNode) { pista.parentNode.insertBefore(sec, pista); pista.remove(); }
      zClear();                                                      /* [ZOOM] */
      sec.classList.remove("sv--h");
      sec.style.removeProperty("--hdr");
      tween = null;
      layer.innerHTML = ""; paws = []; pawS = []; conns = []; shown = 0;
    };
  }

  /* ---------- Modo vertical (respaldo) ---------- */
  var raf = 0, lastT = 0, io = null, ro = null;
  function tickV(now) {
    raf = 0;
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 1 / 60;
    lastT = now;
    var T = target(), diff = T - D, ad = Math.abs(diff);
    if (ad < 0.5) D = T;
    else D += (diff > 0 ? 1 : -1) * Math.min(ad, Math.max(520 * dt, ad * Math.min(1, 5 * dt)));  /* camina a ≥520 px/s */
    apply(D);
    if (D !== T) raf = requestAnimationFrame(tickV);
    else lastT = 0;
  }
  function kickV() { if (mode === "v" && !raf) raf = requestAnimationFrame(tickV); }
  var pend = 0;
  function rebuildV() {
    if (mode !== "v" || pend) return;
    pend = requestAnimationFrame(function () { pend = 0; if (mode === "v") { build(); kickV(); zSnapV(); } });
  }
  function setupV() {
    mode = "v";
    zStart();                                                        /* [ZOOM] */
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
      }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });
      items.forEach(function (it) { io.observe(it); });
    } else items.forEach(function (it) { it.classList.add("is-in"); });
    window.addEventListener("scroll", kickV, { passive: true });
    window.addEventListener("scroll", zKickV, { passive: true });    /* [ZOOM] */
    if ("ResizeObserver" in window) { ro = new ResizeObserver(rebuildV); ro.observe(sec); }
    else window.addEventListener("resize", rebuildV);
    build();
    kickV();
    zSnapV();                                                        /* [ZOOM] */
    return function () {
      window.removeEventListener("scroll", kickV);
      window.removeEventListener("scroll", zKickV);                  /* [ZOOM] */
      if (zRaf) cancelAnimationFrame(zRaf);
      zRaf = 0; zClear();
      window.removeEventListener("resize", rebuildV);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      raf = 0; layer.innerHTML = ""; paws = []; pawS = []; conns = []; shown = 0;
    };
  }

  /* ---------- Arranque ---------- */
  if (gsap && ST) {
    gsap.registerPlugin(ST);
    ST.config({ ignoreMobileResize: true });
    /* Alto visible real (100svh: con las barras del navegador del teléfono a la vista).
       Si es muy bajo, la foto y su texto apilados no caben: se usa el respaldo vertical. */
    var probe = document.createElement("div");
    probe.style.cssText = "position:absolute;left:-9999px;top:0;width:1px;height:100vh;height:100svh;visibility:hidden;pointer-events:none";
    // El cambio de alto de la barra móvil no debe desmontar el sticky ni su ScrollTrigger.
    var lastWidth, lastHeight, context;
    function configure(force) {
      var width = vw();
      if (!force && width === lastWidth && (tactile.matches || lastHeight === window.innerHeight)) return;
      lastWidth = width;
      lastHeight = window.innerHeight;
      document.body.appendChild(probe);
      stableHeight = probe.offsetHeight;
      probe.remove();
      var horizontal = !reduce.matches && stableHeight >= MIN_H;
      if (context && !force && horizontal === (mode === "h")) {
        sec.classList.toggle("sv-bajo", tactile.matches && stableHeight < 760);
        ST.refresh();
        return;
      }
      if (context) context.revert();
      sec.classList.toggle("sv-bajo", tactile.matches && stableHeight < 760);
      context = gsap.context(function () { return horizontal ? setupH() : setupV(); });
    }
    configure(true);
    window.addEventListener("resize", function () { configure(false); }, { passive: true });
    [reduce, tactile].forEach(function (mq) {
      mq.addEventListener("change", function () { configure(true); });
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ST.refresh(); });
    window.addEventListener("load", function () { ST.refresh(); });
  } else {
    setupV();
    window.addEventListener("load", rebuildV);
  }
})();
