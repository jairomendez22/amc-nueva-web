/* ============================================================
   Botón «burbuja» — Animal Medical Center (assets/js/componentes/boton-burbuja.js)
   Va con assets/css/componentes/boton-burbuja.css. Sin dependencias.

   - Parte el texto de cada .burbuja en letras (<span class="burbuja__c">), agrupadas por
     palabra para que nunca se corten a la mitad. El texto del botón (textContent) no cambia ni
     se duplica. Como Chrome lee letras sueltas separadas por espacios («A g e n d a»), el nombre
     para lectores de pantalla se guarda antes en aria-label (si el botón no traía uno).
   - Al entrar el cursor (ratón o lápiz) o al llegar con el teclado (:focus-visible), las letras
     salen hacia arriba y vuelven a entrar desde abajo una vez. Al salir el cursor no pasa nada.
   - En pantallas táctiles no hay paso del cursor: al presionar, la piel se hunde (solo CSS).
   - Con «reducir movimiento» no se anima nada.
   - Botones que aparezcan después: window.Burbuja.iniciar(contenedor).
   ============================================================ */
(function () {
  "use strict";
  if (typeof window === "undefined" || !document.querySelectorAll || !window.matchMedia) return;

  var reducir = window.matchMedia("(prefers-reduced-motion: reduce)");
  var DURA = 480;      // ms por letra (igual que --bu-dura)
  var PASO = 16;       // ms entre letras
  var TOPE = 200;      // ms máximos de escalonado, aunque el texto sea largo

  function esDecorativo(el) {
    // La marca azul de farmacia y otros adornos vacíos se quedan como están
    return el.classList.contains("fa-filtro__marca") ||
      (el.getAttribute("aria-hidden") === "true" && !el.textContent.trim() && !el.querySelector("svg"));
  }

  function partirTexto(nodo, letras) {
    var texto = nodo.nodeValue;
    if (!texto.trim()) return;
    var frag = document.createDocumentFragment();
    // Palabras y espacios por separado: los espacios quedan como texto normal (ahí puede cortarse la línea)
    texto.split(/(\s+)/).forEach(function (trozo) {
      if (!trozo) return;
      if (/^\s+$/.test(trozo)) { frag.appendChild(document.createTextNode(trozo)); return; }
      var palabra = document.createElement("span");
      palabra.className = "burbuja__p";
      Array.from(trozo).forEach(function (c) {          // Array.from respeta tildes y emojis
        var s = document.createElement("span");
        s.className = "burbuja__c";
        s.textContent = c;
        palabra.appendChild(s);
        letras.push(s);
      });
      frag.appendChild(palabra);
    });
    // Un contenedor por cada texto: si el botón es flex, el texto sigue siendo un solo elemento
    var envoltura = document.createElement("span");
    envoltura.className = "burbuja__t";
    envoltura.setAttribute("aria-hidden", "true");      // el nombre ya está en aria-label: no leer letra por letra
    envoltura.appendChild(frag);
    nodo.parentNode.replaceChild(envoltura, nodo);
  }

  function recorrer(raiz, letras) {
    Array.from(raiz.childNodes).forEach(function (hijo) {
      if (hijo.nodeType === 3) partirTexto(hijo, letras);
      else if (hijo.nodeType === 1) {
        if (esDecorativo(hijo)) return;
        if (hijo.tagName.toLowerCase() === "svg" || hijo.tagName.toLowerCase() === "img") {
          hijo.classList.add("burbuja__c");                 // un ícono se mueve como una letra más
          letras.push(hijo);
        } else recorrer(hijo, letras);
      }
    });
  }

  function nombreVisible(boton) {
    // El texto tal como lo leería un lector de pantalla hoy: sin adornos aria-hidden (p. ej. la flecha →)
    var copia = boton.cloneNode(true);
    copia.querySelectorAll("[aria-hidden='true']").forEach(function (n) { n.remove(); });
    return copia.textContent.replace(/\s+/g, " ").trim();
  }

  function montar(boton) {
    if (boton.hasAttribute("data-burbuja")) return;
    boton.setAttribute("data-burbuja", "");
    if (!boton.hasAttribute("aria-label") && !boton.hasAttribute("aria-labelledby")) {
      var nombre = nombreVisible(boton);
      if (nombre) boton.setAttribute("aria-label", nombre);
    }
    var letras = [];
    // Sin nombre accesible no se parte nada: el texto se queda como está para los lectores de pantalla
    if (!boton.hasAttribute("aria-label") && !boton.hasAttribute("aria-labelledby")) return;
    recorrer(boton, letras);
    if (!letras.length) return;
    var paso = letras.length > 1 ? Math.min(PASO, TOPE / (letras.length - 1)) : 0;
    boton.style.setProperty("--bu-paso", paso.toFixed(1) + "ms");
    letras.forEach(function (l, i) { l.style.setProperty("--i", i); });
    var total = DURA + paso * (letras.length - 1) + 40;
    var reloj = 0;

    function rodar() {
      if (reducir.matches || boton.classList.contains("burbuja--rueda")) return;
      boton.classList.add("burbuja--rueda");
      reloj = window.setTimeout(function () { boton.classList.remove("burbuja--rueda"); }, total);
    }
    boton.addEventListener("pointerenter", function (e) {
      if (e.pointerType !== "touch") rodar();
    });
    boton.addEventListener("focus", function () {
      var visible = true;
      try { visible = boton.matches(":focus-visible"); } catch (err) { /* navegador sin :focus-visible */ }
      if (visible) rodar();
    });
    reducir.addEventListener && reducir.addEventListener("change", function () {
      window.clearTimeout(reloj);
      boton.classList.remove("burbuja--rueda");
    });
  }

  function iniciar(raiz) {
    (raiz || document).querySelectorAll(".burbuja[data-animar-letras]").forEach(montar);
  }

  window.Burbuja = { iniciar: iniciar };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { iniciar(); });
  else iniciar();
})();
