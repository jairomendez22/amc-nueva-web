(() => {
  "use strict";
  const photos = document.querySelectorAll("#servicios .sv-fig > img");
  if (!photos.length || !("IntersectionObserver" in window)) return;

  const near = new Set();
  const active = new Set();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.className = "ev-lienzo";
  canvas.setAttribute("aria-hidden", "true");
  canvas.hidden = true;

  // Cada foto ocupa su propio rectángulo en un único lienzo fijo.
  const vertex = `
    attribute vec2 uv;
    uniform float bend;
    uniform vec4 box;
    varying vec2 point;
    void main() {
      // Solo se curva el contorno lateral: la foto queda rígida (se muestrea en la
      // misma posición que el borde desplazado) y el desplazamiento se anula arriba y abajo.
      float edge = abs(uv.x * 2.0 - 1.0);
      float x = uv.x + sin(uv.y * 3.14159265) * bend * edge * edge * edge * edge;
      point = vec2(x, uv.y);
      vec2 position = box.xy + vec2(x, uv.y) * box.zw;
      gl_Position = vec4(position.x * 2.0 - 1.0, 1.0 - 2.0 * position.y, 0.0, 1.0);
    }`;
  const fragment = `
    precision highp float;
    varying vec2 point;
    uniform sampler2D photo;
    uniform vec2 cover;
    void main() {
      vec2 sampleAt = (point - 0.5) * cover + 0.5;
      gl_FragColor = texture2D(photo, sampleAt);
    }`;

  function renderer(gl) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    const cols = 32;
    const rows = 16;
    const vertices = [];
    const indices = [];
    for (let y = 0; y <= rows; y++) {
      for (let x = 0; x <= cols; x++) {
        vertices.push(x / cols, y / rows);
        if (x === cols || y === rows) continue;
        const a = y * (cols + 1) + x;
        const b = a + cols + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    const uv = gl.getAttribLocation(program, "uv");
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
    const cover = gl.getUniformLocation(program, "cover");
    const bend = gl.getUniformLocation(program, "bend");
    const box = gl.getUniformLocation(program, "box");
    const textures = new Map();

    function usePhoto(img) {
      let entry = textures.get(img);
      if (!entry) {
        entry = { texture: gl.createTexture() };
        textures.set(img, entry);
        gl.bindTexture(gl.TEXTURE_2D, entry.texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      } else gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      if (entry.src !== img.currentSrc) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        if (gl.getError() !== gl.NO_ERROR) return false;
        entry.src = img.currentSrc;
      }
      return true;
    }

    function paint(items, amount) {
      if (gl.isContextLost()) return false;
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      const w = Math.round(innerWidth * dpr);
      const h = Math.round(innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.clear(gl.COLOR_BUFFER_BIT);

      for (const { img, rect, zoom } of items) {
        if (!usePhoto(img)) continue;
        const { left, top, width, height } = rect;
        const ratio = width / height * img.naturalHeight / img.naturalWidth;
        gl.uniform1f(bend, Math.sign(amount) * Math.min(Math.abs(amount), .04 * height / width));
        gl.uniform4f(box, left / innerWidth, top / innerHeight, width / innerWidth, height / innerHeight);
        gl.uniform2f(cover, Math.min(1, ratio) / zoom, Math.min(1, 1 / ratio) / zoom);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
        active.add(img);
        img.parentElement.classList.add("ev-activa");
      }
      return true;
    }
    paint.release = img => {
      if (textures.has(img)) gl.deleteTexture(textures.get(img).texture);
      textures.delete(img);
    };
    return paint;
  }

  let draw;
  let pending = 0;
  let previous = scrollY;
  let speed = 0;


  function rest() {
    cancelAnimationFrame(pending);
    pending = 0;
    speed = 0;
    previous = scrollY;
    canvas.hidden = true;
    for (const img of active) img.parentElement.classList.remove("ev-activa");
    active.clear();
  }

  function schedule() {
    if (!pending && near.size && !reduced.matches && draw) pending = requestAnimationFrame(update);
  }

  function update() {
    pending = 0;
    const delta = Math.max(-20, Math.min(20, previous - scrollY));
    previous = scrollY;
    // Entrada suave y vuelta rápida al reposo: sin rebote de gelatina.
    if (Math.abs(delta) > Math.abs(speed) || delta * speed < 0) {
      speed += (delta - speed) * 0.2;
    }
    speed += (0 - speed) * 0.12;
    if (Math.abs(speed) < 0.02 && !delta) {
      rest();
      return;
    }
    const amount = speed / 20 * 0.016;
    const items = [];
    for (const img of near) {
      const frame = img.parentElement;
      // Respetar la cortina de Servicios hasta que termine y mantener su zoom.
      if (!img.complete || !img.naturalWidth || frame.style.clipPath) continue;
      const rect = frame.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.right <= 0 || rect.left >= innerWidth ||
          rect.bottom < -100 || rect.top > innerHeight + 100) continue;
      const zoom = img.getBoundingClientRect().width / rect.width;
      items.push({ img, rect, zoom });
    }
    for (const img of active) {
      if (items.some(item => item.img === img)) continue;
      img.parentElement.classList.remove("ev-activa");
      active.delete(img);
    }
    try {
      if (items.length && !draw(items, amount)) return rest();
    } catch {
      // Una textura inaccesible o inválida deja la imagen HTML visible.
      draw = null;
      return rest();
    }
    canvas.hidden = !active.size;
    schedule();
  }

  function connect() {
    rest();
    removeEventListener("scroll", schedule);
    if (!near.size || reduced.matches) return;
    if (draw === undefined) {
      const gl = canvas.getContext("webgl", { alpha: true, antialias: true, depth: false });
      draw = gl && renderer(gl);
      if (draw) document.body.append(canvas);
    }
    if (draw) addEventListener("scroll", schedule, { passive: true });
  }
  canvas.addEventListener("webglcontextlost", event => {
    event.preventDefault();
    draw = null;
    rest();
  });
  canvas.addEventListener("webglcontextrestored", () => {
    draw = undefined;
    connect();
  });
  reduced.addEventListener("change", connect);
  addEventListener("resize", rest);
  const observer = new IntersectionObserver(entries => {
    const wasNear = near.size > 0;
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) near.add(target);
      else {
        near.delete(target);
        draw?.release(target);
      }
    }
    if (wasNear !== (near.size > 0)) connect();
    else schedule();
  }, { rootMargin: "200px" });
  photos.forEach(img => observer.observe(img));
})();
