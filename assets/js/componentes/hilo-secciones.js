/* ============================================================
   Hilo dorado lateral (#9 de la investigación) — Animal Medical Center (prototipo)
   - Arma la lista con las secciones de la página que tengan [data-hilo="Nombre"].
   - La curvita dorada se ubica a la altura de la sección activa; al pasar el mouse por un número
     viaja hacia él, y al salir vuelve a la activa.
   - Interpolación simple de la curva (sin MorphSVG). Con «reducir movimiento», la curva salta sin animar.
   - Solo PC (lo decide el CSS); aparece cuando el hero ya salió de pantalla.
   ============================================================ */
(function () {
  "use strict";
  var doc = document, w = window;
  var nav = doc.getElementById("hiloSecciones");
  var secciones = [].slice.call(doc.querySelectorAll("[data-hilo]"));
  if (!nav || secciones.length < 2) return;
  var mm = w.matchMedia;
  var REDUCED = !!(mm && mm("(prefers-reduced-motion: reduce)").matches);
  var gsap = w.gsap;

  var svgNS = "http://www.w3.org/2000/svg";
  var svg = doc.createElementNS(svgNS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = '<defs><linearGradient id="hsOro" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#DDBB63"/><stop offset=".5" stop-color="#B8903C"/><stop offset="1" stop-color="#8E6C28"/></linearGradient></defs>';
  var hilo = doc.createElementNS(svgNS, "path");
  hilo.setAttribute("class", "hs__hilo");
  svg.appendChild(hilo);
  nav.appendChild(svg);

  var lista = doc.createElement("ol");
  lista.className = "hs__lista";
  var items = secciones.map(function (s, i) {
    var li = doc.createElement("li"), a = doc.createElement("a");
    li.className = "hs__item";
    a.className = "hs__link";
    a.href = "#" + s.id;
    var num = (i + 1 < 10 ? "0" : "") + (i + 1);
    a.innerHTML = '<span class="hs__punto"></span><span class="hs__nombre"><span class="hs__num">' + num + "</span>" + s.getAttribute("data-hilo") + "</span>";
    a.setAttribute("aria-label", s.getAttribute("data-hilo"));
    li.appendChild(a);
    lista.appendChild(li);
    return li;
  });
  nav.appendChild(lista);
  nav.classList.add("is-ready");

  // posiciones: los números se reparten a lo alto del hilo
  var H = 0, X = 6, AMP = 8;          // x del hilo (pasa por los puntos) y cuánto se curva
  function yDe(i) { return H * (0.06 + 0.88 * (i / (items.length - 1))); }
  function dibujar(y) {                // una curvita suave centrada en y
    var a = Math.max(0, y - 34), b = Math.min(H, y + 34);
    hilo.setAttribute("d",
      "M " + X + " 0 L " + X + " " + a.toFixed(1) +
      " C " + X + " " + (y - 16).toFixed(1) + ", " + (X + AMP) + " " + (y - 12).toFixed(1) + ", " + (X + AMP) + " " + y.toFixed(1) +
      " C " + (X + AMP) + " " + (y + 12).toFixed(1) + ", " + X + " " + (y + 16).toFixed(1) + ", " + X + " " + b.toFixed(1) +
      " L " + X + " " + H);
  }
  var estado = { y: 0 }, activa = 0, tween = null;
  function irA(i, instante) {
    var y = yDe(i);
    if (tween) tween.kill();
    if (instante || REDUCED || !gsap) { estado.y = y; dibujar(y); return; }
    tween = gsap.to(estado, { y: y, duration: 0.6, ease: "elastic.out(1, 0.75)", onUpdate: function () { dibujar(estado.y); } });
  }
  function medir() {
    H = nav.getBoundingClientRect().height;
    items.forEach(function (li, i) { li.style.top = yDe(i) + "px"; });
    irA(activa, true);
  }

  function marcar(i) {
    if (i === activa && items[i].classList.contains("is-activa")) return;
    activa = i;
    items.forEach(function (li, k) {
      li.classList.toggle("is-activa", k === i);
      var a = li.firstChild;
      if (k === i) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    irA(i);
  }

  // sección activa: la que cruza la línea del 40 % de la pantalla
  function activaPorScroll() {
    var linea = w.innerHeight * 0.4, cual = 0;
    secciones.forEach(function (s, i) { if (s.getBoundingClientRect().top <= linea) cual = i; });
    return cual;
  }
  var hero = doc.querySelector(".hx");
  var sv = doc.getElementById("servicios");
  function servFijado() {             // servicios en modo horizontal y fijado en pantalla
    if (!sv || !sv.classList.contains("sv--h")) return false;
    var r = sv.getBoundingClientRect();
    return r.top <= 1 && r.bottom >= w.innerHeight - 1;
  }
  function alScroll() {
    var visible = (!hero || hero.getBoundingClientRect().bottom < w.innerHeight * 0.35) && !servFijado();
    nav.classList.toggle("is-visible", visible);
    marcar(activaPorScroll());
  }
  var pend = false;
  w.addEventListener("scroll", function () {
    if (pend) return; pend = true;
    requestAnimationFrame(function () { pend = false; alScroll(); });
  }, { passive: true });
  w.addEventListener("resize", medir);

  // al pasar el mouse por un número, la curvita viaja hacia él
  items.forEach(function (li, i) {
    li.addEventListener("pointerenter", function () { irA(i); });
    li.addEventListener("pointerleave", function () { irA(activa); });
    li.firstChild.addEventListener("focus", function () { irA(i); });
    li.firstChild.addEventListener("blur", function () { irA(activa); });
  });

  medir();
  alScroll();
})();
