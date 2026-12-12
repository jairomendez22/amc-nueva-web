/* ==========================================================================
   Fondo vivo · arranque (script clásico con defer, sin dependencias)
   Decide si vale la pena y, después de la huella de entrada, carga la escena
   de Three.js (assets/js/efectos/fondo-vivo-escena.js) con import() dinámico.
   No carga nada si: «reducir movimiento», ahorro de datos o sin WebGL.
   ========================================================================== */
(function () {
  "use strict";
  var html = document.documentElement;
  // document.currentScript solo existe mientras corre este script: se guarda ya
  var src = (document.currentScript && document.currentScript.src) || new URL("assets/js/efectos/fondo-vivo.js", location.href).href;

  var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  if (mq && mq.matches) return;
  var con = navigator.connection;
  if (con && con.saveData) return;

  // ¿Hay WebGL? (prueba barata; el contexto se suelta enseguida)
  try {
    var t = document.createElement("canvas");
    var g = t.getContext("webgl2") || t.getContext("webgl");
    if (!g) return;
    var lose = g.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
  } catch (e) { return; }

  var secciones = document.querySelectorAll(".sv, .pq, .sc, .pi");
  if (!secciones.length) return;

  var arrancado = false;
  function arrancar() {
    if (arrancado) return;
    arrancado = true;
    import(new URL("fondo-vivo-escena.js?v=3", src).href)
      .then(function (m) { m.iniciar(secciones); })
      .catch(function (e) { if (window.console) console.warn("[fondo-vivo] no cargó:", e); });
  }

  // Esperar a que la portada esté lista: después de la huella y en un momento libre
  function cuandoLibre() {
    if ("requestIdleCallback" in window) requestIdleCallback(arrancar, { timeout: 1500 });
    else setTimeout(arrancar, 300);
  }
  if (html.classList.contains("intro-huella")) {
    document.addEventListener("introhuella:revela", function () { setTimeout(cuandoLibre, 1300); }, { once: true });
    setTimeout(cuandoLibre, 6000);              // red de seguridad si el evento nunca llega
  } else if (document.readyState === "complete") {
    cuandoLibre();
  } else {
    window.addEventListener("load", cuandoLibre, { once: true });
  }
})();
