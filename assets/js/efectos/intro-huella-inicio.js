/* Entrada con huella — paso 1 (en el <head>, sin defer: corre antes de pintar).
   Solo marca <html class="intro-huella"> para que el CSS muestre la huella desde el primer cuadro.
   Sale en cada carga de la página, también al recargar o al entrar con #sección (#contacto…): la página
   queda en su sitio y la huella se abre sobre esa parte. Antes se saltaba con #sección y, como el menú deja
   #sección en la dirección, después de usar el menú y recargar ya no salía (2026-12-04).
   No se muestra con «reducir movimiento» ni sin JS. */
(function () {
  try {
    var mm = window.matchMedia;
    if (mm && mm("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("intro-huella");
  } catch (e) { /* sin entrada: la página se ve igual */ }
})();
