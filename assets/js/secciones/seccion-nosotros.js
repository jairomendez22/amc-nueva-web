/* ============================================================
   Nosotros — Animal Medical Center
   Selector elástico Misión / Visión sin dependencias y aislado de interaccion.js.
   - Sin JS: las pestañas permanecen ocultas y ambos textos se muestran completos.
   - Con JS: patrón ARIA tablist/tab/tabpanel, teclado completo, toque/arrastre
     horizontal suave y movimiento reducido respetado en vivo.
   ============================================================ */
(function () {
  "use strict";
  var win = window, doc = document;
  var sec = doc.getElementById("nosotros");
  if (!sec) return;

  var tablist = sec.querySelector('.no-tabs[role="tablist"]');
  if (!tablist) return;
  var tabs = [].slice.call(tablist.querySelectorAll('[role="tab"]'));
  if (tabs.length < 2) return;

  var panels = tabs.map(function (tab) {
    var id = tab.getAttribute("aria-controls");
    return id ? doc.getElementById(id) : null;
  });
  if (panels.some(function (p) { return !p; })) return;

  var reduceMQ = win.matchMedia ? win.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };

  // Activa el modo interactivo de una sola vista
  sec.classList.add("no--js");
  tablist.hidden = false;
  panels.forEach(function (panel, i) {
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tabs[i].id);
  });

  // Resorte de dos bordes: el borde líder adelanta y el trasero lo sigue (estiramiento elástico)
  var edges = [
    { x: 0, v: 0, target: 0, k: 560, c: 34 },
    { x: 0, v: 0, target: 0, k: 210, c: 22 }
  ];
  var active = Math.max(0, tabs.findIndex(function (t) { return t.getAttribute("aria-selected") === "true"; }));
  var baseY = 0, baseH = 0, baseW = 0;
  var frame = 0, last = 0;
  var drag = null, ignoreClick = false;

  function draw() {
    if (!baseW || !baseH) return;
    var left = edges[0].x, right = edges[1].x;
    var len = Math.max(24, right - left);
    var h = baseH * clamp(Math.sqrt(baseW / len), 0.86, 1.04);
    var y = baseY + (baseH - h) / 2;
    tablist.style.setProperty("--no-x", left.toFixed(2) + "px");
    tablist.style.setProperty("--no-y", y.toFixed(2) + "px");
    tablist.style.setProperty("--no-w", len.toFixed(2) + "px");
    tablist.style.setProperty("--no-h", h.toFixed(2) + "px");
    tablist.classList.add("is-listo");
  }

  function stopFrame() {
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    last = 0;
  }

  function tick(now) {
    var dt = Math.min((now - last) / 1000 || 1 / 60, 1 / 30) / 4;
    last = now;
    var moving = false;
    for (var j = 0; j < 2; j++) {
      var s = edges[j];
      for (var step = 0; step < 4; step++) {
        s.v += ((s.target - s.x) * s.k - s.v * s.c) * dt;
        s.x += s.v * dt;
      }
      if (Math.abs(s.target - s.x) < 0.08 && Math.abs(s.v) < 0.4) {
        s.x = s.target;
        s.v = 0;
      } else {
        moving = true;
      }
    }
    draw();
    if (moving) {
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
      last = 0;
    }
  }

  function move(tab, instant, center) {
    var w = tab.offsetWidth, h = tab.offsetHeight;
    if (!w || !h) return;
    baseY = tab.offsetTop;
    baseH = h;
    baseW = w;
    var start = (center == null || reduceMQ.matches) ? tab.offsetLeft : center - w / 2;
    var toRight = start + w / 2 > (edges[0].x + edges[1].x) / 2;
    var snap = Boolean(instant || reduceMQ.matches || !tablist.classList.contains("is-listo"));

    for (var i = 0; i < 2; i++) {
      var s = edges[i];
      s.target = start + i * w;
      var lead = Boolean(i) === toRight;
      if (drag && drag.live) {
        s.k = lead ? 980 : 320;
        s.c = lead ? 52 : 26;
      } else {
        s.k = lead ? 560 : 210;
        s.c = lead ? 34 : 22;
      }
      if (snap) {
        s.x = s.target;
        s.v = 0;
      }
    }
    if (snap) {
      stopFrame();
      draw();
    } else if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function select(index, opts) {
    var next = ((index % tabs.length) + tabs.length) % tabs.length;
    var instant = Boolean(opts && opts.instant);
    var shouldFocus = Boolean(opts && opts.focus);
    active = next;

    tabs.forEach(function (tab, i) {
      var on = i === active;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.setAttribute("tabindex", on ? "0" : "-1");
      var panel = panels[i];
      panel.classList.toggle("is-activa", on);
      if (on) {
        panel.removeAttribute("aria-hidden");
        panel.setAttribute("tabindex", "0");
      } else {
        panel.setAttribute("aria-hidden", "true");
        panel.setAttribute("tabindex", "-1");
      }
      if ("inert" in panel) panel.inert = !on;
    });

    move(tabs[active], instant);
    if (shouldFocus) {
      try { tabs[active].focus({ preventScroll: true }); } catch (_) { tabs[active].focus(); }
    }
  }

  function sync(instant) {
    move(tabs[active], instant !== false);
  }

  // Clic y teclado (patrón WAI-ARIA Tabs)
  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () {
      if (ignoreClick) return;
      select(i);
    });
    tab.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "ArrowRight" || k === "ArrowDown") {
        e.preventDefault();
        select(i + 1, { focus: true });
      } else if (k === "ArrowLeft" || k === "ArrowUp") {
        e.preventDefault();
        select(i - 1, { focus: true });
      } else if (k === "Home") {
        e.preventDefault();
        select(0, { focus: true });
      } else if (k === "End") {
        e.preventDefault();
        select(tabs.length - 1, { focus: true });
      } else if (k === "Enter" || k === " ") {
        e.preventDefault();
        select(i);
      }
    });
  });

  // Arrastre horizontal elástico sobre la pastilla (ratón y toque)
  function centerOf(tab) {
    return tab.offsetLeft + tab.offsetWidth / 2;
  }

  tablist.addEventListener("pointerdown", function (e) {
    if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, live: false, index: active };
  });

  tablist.addEventListener("pointermove", function (e) {
    if (!drag || drag.id !== e.pointerId) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    if (!drag.live) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 6) {
        drag = null;
        return;
      }
      if (Math.abs(dx) < 6) return;
      drag.live = true;
      try { tablist.setPointerCapture(e.pointerId); } catch (_) { /* navegador sin captura */ }
    }
    var x = e.clientX - tablist.getBoundingClientRect().left;
    var nearest = 0, best = Infinity;
    for (var i = 0; i < tabs.length; i++) {
      var d = Math.abs(centerOf(tabs[i]) - x);
      if (d < best) { best = d; nearest = i; }
    }
    drag.index = nearest;
    var minX = centerOf(tabs[0]);
    var maxX = centerOf(tabs[tabs.length - 1]);
    var clamped = clamp(x, minX, maxX);
    var rubber = clamped + 7 * Math.tanh((x - clamped) / 24);
    move(tabs[nearest], false, rubber);
  });

  function endDrag(e) {
    if (!drag || drag.id !== e.pointerId) return;
    var state = drag;
    drag = null;
    if (!state.live) return;
    if (e.type === "pointerup") {
      ignoreClick = true;
      setTimeout(function () { ignoreClick = false; }, 0);
      select(state.index);
    } else {
      sync(false);
    }
  }

  win.addEventListener("pointerup", endDrag);
  win.addEventListener("pointercancel", endDrag);

  // Recalibración ante cambios de tamaño, fuentes o preferencia de movimiento
  if (win.ResizeObserver) {
    var ro = new ResizeObserver(function () { sync(true); });
    ro.observe(tablist);
    tabs.forEach(function (t) { ro.observe(t); });
  }
  win.addEventListener("resize", function () { sync(true); }, { passive: true });
  doc.addEventListener("visibilitychange", function () {
    if (doc.hidden) {
      stopFrame();
      sync(true);
    }
  });
  if (reduceMQ.addEventListener) {
    reduceMQ.addEventListener("change", function () { sync(true); });
  } else if (reduceMQ.addListener) {
    reduceMQ.addListener(function () { sync(true); });
  }
  if (doc.fonts && doc.fonts.ready) {
    doc.fonts.ready.then(function () { sync(true); });
  }

  select(active, { instant: true });
})();
