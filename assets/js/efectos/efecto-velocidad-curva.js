(() => {
  "use strict";
  // En táctiles la foto se desplaza siempre con su marco nativo.
  const touch = matchMedia("(hover: none), (pointer: coarse)");
  if (touch.matches) return;
  const photos = document.querySelectorAll("#servicios .sv-fig > img");
  if (!photos.length || !("IntersectionObserver" in window)) return;

  const near = new Set();
  const active = new Set();
  const reduced = matchMedia("(prefers-reduced-motion: reduce), (hover: none), (pointer: coarse)");

  // Copia reducida de cada foto, al tamaño que ocupa en el lienzo. Se prepara fuera del hilo
  // principal (createImageBitmap) cuando la foto se acerca: subir la imagen original (1536 px)
  // en pleno movimiento costaba ~55 ms por foto en un teléfono y se notaba como un tirón.
  const copies = new Map();
  const canResize = "createImageBitmap" in window;
  function prepare(img) {
    if (!canResize || !near.has(img) || reduced.matches) return;
    if (!img.complete || !img.naturalWidth) {
      img.addEventListener("load", () => prepare(img), { once: true });
      return;
    }
    const src = img.currentSrc;
    const copy = copies.get(img);
    if (copy && copy.src === src && !copy.failed) return;
    if (copy && copy.bitmap) copy.bitmap.close();
    const rect = img.parentElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const aspect = img.naturalWidth / img.naturalHeight;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    // Ancho de la foto con object-fit: cover, con margen para el zoom de entrada (115 %).
    const width = Math.ceil(Math.max(rect.width, rect.height * aspect) * dpr * 1.2);
    const entry = { src, bitmap: null, failed: false };
    copies.set(img, entry);
    // Desde un Blob (sale de la caché, sin volver a descargar) el navegador decodifica y reduce
    // en segundo plano; desde el <img> lo hacía en el hilo principal.
    fetch(src, { cache: "force-cache" })
      .then(response => {
        if (!response.ok) throw new Error(response.status);
        return response.blob();
      })
      .then(blob => createImageBitmap(blob, { resizeWidth: width, resizeHeight: Math.round(width / aspect), resizeQuality: "high" }))
      .then(bitmap => {
        if (copies.get(img) === entry) entry.bitmap = bitmap;
        else bitmap.close();
      })
      .catch(() => { entry.failed = true; });
  }
  function forget(img) {
    const copy = copies.get(img);
    if (copy && copy.bitmap) copy.bitmap.close();
    copies.delete(img);
  }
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
        const copy = copies.get(img);
        let source = img;
        if (copy && copy.src === img.currentSrc && copy.bitmap) source = copy.bitmap;
        else if (canResize && !(copy && copy.src === img.currentSrc && copy.failed)) {
          // La copia todavía se está preparando: mientras tanto se ve la foto HTML, sin curva.
          prepare(img);
          return false;
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        if (gl.getError() !== gl.NO_ERROR) return false;
        entry.src = img.currentSrc;
        // La textura ya tiene los píxeles: la copia se suelta para no ocupar memoria.
        if (source !== img) forget(img);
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
        if (!usePhoto(img)) {
          active.delete(img);
          img.parentElement.classList.remove("ev-activa");
          continue;
        }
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
      forget(img);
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
    // Por debajo de 0,3 el borde se mueve menos de 0,2 px: se apaga el lienzo y vuelve la foto HTML.
    if (Math.abs(speed) < 0.3 && !delta) {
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
  // Si cambia el ancho (giro del teléfono, ventana), las fotos cambian de tamaño: se rehacen sus copias.
  // Los cambios solo de alto (barra del navegador en el móvil) no las tocan.
  let lastWidth = innerWidth;
  addEventListener("resize", () => {
    rest();
    if (innerWidth === lastWidth) return;
    lastWidth = innerWidth;
    for (const img of near) {
      draw?.release(img);
      forget(img);
      if (draw) prepare(img);
    }
  });
  const observer = new IntersectionObserver(entries => {
    const wasNear = near.size > 0;
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) near.add(target);
      else {
        near.delete(target);
        draw?.release(target);
        forget(target);
      }
    }
    if (wasNear !== (near.size > 0)) connect();
    else schedule();
    // Preparar ya la copia reducida de las fotos que se acercan (solo si el efecto corre).
    if (draw && !reduced.matches) for (const { target, isIntersecting } of entries) if (isIntersecting) prepare(target);
  }, { rootMargin: "200px" });
  photos.forEach(img => observer.observe(img));
})();
