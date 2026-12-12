/* asistente.js — widget del asistente virtual de Animal Medical Center.
   Burbuja abajo-derecha. Habla con /api/asistente/chat (mismo origen). Honesto, deriva a WhatsApp.
   Sin dependencias. Degrada solo: si el backend cae, ofrece el WhatsApp. */
(function () {
  "use strict";
  var WA = "593969688873";
  var API = "/api/asistente/chat";
  var CHIPS = ["Horarios", "¿Dónde están?", "¿Qué servicios tienen?", "Agendar consulta"];
  var history = [];
  var abierto = false, cargando = false;

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function waLink(txt) { return "https://wa.me/" + WA + "?text=" + encodeURIComponent(txt || "Hola Animal Medical Center, quiero agendar una cita"); }

  // ---- estructura ----
  var launcher = el("button", "asist-launcher", '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z"/></svg><span>¿Te ayudo?</span>');
  launcher.setAttribute("aria-label", "Abrir asistente virtual");
  var panel = el("section", "asist-panel", "");
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-label", "Asistente de Animal Medical Center"); panel.hidden = true;
  var prevFocus = null;
  // atrapa el foco (Tab/Shift+Tab) dentro del panel mientras está abierto
  function trapFocus(e) {
    if (e.key !== "Tab") return;
    var foc = panel.querySelectorAll('a[href],button,input,[tabindex]:not([tabindex="-1"])');
    foc = Array.prototype.filter.call(foc, function (n) { return !n.hidden && n.offsetParent !== null; });
    if (!foc.length) return;
    var first = foc[0], last = foc[foc.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  panel.innerHTML =
    '<header class="asist-head">' +
      '<div><b>Asistente AMC</b><span>Información general · respuesta al instante</span></div>' +
      '<button class="asist-x" aria-label="Cerrar">&times;</button>' +
    '</header>' +
    '<div class="asist-body" id="asistBody" aria-live="polite"></div>' +
    '<div class="asist-chips" id="asistChips"></div>' +
    '<form class="asist-form" id="asistForm">' +
      '<input id="asistInput" type="text" autocomplete="off" placeholder="Escribe tu pregunta…" aria-label="Escribe tu pregunta">' +
      '<button type="submit" aria-label="Enviar"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg></button>' +
    '</form>' +
    '<a class="asist-wa" id="asistWa" href="' + waLink() + '" target="_blank" rel="noopener">💬 Hablar por WhatsApp</a>';
  document.body.appendChild(launcher);
  document.body.appendChild(panel);

  var body = panel.querySelector("#asistBody");
  var chipsBox = panel.querySelector("#asistChips");
  var form = panel.querySelector("#asistForm");
  var input = panel.querySelector("#asistInput");

  function burbuja(role, text) {
    var b = el("div", "asist-msg asist-" + role);
    b.innerHTML = role === "bot" ? text : esc(text); // el bot ya viene con HTML seguro del backend
    body.appendChild(b); body.scrollTop = body.scrollHeight; return b;
  }
  function renderChips() {
    chipsBox.innerHTML = "";
    CHIPS.forEach(function (c) {
      var ch = el("button", "asist-chip", esc(c));
      ch.addEventListener("click", function () {
        if (c === "Agendar consulta") { window.open("https://mascota.vetanimalmedicalcenter.com/pre", "_blank"); return; }
        enviar(c);
      });
      chipsBox.appendChild(ch);
    });
  }

  function enviar(texto) {
    if (cargando || !texto.trim()) return;
    burbuja("user", texto);
    history.push({ role: "user", content: texto });
    input.value = ""; cargando = true;
    var esperando = burbuja("bot", '<span class="asist-dots"><i></i><i></i><i></i></span>');
    fetch(API, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: texto, history: history.slice(-6) }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        esperando.innerHTML = d.reply || "…";
        history.push({ role: "assistant", content: (d.reply || "").replace(/<[^>]+>/g, "") });
        if (d.emergencia) esperando.classList.add("asist-emerg");
        body.scrollTop = body.scrollHeight;
      })
      .catch(function () {
        esperando.innerHTML = 'Ahora no puedo responderte por aquí. <a href="' + waLink() +
          '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> y te atendemos enseguida. 🐾';
      })
      .finally(function () { cargando = false; });
  }

  function abrir() {
    if (abierto) return;
    prevFocus = document.activeElement;
    abierto = true; panel.hidden = false; launcher.classList.add("is-open"); document.body.classList.add("asist-open");
    panel.addEventListener("keydown", trapFocus);
    if (!body.childElementCount) {
      burbuja("bot", "¡Hola! 🐾 Soy el asistente de <b>Animal Medical Center</b>. Te doy información general " +
        "(horarios, servicios, ubicación) al instante. Para diagnósticos o urgencias te paso con el equipo. " +
        "¿En qué te ayudo?");
      renderChips();
    }
    setTimeout(function () { input.focus(); }, 150);
  }
  function cerrar() {
    abierto = false; panel.hidden = true; launcher.classList.remove("is-open"); document.body.classList.remove("asist-open");
    panel.removeEventListener("keydown", trapFocus);
    if (prevFocus && prevFocus.focus) prevFocus.focus(); else launcher.focus();
  }

  launcher.addEventListener("click", function () { abierto ? cerrar() : abrir(); });
  panel.querySelector(".asist-x").addEventListener("click", cerrar);
  form.addEventListener("submit", function (e) { e.preventDefault(); enviar(input.value); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && abierto) cerrar(); });
})();
