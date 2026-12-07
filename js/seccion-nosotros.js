/* ============================================================
   Nosotros — Animal Medical Center (prototipo)
   #7 de la investigación: foto viva dentro del titular y trazo dorado dibujado en vivo (DrawSVG).
   - El titular no usa data-sc-titulo: la ventanita necesita mover palabras sueltas, y el SplitText de la base
     rehace el HTML del titular. Aquí se anima a mano con la misma sensación de la base: cada renglón sube desde
     su máscara (1,05 s, expo.out, 0,09 s entre renglones, al llegar al 88 % de la pantalla).
   - Luego las palabras de ese renglón se separan y la ventanita se abre entre «tu» y «mascota» (solo transform:
     el hueco ya está reservado en el CSS, sin saltos de alto). Después se dibuja el trazo dorado bajo «la familia».
   - Con mouse, la foto de la ventanita se desplaza apenas dentro de su marco (foto viva). El texto no se toca.
   Sin JS, sin GSAP o con «reducir movimiento»: ventanita abierta y trazo completo desde el inicio.
   ============================================================ */
(function () {
  "use strict";
  var w = window, doc = document;
  var sec = doc.getElementById("nosotros");
  if (!sec) return;
  var titulo = sec.querySelector(".no-titulo");
  var mm = w.matchMedia;
  var REDUCED = !!(mm && mm("(prefers-reduced-motion: reduce)").matches);
  var FINE = !!(mm && mm("(hover: hover) and (pointer: fine)").matches);
  var gsap = w.gsap, ST = w.ScrollTrigger, Draw = w.DrawSVGPlugin;
  if (!gsap || !ST || REDUCED || !titulo) return;
  gsap.registerPlugin(ST);
  if (Draw) gsap.registerPlugin(Draw);

  var masks = [].slice.call(titulo.querySelectorAll(".no-m"));
  var words = masks.map(function (m) { return m.firstElementChild; });
  var pill = titulo.querySelector(".no-ventana");
  var foto = pill && pill.querySelector(".no-ventana__img");
  var path = titulo.querySelector(".no-trazo__path");

  // Estado inicial (solo con movimiento): palabras bajo su máscara, ventanita cerrada, trazo sin dibujar.
  // Se pone recién al crear el disparador (con las fuentes listas o a los 1,5 s): si las fuentes no llegan,
  // el titular nunca queda escondido.
  function esconder() {
    titulo.classList.add("is-anima");
    gsap.set(words, { yPercent: 118 });
    if (pill) gsap.set(pill, { scale: 0 });
    if (foto) gsap.set(foto, { scale: 1.35 });
    if (path && Draw) gsap.set(path, { drawSVG: "0%" });
  }

  // Renglones según el ancho actual: se agrupan las máscaras por su altura en pantalla
  function renglones() {
    var out = [], tops = [];
    masks.forEach(function (m) {
      var t = Math.round(m.getBoundingClientRect().top);
      var i = -1;
      for (var k = 0; k < tops.length; k++) if (Math.abs(tops[k] - t) < 4) { i = k; break; }
      if (i < 0) { tops.push(t); out.push([]); i = out.length - 1; }
      out[i].push(m);
    });
    return out;
  }

  var jugado = false, st = null;
  function play() {
    if (jugado) return;
    jugado = true;
    if (st) st.kill();
    var lines = renglones();
    var tl = gsap.timeline({
      onComplete: function () {
        titulo.classList.remove("is-anima");
        gsap.set(masks, { clearProps: "transform" });
        gsap.set(words, { clearProps: "transform" });
        if (pill) gsap.set(pill, { clearProps: "transform" });
      }
    });
    lines.forEach(function (ln, i) {
      tl.to(ln.map(function (m) { return m.firstElementChild; }), { yPercent: 0, duration: 1.05, ease: "expo.out" }, i * 0.09);
    });

    var abre = 0;
    if (pill) {
      // renglón de la ventanita y palabras a cada lado
      // (la ventanita está en escala 0: se mide con offsetTop/offsetHeight, que no ven el transform)
      var cy = pill.offsetTop + pill.offsetHeight / 2;
      var fila = -1, izq = [], der = [];
      lines.forEach(function (ln, i) {
        var t = ln[0].offsetTop, b = t + ln[0].offsetHeight;
        if (cy >= t && cy <= b) fila = i;
      });
      if (fila >= 0) lines[fila].forEach(function (m) {
        if (pill.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_PRECEDING) izq.push(m); else der.push(m);
      });
      // cuánto se cierra: el hueco entre la palabra de la izquierda y la de la derecha, menos un espacio normal
      var d = 0;
      if (izq.length && der.length) {
        var a = izq[izq.length - 1], b2 = der[0];
        var hueco = b2.offsetLeft - (a.offsetLeft + a.offsetWidth);
        var espacio = masks[1].offsetLeft - (masks[0].offsetLeft + masks[0].offsetWidth);
        d = Math.max(0, (hueco - espacio) / 2);
      } else {
        d = pill.offsetWidth / 2;
      }
      if (izq.length) gsap.set(izq, { x: d });
      if (der.length) gsap.set(der, { x: -d });
      abre = Math.max(0, fila) * 0.09 + 0.5;
      if (izq.length + der.length) tl.to(izq.concat(der), { x: 0, duration: 0.95, ease: "expo.inOut" }, abre);
      tl.to(pill, { scale: 1, duration: 0.95, ease: "expo.inOut" }, abre);
      if (foto) tl.to(foto, { scale: 1, duration: 1.8, ease: "power2.out" }, abre + 0.1);
    }
    if (path && Draw) tl.to(path, { drawSVG: "100%", duration: 1.5, ease: "power2.inOut" }, abre + 0.7);
  }

  var creado = false;
  function crear() {
    if (creado) return;
    creado = true;
    esconder();
    st = ST.create({ trigger: titulo, start: "top 88%", onEnter: play, onEnterBack: play, onLeave: play });
    // si la página ya cargó más abajo del titular, se muestra de una vez
    if (st.scroll() > st.start) play();
  }
  var fuentes = doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve();
  Promise.race([fuentes, new Promise(function (r) { setTimeout(r, 1500); })]).then(crear);

  // Foto viva: con mouse, la foto se desplaza apenas dentro de la ventanita
  if (FINE && foto) {
    var qx = gsap.quickTo(foto, "xPercent", { duration: 0.9, ease: "power3.out" });
    var qy = gsap.quickTo(foto, "yPercent", { duration: 0.9, ease: "power3.out" });
    sec.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      var r = sec.getBoundingClientRect();
      qx(-((e.clientX - r.left) / r.width - 0.5) * 8);
      qy(-((e.clientY - r.top) / r.height - 0.5) * 8);
    });
    sec.addEventListener("pointerleave", function () { qx(0); qy(0); });
  }
})();
