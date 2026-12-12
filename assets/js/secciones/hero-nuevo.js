/* ============================================================
   Hero por capas (prototipo) — Animal Medical Center
   1) Intro: escena → letras (suben desde detrás del perro) → cinta dorada → botones
   2) Cielo: video en bucle que se carga después de lo principal
   3) Profundidad con el cursor (solo mouse): cielo, letras y primer plano se mueven distinto
   Sin dependencias, sin scripts en línea (CSP del sitio).
   ============================================================ */
(function () {
  "use strict";

  var doc = document;
  var hero = doc.querySelector(".hx");
  if (!hero) return;
  var mm = window.matchMedia;
  var REDUCED = !!(mm && mm("(prefers-reduced-motion: reduce)").matches);
  var FINE = !!(mm && mm("(hover: hover) and (pointer: fine)").matches);

  /* ---------- Cabecera: fondo al bajar y menú móvil ---------- */
  var header = doc.getElementById("header");
  function onScroll() { if (header) header.classList.toggle("scrolled", window.scrollY > 40); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  var toggle = doc.getElementById("navToggle");
  function closeMenu(focusToggle) {
    if (!doc.body.classList.contains("nav-open")) return;
    doc.body.classList.remove("nav-open");
    if (toggle) {
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Abrir menú");
      if (focusToggle) toggle.focus();
    }
  }
  if (toggle) toggle.addEventListener("click", function () {
    var open = doc.body.classList.toggle("nav-open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  });
  /* como en la web: se cierra al tocar fuera del panel o al elegir una opción; además, con Escape */
  doc.addEventListener("click", function (e) {
    if (!doc.body.classList.contains("nav-open") || e.target.closest("#navToggle")) return;
    if (!e.target.closest(".nav-links") || e.target.closest(".nav-links a")) closeMenu(false);
  });
  doc.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(true); });

  /* ---------- Letras: se parte el título en letras (el lector de pantalla lee la palabra entera) ---------- */
  var title = hero.querySelector(".hx-title");
  var letters = [];
  if (title) {
    title.setAttribute("aria-label", title.textContent.replace(/\s+/g, " ").trim());
    title.querySelectorAll(".hx-word").forEach(function (w) {
      var txt = w.textContent;
      w.textContent = "";
      w.setAttribute("aria-hidden", "true");
      for (var i = 0; i < txt.length; i++) {
        var s = doc.createElement("span");
        s.className = "hx-letter";
        s.textContent = txt[i];
        w.appendChild(s);
        letters.push(s);
      }
    });
  }

  /* ---------- Intro ---------- */
  var sky = hero.querySelector(".hx-sky");
  var land = hero.querySelector(".hx-land");
  var dog = hero.querySelector(".hx-dog");
  var ribbon = hero.querySelector(".hx-ribbon__path");
  var ui = [].slice.call(hero.querySelectorAll(".hx-eyebrow, .hx-btn"));
  var EASE_OUT = "cubic-bezier(.16,1,.3,1)";
  var EASE_IO = "cubic-bezier(.65,0,.35,1)";

  function settle() {           // estado final sin animación
    hero.classList.remove("js-intro");
  }

  function anim(el, frames, opts) {
    if (!el || !el.animate) return null;
    opts.fill = "both";
    return el.animate(frames, opts);
  }

  function playIntro() {
    if (REDUCED || !hero.animate) { settle(); return; }
    var T0 = 80;
    // escena
    anim(sky, [{ scale: "1.08" }, { scale: "1" }], { duration: 2200, delay: T0, easing: EASE_OUT });   // el cielo ya se ve desde el inicio
    // el escenario entero (paisaje + perro) aparece como un solo bloque: sin ver una capa a través de la otra
    anim(hero.querySelector(".hx-stage"), [{ opacity: 0, scale: "1.045" }, { opacity: 1, scale: "1" }], { duration: 1700, delay: T0, easing: EASE_OUT });
    anim(hero.querySelector(".hx-ui"), [{ opacity: 0 }, { opacity: 1 }], { duration: 1400, delay: T0 + 300, easing: "ease-out" });
    // letras: suben desde la línea base, escalonadas, con un desenfoque que se aclara
    var L0 = T0 + 750;
    letters.forEach(function (s, i) {
      anim(s, [
        { opacity: 0, translate: "0 .62em", filter: "blur(.06em)" },
        { opacity: 1, translate: "0 0", filter: "blur(0)" }
      ], { duration: 1150, delay: L0 + i * 48, easing: EASE_OUT });
    });
    // cinta dorada: se dibuja de abajo a la izquierda hacia la derecha
    var R0 = L0 + letters.length * 48 + 250;
    anim(ribbon, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1900, delay: R0, easing: EASE_IO });
    // botones
    var B0 = R0 + 900;
    ui.forEach(function (el, i) {
      anim(el, [{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }], { duration: 900, delay: B0 + i * 120, easing: EASE_OUT });
    });
    // al terminar, se quita el estado inicial (las animaciones quedan en su valor final)
    setTimeout(settle, B0 + ui.length * 120 + 1000);
  }

  // Arranca cuando el perro y el paisaje ya están decodificados (sin parpadeos a medio cargar)
  function ready(img) {
    if (!img) return Promise.resolve();
    if (img.decode) return img.decode().catch(function () {});
    return img.complete ? Promise.resolve() : new Promise(function (r) { img.onload = img.onerror = r; });
  }
  // La escena solo aparece cuando la pestaña está a la vista y el perro y el paisaje están listos:
  // en una pestaña en segundo plano Chrome no decodifica la imagen del perro, y si la intro arranca
  // igual se ve el paisaje (con el relleno de detrás del perro) sin el perro encima.
  var started = false, imgsReady = false;
  // Entrada con huella (intro-huella.js): la portada espera a que la huella empiece a crecer, para que
  // las letras y la cinta se vean subir a través de ella. Si la entrada falla, a los 4,5 s arranca igual.
  var esperaHuella = doc.documentElement.classList.contains("intro-huella");
  doc.addEventListener("introhuella:revela", function () { esperaHuella = false; start(); });
  setTimeout(function () { if (esperaHuella) { esperaHuella = false; start(); } }, 4500);
  function start() {
    if (started || !imgsReady || esperaHuella) return;
    if (doc.hidden) {
      doc.addEventListener("visibilitychange", function again() {
        if (doc.hidden) return;
        doc.removeEventListener("visibilitychange", again);
        start();
      });
      return;
    }
    started = true; playIntro(); loadSky();
  }
  Promise.all([ready(dog), ready(land)]).then(function () { imgsReady = true; start(); });
  // tope de seguridad: solo si las dos imágenes ya cargaron (nunca mostrar el paisaje sin el perro)
  setTimeout(function () { if (dog && land && dog.complete && land.complete && dog.naturalWidth && land.naturalWidth) { imgsReady = true; start(); } }, 4000);

  /* ---------- Cielo en video (bucle) ----------
     Formato: el primero que el navegador pueda reproducir, de más liviano a más pesado: AV1 → HEVC → H.264
     (HEVC es para Safari en equipos sin AV1 por chip: iPhone hasta el 15 normal, Mac M1/M2).
     Tamaño: 1080 si el cielo (recortado con cover) pide más de 1400 píxeles reales de ancho, lo que
     incluye a todos los teléfonos en vertical. Excepción: H.264 en pantallas angostas se queda en 720,
     porque pesa 1,48 MB y gastaría datos móviles. Con «ahorro de datos» no se baja: queda la foto fija. */
  var video = doc.getElementById("hxSky");
  var CODECS = [
    { id: "av1",  t: 'av01.0.08M.08' },
    { id: "hevc", t: 'hvc1.1.6.L120.90' },
    { id: "h264", t: 'avc1.640028' }
  ];
  function saveData() {
    var c = navigator.connection;
    return !!((c && c.saveData) || (mm && mm("(prefers-reduced-data: reduce)").matches));
  }
  function skySize() {
    var r = sky.getBoundingClientRect();
    return Math.max(r.width, r.height * 16 / 9) * (window.devicePixelRatio || 1) > 1400 ? 1080 : 720;
  }
  function loadSky() {
    if (!video || REDUCED || saveData()) return;      // sin video: queda el cielo fijo (póster)
    var size = skySize(), narrow = window.innerWidth < 768;
    var srcs = CODECS.filter(function (c) {
      return video.canPlayType && video.canPlayType('video/mp4; codecs="' + c.t + '"') !== "";
    }).map(function (c) {
      return "assets/video/nubes-" + ((c.id === "h264" && narrow) ? 720 : size) + "-" + c.id + ".mp4";
    });
    playSky(srcs);
  }
  function playSky(srcs) {
    var i = 0;
    function tryNext() {
      if (i >= srcs.length) return;                 // sin video: queda el cielo fijo (póster)
      video.src = srcs[i++] + "?v=2";
      video.load();
    }
    video.addEventListener("error", tryNext);
    video.addEventListener("playing", function once() {
      video.removeEventListener("playing", once);
      // se muestra cuando ya hay un cuadro pintado (sin destello negro)
      var show = function () { sky.classList.add("is-playing"); };
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(show); else setTimeout(show, 60);
    });
    video.addEventListener("canplay", function () { if (heroVisible && !doc.hidden) video.play().catch(function () {}); });
    // si el navegador lo pausa por su cuenta con la portada a la vista (pasó 2 de ~30 veces en pruebas
    // sin causa en este código), se reanuda; como mucho 3 veces, para no pelear con un ahorro de energía
    var resumes = 0;
    video.addEventListener("pause", function () {
      // el evento llega después (en otra tarea): las pausas de esta página ya se descartan porque solo
      // ocurren con la portada fuera de pantalla o la pestaña oculta
      if (!heroVisible || doc.hidden || resumes >= 3) return;
      resumes++;
      setTimeout(function () { if (video.paused && heroVisible && !doc.hidden) video.play().catch(function () {}); }, 400);
    });
    tryNext();
  }

  // pausa el video fuera de pantalla o con la pestaña oculta
  var heroVisible = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (en) {
      heroVisible = en[0].isIntersecting;
      if (!video || !video.src) return;
      if (heroVisible && !doc.hidden) video.play().catch(function () {}); else video.pause();
    }, { threshold: 0.01 }).observe(hero);
  }
  doc.addEventListener("visibilitychange", function () {
    if (!video || !video.src) return;
    if (doc.hidden) video.pause(); else if (heroVisible) video.play().catch(function () {});
  });

  /* ---------- Profundidad con el cursor (solo mouse) ---------- */
  if (FINE && !REDUCED) {
    var tx = 0, ty = 0, x = 0, y = 0, vx = 0, vy = 0, raf = 0;
    var K = 0.055, D = 0.82;            // resorte suave, sin rebote visible
    function step() {
      vx = (vx + (tx - x) * K) * D;
      vy = (vy + (ty - y) * K) * D;
      x += vx; y += vy;
      hero.style.setProperty("--mx", x.toFixed(4));
      hero.style.setProperty("--my", y.toFixed(4));
      if (Math.abs(tx - x) + Math.abs(ty - y) + Math.abs(vx) + Math.abs(vy) > 0.0005) raf = requestAnimationFrame(step);
      else raf = 0;
    }
    function kick() { if (!raf) raf = requestAnimationFrame(step); }
    window.addEventListener("pointermove", function (e) {
      if (!heroVisible || e.pointerType !== "mouse") return;
      var r = hero.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    }, { passive: true });
    doc.documentElement.addEventListener("mouseleave", function () { tx = 0; ty = 0; kick(); });
  }
})();
