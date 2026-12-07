/* «Por qué elegirnos» v3: al tocar un arco, su foto crece hasta llenar el marco y aparece el detalle
   (recreación de «mellow.», Ramin Nasibov, Collect UI). Sin dependencias.
   - El panel y la foto se recortan con clip-path, del arco al marco, con UN solo avance: la foto
     cambia de tamaño sin deformarse (los dos rectángulos son 2:3) y sin desenfoque.
   - La copia blanca del encabezado vive dentro del panel, así que el mismo recorte la revela:
     el titular se vuelve blanco justo donde pasa la foto, como en la referencia.
   - Al terminar, se quitan los estilos en línea y manda el CSS (cambia bien de tamaño con el panel abierto).
   - Abrir no cambia el alto de la página (el panel es una capa absoluta dentro del marco). */
(function () {
  "use strict";
  var doc = document, win = window;
  var sec = doc.getElementById("por-que-elegirnos");
  if (!sec || !sec.querySelector(".pq-marco") || !doc.getElementById("pqPanel")) return;

  var marco = sec.querySelector(".pq-marco"),
      fila = sec.querySelector(".pq-fila"),
      ctaCab = sec.querySelector(".pq-cab:not(.pq-panel__cab) .pq-cta"),
      cols = [].slice.call(sec.querySelectorAll(".pq-col")),
      cards = cols.map(function (c) { return c.querySelector(".pq-card"); }),
      panel = doc.getElementById("pqPanel"),
      foto = panel.querySelector(".pq-panel__foto"),
      img = panel.querySelector(".pq-panel__img"),
      titulo = panel.querySelector(".pq-panel__titulo"),
      num = panel.querySelector(".pq-panel__num"),
      kick = panel.querySelector(".pq-panel__k"),
      desc = panel.querySelector(".pq-panel__desc"),
      sig = panel.querySelector(".pq-sig"),
      sigImg = panel.querySelector(".pq-sig__img"),
      sigNombre = panel.querySelector(".pq-sig__nombre"),
      contadores = [].slice.call(panel.querySelectorAll(".pq-contador__n")),
      vivo = panel.querySelector(".pq-sr"),
      cambiables = [panel.querySelector(".pq-panel__kicker"), titulo, panel.querySelector(".pq-panel__pie")];

  var N = cols.length, estado = "cerrado", actual = -1;
  var mmReduce = win.matchMedia("(prefers-reduced-motion: reduce)");
  var mmFine = win.matchMedia("(hover: hover) and (pointer: fine)");
  function reducido() { return mmReduce.matches; }

  var datos = cols.map(function (c) {
    var a = c.querySelector(".pq-foto");
    return {
      grande: c.getAttribute("data-grande"),
      chica: a.getAttribute("src"),
      alt: a.getAttribute("alt") || "",
      titulo: c.querySelector(".pq-nombre").textContent.trim(),
      kicker: c.getAttribute("data-kicker") || "",
      desc: c.querySelector(".pq-desc").textContent.trim(),
      fx: c.getAttribute("data-fx") || "50%",
      foco: c.getAttribute("data-foco") || "50% 20%"
    };
  });

  sec.classList.add("pq--js");

  /* ---------- Entrada y precarga de las fotos grandes ---------- */
  var cargadas = {};
  function precargar() {
    datos.forEach(function (d) {
      if (cargadas[d.grande]) return;
      var im = new Image();
      im.decoding = "async";
      im.src = d.grande;
      cargadas[d.grande] = im;
    });
  }
  if ("IntersectionObserver" in win) {
    var ioCerca = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { precargar(); ioCerca.disconnect(); }
    }, { rootMargin: "700px 0px" });
    ioCerca.observe(sec);
    var ioVisto = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { sec.classList.add("pq--visto"); ioVisto.disconnect(); }
    }, { threshold: 0.18 });
    ioVisto.observe(fila);
  } else {
    sec.classList.add("pq--visto");
    precargar();
  }

  /* ---------- La foto del arco sigue un poco al cursor (solo con mouse) ---------- */
  cards.forEach(function (card) {
    var f = card.querySelector(".pq-foto"), raf = 0, mx = 0, my = 0;
    card.addEventListener("pointermove", function (e) {
      if (!mmFine.matches || reducido() || e.pointerType !== "mouse") return;
      var r = card.querySelector(".pq-arco").getBoundingClientRect();
      mx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      my = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(function () {
        raf = 0;
        f.style.setProperty("--pq-mx", (-mx * 5).toFixed(2) + "px");
        f.style.setProperty("--pq-my", (-my * 4).toFixed(2) + "px");
      });
    });
    card.addEventListener("pointerleave", function () {
      f.style.removeProperty("--pq-mx");
      f.style.removeProperty("--pq-my");
    });
  });

  /* ---------- Geometría ---------- */
  function rel(el, m) {
    var r = el.getBoundingClientRect();
    return { x: r.left - m.left, y: r.top - m.top, w: r.width, h: r.height };
  }
  function posObj(el) {
    var p = getComputedStyle(el).objectPosition.split(" ");
    var x = parseFloat(p[0]), y = parseFloat(p[1]);
    return [isNaN(x) ? 0.5 : x / 100, isNaN(y) ? 0.5 : y / 100];
  }
  /* rectángulo donde se dibuja la imagen 1024×1536 con object-fit: cover dentro de la caja */
  function dibujada(caja, el) {
    var o = posObj(el), s = Math.max(caja.w / 1024, caja.h / 1536), w = 1024 * s, h = 1536 * s;
    return { x: caja.x + (caja.w - w) * o[0], y: caja.y + (caja.h - h) * o[1], w: w, h: h };
  }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lr(a, b, t) { return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) }; }
  function recorte(r, M, rad) {
    var t = Math.max(0, r.y), l = Math.max(0, r.x),
        d = Math.max(0, M.w - (r.x + r.w)), b = Math.max(0, M.h - (r.y + r.h));
    return "inset(" + t.toFixed(2) + "px " + d.toFixed(2) + "px " + b.toFixed(2) + "px " + l.toFixed(2) + "px round " +
      rad.toFixed(2) + "px " + rad.toFixed(2) + "px 0px 0px)";
  }
  function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }
  function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  var geo = null;
  function medir(i) {
    var m = marco.getBoundingClientRect(), M = { w: m.width, h: m.height };
    var arco = cols[i].querySelector(".pq-arco"), fa = cols[i].querySelector(".pq-foto");
    var A = rel(arco, m), F = rel(foto, m);
    return {
      M: M, A: A, F: F, rad: A.w / 2,
      DA: dibujada(rel(fa, m), fa),
      DF: dibujada(F, img)
    };
  }
  function pintar(e) {
    var k = geo, full = { x: 0, y: 0, w: k.M.w, h: k.M.h }, rad = lerp(k.rad, 0, e);
    panel.style.clipPath = recorte(lr(k.A, full, e), k.M, rad);
    foto.style.clipPath = recorte(lr(k.A, k.F, e), k.M, rad);
    var d = lr(k.DA, k.DF, e);
    img.style.left = d.x + "px";
    img.style.top = d.y + "px";
    img.style.width = d.w + "px";
    img.style.height = d.h + "px";
    panel.style.setProperty("--pq-p", e.toFixed(4));
    panel.style.setProperty("--pq-ip", Math.max(0, (e - 0.55) / 0.45).toFixed(4));
  }
  /* durante la animación, la caja de la foto ocupa todo el marco y la imagen se coloca a mano */
  function prepararAnim() {
    foto.style.left = "0px"; foto.style.top = "0px"; foto.style.right = "auto"; foto.style.bottom = "auto";
    foto.style.width = geo.M.w + "px"; foto.style.height = geo.M.h + "px";
    img.style.objectFit = "fill";
  }
  function limpiarAnim() {
    ["left", "top", "right", "bottom", "width", "height", "clipPath"].forEach(function (p) { foto.style[p] = ""; });
    ["left", "top", "width", "height", "objectFit"].forEach(function (p) { img.style[p] = ""; });
    panel.style.clipPath = "";
    panel.style.removeProperty("--pq-p");
    panel.style.removeProperty("--pq-ip");
  }

  var anim = null;
  function animar(desde, hasta, dur, ease, fin) {
    if (anim) cancelAnimationFrame(anim.raf);
    var t0 = performance.now(), yo = { valor: desde, raf: 0 };
    anim = yo;
    function paso(now) {
      if (anim !== yo) return;
      var t = Math.min(1, (now - t0) / dur);
      yo.valor = desde + (hasta - desde) * ease(t);
      pintar(yo.valor);
      if (t < 1) yo.raf = requestAnimationFrame(paso);
      else { anim = null; fin(); }
    }
    pintar(desde);
    yo.raf = requestAnimationFrame(paso);
  }

  /* imagen lista para pintarse (o se rinde a los ms indicados) */
  function lista(im, ms) {
    return new Promise(function (ok) {
      var hecho = false, fin = function () { if (!hecho) { hecho = true; ok(); } };
      if (im.complete && im.naturalWidth) {
        if (im.decode) im.decode().then(fin, fin); else fin();
      } else {
        im.addEventListener("load", function () { if (im.decode) im.decode().then(fin, fin); else fin(); }, { once: true });
        im.addEventListener("error", fin, { once: true });
      }
      setTimeout(fin, ms);
    });
  }
  function fuente(d) {
    var pre = cargadas[d.grande];
    return pre && pre.complete && pre.naturalWidth ? d.grande : null;
  }
  function dos(n) { return (n < 10 ? "0" : "") + n; }

  function rellenarTextos(i) {
    var d = datos[i], j = (i + 1) % N;
    num.textContent = dos(i + 1);
    kick.textContent = d.kicker;
    titulo.textContent = d.titulo;
    desc.textContent = d.desc;
    contadores.forEach(function (c) { c.textContent = dos(i + 1); });
    sigImg.src = datos[j].chica;
    sigImg.style.setProperty("--pq-sfoco", datos[j].foco);
    sigNombre.textContent = datos[j].titulo;
    sig.setAttribute("aria-label", "Siguiente razón: " + datos[j].titulo);
  }
  function ponerFoto(i) {
    var d = datos[i], arcoImg = cols[i].querySelector(".pq-foto");
    var src = fuente(d) || arcoImg.currentSrc || d.chica;
    if (img.getAttribute("src") !== src) img.src = src;
    img.alt = d.alt;
    panel.style.setProperty("--pq-pfx", d.fx);
    if (src !== d.grande) {                         // sin precarga todavía: se cambia a la grande al llegar
      var g = new Image();
      g.src = d.grande;
      g.onload = function () { if (actual === i && img.getAttribute("src") === src) img.src = d.grande; };
    }
  }

  /* Alto que se ve de verdad debajo del menú. Si el marco no cabe, el detalle se acomoda a ese alto
     (--pq-vista) y el marco se alinea arriba: foto, título, texto y botones quedan a la vista. */
  function libre() {
    var hdr = doc.querySelector(".site-header"), arriba = 0;
    // el menú fijo puede estar escondido ahora y volver a salir al subir: se reserva su alto siempre
    if (hdr && /fixed|sticky/.test(getComputedStyle(hdr).position)) {
      var h = hdr.getBoundingClientRect();
      if (h.height < win.innerHeight / 3) arriba = h.height + Math.max(0, h.top);
    }
    return { arriba: arriba, alto: win.innerHeight - arriba };
  }
  var vistaPx = 0;                                   // 0 = el detalle usa todo el alto del marco
  function altoContenido(el) {
    var k = el.children, cs = getComputedStyle(el);
    if (!k.length) return 0;
    var ult = k[k.length - 1];
    return ult.offsetTop + ult.offsetHeight - k[0].offsetTop + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  }
  function ajustarVista() {
    panel.style.removeProperty("--pq-vista");
    var L = libre(), M = marco.getBoundingClientRect().height, v = Math.max(440, L.alto - 16);
    if (win.innerWidth >= 600) {
      // foto a un lado: el texto no debe montarse sobre el encabezado blanco (o la barra de «Volver»)
      var cab = panel.querySelector(".pq-panel__cab"), barra = panel.querySelector(".pq-panel__barra");
      var arribaPanel = cab.offsetHeight ? cab.offsetHeight : barra.offsetTop + barra.offsetHeight;
      v = Math.max(v, arribaPanel + altoContenido(panel.querySelector(".pq-panel__info")) + 24);
    }
    vistaPx = v < M - 1 ? Math.round(v) : 0;
    if (vistaPx) panel.style.setProperty("--pq-vista", vistaPx + "px");
  }
  function acercar() {
    var r = marco.getBoundingClientRect(), L = libre(), vh = win.innerHeight, zona = vistaPx || r.height, dy;
    if (zona <= L.alto - 16) {
      if (r.top >= L.arriba + 8 && r.top + zona <= vh - 8) return;
      dy = vistaPx ? r.top - L.arriba - 8 : r.top - L.arriba - (L.alto - zona) / 2;
    } else {
      dy = r.top + zona - (vh - 8);                     // no cabe ni así: se prioriza el texto y los botones (abajo)
    }
    if (Math.abs(dy) < 4) return;
    win.scrollBy({ top: dy, behavior: reducido() ? "auto" : "smooth" });
  }
  win.addEventListener("resize", function () { if (estado === "abierto") ajustarVista(); });
  function mostrarCol(i) {
    if (fila.scrollWidth <= fila.clientWidth + 1) return;
    var c = cols[i], izq = c.offsetLeft - fila.offsetLeft, fin = izq + c.offsetWidth;
    if (izq >= fila.scrollLeft - 1 && fin <= fila.scrollLeft + fila.clientWidth + 1) return;
    var prev = fila.style.scrollBehavior;
    fila.style.scrollBehavior = "auto";
    fila.scrollLeft = Math.max(0, Math.min(izq, fila.scrollWidth - fila.clientWidth));
    fila.style.scrollBehavior = prev;
  }

  /* ---------- Abrir / cerrar ---------- */

  function abrir(i) {
    if (estado !== "cerrado") return;
    estado = "abriendo";
    actual = i;
    rellenarTextos(i);
    ponerFoto(i);
    cards[i].setAttribute("aria-expanded", "true");
    panel.hidden = false;
    panel.style.visibility = "hidden";
    sec.classList.add("pq--fijo");          /* el arco deja su entrada con scroll y queda entero antes de medirlo */
    limpiarAnim();
    ajustarVista();
    geo = medir(i);
    prepararAnim();
    pintar(0);
    fila.inert = true;
    if (ctaCab) ctaCab.inert = true;
    sec.classList.add("pq--abierto");
    lista(img, 280).then(function () {
      if (estado !== "abriendo" || actual !== i) return;
      panel.style.visibility = "";
      acercar();
      if (reducido()) { pintar(1); terminarAbrir(); return; }
      animar(0, 1, 760, easeOutQuart, terminarAbrir);
    });
  }
  function terminarAbrir() {
    limpiarAnim();
    estado = "abierto";
    titulo.focus({ preventScroll: true });
  }

  function cerrar() {
    if (estado === "cerrado" || estado === "cerrando") return;
    if (cambio) cambio.terminar();                     // cerraron a mitad de «Siguiente»: se termina de golpe
    var desde = 1;
    if (estado === "abriendo") {
      if (anim) { desde = anim.valor; cancelAnimationFrame(anim.raf); anim = null; }
      else { terminarCerrar(); return; }               // todavía esperaba la foto: se cancela sin animar
    } else {
      // abierto: medir de nuevo (pudo cambiar el tamaño de la ventana o la razón con «Siguiente»)
      mostrarCol(actual);
      limpiarAnim();
      geo = medir(actual);
      prepararAnim();
    }
    estado = "cerrando";
    var dentro = panel.contains(doc.activeElement);
    pintar(desde);
    var fin = function () { terminarCerrar(dentro); };
    if (reducido()) { fin(); return; }
    animar(desde, 0, Math.max(260, 620 * desde), easeInOutCubic, fin);
  }
  function terminarCerrar(volverFoco) {
    if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
    panel.hidden = true;
    panel.style.visibility = "";
    panel.style.removeProperty("--pq-vista");
    vistaPx = 0;
    limpiarAnim();
    fila.inert = false;
    if (ctaCab) ctaCab.inert = false;
    sec.classList.remove("pq--abierto");
    sec.classList.remove("pq--fijo");
    cards.forEach(function (c) { c.setAttribute("aria-expanded", "false"); });
    var i = actual;
    estado = "cerrado";
    if (volverFoco && cards[i]) cards[i].focus({ preventScroll: true });
  }

  /* ---------- «Siguiente»: la foto nueva entra barriendo desde la derecha (nunca dos fotos mezcladas) ---------- */
  /* El cambio en curso se puede terminar de golpe (si cierran a la mitad): nada queda a medias. */
  var cambio = null;
  function nada() {}
  function siguiente() {
    if (estado !== "abierto" || cambio) return;
    var j = (actual + 1) % N, d = datos[j];
    var capa = img.cloneNode(false);
    capa.className = "pq-panel__img pq-panel__img--nueva";
    capa.alt = "";
    capa.removeAttribute("style");
    capa.style.objectPosition = d.fx + " 0%";
    capa.src = fuente(d) || d.chica;
    capa.style.clipPath = "inset(0px 0px 0px 100%)";
    foto.appendChild(capa);
    var yo = { anims: [], textos: false, hecho: false };
    cambio = yo;
    function ponerTextos() {
      if (yo.textos) return;
      yo.textos = true;
      cards[actual].setAttribute("aria-expanded", "false");
      cards[j].setAttribute("aria-expanded", "true");
      actual = j;
      rellenarTextos(j);
      vivo.textContent = d.titulo;
      ajustarVista();                               // los textos nuevos pueden pedir otro alto
    }
    function cerrarCambio() {
      yo.hecho = true;
      capa.remove();
      if (cambio === yo) cambio = null;
      if (capa.getAttribute("src") !== d.grande) ponerFoto(j);
    }
    yo.terminar = function () {                     // estado final al instante
      if (yo.hecho) return;
      yo.anims.forEach(function (a) { a.cancel(); });
      ponerTextos();
      img.src = capa.src;
      img.alt = d.alt;
      panel.style.setProperty("--pq-pfx", d.fx);
      cerrarCambio();
    };
    lista(capa, 600).then(function () {
      if (yo.hecho) return;
      var rapido = reducido();
      var barrido = capa.animate([{ clipPath: "inset(0px 0px 0px 100%)" }, { clipPath: "inset(0px 0px 0px 0%)" }],
        { duration: rapido ? 1 : 720, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards" });
      var salen = cambiables.map(function (el) {
        return el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-10px)" }],
          { duration: rapido ? 1 : 200, easing: "ease-in", fill: "forwards" });
      });
      yo.anims = [barrido].concat(salen);
      Promise.all(salen.map(function (a) { return a.finished; })).then(function () {
        if (yo.hecho) return;
        ponerTextos();
        cambiables.forEach(function (el, k) {
          yo.anims.push(el.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }],
            { duration: rapido ? 1 : 420, delay: rapido ? 0 : k * 60, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
          salen[k].cancel();
        });
        acercar();
      }).catch(nada);
      barrido.finished.then(function () {
        if (yo.hecho) return null;
        img.src = capa.src;
        img.alt = d.alt;
        panel.style.setProperty("--pq-pfx", d.fx);
        return lista(img, 600);
      }).then(function () {
        if (!yo.hecho) cerrarCambio();
      }).catch(nada);
    });
  }

  /* ---------- Eventos ---------- */
  cards.forEach(function (card, i) {
    card.addEventListener("click", function () { abrir(i); });
  });
  [].slice.call(panel.querySelectorAll(".pq-volver")).forEach(function (b) { b.addEventListener("click", cerrar); });
  sig.addEventListener("click", siguiente);
  sec.addEventListener("keydown", function (e) {
    if ((e.key === "Escape" || e.key === "Esc") && estado !== "cerrado") { e.preventDefault(); cerrar(); }
  });

  /* para las pruebas */
  win.__pq = { abrir: abrir, cerrar: cerrar, siguiente: siguiente, estado: function () { return estado; }, actual: function () { return actual; } };
})();
