/* ============================================================
   Base común de las secciones nuevas — Animal Medical Center (prototipo)
   Usa GSAP 3.15 local (assets/js/vendor/gsap-3.15/: gsap, ScrollTrigger, SplitText). Sin scripts en línea.
   - [data-sc-titulo]          titular que sube por renglón desde una línea invisible (#6 de la investigación)
   - [data-sc-inclina]         tarjeta que se inclina hacia el cursor con brillo dorado (#1), solo con mouse
   - .sc-sello[data-sc-sello]  sello dorado que gira con el scroll y se despega con el cursor (#3)
   Sin GSAP, sin JS o con «reducir movimiento»: todo queda visible y quieto.
   ============================================================ */
(function () {
  "use strict";
  var w = window, doc = document;
  var mm = w.matchMedia;
  var REDUCED = !!(mm && mm("(prefers-reduced-motion: reduce)").matches);
  var FINE = !!(mm && mm("(hover: hover) and (pointer: fine)").matches);
  var gsap = w.gsap, ST = w.ScrollTrigger, Split = w.SplitText;

  /* ---------- Enlaces internos (menú, pie, hilo): llegar siempre a la sección ----------
     Mientras el desplazamiento viaja, las fotos que cargan y los recálculos de ScrollTrigger pueden mover
     la sección o cortar el viaje (pasaba: al abrir la página y tocar «Farmacia» quedaba ~1000 px antes).
     Aquí se calcula el destino, se viaja y, cuando la página se queda quieta, se corrige hasta llegar
     (máx. 4 veces). Si la persona toca la pantalla o mueve la rueda, se respeta y se deja de corregir. */
  var navegando = false;
  function iniciarNavegacion() {
    var intento = 0, idDestino = null, prevY = -1, quietos = 0, timer = 0;
    function destino(el) {
      var mt = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      return Math.max(0, Math.round(el.getBoundingClientRect().top + w.scrollY - mt));
    }
    var ultimo = null, finNav = 0;
    function parar() { if (idDestino) { ultimo = idDestino; finNav = Date.now(); } navegando = false; idDestino = null; clearInterval(timer); }
    // si poco después de llegar se recalcula la página (p. ej. el carril de servicios crece 34 px al terminar
    // de acomodarse), se reajusta en el mismo cuadro: la persona no ve el salto
    if (ST) ST.addEventListener("refresh", function () {
      if (!ultimo || navegando || Date.now() - finNav > 3000) return;
      var el = doc.getElementById(ultimo);
      if (!el) return;
      var falta = destino(el) - Math.round(w.scrollY);
      if (Math.abs(falta) > 4 && Math.abs(falta) < 240) w.scrollTo({ top: destino(el), behavior: "auto" });
    });
    function viajar() {
      var el = doc.getElementById(idDestino);
      if (!el) { parar(); return; }
      w.scrollTo({ top: destino(el), behavior: REDUCED ? "auto" : "smooth" });
      prevY = -1; quietos = 0;
      clearInterval(timer);
      timer = setInterval(function () {
        var y = Math.round(w.scrollY);
        quietos = (y === prevY) ? quietos + 1 : 0; prevY = y;
        if (quietos < 3) return;                         // todavía viajando
        var falta = destino(el) - y;
        var tope = doc.documentElement.scrollHeight - w.innerHeight;
        if (Math.abs(falta) <= 4 || (falta > 0 && y >= tope - 2) || ++intento > 4) { parar(); return; }
        viajar();                                        // se movió el destino o se cortó el viaje: corregir
      }, 120);
    }
    doc.addEventListener("click", function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = decodeURIComponent(a.getAttribute("href").slice(1));
      if (!id || !doc.getElementById(id)) return;
      e.preventDefault();
      if (history.pushState) history.pushState(null, "", "#" + id);
      idDestino = id; intento = 0; navegando = true;
      viajar();
    });
    ["wheel", "touchstart", "keydown"].forEach(function (ev) {
      w.addEventListener(ev, function (e) {
        if (ev === "keydown" && !/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key)) return;
        ultimo = null;                                   // la persona ya se mueve por su cuenta
        if (navegando) parar();
        ultimo = null;
      }, { passive: true });
    });
    // Entrar con #sección (un enlace desde fuera): la huella de entrada tapa la página y, justo antes de abrirse,
    // la sección se deja exacta bajo el menú. El salto propio del navegador a veces quedaba ~26 px corto
    // porque la página todavía se acomodaba (medido el 2026-12-04); detrás del papel no se ve.
    // Al recargar no se toca: el navegador devuelve la página a donde estaba la persona.
    var idInicial = w.location.hash.length > 1 ? decodeURIComponent(w.location.hash.slice(1)) : "";
    var nav = w.performance && performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
    if (idInicial && (!nav || nav.type === "navigate") && doc.documentElement.classList.contains("intro-huella")) {
      doc.addEventListener("introhuella:revela", function () {
        var el = doc.getElementById(idInicial);
        if (!el) return;
        var y = destino(el);
        if (Math.abs(y - w.scrollY) > 1) w.scrollTo({ top: y, behavior: "instant" });
        ultimo = idInicial; finNav = Date.now();         // si ScrollTrigger recalcula enseguida, se reajusta
      }, { once: true });
    }
  }
  iniciarNavegacion();

  /* ---------- Fotos que aparecen con el scroll: la cortina va en CSS, el acercamiento aquí ----------
     Las fotos de «Por qué elegirnos», farmacia, nosotros y el pie se descubren con una cortina (clip-path del
     marco, animación CSS ligada al scroll) mientras se alejan de Z× a 1× (Z = 1,1; 1,16 en el pie).
     El acercamiento NO es una animación CSS. Medido el 2026-12-04: Chrome pinta blanda una foto que tiene una
     animación de escala ligada al scroll, aunque esté quieta en 1 o achicándose (detalle 346–429 contra 771–1171),
     y al quitársela «saltaba» a nítida. Una escala puesta desde aquí, en cambio, Chrome la repinta a su medida.
     En cada cuadro de scroll se lee el avance p de la cortina (0 a 1):
     - mientras p < 1, la foto lleva .ap-zoom (su CSS la maqueta Z veces más grande alrededor del mismo punto) y
       scale = (1 + (Z − 1)(1 − p)) / Z, que nunca pasa de 1: así tampoco Safari la ablanda (WebKit estira una
       foto con scale > 1);
     - con p = 1 se le quita la clase y la escala: queda la foto normal, sin transform.
     Sin animation-timeline o con «reducir movimiento» no hay cortina y aquí no se hace nada. */
  (function fotosAcercan() {
    if (!w.CSS || !CSS.supports || !CSS.supports("animation-timeline: view()")) return;
    var PARES = [["pq-arco-sube", ".pq-arco", ".pq-foto", 1.1], ["fa-foto-sube", ".fa-foto", ".fa-foto__img", 1.1],
                 ["no-foto-sube", ".no-foto__marco", ".no-foto__img", 1.1], ["pi-abre", ".pi-ventana", ".pi-foto", 1.16]];
    var lista = [];
    PARES.forEach(function (p) {
      doc.querySelectorAll(p[1]).forEach(function (marco) {
        var foto = marco.querySelector(p[2]);
        if (foto) lista.push({ cortina: p[0], marco: marco, foto: foto, z: p[3], s: -1 });
      });
    });
    if (!lista.length) return;
    var pedido = false, extra = 0;
    function revisar() {
      pedido = false;
      for (var i = 0; i < lista.length; i++) {
        var it = lista[i], anims = it.marco.getAnimations(), a = null;
        for (var k = 0; k < anims.length; k++) if (anims[k].animationName === it.cortina) { a = anims[k]; break; }
        if (!a || !a.effect) {                           // sin cortina (detalle abierto, filtro usado): foto normal
          if (it.s !== 0) { it.s = 0; it.foto.classList.remove("ap-zoom"); it.foto.style.removeProperty("scale"); }
          continue;
        }
        var p = a.effect.getComputedTiming().progress;
        if (p === null) continue;
        if (p >= 1) {                                    // ya apareció: foto normal
          if (it.s !== 0) { it.s = 0; it.foto.classList.remove("ap-zoom"); it.foto.style.removeProperty("scale"); }
          continue;
        }
        var s = (1 + (it.z - 1) * (1 - p)) / it.z;
        if (Math.abs(s - it.s) < 0.0002) continue;
        it.s = s;
        if (!it.foto.classList.contains("ap-zoom")) it.foto.classList.add("ap-zoom");
        it.foto.style.scale = s.toFixed(5);
      }
      if (extra > 0) { extra--; pedir(); }
    }
    function pedir() { if (!pedido) { pedido = true; w.requestAnimationFrame(revisar); } }
    // tras cerrar el detalle o filtrar, la cortina se vuelve a crear y en su primer cuadro aún no tiene avance:
    // se revisa unos cuadros seguidos (6, ~100 ms) y se para sola
    function pedirVarios() { extra = Math.max(extra, 6); pedir(); }
    w.addEventListener("scroll", pedir, { passive: true });
    w.addEventListener("resize", pedir);
    w.addEventListener("load", pedir);
    // la cortina también cambia sin scroll: si cambia el alto de la página (filtro de farmacia, fotos que cargan)
    // o al abrir/cerrar el detalle de «Por qué elegirnos» y al usar el filtro de farmacia (cambia su clase)
    if (w.ResizeObserver) {
      var ro = new ResizeObserver(pedirVarios);
      ro.observe(doc.body);
      [".pq-fila", ".fa-list", ".no-foto", ".pi-ventana"].forEach(function (s) { var e = doc.querySelector(s); if (e) ro.observe(e); });
    }
    if (w.MutationObserver) {
      var mo = new MutationObserver(pedirVarios);
      [".pq", ".fa-list"].forEach(function (s) { var e = doc.querySelector(s); if (e) mo.observe(e, { attributes: true, attributeFilter: ["class"] }); });
    }
    pedir();
  })();

  if (!gsap || REDUCED) return;
  if (ST) gsap.registerPlugin(ST);
  if (Split) gsap.registerPlugin(Split);

  /* ---------- #6 Titulares por renglón ----------
     SplitText con máscara: cada renglón sube desde detrás de su propio borde, sin desenfoque.
     autoSplit vuelve a partir si cambia el ancho o cargan las fuentes, y retoma la animación donde iba. */
  function titulos() {
    if (!Split || !ST) return;
    doc.querySelectorAll("[data-sc-titulo]").forEach(function (el) {
      Split.create(el, {
        type: "lines", mask: "lines", linesClass: "sc-linea", autoSplit: true,
        onSplit: function (self) {
          return gsap.from(self.lines, {
            yPercent: 108, duration: 1.05, ease: "expo.out", stagger: 0.09,
            scrollTrigger: { trigger: el, start: "top 88%", once: true }
          });
        }
      });
    });
  }

  /* ---------- #1 Tarjetas que se inclinan (solo mouse) ---------- */
  var MAX = 5;                                   // grados: más se nota como «papel blando»
  function inclinar() {
    if (!FINE) return;
    doc.querySelectorAll("[data-sc-inclina]").forEach(function (card) {
      var o = { duration: 0.55, ease: "power3.out" };
      var rx = gsap.quickTo(card, "--sc-rx", o), ry = gsap.quickTo(card, "--sc-ry", o);
      var bx = gsap.quickTo(card, "--sc-bx", o), by = gsap.quickTo(card, "--sc-by", o);
      var luz = gsap.quickTo(card, "--sc-luz", { duration: 0.35, ease: "power2.out" });
      card.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse") return;
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        ry((x - 0.5) * 2 * MAX); rx(-(y - 0.5) * 2 * MAX);
        bx(x * 100); by(y * 100); luz(1);
      });
      card.addEventListener("pointerleave", function () { rx(0); ry(0); luz(0); });
    });
  }

  /* ---------- #3 Sellos dorados ---------- */
  function sellos() {
    doc.querySelectorAll(".sc-sello[data-sc-sello]").forEach(function (s) {
      var base = parseFloat(s.getAttribute("data-sc-sello"));
      if (isNaN(base)) base = -10;
      // giro orgánico con el scroll (solo rotación: barato en el teléfono)
      if (ST) gsap.fromTo(s, { rotate: base - 9 }, {
        rotate: base + 9, ease: "none",
        scrollTrigger: { trigger: s, start: "top bottom", end: "bottom top", scrub: 0.8 }
      });
      if (!FINE) return;
      var cara = s.querySelector(".sc-sello__cara") || s;
      var o = { duration: 0.45, ease: "power3.out" };
      var lx = gsap.quickTo(s, "--sc-lx", o), ly = gsap.quickTo(s, "--sc-ly", o), alto = gsap.quickTo(s, "--sc-alto", o);
      // se despega cuando el cursor se acerca (radio: 1,6 veces el sello)
      w.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse") return;
        var r = cara.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = (e.clientX - cx) / r.width, dy = (e.clientY - cy) / r.height;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < 1.6) { lx(Math.max(-1, Math.min(1, dx))); ly(Math.max(-1, Math.min(1, dy))); alto(1 - d / 1.6); }
        else { lx(0); ly(0); alto(0); }
      }, { passive: true });
    });
  }

  /* ---------- Fotos perezosas: al cargar pueden cambiar el alto de la página; se recalculan los disparadores.
     Incluye las de servicios: cargan justo después del primer cálculo y el carril horizontal crece 34 px;
     recalcular en ese momento (todavía en el hero) evita que el rastro de huellas se rehaga a la vista.
     De inmediato (si se espera a que la página esté quieta, el rastro de huellas de servicios se rehace a la
     vista), salvo durante el viaje de un enlace interno: ahí se espera a que llegue (un refresh lo corta). ---------- */
  // Solo si de verdad cambió algo: el alto de la página o el ancho del carril de servicios. Las fotos con su
  // espacio reservado no cambian nada, y un refresh innecesario rehace el rastro de huellas a la vista
  // (pasaba al llegar al final de servicios, cuando cargan las fotos de los pósters).
  function firma() {
    var tr = doc.querySelector("#servicios .sv-track");
    return doc.documentElement.scrollHeight + "/" + (tr ? tr.scrollWidth : 0);
  }
  var firmaRefresh = null;
  if (ST) ST.addEventListener("refresh", function () { firmaRefresh = firma(); });
  var serviciosPendientes = 0;
  function refrescarCuandoQuieta(forzar) {
    if (navegando) { setTimeout(function () { refrescarCuandoQuieta(forzar); }, 200); return; }
    if (!forzar && firmaRefresh !== null && firma() === firmaRefresh) return;
    ST.refresh();
  }
  function refrescarAlCargar() {
    if (!ST) return;
    var t = 0;
    doc.querySelectorAll('#servicios img[loading="lazy"], .sc img[loading="lazy"], .pq img[loading="lazy"], .pi img[loading="lazy"]').forEach(function (img) {
      if (img.complete) return;
      // las fotos de servicios: cuando termina de cargar la última, un refresh obligado (el carril se
      // acomoda con las fotos ya puestas; pasa todavía en el hero, donde no se ve)
      var deServicios = !!img.closest("#servicios");
      if (deServicios) serviciosPendientes++;
      img.addEventListener("load", function () {
        if (deServicios && --serviciosPendientes === 0) { refrescarCuandoQuieta(true); return; }
        clearTimeout(t); t = setTimeout(function () { refrescarCuandoQuieta(false); }, 120);
      }, { once: true });
    });
  }

  function iniciar() {
    inclinar();
    sellos();
    refrescarAlCargar();
    (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(titulos);
  }
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
