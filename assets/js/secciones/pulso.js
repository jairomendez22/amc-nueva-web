(() => {
  "use strict";
  const section = document.querySelector("#por-que-elegirnos[data-pulso]");
  if (!section || !CSS.supports("height", "100svh") || !CSS.supports("position", "sticky")) return;

  const track = section.querySelector(".pu-pista");
  const stage = section.querySelector(".pu-escena");
  const content = section.querySelector(".pu-in");
  const path = section.querySelector("#pu-recorrido");
  const line = section.querySelector(".pu-viva");
  const dot = section.querySelector(".pu-cabeza");
  const slides = [...section.querySelectorAll(".pu-slide")];
  const buttons = [...section.querySelectorAll(".pu-marca")];
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 620px)");
  const view = path.ownerSVGElement.viewBox.baseVal;
  const length = path.getTotalLength();
  const last = slides.length - 1;

  // El avance es longitud de arco. La abscisa sola no localiza los picos del ECG.
  const peaks = buttons.map(button => {
    const x = Number(button.dataset.x);
    button.style.left = (100 * x / view.width) + "%";
    let low = 0;
    let high = length;
    for (let step = 0; step < 18; step++) {
      const middle = (low + high) / 2;
      if (path.getPointAtLength(middle).x < x) low = middle;
      else high = middle;
    }
    return high;
  });

  let current = -1;
  let frame = 0;
  let enabled = false;
  let near = true;
  // Tamaño del trazo, medido solo al cambiar: el punto se mueve con transform (sin recalcular
  // el diseño de la página en cada cuadro ni provocar saltos de layout).
  const trace = dot.parentElement;
  let traceWidth = 0;
  let traceHeight = 0;
  function measureTrace() {
    traceWidth = trace.clientWidth;
    traceHeight = trace.clientHeight;
  }

  function show(index) {
    if (current === index) return;
    current = index;
    slides.forEach((slide, i) => {
      const visible = index === i;
      slide.classList.toggle("is-on", visible);
      slide.inert = enabled && !visible;
      buttons[i].setAttribute("aria-current", String(visible));
    });
  }

  function travel() {
    return track.offsetHeight - stage.offsetHeight;
  }

  function draw() {
    frame = 0;
    if (!enabled) return;
    const progress = -track.getBoundingClientRect().top / travel() * last;
    const index = Math.min(last, Math.max(0, Math.round(progress)));
    const i = Math.min(last - 1, Math.max(0, Math.floor(progress)));
    let distance = peaks[i] + (peaks[i + 1] - peaks[i]) * (progress - i);
    if (progress < 0) distance = peaks[0] * Math.max(0, 1 + progress);
    if (progress > last) distance = peaks[last] + (length - peaks[last]) * Math.min(1, (progress - last) * 3);
    if (Math.abs(progress - index) < .002) distance = peaks[index];
    const point = path.getPointAtLength(distance);
    line.style.strokeDashoffset = length - distance;
    if (!traceWidth) measureTrace();
    const x = traceWidth * point.x / view.width;
    const y = traceHeight * point.y / view.height;
    dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    show(index);
  }

  function requestDraw() {
    if (enabled && near && !frame) frame = requestAnimationFrame(draw);
  }

  function configure() {
    cancelAnimationFrame(frame);
    frame = 0;
    enabled = motion.matches;
    section.classList.toggle("pu-js", enabled);
    if (enabled) {
      const occupied = content.querySelector(".pu-lista").offsetHeight + content.querySelector(".pu-monitor").offsetHeight;
      if (occupied + 120 > stage.clientHeight) {
        enabled = false;
        section.classList.remove("pu-js");
      }
    }
    if (enabled) {
      line.style.strokeDasharray = length;
      measureTrace();
      draw();
    } else {
      line.style.removeProperty("stroke-dasharray");
      line.style.removeProperty("stroke-dashoffset");
      show(-1);
    }
  }

  function goTo(index) {
    if (!enabled) return;
    const start = scrollY + track.getBoundingClientRect().top;
    scrollTo({ top: start + travel() * index / last, behavior: "smooth" });
  }

  // Delimitar el gesto a la escena fija. Los extremos dejan salir de forma nativa.
  function step(direction) {
    const top = track.getBoundingClientRect().top;
    const span = travel();
    const margin = Math.min(96, innerHeight * .12);
    if (top > margin || top < -span - margin) return false;
    let target = current + direction;
    if (top > 2 && direction > 0) target = 0;
    if (top < -span - 2 && direction < 0) target = last;
    if (target < 0 || target > last) return false;
    goTo(target);
    return true;
  }

  // La inercia del trackpad pertenece al mismo gesto que lo inició.
  let lastWheel = 0;
  let direction = 0;
  let locked = false;
  stage.addEventListener("wheel", event => {
    if (!enabled || event.ctrlKey || event.metaKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const now = performance.now();
    const sign = Math.sign(event.deltaY);
    if (now - lastWheel > 175 || direction !== sign) locked = false;
    lastWheel = now;
    direction = sign;
    if (!event.cancelable) return;
    if (!locked && (event.deltaMode || Math.abs(event.deltaY) >= 2)) locked = step(sign);
    if (locked) event.preventDefault();
  }, { passive: false });

  let finger;
  let swiping = false;
  stage.addEventListener("touchstart", event => {
    swiping = false;
    finger = enabled && event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  stage.addEventListener("touchmove", event => {
    if (!enabled || !event.cancelable || event.touches.length !== 1) return;
    if (swiping) {
      event.preventDefault();
      return;
    }
    if (!finger) return;
    const dy = finger.clientY - event.touches[0].clientY;
    if (Math.abs(dy) <= Math.abs(finger.clientX - event.touches[0].clientX)) return;
    swiping = step(Math.sign(dy));
    if (swiping) event.preventDefault();
    finger = null;
  }, { passive: false });

  buttons.forEach((button, index) => {
    button.addEventListener("click", () => goTo(index));
    button.addEventListener("keydown", event => {
      const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1 };
      if (!(event.key in targets)) return;
      event.preventDefault();
      const next = buttons[(targets[event.key] + buttons.length) % buttons.length];
      next.focus({ preventScroll: true });
      next.click();
    });
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      requestDraw();
    }, { rootMargin: "160px" }).observe(track);
  }
  addEventListener("scroll", requestDraw, { passive: true });
  addEventListener("resize", configure);
  if ("ResizeObserver" in window) new ResizeObserver(() => { measureTrace(); requestDraw(); }).observe(trace);
  motion.addEventListener("change", configure);
  document.fonts.ready.then(configure);
  configure();
})();
