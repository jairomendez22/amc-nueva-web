/* ============================================================
   Contacto con agenda — Animal Medical Center (prototipo)
   #4 de la investigación: pastilla «Agendar / Escribir» con resorte, atajos Hoy / Mañana / Sábado,
   14 días con un selector azul que viaja (GSAP Flip local) y un pase dorado con la solicitud.
   - No hay horarios «disponibles»: la web no conoce la agenda. Se arma una SOLICITUD y la clínica confirma.
   - El horario de cada día se lee del texto de [data-cfg] (el panel de la clínica puede cambiarlo).
   - Los datos no salen del navegador hasta que la persona toca «Enviar por WhatsApp».
   - Sin GSAP o con «reducir movimiento»: todo funciona igual, con cambios instantáneos.
   ============================================================ */
(function () {
  "use strict";
  var doc = document, w = window;
  var sec = doc.getElementById("contacto");
  if (!sec || !doc.querySelector) return;

  var mm = w.matchMedia;
  var REDUCED = !!(mm && mm("(prefers-reduced-motion: reduce)").matches);
  var gsap = w.gsap, Flip = w.Flip;
  if (gsap && Flip) gsap.registerPlugin(Flip);
  var ANIM = !!(gsap && Flip && !REDUCED);

  var datosDemo = {};
  function whatsapp() {
    var enlace = doc.querySelector("#pie .pi-wa");
    return (enlace || doc.getElementById("co-msg")).getAttribute(enlace ? "href" : "action").split("?")[0];
  }
  var DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  var DIAS3 = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  var MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

  var agenda = doc.getElementById("co-agenda");
  var form = doc.getElementById("co-form");
  var zona = doc.getElementById("co-pase-zona");
  var pase = doc.getElementById("co-pase");
  var diasBox = doc.getElementById("co-dias");
  var atajosBox = doc.getElementById("co-atajos");
  var fecha = doc.getElementById("co-fecha");
  var notaPref = doc.getElementById("co-nota-pref");
  if (!agenda || !form || !diasBox) return;

  sec.classList.add("co--js");
  form.hidden = false;

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function q(sel, root) { return (root || sec).querySelector(sel); }
  function qa(sel, root) { return Array.prototype.slice.call((root || sec).querySelectorAll(sel)); }

  /* ---------- Horario real de un día (texto de data-cfg) ---------- */
  function claveHorario(d) { var n = d.getDay(); return n === 6 ? "horario_sab" : n === 0 ? "horario_dom" : "horario_lv"; }
  function horarioDe(d) {
    var el = doc.querySelector('#pie [data-cfg="' + claveHorario(d) + '"]');
    return el ? el.textContent.replace(/\s+/g, " ").trim() : datosDemo[claveHorario(d)] || "";
  }
  function horaCierre(txt) {                       // minutos de la última hora escrita («08:00 – 13:00» → 780)
    var m = txt.match(/(\d{1,2})[:h.](\d{2})/g);
    if (!m) return null;
    var p = m[m.length - 1].match(/(\d{1,2})[:h.](\d{2})/);
    return (+p[1]) * 60 + (+p[2]);
  }
  function estaCerrado(txt) { return /cerrad/i.test(txt); }
  function soloManana(txt) { var c = horaCierre(txt); return c !== null && c <= 13 * 60; }

  /* ---------- Los 14 días ---------- */
  var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  var ahoraMin = new Date().getHours() * 60 + new Date().getMinutes();
  var dias = [];
  for (var i = 0; i < 14; i++) {
    var d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i);
    dias.push(d);
  }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function nombreLargo(d) { return DIAS[d.getDay()] + " " + d.getDate() + " de " + MESES[d.getMonth()]; }

  function disponible(idx) {                        // solo «cerrado» o que hoy ya haya pasado la hora de cierre
    var txt = horarioDe(dias[idx]);
    if (estaCerrado(txt)) return false;
    if (idx === 0) { var c = horaCierre(txt); if (c !== null && ahoraMin >= c) return false; }
    return true;
  }

  var labels = [];
  dias.forEach(function (d, idx) {
    var lab = doc.createElement("label");
    lab.className = "co-dia";
    var inp = doc.createElement("input");
    inp.type = "radio"; inp.name = "co-dia"; inp.value = iso(d);
    inp.setAttribute("aria-label", cap(nombreLargo(d)) + (idx === 0 ? " (hoy)" : idx === 1 ? " (mañana)" : ""));
    var s1 = doc.createElement("span"); s1.className = "co-dia__sem"; s1.textContent = idx === 0 ? "hoy" : DIAS3[d.getDay()];
    var s2 = doc.createElement("span"); s2.className = "co-dia__num"; s2.textContent = d.getDate();
    s1.setAttribute("aria-hidden", "true"); s2.setAttribute("aria-hidden", "true");
    lab.appendChild(inp); lab.appendChild(s1); lab.appendChild(s2);
    diasBox.appendChild(lab);
    labels.push(lab);
  });

  /* Atajos: Hoy, Mañana y el próximo sábado (que no sea hoy ni mañana) */
  var idxSab = -1;
  for (var k = 2; k < dias.length; k++) { if (dias[k].getDay() === 6) { idxSab = k; break; } }
  var atajos = [
    { idx: 0, txt: "Hoy" },
    { idx: 1, txt: "Mañana" },
    { idx: idxSab, txt: "Sábado" }
  ].filter(function (a) { return a.idx >= 0; });
  var botonesAtajo = atajos.map(function (a) {
    var b = doc.createElement("button");
    b.type = "button"; b.className = "co-atajo";
    var dd = dias[a.idx];
    b.innerHTML = "<span></span><small></small>";
    b.firstChild.textContent = a.txt;
    b.lastChild.textContent = dd.getDate() + " " + MESES[dd.getMonth()].slice(0, 3);
    b.setAttribute("aria-label", a.txt + ", " + nombreLargo(dd));
    b.addEventListener("click", function () { elegirDia(a.idx, true); });
    atajosBox.appendChild(b);
    return { el: b, idx: a.idx };
  });

  /* ---------- Selector azul que viaja (Flip) ---------- */
  var selDia = doc.createElement("span"); selDia.className = "co-dia__sel"; selDia.setAttribute("aria-hidden", "true");
  function mover(ind, destino, opciones) {
    if (ind.parentNode === destino) return;
    if (!ANIM || !ind.parentNode) { destino.insertBefore(ind, destino.firstChild); return; }
    var st = Flip.getState(ind);
    destino.insertBefore(ind, destino.firstChild);
    Flip.from(st, Object.assign({ duration: 0.62, ease: "back.out(1.5)" }, opciones || {}));
  }
  function verEnFila(lab) {                         // solo mueve la fila de días, nunca la página
    if (diasBox.scrollWidth <= diasBox.clientWidth + 1) return;
    var izq = lab.offsetLeft - diasBox.offsetLeft - 4;
    var der = izq + lab.offsetWidth + 8;
    var x = diasBox.scrollLeft;
    if (izq < x) x = izq; else if (der > x + diasBox.clientWidth) x = der - diasBox.clientWidth;
    if (x !== diasBox.scrollLeft) {
      if (diasBox.scrollTo) diasBox.scrollTo({ left: x, behavior: ANIM ? "smooth" : "auto" }); else diasBox.scrollLeft = x;
    }
  }

  var diaActual = -1;
  function elegirDia(idx, desdeAtajo) {
    var lab = labels[idx]; if (!lab) return;
    var inp = lab.querySelector("input");
    if (inp.disabled) return;
    inp.checked = true;
    diaActual = idx;
    verEnFila(lab);
    mover(selDia, lab);
    botonesAtajo.forEach(function (b) { b.el.classList.toggle("is-activo", b.idx === idx); b.el.setAttribute("aria-pressed", b.idx === idx ? "true" : "false"); });
    actualizarHorario();
    if (desdeAtajo && inp.focus) { try { inp.focus({ preventScroll: true }); } catch (e) { inp.focus(); } }
  }
  labels.forEach(function (lab, idx) {
    lab.querySelector("input").addEventListener("change", function () { elegirDia(idx, false); });
  });

  /* ---------- Horario del día y preferencia (fin de semana: solo mañana) ---------- */
  var prefTarde = q('input[name="co-pref"][value="tarde"]');
  function actualizarHorario() {
    if (diaActual < 0) return;
    var d = dias[diaActual], txt = horarioDe(d);
    fecha.textContent = cap(nombreLargo(d));
    var solo = soloManana(txt);
    if (prefTarde) {
      prefTarde.disabled = solo;
      if (solo && prefTarde.checked) q('input[name="co-pref"][value="manana"]').checked = true;
    }
    if (notaPref) {
      notaPref.hidden = !solo;
      if (solo) notaPref.textContent = "Para esta fecha solo puedes elegir la mañana.";
    }
  }
  /* si el panel de la clínica cambia un horario (config.js), se actualiza al instante */
  if (w.MutationObserver) {
    var obs = new MutationObserver(function () { actualizarDisponibles(); actualizarHorario(); });
    qa("#pie [data-cfg^=horario_]", doc).forEach(function (el) { obs.observe(el, { childList: true, characterData: true, subtree: true }); });
  }
  function actualizarDisponibles() {
    labels.forEach(function (lab, idx) {
      var ok = disponible(idx);
      lab.querySelector("input").disabled = !ok;
      lab.title = ok ? "" : "Ese día no atendemos";
    });
    botonesAtajo.forEach(function (b) { b.el.disabled = !disponible(b.idx); });
    if (diaActual >= 0 && !disponible(diaActual)) { diaActual = -1; elegirPrimero(); }
  }
  function elegirPrimero() {
    for (var j = 0; j < labels.length; j++) { if (disponible(j)) { elegirDia(j, false); return; } }
  }
  actualizarDisponibles();
  elegirPrimero();

  // La demo de la agenda se sirve por separado, sin el pie.
  if (!doc.querySelector("#pie") && w.fetch) {
    fetch("data/contenido.json").then(function (r) { return r.ok ? r.json() : {}; }).then(function (datos) {
      datosDemo = datos;
      actualizarDisponibles();
      actualizarHorario();
    }).catch(function () { /* El portal de citas permanece disponible. */ });
  }

  /* ---------- Pastilla «Agendar consulta / Escribir directo» ---------- */
  var ops = qa(".co-modo__op");
  var indModo = doc.createElement("span"); indModo.className = "co-modo__ind"; indModo.setAttribute("aria-hidden", "true");
  function modoActual() { var c = q('input[name="co-modo"]:checked'); return c ? c.value : "agenda"; }
  function aplicarModo(animar) {
    var m = modoActual();
    agenda.setAttribute("data-modo", m);
    var op = ops.filter(function (o) { return o.querySelector("input").checked; })[0];
    if (op) mover(indModo, op, { duration: 0.58, ease: "back.out(1.35)" });
    if (animar && ANIM) {
      var panel = q(m === "escribir" ? ".co-panel--escribir" : ".co-panel--agenda");
      gsap.fromTo(panel, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out", clearProps: "transform,opacity,visibility" });
    }
  }
  ops.forEach(function (o) { o.querySelector("input").addEventListener("change", function () { aplicarModo(true); }); });
  ops.forEach(function (o) { if (o.querySelector("input").checked) o.insertBefore(indModo, o.firstChild); });
  aplicarModo(false);

  /* ---------- Mensaje y pase dorado ---------- */
  function valor(name) { var c = q('input[name="' + name + '"]:checked'); return c ? c.value : ""; }
  var ESPECIE = { perro: "perro", gato: "gato", otro: "otra especie" };
  var MOTIVO = { consulta: "consulta", vacuna: "vacuna o desparasitación", control: "control", otro: "otro" };
  var PREF_TXT = { manana: "Por la mañana", tarde: "Por la tarde", igual: "Me da igual" };
  var PREF_MSG = { manana: " por la mañana", tarde: " por la tarde", igual: ", en el horario que les quede mejor" };

  function datos() {
    var d = dias[diaActual] || dias[0];
    var nombre = (q("#co-nombre").value || "").replace(/\s+/g, " ").trim().slice(0, 40);
    var esp = valor("co-especie"), mot = valor("co-motivo") || "consulta", pref = valor("co-pref") || "igual";
    var mascotaMsg, mascotaTxt;
    if (nombre) { mascotaMsg = nombre + (esp ? " (" + ESPECIE[esp] + ")" : ""); mascotaTxt = mascotaMsg; }
    else if (esp === "perro" || esp === "gato") { mascotaMsg = "mi " + esp; mascotaTxt = cap(esp); }
    else { mascotaMsg = "mi mascota"; mascotaTxt = esp === "otro" ? "Otra especie" : "Sin especificar"; }
    var cuando = diaActual === 0 ? "hoy, " + nombreLargo(d) + "," : diaActual === 1 ? "mañana, " + nombreLargo(d) + "," : "el " + nombreLargo(d);
    var msg = "Hola, quisiera agendar una consulta para " + mascotaMsg + " " + cuando + PREF_MSG[pref] + ". Motivo: " +
      (mot === "otro" ? "otro (les cuento por aquí)" : MOTIVO[mot]) + ".";
    msg = msg.replace(",,", ",");                    // «hoy, jueves 3 de diciembre,, en el horario…» → una coma
    return {
      dia: cap(nombreLargo(d)) + (diaActual === 0 ? " · hoy" : diaActual === 1 ? " · mañana" : ""),
      pref: PREF_TXT[pref], mascota: mascotaTxt, motivo: cap(MOTIVO[mot]), msg: msg
    };
  }

  var wa = doc.getElementById("co-wa");
  function mostrarPase() {
    var r = datos();
    doc.getElementById("co-r-dia").textContent = r.dia;
    doc.getElementById("co-r-pref").textContent = r.pref;
    doc.getElementById("co-r-mascota").textContent = r.mascota;
    doc.getElementById("co-r-motivo").textContent = r.motivo;
    wa.href = whatsapp() + "?text=" + encodeURIComponent(r.msg);
    wa.setAttribute("data-mensaje", r.msg);
    form.hidden = true;
    zona.hidden = false;
    if (ANIM) {
      // opacity (no autoAlpha): con visibility:hidden el pase no podría recibir el foco
      gsap.fromTo(pase, { opacity: 0, y: 28, rotateX: 10, scale: 0.94 },
        { opacity: 1, y: 0, rotateX: 0, scale: 1, duration: 0.8, ease: "back.out(1.4)", clearProps: "transform,opacity" });
    }
    try { pase.focus({ preventScroll: true }); } catch (e) { pase.focus(); }
    asegurarVisible(zona);
  }
  function asegurarVisible(el) {                     // si el pase quedó fuera de la vista, sube lo justo
    var r = el.getBoundingClientRect();
    if (r.top < 0 || r.top > w.innerHeight * 0.6) {
      w.scrollTo({ top: w.scrollY + r.top - 110, behavior: ANIM ? "smooth" : "auto" });
    }
  }
  form.addEventListener("submit", function (e) { e.preventDefault(); mostrarPase(); });
  doc.getElementById("co-volver").addEventListener("click", function () {
    zona.hidden = true;
    form.hidden = false;
    var b = form.querySelector('button[type="submit"]');
    asegurarVisible(form);
    if (b) { try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }
  });

  /* ---------- Escribir directo: el texto va bien codificado a WhatsApp ---------- */
  var msgForm = doc.getElementById("co-msg");
  if (msgForm) msgForm.addEventListener("submit", function (e) {
    var t = (doc.getElementById("co-texto").value || "").trim();
    if (!t) return;                                  // el navegador muestra «completa este campo»
    e.preventDefault();
    var a = doc.createElement("a");
    a.href = whatsapp() + "?text=" + encodeURIComponent(t); a.target = "_blank"; a.rel = "noopener";
    doc.body.appendChild(a); a.click(); a.remove();
  });
})();
