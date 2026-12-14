/* ============================================================
   Farmacia — Animal Medical Center (prototipo)
   Filtros de la vitrina (#8 de la investigación):
   - El filtro funciona siempre con clases y el atributo hidden (sin GSAP, o con «reducir movimiento»: al instante).
   - Con GSAP Flip, las tarjetas que quedan se deslizan a su sitio y las que no aplican se apartan con suavidad.
   - La pastilla azul del filtro activo viaja de botón en botón (Flip).
   - El alto de la vitrina queda fijo (el de las 4 tarjetas) para que los sellos de abajo no salten.
   La inclinación (#1), los sellos (#3) y el titular (#6) los hace assets/js/base/secciones-comun.js.
   ============================================================ */
(function () {
  "use strict";
  var w = window, doc = document;
  var sec = doc.getElementById("farmacia");
  if (!sec) return;
  var bar = sec.querySelector(".fa-filtros");
  var list = sec.querySelector(".fa-list");
  var status = sec.querySelector(".fa-estado");
  if (!bar || !list) return;

  var items = [].slice.call(list.querySelectorAll(".fa-item"));
  var buttons = [].slice.call(bar.querySelectorAll(".fa-filtro"));
  var marca = bar.querySelector(".fa-filtro__marca");
  var mm = w.matchMedia;
  var reducedMQ = mm ? mm("(prefers-reduced-motion: reduce)") : null;
  var gsap = w.gsap, Flip = w.Flip;
  if (gsap && Flip) gsap.registerPlugin(Flip);
  var actual = "todo";
  var animando = null;

  function reduced() { return !!(reducedMQ && reducedMQ.matches); }
  function canFlip() { return !!(gsap && Flip) && !reduced(); }
  function nombre(it) { return it.querySelector(".fa-name").textContent.trim(); }
  function coincide(it, f) { return f === "todo" || it.getAttribute("data-fa-grupo") === f; }

  // Lugar de cada tarjeta visible respecto al centro de la fila (arco del abanico)
  function arco() {
    var vis = items.filter(function (it) { return !it.hidden; });
    var n = vis.length;
    vis.forEach(function (it, i) { it.style.setProperty("--fa-off", String(i - (n - 1) / 2)); });
  }

  // Alto fijo = alto con las 4 tarjetas (se mide sin pintar: síncrono)
  function fijarAlto() {
    var ocultas = items.filter(function (it) { return it.hidden; });
    ocultas.forEach(function (it) { it.hidden = false; });
    list.style.minHeight = "";
    var h = list.offsetHeight;
    ocultas.forEach(function (it) { it.hidden = true; });
    list.style.minHeight = h + "px";
  }

  // Pista «Desliza para ver más» y foco con teclado solo si el carril se desborda
  function carril() {
    var desborda = list.scrollWidth > list.clientWidth + 2;
    list.classList.toggle("is-sin-pista", !desborda);
    if (desborda) list.setAttribute("tabindex", "0"); else list.removeAttribute("tabindex");
  }

  // El desplazamiento de prueba solo mueve los envoltorios interiores. El scroll y los
  // puntos de encaje de los li quedan bajo control del navegador en todo momento.
  var pista = sec.querySelector(".fa-pista span");
  var guia, gestos = [], usada = false;
  var estrecha = mm && mm("(max-width:1023.98px)");
  function cancelarGuia() {
    usada = true;
    if (guia) guia.disconnect();
    gestos.forEach(function (anim) { anim.cancel(); });
    gestos = [];
  }
  function mostrarGuia(entries) {
    if (usada || !entries.some(function (entry) { return entry.isIntersecting && entry.intersectionRatio >= 0.55; })) return;
    if (!estrecha.matches || reduced() || list.scrollWidth <= list.clientWidth + 2 || list.scrollLeft > 1) return;
    usada = true;
    guia.disconnect();
    var frames = [0, -56, -54, 0, -4, 0].map(function (x, i) {
      return { transform: "translateX(" + x + "px)", offset: [0, .34, .46, .78, .87, 1][i], easing: "ease-in-out" };
    });
    var timing = { duration: 1050, iterations: 2, delay: 180 };
    list.querySelectorAll(".fa-fan").forEach(function (el) { gestos.push(el.animate(frames, timing)); });
    if (pista) gestos.push(pista.animate([{transform:"translateX(0)"}, {transform:"translateX(14px)"}, {transform:"translateX(0)"}], timing));
  }
  if (estrecha && "IntersectionObserver" in w && list.animate) {
    guia = new IntersectionObserver(mostrarGuia, { threshold: 0.55 });
    guia.observe(list);
    ["pointerdown", "touchstart", "scroll", "wheel", "keydown"].forEach(function (event) {
      list.addEventListener(event, cancelarGuia, { passive:true, once:true });
    });
    bar.addEventListener("pointerdown", cancelarGuia, { once:true });
    if (estrecha.addEventListener) estrecha.addEventListener("change", cancelarGuia);
    if (reducedMQ.addEventListener) reducedMQ.addEventListener("change", cancelarGuia);
  }

  function anunciar(vis) {
    if (!status) return;
    var nombres = vis.map(nombre);
    status.textContent = "Mostrando " + (nombres.length === 1 ? "1 categoría: " : nombres.length + " categorías: ") +
      nombres.join(", ").replace(/, ([^,]*)$/, " y $1") + ".";
  }

  function moverMarca(btn, animar) {
    if (!marca || marca.parentNode === btn) return;
    var state = animar ? Flip.getState(marca) : null;
    btn.insertBefore(marca, btn.firstChild);
    if (state) Flip.from(state, { duration: 0.5, ease: "power3.inOut", scale: true });
  }

  function aplicar(f) {
    cancelarGuia();
    if (f === actual) return;
    actual = f;
    var animar = canFlip();
    buttons.forEach(function (b) {
      var on = b.getAttribute("data-fa-filtro") === f;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      if (on) moverMarca(b, animar);
    });

    // al usar un filtro la persona ya está mirando las tarjetas: sus fotos quedan descubiertas del todo (sin la
    // aparición con el scroll). Además, mientras Flip vuela las tarjetas (absolute) Chrome da la cortina por
    // terminada y al aterrizar volvía a taparlas a medias: se veía un parpadeo.
    list.classList.add("fa-list--vista");

    var state = null;
    if (animar) {
      if (animando) animando.progress(1);              // clics rápidos: termina el anterior y parte de ahí
      gsap.killTweensOf(items);
      state = Flip.getState(items, { props: "opacity" });
    }
    items.forEach(function (it) {
      it.hidden = !coincide(it, f);
      if (!animar) gsap && gsap.set(it, { clearProps: "opacity,transform" });
    });
    list.classList.toggle("is-orden", f !== "todo");
    arco();
    list.scrollLeft = 0;
    carril();
    anunciar(items.filter(function (it) { return !it.hidden; }));

    if (!animar) return;
    animando = Flip.from(state, {
      targets: items,
      duration: 0.62,
      ease: "power3.inOut",
      absolute: true,
      nested: false,
      onEnter: function (els) {
        return gsap.fromTo(els, { opacity: 0, y: 28, scale: 0.94 },
          { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: "power3.out", delay: 0.14, clearProps: "opacity,transform" });
      },
      onLeave: function (els) {
        return gsap.to(els, { opacity: 0, y: 28, scale: 0.94, duration: 0.34, ease: "power2.in" });
      },
      onComplete: function () { animando = null; }
    });
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () { aplicar(b.getAttribute("data-fa-filtro")); });
  });

  // Mostrar los filtros (sin JS no aparecen botones muertos)
  bar.hidden = false;
  arco();
  anunciar(items);
  if (status) status.textContent = "";             // no se anuncia nada al cargar

  // si una foto termina de cargar mientras las tarjetas vuelan (Flip las pone en absolute), medir ahí daba
  // un alto menor y lo de abajo subía 22 px en el teléfono: se espera a que termine el vuelo
  function medir() {
    if (animando) { setTimeout(medir, 250); return; }
    // La foto mayor tiene 1024 px. La cortina puede ampliarla un 10 %.
    list.style.setProperty("--fa-ancho-max", Math.floor(1024 / ((w.devicePixelRatio || 1) * 1.1)) + "px");
    fijarAlto();
    carril();
  }
  var t = 0;
  w.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(medir, 120); });
  // las fotos perezosas y las fuentes cambian el alto: se vuelve a medir
  items.forEach(function (it) {
    var img = it.querySelector("img");
    if (img && !img.complete) img.addEventListener("load", medir, { once: true });
  });
  (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(medir);
  medir();
})();
