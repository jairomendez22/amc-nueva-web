/* El SVG sólo refracta el fondo. No filtra el texto ni intercepta el puntero. */
(() => {
  "use strict";
  const selector = ".burbuja,.nav-toggle,.co-atajo,.co-volver,.co-dia,.co-chip,.co-modo__op,.asist-launcher,.wa-float,.asist-form button,.asist-wa,.asist-chip,.asist-x";
  const mouse = matchMedia("(hover:hover) and (pointer:fine)");
  const reduce = matchMedia("(prefers-reduced-motion:reduce)");
  const monitor = document.querySelector(".pu-monitor");
  if (monitor && "IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => document.body.classList.toggle("bv-monitor",entry.isIntersecting)).observe(monitor);
  }

  let frame = 0, current;
  document.addEventListener("pointermove", event => {
    if (!mouse.matches || reduce.matches || event.pointerType === "touch") return;
    const button = event.target.closest(selector);
    if (!button) return;
    current = event;
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      const control = current.target.closest(selector);
      if (!control) return;
      const box = control.getBoundingClientRect();
      control.style.setProperty("--bv-x", current.clientX-box.left+"px");
      control.style.setProperty("--bv-y", current.clientY-box.top+"px");
    });
  }, {passive:true});

  const chromium = navigator.userAgentData?.brands.some(b => b.brand === "Chromium")
    ?? /Chrome\/|Edg\//.test(navigator.userAgent);
  if (!chromium || !mouse.matches || navigator.userAgentData?.mobile || !window.ResizeObserver || !window.IntersectionObserver ||
      !CSS.supports("backdrop-filter","url(#bv) blur(1px)")) return;
  const ns = "http://www.w3.org/2000/svg";
  function svg(parent, tag, attributes) {
    const node = document.createElementNS(ns,tag);
    for (const [k,v] of Object.entries(attributes)) node.setAttribute(k,v);
    parent.appendChild(node);
    return node;
  }
  const root = svg(document.body,"svg",{width:0,height:0,"aria-hidden":"true",focusable:"false"});
  root.style.position = "absolute";
  const defs = svg(root,"defs",{});
  const maps = new Map();
  let sequence = 0;
  // Distancia al borde del rectángulo redondeado y normal local.
  // El centro se queda en gris neutro. Sólo los últimos 8 px desvían la luz.
  function lens(w,h,r) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const pixels = ctx.createImageData(w,h);
    const rim = Math.min(8,h/4,r);
    for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
      const dx = x+.5-w/2, dy = y+.5-h/2;
      const nx = Math.sign(dx)*Math.max(0,Math.abs(dx)-w/2+r);
      const ny = Math.sign(dy)*Math.max(0,Math.abs(dy)-h/2+r);
      const length = Math.sqrt(nx*nx+ny*ny);
      const distance = r-length;
      // Misma curva cúbica que la cabecera. La pendiente máxima queda en 0,75.
      const t = Math.min(1,Math.max(0,1-distance/rim));
      const power = length ? 127.5*t*t*(3-2*t)/length : 0;
      const i = (y*w+x)*4;
      pixels.data[i] = 128-power*nx;
      pixels.data[i+1] = 128-power*ny;
      pixels.data[i+3] = 255;
    }
    ctx.putImageData(pixels,0,0);
    const id = "bv-lente-"+(++sequence);
    const bounds = {x:0,y:0,width:w,height:h};
    const filter = svg(defs,"filter",{...bounds,id,filterUnits:"userSpaceOnUse","color-interpolation-filters":"sRGB"});
    svg(filter,"feImage",{...bounds,href:canvas.toDataURL(),preserveAspectRatio:"none",result:"mapa"});
    svg(filter,"feDisplacementMap",{in:"SourceGraphic",in2:"mapa",scale:rim,xChannelSelector:"R",yChannelSelector:"G"});
    return {filter,count:0};
  }
  const keys = new WeakMap(), visible = new Set();
  function clear(button) {
    const key = keys.get(button);
    if (!key) return;
    const map = maps.get(key);
    if (--map.count === 0) {map.filter.remove();maps.delete(key)}
    keys.delete(button);
    button.style.removeProperty("--bv-lente");
  }
  function update(button) {
    if (!visible.has(button) || !mouse.matches || navigator.userAgentData?.mobile) return clear(button);
    const w = button.offsetWidth, h = button.offsetHeight;
    if (!w || !h || w*h>150000) return clear(button);
    const radius = getComputedStyle(button).borderTopLeftRadius;
    const r = Math.min(w/2,h/2,radius.includes("%") ? h/2 : parseFloat(radius)||8);
    const key = [w,h,r].join("-");
    if (keys.get(button)===key) return;
    clear(button);
    const map = maps.get(key) || lens(w,h,r);
    if (!map) return;
    maps.set(key,map);
    map.count++;
    keys.set(button,key);
    button.style.setProperty("--bv-lente","url(#"+map.filter.id+")");
  }
  const timers = new WeakMap();
  const resize = new ResizeObserver(entries => {
    for (const {target} of entries) {
      clearTimeout(timers.get(target));
      timers.set(target,setTimeout(() => update(target),100));
    }
  });
  const view = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (isIntersecting) {visible.add(target);resize.observe(target);update(target)}
      else {visible.delete(target);resize.unobserve(target);clear(target)}
    }
  },{rootMargin:"100px"});
  function controls(node, add) {
    if (node.nodeType!==1) return;
    function track(b) {
      if (add) view.observe(b);
      else {view.unobserve(b);resize.unobserve(b);visible.delete(b);clear(b)}
    }
    if (node.matches(selector)) track(node);
    node.querySelectorAll(selector).forEach(track);
  }
  controls(document.body,true);
  mouse.addEventListener("change",() => visible.forEach(update));
  for (const node of document.querySelectorAll(".co-agenda,.asist-panel,.cat-grid,.cat-chips,.prod-modal")) {
    new MutationObserver(records => {
      for (const record of records) {
        record.removedNodes.forEach(n => controls(n,false));
        record.addedNodes.forEach(n => controls(n,true));
      }
    }).observe(node,{childList:true,subtree:true});
  }
})();
