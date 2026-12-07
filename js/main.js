/* ============================================================
   Animal Medical Center — interacciones premium (v3)
   Lenis (smooth scroll) + GSAP 3.13 (ScrollTrigger + SplitText)
   Intro cinematográfica con relevo del preloader (cortina).
   Degradación elegante: sin librerías o con reduced-motion,
   el sitio se ve completo y estático.
   ============================================================ */
(function () {
  "use strict";

  /* ---- Fotos por sección ---- */
  var IMAGES = {
    hero: "img/hero-veterinario-mascota.jpg",
    consulta: "img/consulta-veterinaria-santa-rosa.jpg",
    cirugia: "img/cirugia-veterinaria.jpg",
    ecografia: "img/ecografia-mascotas.jpg",
    hospitalizacion: "img/hospitalizacion-veterinaria.jpg",
    laboratorio: "img/laboratorio-veterinario.jpg",
    oncologia: "img/oncologia-recuperacion.jpg",
    farmacia: "img/farmacia-veterinaria-v2.jpg",
    nosotros: "img/dueno-mascota-feliz.jpg"
  };

  var doc = document;
  var html = doc.documentElement;
  var body = doc.body;
  var heroBg = doc.getElementById("heroBg");   // declarado explícito (antes era global implícito por el id)
  var mm = window.matchMedia;
  var REDUCED = mm && mm("(prefers-reduced-motion: reduce)").matches;
  var FORCE = /[?&](preview|nofx)/.test(location.search);
  var DESKTOP = mm && mm("(min-width: 880px)").matches;
  var FINE = mm && mm("(pointer:fine)").matches;
  var hasGSAP = typeof window.gsap !== "undefined" && typeof window.ScrollTrigger !== "undefined";
  var hasSplit = typeof window.SplitText !== "undefined";
  var hasLenis = typeof window.Lenis !== "undefined";
  var ANIMATE = hasGSAP && !REDUCED && !FORCE;

  /* ---------- Fotos de sección: WebP si el navegador lo soporta, lazy con IntersectionObserver ----------
     El hero lo pinta el CSS (::after con image-set) para no bloquear el LCP. Aquí solo las tarjetas
     below-the-fold, cargadas cuando se acercan al viewport (ahorra ~700KB en la carga inicial). */
  var WEBP = (function () {
    try { return doc.createElement("canvas").toDataURL("image/webp").indexOf("data:image/webp") === 0; }
    catch (e) { return false; }
  })();
  function src(name) { return WEBP ? name.replace(/\.jpg$/, ".webp") : name; }
  function paint(el, key) {
    el.style.backgroundImage =
      "linear-gradient(160deg,rgba(22,20,15,.05),rgba(22,20,15,.22)), url('" + src(IMAGES[key]) + "')";
  }
  var lazyEls = [].slice.call(doc.querySelectorAll("[data-img]")).filter(function (el) {
    return IMAGES[el.getAttribute("data-img")];
  });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { paint(en.target, en.target.getAttribute("data-img")); obs.unobserve(en.target); }
      });
    }, { rootMargin: "300px" });
    lazyEls.forEach(function (el) { io.observe(el); });
  } else {
    lazyEls.forEach(function (el) { paint(el, el.getAttribute("data-img")); });
  }

  /* ---------- Header + barra de progreso ---------- */
  var header = doc.getElementById("header");
  var progress = doc.getElementById("scrollProgress");
  function onScrollUI(scrollY) {
    var y = (typeof scrollY === "number") ? scrollY : window.scrollY;
    if (header) { if (y > 40) header.classList.add("scrolled"); else header.classList.remove("scrolled"); }
    if (progress) {
      var h = doc.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = "scaleX(" + (h > 0 ? Math.min(y / h, 1) : 0) + ")";
    }
  }
  onScrollUI(0);

  /* ---------- Menú móvil ---------- */
  var toggle = doc.getElementById("navToggle");
  if (toggle) toggle.addEventListener("click", function () {
    var open = body.classList.toggle("nav-open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  // cerrar el menú móvil al tocar fuera del panel
  doc.addEventListener("click", function (e) {
    if (!body.classList.contains("nav-open")) return;
    if (e.target.closest(".nav-links") || e.target.closest("#navToggle")) return;
    body.classList.remove("nav-open");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  });

  /* ---------- Lenis smooth scroll (modo único, sin "duration") ---------- */
  var lenis = null;
  if (hasLenis && !REDUCED && !FORCE) {
    lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true, smoothTouch: false, wheelMultiplier: 1 });
    lenis.on("scroll", function (e) { onScrollUI(e.scroll); if (hasGSAP) window.ScrollTrigger.update(); });
    if (hasGSAP) {
      window.gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      var raf = function (time) { lenis.raf(time); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
  } else {
    window.addEventListener("scroll", function () { onScrollUI(); }, { passive: true });
  }

  /* ---------- Navegación suave (anclas) ---------- */
  doc.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var id = a.getAttribute("href");
      if (id.length < 2) return;
      var target = doc.querySelector(id);
      if (!target) return;
      e.preventDefault();
      body.classList.remove("nav-open");
      if (lenis) lenis.scrollTo(target, { offset: -74 });
      else target.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" });
    });
  });

  /* ---------- Año del footer ---------- */
  var yEl = doc.getElementById("year");
  if (yEl) yEl.textContent = new Date().getFullYear();

  /* ---------- Preloader (relevo) ---------- */
  var preloader = doc.getElementById("preloader");
  function staticReveal() {
    doc.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("in"); });
  }
  function fallbackHidePreloader() {
    if (!preloader) return;
    preloader.classList.add("done");
    setTimeout(function () { preloader.style.display = "none"; }, 650);
  }

  /* ======================================================
     Camino estático (sin GSAP / reduced-motion / preview)
     ====================================================== */
  if (!ANIMATE) {
    staticReveal();
    fallbackHidePreloader();
    /* Botones magnéticos ligeros sin GSAP (solo desktop puntero fino) */
    if (DESKTOP && FINE && !REDUCED) {
      doc.querySelectorAll(".btn--gold, .wa-float").forEach(function (btn) {
        btn.addEventListener("mousemove", function (e) {
          var r = btn.getBoundingClientRect();
          btn.style.transform = "translate(" +
            (e.clientX - r.left - r.width / 2) * 0.25 + "px," +
            (e.clientY - r.top - r.height / 2) * 0.25 + "px)";
        });
        btn.addEventListener("mouseleave", function () { btn.style.transform = ""; });
      });
    }
    return;
  }

  /* ======================================================
     Camino animado (GSAP)
     ====================================================== */
  var gsap = window.gsap, ST = window.ScrollTrigger;
  gsap.registerPlugin(ST);
  if (hasSplit) gsap.registerPlugin(window.SplitText);
  gsap.defaults({ overwrite: "auto" });
  html.classList.add("gsap");

  var GRID_SEL = ".pillars,.pharma-list,.svc-nav-grid";   // .svc-grid/.reviews no existen; .svc-nav-grid usa stagger propio
  var WIPE_SEL = ".pharma-visual, .about-visual, .map-wrap";

  /* 1) Reveals genéricos: fade-up limpio (sin blur, sin doble-tween).
        Se excluyen hijos de rejillas, el hero y los bloques con efecto wipe. */
  gsap.utils.toArray(".reveal").forEach(function (el) {
    if (el.closest(GRID_SEL)) return;     // rejillas → stagger propio
    if (el.closest(".hero")) return;      // hero → timeline de intro
    if (el.matches(WIPE_SEL)) {           // imágenes grandes → cortina vertical
      gsap.set(el, { autoAlpha: 1, clipPath: "inset(0 0 100% 0)", willChange: "clip-path" });
      ST.create({
        trigger: el, start: "top 88%", once: true,
        onEnter: function () { gsap.to(el, { clipPath: "inset(0 0 0% 0)", duration: 1.1, ease: "power4.out" }); }
      });
      return;
    }
    gsap.set(el, { autoAlpha: 0, y: 24 });
    ST.create({
      trigger: el, start: "top 86%", once: true,
      onEnter: function () { gsap.to(el, { autoAlpha: 1, y: 0, duration: 0.7, ease: "expo.out" }); }
    });
  });

  /* 2) Rejillas: stagger de las tarjetas (un solo tween por hijo) */
  [".pillars", ".pharma-list", ".svc-nav-grid"].forEach(function (sel) {
    var grid = doc.querySelector(sel);
    if (!grid) return;
    var kids = grid.children;
    gsap.set(kids, { autoAlpha: 0, y: 30 });
    ST.create({
      trigger: grid, start: "top 84%", once: true,
      onEnter: function () { gsap.to(kids, { autoAlpha: 1, y: 0, duration: 0.7, ease: "expo.out", stagger: 0.08 }); }
    });
  });

  /* 3) Hero: contenido se va al hacer scroll (sutil) */
  gsap.to(".hero-inner", {
    yPercent: -8, autoAlpha: 0, ease: "none",
    scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true }
  });

  /* 4) Parallax del fondo del hero (solo desktop; sin Ken Burns infinito) */
  if (DESKTOP) {
    gsap.to(heroBg, {
      yPercent: 12, ease: "none",
      scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true }
    });
  }

  /* 5) Botones magnéticos con quickTo (GSAP dueño del transform) */
  if (DESKTOP && FINE && !REDUCED) {
    doc.querySelectorAll(".btn--gold, .wa-float").forEach(function (btn) {
      var xTo = gsap.quickTo(btn, "x", { duration: 0.4, ease: "power3" });
      var yTo = gsap.quickTo(btn, "y", { duration: 0.4, ease: "power3" });
      btn.addEventListener("mousemove", function (e) {
        var r = btn.getBoundingClientRect();
        xTo((e.clientX - r.left - r.width / 2) * 0.3);
        yTo((e.clientY - r.top - r.height / 2) * 0.3);
      });
      btn.addEventListener("mouseleave", function () { xTo(0); yTo(0); });
    });
  }

  /* ---------- Intro cinematográfica ---------- */
  /* Estado inicial del hero: oculto para evitar destellos antes de la intro */
  gsap.set(".hero h1, .hero .eyebrow, .hero .lead, .hero .portal-cta, .hero-stats, .scroll-cue", { autoAlpha: 0 });

  var introPlayed = false;
  function playIntro() {
    if (introPlayed) return;
    introPlayed = true;
    var tl = gsap.timeline({ defaults: { ease: "expo.out" } });

    /* Fondo: zoom-asentamiento de entrada (una sola vez) */
    if (heroBg) tl.fromTo(heroBg, { scale: 1.12 }, { scale: 1.0, duration: 1.7, ease: "power3.out" }, 0);

    /* Titular: revelado por líneas con máscara (SplitText) */
    var h1 = doc.querySelector(".hero h1");
    var splitDone = false;
    if (hasSplit && h1) {
      try {
        var split = new window.SplitText(h1, { type: "lines", mask: "lines", linesClass: "hero-line" });
        gsap.set(h1, { autoAlpha: 1 });
        tl.from(split.lines, { yPercent: 115, duration: 1.0, stagger: 0.12, ease: "expo.out" }, 0.2);
        splitDone = true;
      } catch (err) { splitDone = false; }
    }
    if (!splitDone && h1) {
      tl.fromTo(h1, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.95 }, 0.2);
    }

    /* Resto del hero: entra escalonado */
    tl.fromTo(".hero .eyebrow", { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.7 }, 0.15);
    tl.fromTo(".hero .lead", { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.8 }, 0.5);
    tl.fromTo(".hero .portal-cta", { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.8 }, 0.62);
    tl.fromTo(".hero-stats", { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.8 }, 0.74);
    tl.fromTo(".scroll-cue", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.6 }, 1.0);
  }

  function dismissPreloader() {
    if (!preloader) { playIntro(); ST.refresh(); return; }
    var inner = preloader.querySelector(".pl-inner");
    var tl = gsap.timeline({
      onComplete: function () { preloader.style.display = "none"; ST.refresh(); }
    });
    if (inner) tl.to(inner, { autoAlpha: 0, y: -14, duration: 0.4, ease: "power2.in" }, 0);
    tl.to(preloader, { yPercent: -100, duration: 0.85, ease: "expo.inOut" }, 0.15);
    /* La intro arranca mientras la cortina sube (solapado) */
    playIntro();
  }

  /* ---------- Sincronización de arranque (carga + fuentes + tiempo mínimo) ---------- */
  var fontsPending = !!(doc.fonts && doc.fonts.ready);
  var st = { load: (doc.readyState === "complete"), fonts: !fontsPending, min: false };
  var fired = false;
  function maybeStart() {
    if (fired) return;
    if (st.load && st.fonts && st.min) { fired = true; dismissPreloader(); }
  }
  window.addEventListener("load", function () { st.load = true; ST.refresh(); maybeStart(); });
  if (fontsPending) doc.fonts.ready.then(function () { st.fonts = true; ST.refresh(); maybeStart(); });
  setTimeout(function () { st.min = true; maybeStart(); }, 750);
  /* Tope de seguridad: nunca dejar el preloader colgado */
  setTimeout(function () { if (!fired) { fired = true; dismissPreloader(); } }, 3200);

  ST.refresh();
})();
