/* ============================================================
   Cabecera de vidrio líquido — Animal Medical Center (assets/js/componentes/cabecera-vidrio.js)
   Va con assets/css/componentes/cabecera-vidrio.css y con el <svg> #cvRefraccion del <header>.
   Sin dependencias, sin scripts en línea (CSP del sitio).

   1) Modo: sobre el cielo del hero → vidrio azul y texto blanco;
      en el resto de la página → .cv-claro (vidrio claro, texto azul marino).
   2) Refracción (solo Chrome/Edge de escritorio, con mouse): arma el mapa de
      desplazamiento de la píldora a su medida exacta (cápsula, lente convexa:
      el canto muestra lo de adentro aumentado; nunca lee fuera de la píldora,
      así no hay imagen doble). Safari, Firefox y teléfonos usan desenfoque.
   3) Destello dorado: una luz que solo se ve en el canto. En reposo queda
      quieta arriba a la izquierda; con mouse sigue al cursor cuando se acerca;
      pasa una sola vez al cargar. Con «reducir movimiento» queda quieta.
   4) Nombre: mientras el hero está bajo la píldora, solo se ve el logo (el hero ya
      dice «Animal Medical Center» en grande). Al llegar la segunda sección aparece
      «Animal Medical Center» junto al logo (.cv-sin-nombre se quita).
   ============================================================ */
(function () {
  "use strict";

  var doc = document, win = window;
  var hdr = doc.getElementById("header");
  if (!hdr || !hdr.classList.contains("cv")) return;
  var nav = hdr.querySelector(".nav");
  var vidrio = hdr.querySelector(".cv-vidrio");
  if (!nav || !vidrio) return;
  var luz = hdr.querySelector(".cv-luz");
  var halo = hdr.querySelector(".cv-halo");
  var hero = doc.querySelector(".hx");
  var mm = win.matchMedia ? function (q) { return win.matchMedia(q); } : function () { return { matches: false }; };
  var qQuieto = mm("(prefers-reduced-motion: reduce)");
  var qOpaco = mm("(prefers-reduced-transparency: reduce)");
  var qMouse = mm("(hover: hover) and (pointer: fine)");

  hdr.classList.add("cv-listo");

  /* ---------- Medidas de la píldora (cambian solo al redimensionar) ---------- */
  var W = 0, H = 0, izq = 0, arriba = 0;
  function medir() {
    var r = nav.getBoundingClientRect();
    W = r.width; H = r.height; izq = r.left; arriba = r.top;
  }
  medir();

  /* ---------- 1) Modo claro / cielo ---------- */
  // Vidrio azul solo mientras debajo hay cielo limpio: en cuanto llegan las letras blancas
  // «Animal Medical Center» (o se acaba el hero), pasa al vidrio claro con texto azul marino.
  var titulo = hero && hero.querySelector(".hx-title");
  var tamTitulo = titulo ? parseFloat(getComputedStyle(titulo).fontSize) || 0 : 0;
  var claro = null;
  // 4) Nombre junto al logo: oculto en la portada. La primera vez se pone sin transición
  // (al cargar no se ve desvanecerse); desde ahí, .cv-nombre-listo activa la transición del CSS.
  var conNombre = null;
  function revisarNombre(enPortada) {
    var n = !enPortada;
    if (n === conNombre) return;
    var primera = conNombre === null;
    conNombre = n;
    hdr.classList.toggle("cv-sin-nombre", !n);
    if (primera) { void hdr.offsetWidth; hdr.classList.add("cv-nombre-listo"); }
  }

  function revisarModo() {
    var c = true, abajo = arriba + H, enPortada = false;
    if (hero) {
      var cielo = hero.getBoundingClientRect().bottom > abajo + 6;
      enPortada = cielo;                          // el hero sigue bajo la píldora: solo el logo
      if (cielo && titulo) {
        // arriba de las letras: la caja del título empieza ~0,03 em sobre el trazo más alto (la «d», el punto de la «i»).
        // Pueden asomar en el canto de abajo (ahí no hay texto), pero no subir a la franja del texto.
        // Se usa la posición sin el desplazamiento del mouse (hero-nuevo.js mueve el título ±10 px):
        // así el modo no depende de dónde estaba el cursor al bajar.
        var t = titulo.getBoundingClientRect(), ty = 0;
        var m = /matrix(3d)?\(([^)]+)\)/.exec(getComputedStyle(titulo).transform || "");
        if (m) { var v = m[2].split(","); ty = parseFloat(m[1] ? v[13] : v[5]) || 0; }
        if (t.height && t.top - ty + tamTitulo * 0.03 < abajo - 8) cielo = false;
      }
      c = !cielo;
    }
    revisarNombre(enPortada);
    if (c === claro) return;
    claro = c;
    hdr.classList.toggle("cv-claro", c);          // los dos tintes se cruzan en 0,3 s (CSS)
  }
  var pedidoScroll = 0;
  win.addEventListener("scroll", function () {
    if (pedidoScroll) return;
    pedidoScroll = requestAnimationFrame(function () { pedidoScroll = 0; revisarModo(); });
  }, { passive: true });
  revisarModo();

  /* ---------- 2) Refracción ---------- */
  var filtro = doc.getElementById("cvRefraccion");
  var feImg = filtro && filtro.querySelector("feImage");
  var feDesp = filtro && filtro.querySelector("feDisplacementMap");

  // @supports no sirve (Safari y Firefox aceptan url() aunque no lo pinten): se mira el motor.
  function esChromium() {
    var d = navigator.userAgentData;
    return !!(d && d.brands && d.brands.some(function (b) { return /Chromium|Google Chrome|Microsoft Edge/.test(b.brand); }));
  }
  function puedeRefractar() {
    return !!(feImg && feDesp) && esChromium() && qMouse.matches && !qOpaco.matches &&
      !!(win.CSS && CSS.supports && CSS.supports("backdrop-filter", "blur(1px)"));
  }

  /* Mapa de desplazamiento de una cápsula W×H (radio H/2).
     R y G = 0,5 ± desplazamiento / escala. En el bisel (ancho B) el fondo se toma
     de más adentro, con curva suave (smoothstep): pendiente máxima 1,5·D/B = 0,75,
     menor que 1, así el fondo nunca se pliega ni se ve dos veces. */
  var lienzo = null, ultimaMedida = "";
  function armarMapa() {
    if (!puedeRefractar()) { hdr.classList.remove("cv-refracta"); ultimaMedida = ""; return; }
    var w = Math.round(W), h = Math.round(H);
    if (w < 60 || h < 30) return;
    var clave = w + "x" + h;
    if (clave === ultimaMedida) return;
    ultimaMedida = clave;
    var B = Math.max(10, Math.min(18, Math.round(h * 0.28)));   // ancho del bisel
    var D = Math.round(B * 0.5);                                  // desplazamiento máximo (px)
    var S = 2 * D;                                                // escala del filtro
    lienzo = lienzo || doc.createElement("canvas");
    lienzo.width = w; lienzo.height = h;
    var cx = lienzo.getContext("2d");
    if (!cx) return;
    var img = cx.createImageData(w, h), px = img.data, R = h / 2;
    for (var j = 0; j < h; j++) {
      var py = j + 0.5, vy = py - R;
      for (var i = 0; i < w; i++) {
        var pxx = i + 0.5;
        var ex = pxx < R ? R : (pxx > w - R ? w - R : pxx);     // punto más cercano del eje de la cápsula
        var vx = pxx - ex, dist = Math.sqrt(vx * vx + vy * vy);
        var t = 1 - (R - dist) / B, m = 0, nx = 0, ny = 0;
        if (t > 0 && dist > 0.0001) {
          if (t > 1) t = 1;                                       // fuera de la cápsula: igual que el filo (al recortar no hay salto)
          m = D * t * t * (3 - 2 * t);
          nx = vx / dist; ny = vy / dist;
        }
        var k = (j * w + i) * 4;
        px[k] = Math.round((0.5 - nx * m / S) * 255);           // hacia adentro: en el canto izquierdo R > 0,5
        px[k + 1] = Math.round((0.5 - ny * m / S) * 255);
        px[k + 2] = 128;
        px[k + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);
    filtro.setAttribute("x", "0"); filtro.setAttribute("y", "0");
    filtro.setAttribute("width", String(w)); filtro.setAttribute("height", String(h));
    feImg.setAttribute("width", String(w)); feImg.setAttribute("height", String(h));
    feDesp.setAttribute("scale", String(S));
    feImg.setAttribute("href", lienzo.toDataURL("image/png"));
    hdr.classList.add("cv-refracta");               // recién ahora: con el mapa listo
  }

  var pedidoMedida = 0;
  function alCambiarTamano() {
    if (pedidoMedida) return;
    pedidoMedida = requestAnimationFrame(function () {
      pedidoMedida = 0;
      medir();
      if (titulo) tamTitulo = parseFloat(getComputedStyle(titulo).fontSize) || 0;
      armarMapa();
      revisarModo();
      if (!animando && luz && halo) reposo(true);
    });
  }
  if ("ResizeObserver" in win) new ResizeObserver(alCambiarTamano).observe(nav);
  win.addEventListener("resize", alCambiarTamano);   // la píldora puede moverse sin cambiar de tamaño (ventanas anchas)
  [qOpaco, qMouse].forEach(function (q) {
    if (q.addEventListener) q.addEventListener("change", function () { ultimaMedida = ""; armarMapa(); });
  });
  armarMapa();

  /* ---------- 3) Destello dorado ---------- */
  if (!luz || !halo) return;

  // posición actual (x, y relativos a la píldora; y = 0 es el centro) y opacidad
  var x = 0, y = 0, o = 0, ax = 0, ay = 0, ao = 0;     // actual
  var animando = false, bucle = 0, tPrev = 0;
  var cerca = false;

  function puntoReposo() {                             // arriba a la izquierda, como una luz de ventana
    return { x: Math.min(W * 0.18, 210), y: -H * 0.42, o: 0.6 };
  }
  function pintar(px, py, po) {
    var t = "translate3d(" + px.toFixed(1) + "px," + py.toFixed(1) + "px,0)";
    luz.style.transform = t;
    luz.style.opacity = po.toFixed(3);
    halo.style.transform = t;
    halo.style.opacity = Math.max(0, (po - 0.6) / 0.4 * 0.9).toFixed(3);   // en reposo (0,6) el brillo de adentro se apaga: no aclara detrás del texto
  }
  function reposo(inmediato) {
    var p = puntoReposo();
    x = p.x; y = p.y; o = p.o;
    if (inmediato || qQuieto.matches) { ax = x; ay = y; ao = o; pintar(ax, ay, ao); return; }
    mover();
  }

  // Seguimiento suave: cada eje se acerca con un resorte críticamente amortiguado (sin rebote)
  function paso(ahora) {
    var dt = Math.min(48, ahora - (tPrev || ahora));
    tPrev = ahora;
    var k = 1 - Math.exp(-dt / 90);                    // ~90 ms de respuesta
    ax += (x - ax) * k; ay += (y - ay) * k; ao += (o - ao) * k;
    pintar(ax, ay, ao);
    if (Math.abs(x - ax) < 0.3 && Math.abs(y - ay) < 0.3 && Math.abs(o - ao) < 0.005) { bucle = 0; tPrev = 0; return; }
    bucle = requestAnimationFrame(paso);
  }
  function mover() { if (!bucle && !animando) bucle = requestAnimationFrame(paso); }

  // La luz recorre el canto de izquierda a derecha una vez
  // (.cv-barriendo marca el barrido pendiente o en curso: las pruebas esperan a que se quite)
  var barrido = null, barridoHalo = null, pendienteBarrido = 0;
  function barrer(espera) {
    if (!luz || !halo || qQuieto.matches || !luz.animate) return;
    clearTimeout(pendienteBarrido);
    hdr.classList.add("cv-barriendo");
    pendienteBarrido = setTimeout(function () {
      if (doc.hidden || cerca) { if (!barrido) hdr.classList.remove("cv-barriendo"); return; }   // si el cursor está encima, manda el cursor
      if (barrido) { barrido.onfinish = barrido.oncancel = null; barrido.cancel(); barridoHalo.cancel(); }
      if (bucle) { cancelAnimationFrame(bucle); bucle = 0; tPrev = 0; }
      animando = true;
      var p = puntoReposo(), yy = -H * 0.3;
      var desde = "translate3d(-150px," + yy + "px,0)", hasta = "translate3d(" + (W + 150) + "px," + yy + "px,0)";
      var opc = { duration: Math.max(1300, Math.min(2100, W * 1.6)), easing: "cubic-bezier(.45,.05,.25,1)" };
      barrido = luz.animate([{ transform: desde, opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 1, offset: 0.8 }, { transform: hasta, opacity: 0 }], opc);
      barridoHalo = halo.animate([{ transform: desde, opacity: 0 }, { opacity: 0.85, offset: 0.18 }, { opacity: 0.85, offset: 0.8 }, { transform: hasta, opacity: 0 }], opc);
      barrido.onfinish = barrido.oncancel = function () {
        if (barridoHalo) barridoHalo.cancel();
        animando = false; barrido = barridoHalo = null;
        hdr.classList.remove("cv-barriendo");
        // la luz vuelve a su sitio encendiéndose despacio
        ax = p.x; ay = p.y; ao = 0; x = p.x; y = p.y; o = p.o;
        pintar(ax, ay, ao); mover();
      };
    }, espera || 0);
  }

  // Cursor: cuando se acerca a la píldora, la luz va hacia él (solo mouse y sin «reducir movimiento»)
  var ALCANCE = 150;                                   // px por debajo de la píldora en que ya responde
  doc.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse" || qQuieto.matches || animando) return;
    var lx = e.clientX - izq, ly = e.clientY - arriba;
    var dy = ly < 0 ? -ly : (ly > H ? ly - H : 0);
    var dx = lx < 0 ? -lx : (lx > W ? lx - W : 0);
    var d = Math.max(dx, dy);
    if (d > ALCANCE) {
      if (cerca) { cerca = false; reposo(false); }
      return;
    }
    cerca = true;
    var f = 1 - d / ALCANCE;                           // 1 encima, 0 al borde del alcance
    x = Math.max(-40, Math.min(W + 40, lx));
    y = Math.max(-H * 0.75, Math.min(H * 0.75, ly - H / 2));
    o = 0.45 + 0.55 * f;
    mover();
  }, { passive: true });
  doc.addEventListener("mouseout", function (e) { if (!e.relatedTarget && cerca) { cerca = false; reposo(false); } });   // el mouse salió de la ventana
  win.addEventListener("blur", function () { if (cerca) { cerca = false; reposo(false); } });

  // «Reducir movimiento» cambiado en vivo: todo quieto en su sitio
  if (qQuieto.addEventListener) qQuieto.addEventListener("change", function () {
    if (!qQuieto.matches) return;
    if (barrido) barrido.cancel();
    clearTimeout(pendienteBarrido);
    hdr.classList.remove("cv-barriendo");
    if (bucle) { cancelAnimationFrame(bucle); bucle = 0; tPrev = 0; }
    cerca = false; reposo(true);
  });

  // Estado inicial: luz quieta; el primer barrido espera a que termine la entrada de la portada
  reposo(true);
  var html = doc.documentElement;
  if (html.classList.contains("intro-huella")) doc.addEventListener("introhuella:fin", function () { barrer(2600); }, { once: true });
  else barrer(1200);
})();
