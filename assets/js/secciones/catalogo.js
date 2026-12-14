/* catalogo.js v7 — catálogo de farmacia AMC: fotos + CARRITO + MODAL DE DETALLE.
   Consume /productos.json. Carrito localStorage → pedido WhatsApp (sin pago). Sin dependencias.
   Detalle: info del producto (composición, especies, conservación…) SIN dosis (eso lo indica el veterinario). */
(function () {
  "use strict";
  var WA = "593991520523";
  var grid = document.getElementById("catGrid");
  var chipsBox = document.getElementById("catChips");
  var search = document.getElementById("catSearch");
  var empty = document.getElementById("catEmpty");
  if (!grid) return;
  // El prototipo no comparte carrito con la tienda real ni atribuye precios a la muestra.
  var fuenteMuestra = grid.getAttribute("data-muestra");
  var claveCarrito = fuenteMuestra ? "amc_cart_muestra" : "amc_cart";

  var DATA = [], PROD = {}, categoriaActiva = "Todos", termino = "", MUESTRA = false;

  function money(n) { try { return "$" + Number(n).toFixed(2); } catch (e) { return "$" + esc(String(n)); } }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function keyOf(p) { return (p.nombre + "|" + (p.presentacion || "")).slice(0, 120); }
  function waAsk(p) {
    var txt = "Hola, quiero consultar en la farmacia: " + p.nombre + (p.presentacion ? " " + p.presentacion : "");
    return "https://wa.me/" + WA + "?text=" + encodeURIComponent(txt);
  }
  function esRx(p) { return /receta/i.test(p.condicion_venta || ""); }

  // ---- gestión de foco de modales (accesibilidad) ----
  var _prevFocus = null;
  function trapIn(box) {
    return function (e) {
      if (e.key !== "Tab") return;
      var foc = box.querySelectorAll('a[href],button,input,[tabindex]:not([tabindex="-1"])');
      foc = Array.prototype.filter.call(foc, function (n) { return !n.hidden && n.offsetParent !== null; });
      if (!foc.length) return;
      var first = foc[0], last = foc[foc.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
  }
  function openModal(overlay, box) {
    _prevFocus = document.activeElement;
    overlay.hidden = false;
    box._trap = trapIn(box); overlay.addEventListener("keydown", box._trap);
    var f = box.querySelector('button,a[href],input'); if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function closeModal(overlay, box) {
    overlay.hidden = true;
    if (box._trap) overlay.removeEventListener("keydown", box._trap);
    if (_prevFocus && _prevFocus.focus) _prevFocus.focus();
  }

  // ---------------- CARRITO ----------------
  var CART = {};
  try { CART = JSON.parse(localStorage.getItem(claveCarrito) || "{}") || {}; } catch (e) { CART = {}; }
  function saveCart() { try { localStorage.setItem(claveCarrito, JSON.stringify(CART)); } catch (e) {} }
  function cartCount() { var n = 0; for (var k in CART) n += CART[k].qty; return n; }
  function cartTotal() { var t = 0; for (var k in CART) t += CART[k].qty * (CART[k].precio || 0); return t; }
  function addToCart(p) {
    var k = keyOf(p);
    if (CART[k]) CART[k].qty++;
    else CART[k] = { nombre: p.nombre, presentacion: p.presentacion || "", precio: p.precio || p.precio_unidad || 0, qty: 1 };
    saveCart(); updateCart(); flash();
  }
  function setQty(k, q) { if (!CART[k]) return; if (q <= 0) delete CART[k]; else CART[k].qty = q; saveCart(); updateCart(); }
  function cartWaLink() {
    if (fuenteMuestra) {
      var consulta = ["Hola, quiero consultar precio y disponibilidad para este pedido:", ""];
      Object.keys(CART).forEach(function (k) {
        consulta.push("• " + CART[k].qty + " × " + CART[k].nombre);
      });
      return "https://wa.me/" + WA + "?text=" + encodeURIComponent(consulta.join("\n"));
    }
    var lines = ["Hola, quiero hacer un *pedido* en la Farmacia de Animal Medical Center:", ""];
    for (var k in CART) {
      var it = CART[k];
      lines.push("• " + it.qty + " × " + it.nombre + (it.presentacion ? " (" + it.presentacion + ")" : "")
        + " — " + money(it.precio) + " c/u = " + money(it.qty * it.precio));
    }
    lines.push("", "*Total estimado: " + money(cartTotal()) + "*", "", "Quedo atento a la confirmación de disponibilidad y del total. ¡Gracias!");
    return "https://wa.me/" + WA + "?text=" + encodeURIComponent(lines.join("\n"));
  }

  var fab = document.createElement("button");
  fab.className = "cart-fab"; fab.hidden = true; fab.setAttribute("aria-label", "Ver tu pedido");
  fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg><span class="cart-count">0</span>';
  var modal = document.createElement("div");
  modal.className = "cart-modal"; modal.hidden = true;
  modal.innerHTML =
    '<div class="cart-box" role="dialog" aria-modal="true" aria-label="Tu pedido">' +
      '<header class="cart-head"><b>Tu pedido</b><button class="cart-x" aria-label="Cerrar">&times;</button></header>' +
      '<div class="cart-items" id="cartItems"></div>' +
      '<div class="cart-foot">' +
        '<div class="cart-total-row"><span>Total estimado</span><b id="cartTotal">$0.00</b></div>' +
        '<a class="btn btn--gold cart-send" id="cartSend" target="_blank" rel="noopener">Pedir por WhatsApp</a>' +
        '<p class="cart-note">El precio y la disponibilidad se confirman por WhatsApp. No se cobra en línea.</p>' +
      '</div>' +
    '</div>';
  document.body.appendChild(fab); document.body.appendChild(modal);

  function flash() { fab.classList.remove("is-flash"); void fab.offsetWidth; fab.classList.add("is-flash"); }
  function renderItems() {
    var box = modal.querySelector("#cartItems");
    var keys = Object.keys(CART);
    if (!keys.length) { box.innerHTML = '<p class="cart-empty">Tu pedido está vacío. Agrega productos del catálogo. 🐾</p>'; return; }
    box.innerHTML = keys.map(function (k) {
      var it = CART[k];
      return '<div class="cart-item">' +
        '<div class="cart-item__info"><b>' + esc(it.nombre) + '</b>' +
          (it.presentacion ? '<small>' + esc(it.presentacion) + '</small>' : "") +
          '<span>' + (fuenteMuestra ? "Precio por confirmar" : money(it.precio) + " c/u") + '</span></div>' +
        '<div class="cart-qty"><button data-dec="' + esc(k) + '" aria-label="Quitar uno">−</button>' +
          '<span>' + it.qty + '</span><button data-inc="' + esc(k) + '" aria-label="Agregar uno">+</button></div>' +
        '<button class="cart-del" data-del="' + esc(k) + '" aria-label="Eliminar">&times;</button>' +
      '</div>';
    }).join("");
  }
  function updateCart() {
    var n = cartCount();
    fab.hidden = n === 0;
    if (n === 0 && !modal.hidden) closeCart();
    fab.querySelector(".cart-count").textContent = n;
    modal.querySelector("#cartTotal").textContent = fuenteMuestra ? "Por confirmar" : money(cartTotal());
    modal.querySelector("#cartSend").href = cartWaLink();
    renderItems();
  }
  function openCart() { renderItems(); openModal(modal, modal.querySelector('.cart-box')); }
  function closeCart() { closeModal(modal, modal.querySelector('.cart-box')); }

  fab.addEventListener("click", openCart);
  modal.querySelector(".cart-x").addEventListener("click", closeCart);
  modal.addEventListener("click", function (e) { if (e.target === modal) closeCart(); });
  modal.querySelector("#cartItems").addEventListener("click", function (e) {
    var t = e.target;
    if (t.dataset.inc) setQty(t.dataset.inc, (CART[t.dataset.inc] || {}).qty + 1);
    else if (t.dataset.dec) setQty(t.dataset.dec, (CART[t.dataset.dec] || {}).qty - 1);
    else if (t.dataset.del) setQty(t.dataset.del, 0);
  });

  // ---------------- MODAL DE DETALLE ----------------
  var dModal = document.createElement("div");
  dModal.className = "prod-modal"; dModal.hidden = true;
  dModal.innerHTML = '<div class="prod-box" role="dialog" aria-modal="true" aria-label="Detalle del producto"><button class="prod-x" aria-label="Cerrar">&times;</button><div class="prod-body" id="prodBody"></div></div>';
  document.body.appendChild(dModal);

  function fila(label, val) {
    return val ? '<div class="prod-row"><span class="prod-k">' + esc(label) + '</span><span class="prod-v">' + esc(val) + '</span></div>' : "";
  }
  function openDetalle(p) {
    var body = dModal.querySelector("#prodBody");
    var comprable = !!fuenteMuestra || (p.precio > 0) || (p.precio_unidad > 0);
    body.innerHTML =
      '<div class="prod-hero">' +
        '<div class="prod-photo">' + (p.foto ? '<img src="' + esc(p.foto) + '" alt="' + esc(p.nombre) + '">'
          : '<span class="cat-photo__ph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M8 6v3l-2 2v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V11l-2-2V6"/><path d="M6.5 14h11"/></svg></span>') + '</div>' +
        '<div class="prod-head">' +
          '<span class="cat-badge">' + esc(catLabel(p.categoria || "Otros")) + '</span>' +
          '<h3>' + esc(p.nombre) + '</h3>' +
          (p.principio ? '<p class="prod-pa">' + esc(p.principio) + '</p>' : "") +
          '<div class="prod-price">' + (p.precio ? money(p.precio) + (p.precio_unidad ? ' <small style="font-size:.8rem;color:var(--muted);font-weight:400">la caja · ' + money(p.precio_unidad) + ' c/u</small>' : ' <small style="font-size:.8rem;color:var(--muted);font-weight:400">la caja</small>') : (p.precio_unidad ? money(p.precio_unidad) + ' <small style="font-size:.8rem;color:var(--muted);font-weight:400">c/u</small>' : "Consultar")) +
            ' <span class="prod-disp ' + (p.disponible ? "on" : "off") + '">' + (fuenteMuestra ? "Muestra" : p.disponible ? "En stock" : "Por pedido") + '</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="prod-facts">' +
        fila("Presentación", p.presentacion) +
        fila("Para", p.especies) +
        fila("Vía", p.via) +
        fila("Composición", p.composicion) +
        fila("Clase", p.clase) +
        fila("Conservación", p.conservacion) +
        fila("Contraindicado en", p.contraindicaciones) +
        fila("Advertencias", p.advertencias) +
        fila("Laboratorio", p.marca) +
        fila("Registro sanitario", p.registro) +
      '</div>' +
      (esRx(p) ? '<p class="prod-rx">🔒 Venta bajo receta veterinaria</p>' : "") +
      '<p class="prod-disclaimer">ℹ️ Información referencial del producto. <b>La dosis, el uso y las contraindicaciones los determina tu médico veterinario</b> — no automediques a tu mascota.</p>' +
      '<div class="prod-actions">' +
        (comprable ? '<button class="btn btn--gold" data-add="' + esc(keyOf(p)) + '">+ Agregar al pedido</button>' : "") +
        '<a class="btn btn--ghost" target="_blank" rel="noopener" href="' + waAsk(p) + '">Consultar por WhatsApp</a>' +
      '</div>';
    openModal(dModal, dModal.querySelector('.prod-box'));
  }
  function closeDetalle() { closeModal(dModal, dModal.querySelector('.prod-box')); }
  dModal.querySelector(".prod-x").addEventListener("click", closeDetalle);
  dModal.addEventListener("click", function (e) { if (e.target === dModal) closeDetalle(); });
  dModal.querySelector("#prodBody").addEventListener("click", function (e) {
    var b = e.target.closest("[data-add]");
    if (b && PROD[b.getAttribute("data-add")]) { addToCart(PROD[b.getAttribute("data-add")]); closeDetalle(); }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!dModal.hidden) closeDetalle(); else if (!modal.hidden) closeCart();
  });

  // ---------------- CATÁLOGO ----------------
  function card(p) {
    var comprable = !!fuenteMuestra || (p.precio > 0) || (p.precio_unidad > 0); // todo el catálogo con precio (caja o unidad) se puede pedir (disponibilidad se confirma por WhatsApp)
    var k = esc(keyOf(p));
    return (
      '<article class="cat-card">' +
        '<div class="cat-photo" data-detalle="' + k + '">' +
          (p.foto ? '<img src="' + esc(p.foto) + '" alt="' + esc(p.nombre) + '" loading="lazy">'
                  : '<span class="cat-photo__ph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M8 6v3l-2 2v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V11l-2-2V6"/><path d="M6.5 14h11"/></svg></span>') +
        "</div>" +
        '<div class="cat-card__top">' +
          '<span class="cat-badge">' + esc(catLabel(p.categoria || "Otros")) + "</span>" +
          '<span class="cat-dot ' + (p.disponible ? "is-on" : "is-off") + '" title="' + (fuenteMuestra ? "Muestra" : p.disponible ? "En stock" : "Por pedido") + '"></span>' +
        "</div>" +
        '<h3 class="cat-name" data-detalle="' + k + '">' + esc(p.nombre) + "</h3>" +
        (p.presentacion ? '<p class="cat-pres">' + esc(p.presentacion) + "</p>" : "") +
        (p.principio ? '<p class="cat-pa">' + esc(p.principio) + "</p>" : "") +
        '<button class="cat-detalle" data-detalle="' + k + '">Ver detalle</button>' +
        '<div class="cat-card__foot">' +
          (p.precio ? '<span class="cat-price">' + money(p.precio) + (p.precio_unidad ? ' <small class="cat-unit">· ' + money(p.precio_unidad) + ' c/u</small>' : "") + (MUESTRA ? ' <small class="cat-ref">ref.</small>' : "") + "</span>"
                    : p.precio_unidad ? '<span class="cat-price">' + money(p.precio_unidad) + ' <small class="cat-unit">c/u</small>' + (MUESTRA ? ' <small class="cat-ref">ref.</small>' : "") + "</span>"
                    : '<span class="cat-price cat-price--ask">Consultar</span>') +
          (comprable
            ? '<button class="cat-buy" data-add="' + k + '">+ Agregar</button>'
            : '<a class="cat-buy cat-buy--ask" target="_blank" rel="noopener" href="' + waAsk(p) + '">Consultar</a>') +
        "</div>" +
        (esRx(p) ? '<span class="cat-rx">Bajo receta</span>' : "") +
      "</article>"
    );
  }

  function render() {
    var t = norm(termino.trim());
    var vis = DATA.filter(function (p) {
      var okCat = categoriaActiva === "Todos" || p.categoria === categoriaActiva;
      var hay = norm(p.nombre + " " + (p.principio || "") + " " + (p.presentacion || "") + " " + (p.marca || ""));
      return okCat && (!t || hay.indexOf(t) >= 0);
    });
    if (!vis.length) {
      grid.innerHTML = ""; empty.hidden = false;
      if (DATA.length) {
        var q = encodeURIComponent("Hola, busco " + (termino.trim() || "un producto") + " en la farmacia. ¿Lo tienen?");
        empty.innerHTML = 'No encontramos ese producto en la web. ' +
          '<a href="https://wa.me/' + WA + '?text=' + q + '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> y te confirmamos al instante.';
      } else {
        empty.innerHTML = 'El catálogo se está actualizando. ' +
          '<a href="https://wa.me/' + WA + '?text=' + encodeURIComponent("Hola, quiero consultar productos de la farmacia") +
          '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> y te atendemos al instante.';
      }
      return;
    }
    empty.hidden = true;
    grid.innerHTML = vis.map(card).join("");
  }

  grid.addEventListener("click", function (e) {
    var a = e.target.closest("[data-add]");
    if (a && PROD[a.getAttribute("data-add")]) { addToCart(PROD[a.getAttribute("data-add")]); return; }
    var d = e.target.closest("[data-detalle]");
    if (d && PROD[d.getAttribute("data-detalle")]) { openDetalle(PROD[d.getAttribute("data-detalle")]); }
  });

  // Etiqueta bonita para chips/badges: Title Case + acorta frases largas (ej. "vasodilatador
  // mixto, antagonista de la aldosterona" -> "Vasodilatador Mixto"). El valor real (data-cat)
  // no cambia, así que el filtrado sigue coincidiendo exacto con p.categoria.
  var MINUS = { "y": 1, "de": 1, "del": 1, "la": 1, "el": 1, "en": 1, "con": 1, "o": 1, "a": 1 };
  function catLabel(c) {
    var s = String(c || "").split(",")[0].trim();
    return s.replace(/\S+/g, function (w, i) {
      var lw = w.toLowerCase();
      return (i > 0 && MINUS[lw]) ? lw : lw.charAt(0).toUpperCase() + lw.slice(1);
    });
  }
  function renderChips(cats) {
    var all = ["Todos"].concat(cats);
    chipsBox.innerHTML = all.map(function (c) {
      var label = c === "Todos" ? "Todos" : catLabel(c);
      return '<button class="cat-chip' + (c === categoriaActiva ? " is-active" : "") + '" data-cat="' + esc(c) + '">' + esc(label) + "</button>";
    }).join("");
    chipsBox.querySelectorAll(".cat-chip").forEach(function (b) {
      b.addEventListener("click", function () {
        categoriaActiva = b.getAttribute("data-cat");
        chipsBox.querySelectorAll(".cat-chip").forEach(function (x) { x.classList.remove("is-active"); });
        b.classList.add("is-active"); render();
      });
    });
  }

  if (search) search.addEventListener("input", function () { termino = search.value; render(); });

  function banner(feed) {
    var el = document.getElementById("catMuestra");
    if (el) el.hidden = !(feed && feed.muestra && (feed.productos || []).length);
  }

  fetch((fuenteMuestra || "data/productos.json") + "?_=" + Date.now())
    .then(function (r) { return r.ok ? r.json() : { productos: [], categorias: [] }; })
    .then(function (feed) {
      DATA = (feed && feed.productos) || [];
      MUESTRA = !!(feed && feed.muestra);
      PROD = {}; DATA.forEach(function (p) { PROD[keyOf(p)] = p; });
      renderChips((feed && feed.categorias) || []);
      banner(feed); render(); updateCart();
    })
    .catch(function () { DATA = []; render(); updateCart(); });
})();
