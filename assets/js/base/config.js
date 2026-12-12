/* config.js — rellena la web desde data/contenido.json (editable en /panel): textos, horarios y fotos. */
(function(){
  var SVC={consulta:"consulta-veterinaria-santa-rosa",cirugia:"cirugia-veterinaria",ecografia:"ecografia-mascotas",hospitalizacion:"hospitalizacion-veterinaria",laboratorio:"laboratorio-veterinario",oncologia:"oncologia-recuperacion"};
  fetch("data/contenido.json?_="+Date.now()).then(function(r){return r.ok?r.json():{}}).then(function(c){
    document.querySelectorAll("[data-cfg]").forEach(function(el){var k=el.getAttribute("data-cfg");if(c[k]!=null&&String(c[k]).trim())el.textContent=c[k];});
    document.querySelectorAll("[data-cfg-href]").forEach(function(el){var k=el.getAttribute("data-cfg-href");if(c[k])el.setAttribute("href",c[k]);});
    // foto del hero (editada en el panel) con cache-bust
    if(c.fv_hero){var st=document.createElement("style");st.textContent=".hero-bg::after{background-image:url(\"assets/img/hero-veterinario-mascota.webp?v="+c.fv_hero+"\")!important}";document.head.appendChild(st);}
    // fotos de servicios con cache-bust
    document.querySelectorAll(".svc-hero-photo[data-foto]").forEach(function(el){var k=el.getAttribute("data-foto"),v=c["fv_svc_"+k];if(v&&SVC[k])el.style.backgroundImage="url(\x27assets/img/"+SVC[k]+".jpg?v="+v+"\x27)";});
  }).catch(function(){});
})();
