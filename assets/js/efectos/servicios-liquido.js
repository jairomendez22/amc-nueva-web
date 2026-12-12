/* ==========================================================================
   Servicios · fondo líquido (2026-12-09, pedido de Jairo)
   Velo de fluido transparente detrás de la sección «Servicios médicos»:
   el cursor (o el dedo) lo agita y una «brisa» suave lo mueve solo, para que
   la pantalla clara tenga vida sin tapar fotos ni textos.

   Basado en «Liquid» de Canvas UI (https://canvasui.dev/docs/components/liquid),
   build WebGL, rama sin html-in-canvas (solo el velo de color, sin deformar
   la página ni depender de una API que solo trae Chrome).
   Copyright (c) 2026 David Haz — MIT + Commons Clause License Condition v1.0:
   uso permitido como parte de esta web; no se redistribuye el componente.
   Texto completo de la licencia (aviso y permiso): assets/js/vendor/CANVAS-UI-LICENSE.txt

   Prototipo y archivo de prueba: ANIMAL CENTER VET/liquido/liquido.html
   No arranca con «reducir movimiento», ahorro de datos, sin WebGL2 o sin
   texturas flotantes. Se pausa fuera de vista y con la pestaña oculta.
   Script clásico con defer, sin dependencias (la CSP no admite <script> en línea).
   ========================================================================== */
(function () {
  "use strict";

  var sec = document.querySelector(".sv");
  if (!sec || !window.requestAnimationFrame || !window.IntersectionObserver || !window.ResizeObserver) return;
  var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  if (mq && mq.matches) return;
  var con = navigator.connection;
  if (con && con.saveData) return;

  /* ---------- Ajustes de marca (probados en liquido/liquido.html, modo «AMC · Servicios») ---------- */
  var MOVIL = window.matchMedia && window.matchMedia("(max-width: 759.98px)").matches;
  var CFG = {
    color: hexRgb("#2D5BE3"),     // cobalto de la marca (huellas, barra de avance)
    color2: hexRgb("#D8B562"),    // oro claro de la marca
    mix2: 0.4,                    // cuánto oro entra, según hacia dónde corre el flujo
    maxAlpha: 0.16,               // transparente: el velo nunca tapa más del 16 %
    intensity: 0.9,
    ink: 3,                       // tinta por movimiento del cursor (el original usa 10)
    ambient: 0.22,                // brisa automática
    ambientInk: 0.15,             // tinta de la brisa: un velo, no una franja
    densityDissipation: 0.985,    // el rastro se desvanece despacio
    velocityDissipation: 0.995,
    pressure: 0.8,
    pressureIterations: 4,
    curl: 2.4,
    radius: 0.9,                  // manchas grandes y suaves
    force: 0.7,
    simResolution: MOVIL ? 64 : 96,
    dyeResolution: 256,           // es un velo difuso: no necesita más
    dprMax: 1                     // el velo es suave: con 1 px por punto basta (y pesa 4 veces menos)
  };
  var DT = 1 / 60;

  function hexRgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; }); }
  function srgbToLinear(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }

  /* ---------- Shaders (los mismos del original; la pantalla solo usa la rama transparente) ---------- */
  var VERT = "#version 300 es\nprecision highp float;\nlayout(location = 0) in vec2 aPos;\nout vec2 vUv; out vec2 vL; out vec2 vR; out vec2 vT; out vec2 vB;\nuniform vec2 texelSize;\nvoid main () {\n  vUv = aPos * 0.5 + 0.5;\n  vL = vUv - vec2(texelSize.x, 0.0);\n  vR = vUv + vec2(texelSize.x, 0.0);\n  vT = vUv + vec2(0.0, texelSize.y);\n  vB = vUv - vec2(0.0, texelSize.y);\n  gl_Position = vec4(aPos, 0.0, 1.0);\n}";
  var HEAD = "#version 300 es\nprecision highp float;\nin vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;\nout vec4 outColor;\n";
  var FRAG_DISPLAY = HEAD +
    "uniform sampler2D uFluid; uniform vec3 uColor; uniform vec3 uColor2; uniform float uMix2; uniform float uMaxAlpha; uniform float uIntensity;\n" +
    "vec3 toSrgb (vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }\n" +
    "void main () {\n" +
    "  vec3 fluid = texture(uFluid, vUv).rgb;\n" +
    "  float mag = length(fluid);\n" +
    "  vec2 dir = fluid.xy / max(length(fluid.xy), 1e-3);\n" +
    "  vec3 tint = mix(uColor, uColor2, uMix2 * (0.5 + 0.5 * dir.x));\n" +
    "  float overlay = (1.0 - exp(-mag * uIntensity * 0.5)) * uMaxAlpha;\n" +
    "  outColor = vec4(toSrgb(clamp(tint, 0.0, 1.0)) * overlay, overlay);\n" +
    "}";
  var FRAG_SPLAT = HEAD +
    "uniform sampler2D uTarget; uniform float uAspect; uniform vec3 uColor; uniform vec2 uPoint; uniform float uRadius;\n" +
    "void main () {\n  vec2 p = vUv - uPoint;\n  p.x *= uAspect;\n  vec3 splat = exp(-dot(p, p) / uRadius) * uColor;\n  vec3 base = texture(uTarget, vUv).xyz;\n  outColor = vec4(base + splat, 1.0);\n}";
  var FRAG_ADVECT = HEAD +
    "uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 texelSize; uniform float uDt; uniform float uDissipation;\n" +
    "void main () {\n  vec2 coord = vUv - uDt * texture(uVelocity, vUv).xy * texelSize;\n  outColor = uDissipation * texture(uSource, coord);\n  outColor.a = 1.0;\n}";
  var FRAG_CLEAR = HEAD +
    "uniform sampler2D uTexture; uniform float uValue;\nvoid main () { outColor = uValue * texture(uTexture, vUv); }";
  var FRAG_DIVERGENCE = HEAD +
    "uniform sampler2D uVelocity;\nvoid main () {\n  float L = texture(uVelocity, vL).x; float R = texture(uVelocity, vR).x;\n  float T = texture(uVelocity, vT).y; float B = texture(uVelocity, vB).y;\n  vec2 C = texture(uVelocity, vUv).xy;\n  if (vL.x < 0.0) { L = -C.x; }\n  if (vR.x > 1.0) { R = -C.x; }\n  if (vT.y > 1.0) { T = -C.y; }\n  if (vB.y < 0.0) { B = -C.y; }\n  float div = 0.5 * (R - L + T - B);\n  outColor = vec4(div, 0.0, 0.0, 1.0);\n}";
  var FRAG_CURL = HEAD +
    "uniform sampler2D uVelocity;\nvoid main () {\n  float L = texture(uVelocity, vL).y; float R = texture(uVelocity, vR).y;\n  float T = texture(uVelocity, vT).x; float B = texture(uVelocity, vB).x;\n  float vorticity = R - L - T + B;\n  outColor = vec4(vorticity, 0.0, 0.0, 1.0);\n}";
  var FRAG_VORTICITY = HEAD +
    "uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float uCurlStrength; uniform float uDt;\nvoid main () {\n  float L = texture(uCurl, vL).x; float R = texture(uCurl, vR).x;\n  float T = texture(uCurl, vT).x; float B = texture(uCurl, vB).x;\n  float C = texture(uCurl, vUv).x;\n  vec2 force = vec2(abs(T) - abs(B), abs(R) - abs(L)) * 0.5;\n  force /= length(force) + 1.0;\n  force *= uCurlStrength * C;\n  force.y *= -1.0;\n  vec2 velocity = texture(uVelocity, vUv).xy;\n  outColor = vec4(velocity + force * uDt, 0.0, 1.0);\n}";
  var FRAG_PRESSURE = HEAD +
    "uniform sampler2D uPressure; uniform sampler2D uDivergence;\nvoid main () {\n  float L = texture(uPressure, vL).x; float R = texture(uPressure, vR).x;\n  float T = texture(uPressure, vT).x; float B = texture(uPressure, vB).x;\n  float divergence = texture(uDivergence, vUv).x;\n  float pressure = (L + R + B + T - divergence) * 0.25;\n  outColor = vec4(pressure, 0.0, 0.0, 1.0);\n}";
  var FRAG_GRADIENT = HEAD +
    "uniform sampler2D uPressure; uniform sampler2D uVelocity;\nvoid main () {\n  float L = texture(uPressure, vL).x; float R = texture(uPressure, vR).x;\n  float T = texture(uPressure, vT).x; float B = texture(uPressure, vB).x;\n  vec2 velocity = texture(uVelocity, vUv).xy;\n  velocity.xy -= vec2(R - L, T - B);\n  outColor = vec4(velocity, 0.0, 1.0);\n}";

  /* ---------- Arranque perezoso ----------
     1) espera a que termine la entrada con huella (como el fondo vivo), para no competir con la portada;
     2) después, solo cuando Servicios está cerca de la pantalla y el navegador está libre. */
  var capa, lienzo, motor = null, intentado = false, vigilando = false;
  function vigilar() {
    if (vigilando) return;
    vigilando = true;
    var cerca = new IntersectionObserver(function (es) {
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { cerca.disconnect(); cuandoLibre(); return; }
    }, { rootMargin: "20% 0px 20% 0px" });
    cerca.observe(sec);
  }
  var html = document.documentElement;
  if (html.classList.contains("intro-huella")) {
    document.addEventListener("introhuella:revela", function () { setTimeout(vigilar, 1600); }, { once: true });
    setTimeout(vigilar, 6500);                  // red de seguridad si el evento nunca llega
  } else if (document.readyState === "complete") {
    vigilar();
  } else {
    window.addEventListener("load", vigilar, { once: true });
  }

  function cuandoLibre() {
    if ("requestIdleCallback" in window) requestIdleCallback(arrancar, { timeout: 1200 });
    else setTimeout(arrancar, 200);
  }

  function arrancar() {
    if (intentado) return;
    intentado = true;
    capa = document.createElement("div");
    capa.className = "sv-liquido";
    capa.setAttribute("aria-hidden", "true");
    lienzo = document.createElement("canvas");
    lienzo.className = "sv-liquido__lienzo";
    capa.appendChild(lienzo);
    sec.insertBefore(capa, sec.firstChild);
    try { motor = crear(lienzo); } catch (e) { motor = null; if (window.console) console.warn("[servicios-liquido] no arrancó:", e); }
    if (!motor) { capa.parentNode.removeChild(capa); return; }
    document.documentElement.classList.add("sv-liquido-on");
    window.ServiciosLiquido = motor;            // para las pruebas (liquido/pruebas/)
  }

  /* ---------- Motor (port de createLiquid, solo la rama transparente) ---------- */
  function crear(output) {
    var gl = output.getContext("webgl2", { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl || gl.isContextLost()) return null;
    if (!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return null;
    var filtering = gl.getExtension("OES_texture_float_linear") ? gl.LINEAR : gl.NEAREST;
    var cfg = CFG, shaders = [], programs = [];

    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      shaders.push(s);
      return s;
    }
    var vs = compile(gl.VERTEX_SHADER, VERT);
    function programa(frag) {
      var p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      programs.push(p);
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
      return { program: p, uniforms: u };
    }
    var display = programa(FRAG_DISPLAY), splatP = programa(FRAG_SPLAT), advect = programa(FRAG_ADVECT),
      clear = programa(FRAG_CLEAR), divergence = programa(FRAG_DIVERGENCE), curlP = programa(FRAG_CURL),
      vorticity = programa(FRAG_VORTICITY), pressureP = programa(FRAG_PRESSURE), gradient = programa(FRAG_GRADIENT);

    var quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    function target(size, internal, format, filter) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, size, size, 0, format, gl.HALF_FLOAT, null);
      var fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.viewport(0, 0, size, size); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      return { fbo: fbo, texture: t, width: size, height: size };
    }
    function doble(size, internal, format, filter) {
      var r = target(size, internal, format, filter), w = target(size, internal, format, filter);
      return { get read() { return r; }, get write() { return w; }, swap: function () { var x = r; r = w; w = x; } };
    }
    var T = {
      velocity: doble(cfg.simResolution, gl.RG16F, gl.RG, filtering),
      dye: doble(cfg.dyeResolution, gl.RGBA16F, gl.RGBA, filtering),
      divergence: target(cfg.simResolution, gl.R16F, gl.RED, gl.NEAREST),
      curl: target(cfg.simResolution, gl.R16F, gl.RED, gl.NEAREST),
      pressure: doble(cfg.simResolution, gl.R16F, gl.RED, gl.NEAREST)
    };

    var texelX = 0, texelY = 0;
    function medir() {
      var w = Math.max(output.clientWidth, 1), h = Math.max(output.clientHeight, 1);
      var dpr = Math.min(Math.min(window.devicePixelRatio || 1, cfg.dprMax), Math.sqrt(16777216 / (w * h)));
      var W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr));
      if (output.width !== W || output.height !== H) { output.width = W; output.height = H; }
      var stretch = Math.min(w / (h + 400), 1.5);
      texelX = 1 / (cfg.simResolution * stretch);
      texelY = 1 / cfg.simResolution;
    }
    medir();

    function blit(t) {
      if (t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.width, t.height); }
      else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, output.width, output.height); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function tex(t, unit) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); return unit; }

    function splat(x, y, dx, dy, ink) {
      var aspect = output.clientWidth / Math.max(output.clientHeight, 1);
      gl.useProgram(splatP.program);
      gl.uniform1i(splatP.uniforms.uTarget, tex(T.velocity.read.texture, 0));
      gl.uniform1f(splatP.uniforms.uAspect, aspect);
      gl.uniform2f(splatP.uniforms.uPoint, x, y);
      gl.uniform3f(splatP.uniforms.uColor, dx, dy, ink);
      gl.uniform1f(splatP.uniforms.uRadius, cfg.radius / 100);
      blit(T.velocity.write); T.velocity.swap();
      gl.uniform1i(splatP.uniforms.uTarget, tex(T.dye.read.texture, 0));
      blit(T.dye.write); T.dye.swap();
    }
    function paso(delta) {
      gl.disable(gl.BLEND);
      gl.useProgram(curlP.program);
      gl.uniform2f(curlP.uniforms.texelSize, texelX, texelY);
      gl.uniform1i(curlP.uniforms.uVelocity, tex(T.velocity.read.texture, 0));
      blit(T.curl);

      gl.useProgram(vorticity.program);
      gl.uniform2f(vorticity.uniforms.texelSize, texelX, texelY);
      gl.uniform1i(vorticity.uniforms.uVelocity, tex(T.velocity.read.texture, 0));
      gl.uniform1i(vorticity.uniforms.uCurl, tex(T.curl.texture, 1));
      gl.uniform1f(vorticity.uniforms.uCurlStrength, cfg.curl);
      gl.uniform1f(vorticity.uniforms.uDt, DT);
      blit(T.velocity.write); T.velocity.swap();

      gl.useProgram(divergence.program);
      gl.uniform2f(divergence.uniforms.texelSize, texelX, texelY);
      gl.uniform1i(divergence.uniforms.uVelocity, tex(T.velocity.read.texture, 0));
      blit(T.divergence);

      gl.useProgram(clear.program);
      gl.uniform1i(clear.uniforms.uTexture, tex(T.pressure.read.texture, 0));
      gl.uniform1f(clear.uniforms.uValue, Math.pow(cfg.pressure, delta * 60));
      blit(T.pressure.write); T.pressure.swap();

      gl.useProgram(pressureP.program);
      gl.uniform2f(pressureP.uniforms.texelSize, texelX, texelY);
      gl.uniform1i(pressureP.uniforms.uDivergence, tex(T.divergence.texture, 0));
      for (var i = 0; i < cfg.pressureIterations; i++) {
        gl.uniform1i(pressureP.uniforms.uPressure, tex(T.pressure.read.texture, 1));
        blit(T.pressure.write); T.pressure.swap();
      }

      gl.useProgram(gradient.program);
      gl.uniform2f(gradient.uniforms.texelSize, texelX, texelY);
      gl.uniform1i(gradient.uniforms.uPressure, tex(T.pressure.read.texture, 0));
      gl.uniform1i(gradient.uniforms.uVelocity, tex(T.velocity.read.texture, 1));
      blit(T.velocity.write); T.velocity.swap();

      gl.useProgram(advect.program);
      gl.uniform2f(advect.uniforms.texelSize, texelX, texelY);
      gl.uniform1i(advect.uniforms.uVelocity, tex(T.velocity.read.texture, 0));
      gl.uniform1i(advect.uniforms.uSource, tex(T.velocity.read.texture, 0));
      gl.uniform1f(advect.uniforms.uDt, DT);
      gl.uniform1f(advect.uniforms.uDissipation, Math.pow(cfg.velocityDissipation, delta * 60));
      blit(T.velocity.write); T.velocity.swap();

      gl.uniform1i(advect.uniforms.uVelocity, tex(T.velocity.read.texture, 0));
      gl.uniform1i(advect.uniforms.uSource, tex(T.dye.read.texture, 1));
      gl.uniform1f(advect.uniforms.uDissipation, Math.pow(cfg.densityDissipation, delta * 60));
      blit(T.dye.write); T.dye.swap();
    }
    var c1 = cfg.color.map(srgbToLinear), c2 = cfg.color2.map(srgbToLinear);
    function pintar() {
      gl.useProgram(display.program);
      gl.uniform1i(display.uniforms.uFluid, tex(T.dye.read.texture, 0));
      gl.uniform3f(display.uniforms.uColor, c1[0], c1[1], c1[2]);
      gl.uniform3f(display.uniforms.uColor2, c2[0], c2[1], c2[2]);
      gl.uniform1f(display.uniforms.uMix2, cfg.mix2);
      gl.uniform1f(display.uniforms.uMaxAlpha, cfg.maxAlpha);
      gl.uniform1f(display.uniforms.uIntensity, cfg.intensity);
      blit(null);
    }

    /* brisa: dos agitadores invisibles que recorren curvas de Lissajous */
    var agitadores = [
      { ax: 0.38, ay: 0.30, fx: 0.071, fy: 0.113, ph: 0.0, prev: null },
      { ax: 0.34, ay: 0.34, fx: 0.059, fy: 0.087, ph: 2.1, prev: null }
    ];
    var tBrisa = Math.random() * 100;
    function brisa(delta) {
      tBrisa += delta;
      var w = Math.max(output.clientWidth, 1), h = Math.max(output.clientHeight, 1);
      for (var i = 0; i < agitadores.length; i++) {
        var s = agitadores[i];
        var x = 0.5 + s.ax * Math.sin(tBrisa * s.fx * 6.2832 + s.ph);
        var y = 0.5 + s.ay * Math.sin(tBrisa * s.fy * 6.2832 + s.ph * 1.7);
        if (s.prev) splat(x, y, (x - s.prev[0]) * w * cfg.force * cfg.ambient, (y - s.prev[1]) * h * cfg.force * cfg.ambient, cfg.ambientInk);
        s.prev = [x, y];
      }
    }

    var cola = [], raf = 0, ultimo = performance.now(), corriendo = false, visible = false, cuadros = 0;
    function cuadro(now) {
      if (!visible || document.hidden) { corriendo = false; return; }
      var delta = Math.min((now - ultimo) / 1000, 1 / 30);
      ultimo = now;
      while (cola.length) { var q = cola.shift(); splat(q[0], q[1], q[2], q[3], cfg.ink); }
      brisa(delta);
      paso(delta);
      pintar();
      cuadros++;
      raf = requestAnimationFrame(cuadro);
    }
    function empezar() {
      if (corriendo || !visible || document.hidden || reducido) return;
      corriendo = true; ultimo = performance.now();
      raf = requestAnimationFrame(cuadro);
    }
    function parar() {
      cancelAnimationFrame(raf); corriendo = false; punteros = {};
      for (var i = 0; i < agitadores.length; i++) agitadores[i].prev = null;
    }

    var reducido = false;
    if (mq) {
      var alCambiar = function () {
        reducido = mq.matches;
        document.documentElement.classList.toggle("sv-liquido-on", !reducido);   // con «reducir movimiento» el velo se esconde
        if (reducido) parar(); else empezar();
      };
      if (mq.addEventListener) mq.addEventListener("change", alCambiar); else if (mq.addListener) mq.addListener(alCambiar);
    }
    document.addEventListener("visibilitychange", function () { if (document.hidden) parar(); else empezar(); });

    /* el lienzo es sticky: su posición cambia con el scroll, así que se cachea y se refresca */
    var rect = output.getBoundingClientRect();
    function refrescar() { rect = output.getBoundingClientRect(); }
    // Solo hace falta mientras el velo está a la vista (al aparecer se mide de nuevo): así no se
    // lee el diseño en cada evento de scroll del resto de la página.
    window.addEventListener("scroll", function () { if (visible) refrescar(); }, { capture: true, passive: true });
    window.addEventListener("resize", refrescar, { passive: true });

    var punteros = {};
    function enCola(s) { if (cola.length >= 64) cola.shift(); cola.push(s); }
    window.addEventListener("pointermove", function (e) {
      if (!visible || reducido || document.hidden) return;
      var px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (px < 0 || px > rect.width || py < 0 || py > rect.height) { delete punteros[e.pointerId]; return; }
      var prev = punteros[e.pointerId];
      punteros[e.pointerId] = { x: px, y: py };
      if (!prev) return;
      enCola([px / rect.width, 1 - py / rect.height, (px - prev.x) * cfg.force, -(py - prev.y) * cfg.force]);
    }, { passive: true });
    var soltar = function (e) { delete punteros[e.pointerId]; };
    window.addEventListener("pointerup", soltar, { passive: true });
    window.addEventListener("pointercancel", soltar, { passive: true });

    var ro = new ResizeObserver(function () { medir(); refrescar(); });
    ro.observe(output);
    // visible solo si de verdad asoma (ratio > 0): con la sección pegada justo bajo la portada,
    // «tocar el borde» cuenta como intersección y el velo correría sin verse.
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1];
      visible = e.isIntersecting && e.intersectionRatio > 0;
      if (visible) { refrescar(); empezar(); } else parar();
    }, { threshold: [0, 0.01] }).observe(output);

    output.addEventListener("webglcontextlost", function (e) { e.preventDefault(); parar(); visible = false; document.documentElement.classList.remove("sv-liquido-on"); }, false);

    return {
      get corriendo() { return corriendo; },
      get cuadros() { return cuadros; },
      get config() { return cfg; },
      lienzo: output
    };
  }
})();
