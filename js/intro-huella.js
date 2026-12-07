/* ============================================================
   Entrada con huella — paso 2 (defer). Animal Medical Center (prototipo)
   La huella dorada ya pisó (CSS). Cuando la portada está lista (perro y paisaje decodificados; mínimo
   0,7 s, máximo 2,6 s) la huella crece y el papel se abre con su forma hasta dejar ver toda la página.
   Avisa a la portada con el evento "introhuella:revela" (allí empiezan las letras y la cinta) y al final
   "introhuella:fin". Tocar, hacer clic, mover la rueda o una tecla la adelantan. Sin dependencias.
   - Una vez que crece ya no se corta: con el trackpad llegan decenas de eventos de rueda seguidos y cortarla
     al segundo evento la hacía desaparecer de golpe (parecía que no había huella).
   - Pestaña abierta en segundo plano: espera a que se vea (antes se terminaba sola y no se veía la huella).
   ============================================================ */
(function () {
  "use strict";
  var doc = document, w = window, html = doc.documentElement;
  var el = doc.getElementById("introHuella");
  if (!el) return;
  if (!html.classList.contains("intro-huella")) { el.parentNode.removeChild(el); return; }
  el.style.animation = "none";                    // el JS toma el control: se quita la red de seguridad

  var hueco = doc.getElementById("ihHueco");      // hueco del papel (máscara)
  var oro = doc.getElementById("ihOro");          // huella dorada encima
  var S0 = 4.6;                                   // 4,6 px por unidad: huella de ~120 px (igual que el HTML)
  var PAD_Y = 21.4;                               // centro de la almohadilla grande (unidades de la huella)
  var fase = "espera", revelada = false;

  function escalaFinal() {                        // la almohadilla grande cubre toda la pantalla
    return Math.max(w.innerWidth / 10.5, w.innerHeight / 7.2) * 1.12;
  }
  function pose(g, s, py) { g.setAttribute("transform", "scale(" + s.toFixed(3) + ") translate(-16 " + (-py).toFixed(3) + ")"); }
  function ease(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }   // cúbica de entrada y salida

  function terminar() {
    if (fase === "fin") return;
    fase = "fin";
    if (el.parentNode) el.parentNode.removeChild(el);
    html.classList.remove("intro-huella");
    doc.dispatchEvent(new CustomEvent("introhuella:fin"));
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (ev) { w.removeEventListener(ev, adelantar, true); });
  }

  var DUR = 1150;
  function crecer(dur) {
    if (fase === "crece" || fase === "fin") return;
    fase = "crece";
    DUR = dur || DUR;
    if (!revelada) { revelada = true; doc.dispatchEvent(new CustomEvent("introhuella:revela")); }
    var sFin = escalaFinal(), ini = 0, razon = sFin / S0;
    pose(hueco, S0, 16);                          // el hueco aparece justo debajo de la huella dorada
    function paso(now) {
      if (fase !== "crece") return;
      if (!ini) ini = now;                        // cuenta desde el primer cuadro que de verdad se pinta
      var p = Math.min(1, (now - ini) / DUR), e = ease(p);
      var s = S0 * Math.pow(razon, e);            // zoom geométrico: se siente parejo
      var py = 16 + (PAD_Y - 16) * e;             // el centro va hacia la almohadilla grande
      pose(hueco, s, py); pose(oro, s, py);
      oro.style.opacity = String(Math.max(0, 1 - p / 0.22));   // el oro se desvanece y se ve la página
      if (p < 1) requestAnimationFrame(paso); else terminar();
    }
    requestAnimationFrame(paso);
  }

  // adelantar: si aún espera, crece ya y más rápido (600 ms). Si ya crece, se deja terminar (dura ≤ 1,15 s).
  function adelantar() {
    if (fase === "espera") crecer(600);
  }
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach(function (ev) { w.addEventListener(ev, adelantar, { capture: true, passive: true }); });

  // esperar a que la portada esté lista (mínimo 0,7 s para que la huella alcance a pisar; máximo 2,6 s)
  function lista(img) {
    if (!img) return Promise.resolve();
    if (img.decode) return img.decode().catch(function () {});
    return img.complete ? Promise.resolve() : new Promise(function (r) { img.onload = img.onerror = r; });
  }
  var listaPortada = Promise.all([lista(doc.querySelector(".hx-dog")), lista(doc.querySelector(".hx-land"))]);
  function arrancar() {
    var minimo = new Promise(function (r) { setTimeout(r, 700); });
    Promise.all([listaPortada, minimo]).then(function () { crecer(); });
    setTimeout(function () { crecer(); }, 2600);
  }
  if (!doc.hidden) arrancar();
  else {
    // pestaña en segundo plano: la huella espera; al verse, vuelve a pisar y sigue como siempre
    doc.addEventListener("visibilitychange", function alVer() {
      if (doc.hidden || fase !== "espera") return;
      doc.removeEventListener("visibilitychange", alVer);
      var pisa = el.querySelector(".ih__pisa");
      if (pisa && pisa.getAnimations) pisa.getAnimations().forEach(function (a) { a.currentTime = 0; a.play(); });
      arrancar();
    });
  }
})();
