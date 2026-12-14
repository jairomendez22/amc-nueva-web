(() => {
  "use strict";
  const menu = document.getElementById("menu");
  const toggle = document.getElementById("navToggle");
  const narrow = matchMedia("(max-width:760px)");
  const reduced = matchMedia("(prefers-reduced-motion:reduce)");
  const grid = document.getElementById("catGrid");
  const chips = document.getElementById("catChips");
  const search = document.getElementById("catSearch");
  const modal = document.querySelector(".prod-modal");
  function openMenu(on) {
    document.body.classList.toggle("nav-open",on);
    toggle.setAttribute("aria-expanded",String(on));
    toggle.setAttribute("aria-label",on?"Cerrar menú":"Abrir menú");
    menu.inert=narrow.matches && !on;
    if(on) menu.querySelector("a").focus({preventScroll:true});
  }
  openMenu(false);
  toggle.addEventListener("click",()=>openMenu(toggle.getAttribute("aria-expanded")!=="true"));
  narrow.addEventListener("change",()=>openMenu(false));
  document.addEventListener("click",e=>{
    if(document.body.classList.contains("nav-open") && !toggle.contains(e.target) &&
       (!menu.contains(e.target)||e.target.closest("a"))) openMenu(false);
  });
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape" && document.body.classList.contains("nav-open")) {openMenu(false);toggle.focus()}
  });
  // Limitar la foto incluso durante el acercamiento de la cortina.
  function limitImage(img) {
    if (!img.naturalWidth) return;
    const density=(devicePixelRatio||1)*(img.closest(".cat-photo") ? 1.06 : 1);
    img.style.maxWidth="min(100%, "+Math.floor(img.naturalWidth/density)+"px)";
    img.style.maxHeight="min(100%, "+Math.floor(img.naturalHeight/density)+"px)";
  }
  const productImages=".cat-photo img,.prod-photo img";
  document.addEventListener("load",event=>{
    if(event.target.matches?.(productImages)) limitImage(event.target);
  },true);
  window.addEventListener("resize",()=>document.querySelectorAll(productImages).forEach(limitImage),{passive:true});
  function decorate(root) {
    root.querySelectorAll(productImages).forEach(limitImage);
    root.querySelectorAll(".cat-chip,.cat-buy,.prod-actions .btn,.cart-send,.cart-fab").forEach(el=>{
      const chip=el.matches(".cat-chip");
      el.classList.add("burbuja","burbuja--chico",chip?"burbuja--chip":el.matches("a")?"burbuja--wa":"burbuja--oro");
      if(chip) el.setAttribute("aria-pressed",String(el.classList.contains("is-active")));
    });
  }
  decorate(document);
  const product=document.getElementById("prodBody");
  if(product) new MutationObserver(()=>decorate(product)).observe(product,{childList:true});
  if(!grid || !chips) return;
  chips.addEventListener("click",()=>decorate(chips));
  const flip=window.Flip;
  if(flip && window.gsap) gsap.registerPlugin(flip);
  let state,animation;
  const ids=new Map();
  chips.addEventListener("click",e=>{
    if (!e.target.closest(".cat-chip") || reduced.matches || !flip) return;
    animation?.progress(1);
    state=flip.getState(grid.querySelectorAll(".cat-card"));
  },true);
  function refresh() {
    decorate(chips);
    decorate(grid);
    const cards=grid.querySelectorAll(".cat-card");
    cards.forEach(card=>{
      const key=card.querySelector("[data-detalle]").dataset.detalle;
      if(!ids.has(key)) ids.set(key,"producto-"+ids.size);
      card.dataset.flipId=ids.get(key);
    });
    if(state && cards.length && !reduced.matches){
      animation=flip.from(state,{targets:cards,duration:.52,ease:"power3.out",onEnter:els=>
        gsap.fromTo(els,{opacity:0,y:14},{opacity:1,y:0,duration:.4,clearProps:"transform,opacity"})});
    }
    state=null;
    grid.classList.toggle("fn-vacio",!cards.length);
    document.querySelector(".fn-cat").classList.add("fn-listo");
    window.ScrollTrigger?.refresh();
  }
  new MutationObserver(refresh).observe(grid,{childList:true});
  if(grid.childElementCount) refresh();
  // Una búsqueda puede interrumpir el vuelo de las tarjetas.
  search.addEventListener("input",()=>{animation?.progress(1);state=null},true);
  reduced.addEventListener("change",()=>{if(reduced.matches)animation?.progress(1)});
  if(modal) modal.addEventListener("click",e=>{
    if(e.target.closest("[data-add]")) document.querySelector(".cart-fab")?.focus({preventScroll:true});
  });
})();
