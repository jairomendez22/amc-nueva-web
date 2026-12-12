/* ==========================================================================
   Fondo vivo · escena (módulo ES, lo carga assets/js/efectos/fondo-vivo.js)
   Un solo lienzo fijo detrás de todas las secciones claras:
   1) «Seda de luz»: pliegues de luz perlada que fluyen despacio sobre el papel
      azulado, con manchas cálidas doradas y un resplandor que sigue al cursor.
   2) «Polvo dorado»: motas doradas a distintas profundidades; las cercanas se
      mueven más con el cursor y con el scroll (sensación 3D).
   (2026-12-09) El polvo dorado está apagado (CON_POLVO = false): Jairo pidió quitar los círculos dorados.
   Para volver a verlo basta con poner CON_POLVO = true.
   Cada sección tiene su ánimo de color; GSAP lo cambia suave al llegar a ella.
   Se pausa con el hero a la vista, con la pestaña oculta y fuera de las secciones.
   ========================================================================== */
import {
  WebGLRenderer, Scene, OrthographicCamera, Mesh, PlaneGeometry, ShaderMaterial,
  Points, BufferGeometry, BufferAttribute, Color, Vector2
} from "../vendor/three-fondo.min.js?v=1";

/* ---------- Ánimo de color por sección (todo dentro de la paleta de la marca) ---------- */
// Carácter de cada sección tomado del informe de Gemini (investigacion-2027/fondo-vivo/informe-gemini.md):
// servicios papel azulado, por qué perla serena, farmacia blanco brillante, nosotros luz solar
// cálida, contacto seda y arena, pie cielo claro. Los fríos son algo más hondos que los suyos
// para que el movimiento se note; todo queda muy claro (títulos #0E1433 > 12:1).
const ANIMOS = {
  "servicios":         { base: "#F3F6FC", frio: "#DCE6FB", calido: "#F6EAC8", oro: 0.30 },
  "por-que-elegirnos": { base: "#F5F7FC", frio: "#E1E8F8", calido: "#F6ECD3", oro: 0.40 },
  "farmacia":          { base: "#FCFCFE", frio: "#E3EBFD", calido: "#F7E9C6", oro: 0.45 },
  "nosotros":          { base: "#F5F6FA", frio: "#DDE6FA", calido: "#F4E2B8", oro: 0.60 },
  "contacto":          { base: "#FBFBFD", frio: "#DFE8FC", calido: "#F5EAD2", oro: 0.50 },
  "pie":               { base: "#F3F6FC", frio: "#D9E5FA", calido: "#F6EAC8", oro: 0.25 }
};
const ANIMO_INICIAL = ANIMOS.servicios;
const CON_POLVO = false;   // motas doradas: apagadas desde 2026-12-09 (pedido de Jairo)

/* ---------- Shaders ---------- */
const RUIDO = /* glsl */`
  // Simplex 3D de Ashima Arts / Stefan Gustavson (licencia MIT)
  vec3 m289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 m289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 perm(vec4 x){return m289(((x*34.0)+10.0)*x);}
  vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}
  float snoise(vec3 v){
    const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
    vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
    i=m289(i);
    vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
    float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
    vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
    vec4 nm=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=nm.x; p1*=nm.y; p2*=nm.z; p3*=nm.w;
    vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
    return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }
  float hash12(vec2 p){vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z);}
`;

const SEDA_VS = /* glsl */`
  void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const SEDA_FS = /* glsl */`
  precision highp float;
  uniform float uTime;
  uniform vec2  uRes;        // tamaño del lienzo en píxeles reales
  uniform vec2  uPuntero;    // 0..1, ya amortiguado
  uniform vec2  uDesp;       // desplazamiento por scroll, en altos de pantalla
  uniform float uBrillo;     // fuerza del resplandor del cursor
  uniform vec3  uBase, uFrio, uCalido;
  uniform float uOro;
  ${RUIDO}
  void main(){
    vec2 p = gl_FragCoord.xy / uRes.y;           // unidades = alto de pantalla
    p += vec2(uDesp.x, -uDesp.y);                 // el fondo viaja más lento que el contenido
    float t = uTime * 0.045;

    // tela: dominio deformado por ruido, pliegues en diagonal
    vec2 q = vec2(snoise(vec3(p * 0.55, t)), snoise(vec3(p * 0.55 + vec2(4.1, 1.7), t * 1.1)));
    vec2 r = p + q * 0.55;
    float n = snoise(vec3(r * 0.9, t * 0.8));
    float f = sin(dot(r, vec2(1.35, 0.85)) * 3.2 + n * 2.4 + t * 2.0);
    float cresta = pow(0.5 + 0.5 * f, 6.0);       // filos de luz finos
    float valle  = pow(0.5 - 0.5 * f, 2.0);       // sombra ancha y suave

    vec3 col = mix(uBase, uFrio, valle * 0.85);
    // brillo perlado sobre los filos: va de azul pálido a dorado pálido (sin rosados)
    float tornasol = 0.5 + 0.5 * sin(n * 3.0 + r.x * 2.2 + t * 1.5);
    vec3 perla = mix(vec3(0.945, 0.962, 1.0), vec3(1.0, 0.975, 0.915), tornasol);
    col = mix(col, perla, cresta * 0.8);

    // zonas cálidas doradas que van y vienen
    float w = smoothstep(0.15, 0.85, snoise(vec3(p * 0.35 + 9.0, t * 0.6)) * 0.5 + 0.5) * uOro;
    col = mix(col, uCalido, w * 0.55 * (0.4 + 0.6 * cresta + 0.3 * valle));

    // resplandor que sigue al cursor
    vec2 d = (gl_FragCoord.xy - uPuntero * uRes) / uRes.y;
    float g = exp(-dot(d, d) * 7.0) * uBrillo;
    col = mix(col, uCalido, g * 0.42);
    col += g * 0.03;

    // tramado: evita las bandas de los degradados suaves
    col += (hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5) * (1.6 / 255.0);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const POLVO_VS = /* glsl */`
  uniform float uTime;
  uniform float uPx;         // píxeles reales por píxel CSS
  uniform vec2  uPunteroN;   // -1..1, amortiguado
  uniform vec2  uDesp;       // desplazamiento por scroll (altos de pantalla)
  attribute vec3  aPos;      // x, y en -1..1 ; z = cercanía 0 (lejos) .. 1 (cerca)
  attribute float aTam;
  attribute float aFase;
  varying float vCerca;
  varying float vTitila;
  void main(){
    float z = aPos.z;
    vec2 p = aPos.xy;
    p.y += uTime * (0.010 + 0.028 * z);                         // sube despacio
    p.y += uDesp.y * (0.25 + 1.35 * z);                         // parallax de scroll: las cercanas, más
    p.x -= uDesp.x * (0.25 + 1.35 * z);
    p.x += sin(uTime * 0.25 + aFase * 6.2831) * 0.03 * (0.5 + z);
    p += uPunteroN * (0.010 + 0.055 * z);                       // parallax del cursor
    p = mod(p + 1.15, 2.3) - 1.15;
    gl_Position = vec4(p, 0.0, 1.0);
    gl_PointSize = aTam * uPx * (0.55 + 0.9 * z);
    vCerca = z;
    vTitila = 0.65 + 0.35 * sin(uTime * (0.7 + aFase) + aFase * 20.0);
  }
`;
const POLVO_FS = /* glsl */`
  precision highp float;
  uniform float uAlfa;
  varying float vCerca;
  varying float vTitila;
  void main(){
    // perlita de oro: una esfera diminuta con luz arriba a la izquierda, como los botones dorados
    vec2 c = (gl_PointCoord - 0.5) * 2.0;
    float r = length(c);
    float borde = smoothstep(1.0, 0.8, r);
    vec3 nrm = vec3(c.x, -c.y, sqrt(max(0.0, 1.0 - r * r)));
    float luz = clamp(dot(nrm, normalize(vec3(-0.5, 0.6, 0.65))), 0.0, 1.0);
    vec3 oro = mix(vec3(0.722, 0.565, 0.235), vec3(0.867, 0.733, 0.388), luz);       // #B8903C → #DDBB63
    oro = mix(oro, vec3(1.0, 0.957, 0.816), pow(luz, 10.0));                          // brillo #FFF4D0
    float a = borde * (0.55 + 0.4 * vCerca) * vTitila * uAlfa;
    if (a < 0.01) discard;
    gl_FragColor = vec4(oro, a);
  }
`;

/* ---------- Escena ---------- */
export function iniciar(secciones) {
  const html = document.documentElement;
  const gsap = window.gsap;
  const ST = window.ScrollTrigger;
  const ratonFino = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const angosta = innerWidth < 760;

  const lienzo = document.createElement("canvas");
  lienzo.className = "fv-lienzo";
  lienzo.setAttribute("aria-hidden", "true");
  document.body.insertBefore(lienzo, document.body.firstChild);

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas: lienzo, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: false });
  } catch (e) { lienzo.remove(); return; }
  renderer.setClearColor(new Color(ANIMO_INICIAL.base), 1);

  const escena = new Scene();
  const camara = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uSeda = {
    uTime: { value: 0 }, uRes: { value: new Vector2(1, 1) }, uPuntero: { value: new Vector2(0.65, 0.6) },
    uDesp: { value: new Vector2(0, 0) }, uBrillo: { value: ratonFino ? 0 : 0.55 },
    uBase: { value: new Color(ANIMO_INICIAL.base) }, uFrio: { value: new Color(ANIMO_INICIAL.frio) },
    uCalido: { value: new Color(ANIMO_INICIAL.calido) }, uOro: { value: ANIMO_INICIAL.oro }
  };
  const seda = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ uniforms: uSeda, vertexShader: SEDA_VS, fragmentShader: SEDA_FS, depthTest: false, depthWrite: false }));
  seda.frustumCulled = false;
  escena.add(seda);

  // polvo dorado: menos motas en el teléfono
  const N = angosta ? 34 : 80;
  const pos = new Float32Array(N * 3), tam = new Float32Array(N), fase = new Float32Array(N);
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) {
    const z = Math.pow(azar(), 1.6);              // la mayoría lejos, pocas cerca
    pos[i * 3] = azar() * 2.3 - 1.15; pos[i * 3 + 1] = azar() * 2.3 - 1.15; pos[i * 3 + 2] = z;
    tam[i] = 3.5 + azar() * 4.5;
    fase[i] = azar();
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(new Float32Array(N * 3), 3));  // three lo pide; no se usa
  geo.setAttribute("aPos", new BufferAttribute(pos, 3));
  geo.setAttribute("aTam", new BufferAttribute(tam, 1));
  geo.setAttribute("aFase", new BufferAttribute(fase, 1));
  const uPolvo = { uTime: uSeda.uTime, uPx: { value: 1 }, uPunteroN: { value: new Vector2(0, 0) }, uDesp: uSeda.uDesp, uAlfa: { value: 1 } };
  const polvo = new Points(geo, new ShaderMaterial({ uniforms: uPolvo, vertexShader: POLVO_VS, fragmentShader: POLVO_FS, transparent: true, depthTest: false, depthWrite: false }));
  polvo.frustumCulled = false;
  polvo.renderOrder = 1;
  if (CON_POLVO) escena.add(polvo);

  /* ---------- Tamaño: tope por densidad y por área (lo suave no necesita 3×) ---------- */
  function medir() {
    const w = lienzo.clientWidth || innerWidth, h = lienzo.clientHeight || innerHeight;
    let px = Math.min(devicePixelRatio || 1, 1.5);
    const tope = 2.4e6;
    if (w * h * px * px > tope) px = Math.sqrt(tope / (w * h));
    renderer.setPixelRatio(px);
    renderer.setSize(w, h, false);
    uSeda.uRes.value.set(Math.round(w * px), Math.round(h * px));
    uPolvo.uPx.value = px;
  }
  medir();
  new ResizeObserver(medir).observe(lienzo);

  /* ---------- Puntero (solo con mouse) ---------- */
  const meta = { x: 0.65, y: 0.6 };
  if (ratonFino) {
    addEventListener("pointermove", (e) => {
      meta.x = e.clientX / innerWidth; meta.y = 1 - e.clientY / innerHeight;
      if (gsap) gsap.to(uSeda.uBrillo, { value: 1, duration: 0.6, overwrite: true });
      else uSeda.uBrillo.value = 1;
    }, { passive: true });
    document.addEventListener("pointerleave", () => {
      if (gsap) gsap.to(uSeda.uBrillo, { value: 0, duration: 1.2, overwrite: true });
      else uSeda.uBrillo.value = 0;
    });
  }

  /* ---------- Scroll: vertical, y de lado mientras los servicios avanzan de lado ---------- */
  const sv = document.querySelector(".sv");
  function stServicios() {
    if (!ST || !sv) return null;
    // Servicios ya no usa pin (va con position: sticky): su disparador se llama «servicios».
    return ST.getById("servicios") || ST.getAll().find((s) => s.pin === sv || (s.trigger === sv && s.pin)) || null;
  }
  let pinSv = null;
  function desplazamiento() {
    const y = scrollY, alto = innerHeight;
    if (!pinSv) pinSv = stServicios();
    if (pinSv && y > pinSv.start) {
      const dentro = Math.min(y, pinSv.end) - pinSv.start;          // px avanzados de lado
      const fuera = Math.max(0, y - pinSv.end);
      uSeda.uDesp.value.set((dentro / alto) * 0.22, ((pinSv.start + fuera) / alto) * 0.22);
    } else {
      uSeda.uDesp.value.set(0, (y / alto) * 0.22);
    }
  }

  /* ---------- Ánimo por sección: la que cruza la línea del medio de la pantalla ---------- */
  function ponerAnimo(id) {
    const a = ANIMOS[id];
    if (!a) return;
    const d = 1.6, ease = "sine.inOut";
    const tono = (u, hex) => {
      const c = new Color(hex);
      if (gsap) gsap.to(u.value, { r: c.r, g: c.g, b: c.b, duration: d, ease, overwrite: true });
      else u.value.copy(c);
    };
    tono(uSeda.uBase, a.base); tono(uSeda.uFrio, a.frio); tono(uSeda.uCalido, a.calido);
    if (gsap) gsap.to(uSeda.uOro, { value: a.oro, duration: d, ease, overwrite: true });
    else uSeda.uOro.value = a.oro;
  }
  const ioAnimo = new IntersectionObserver((ents) => {
    for (const e of ents) if (e.isIntersecting) ponerAnimo(e.target.id);
  }, { rootMargin: "-50% 0px -50% 0px" });
  secciones.forEach((s) => s.id && ioAnimo.observe(s));

  /* ---------- Solo se dibuja si alguna sección clara está a la vista ---------- */
  const visibles = new Set();
  // Margen de -1 px: con Servicios pegado justo bajo la portada, «tocar el borde» contaba como
  // intersección y la seda se dibujaba a pantalla completa detrás del hero, sin verse.
  const ioVista = new IntersectionObserver((ents) => {
    for (const e of ents) e.isIntersecting ? visibles.add(e.target) : visibles.delete(e.target);
  }, { rootMargin: "-1px 0px -1px 0px" });
  secciones.forEach((s) => ioVista.observe(s));
  const activo = () => visibles.size > 0 && !document.hidden;

  /* ---------- Bucle (con el reloj de GSAP, así va al compás de ScrollTrigger) ---------- */
  let ultimo = performance.now();
  let t = 0;
  let auto = 0;
  let par = false;
  let yAntes = -1;
  const ahorro = !ratonFino;             // teléfonos y tabletas: con la página quieta, 30 cuadros/s
  function cuadro() {
    const ahora = performance.now();
    const quieta = scrollY === yAntes;
    yAntes = scrollY;
    if (!activo()) { ultimo = ahora; return; }
    par = !par;
    if (ahorro && quieta && par) return;   // la seda va lenta: a 30 cuadros/s no se nota
    const dt = Math.min(0.05, (ahora - ultimo) / 1000);
    ultimo = ahora;
    t += dt;
    uSeda.uTime.value = t;
    if (!ratonFino) {                     // teléfono: el resplandor pasea solo
      auto += dt;
      meta.x = 0.5 + 0.32 * Math.sin(auto * 0.21);
      meta.y = 0.55 + 0.25 * Math.sin(auto * 0.13 + 1.3);
    }
    const k = 1 - Math.exp(-dt * 3);       // amortiguado: ~3 por segundo
    const pu = uSeda.uPuntero.value;
    pu.x += (meta.x - pu.x) * k; pu.y += (meta.y - pu.y) * k;
    uPolvo.uPunteroN.value.set((pu.x - 0.5) * 2, (pu.y - 0.5) * 2);
    desplazamiento();
    renderer.render(escena, camara);
  }

  // primer cuadro antes de mostrar el lienzo (sin parpadeo)
  desplazamiento();
  renderer.render(escena, camara);
  requestAnimationFrame(() => {
    html.classList.add("fv-on");
    if (gsap && gsap.ticker) gsap.ticker.add(cuadro);
    else (function bucle() { cuadro(); requestAnimationFrame(bucle); })();
    if (ST) ST.addEventListener("refresh", () => { pinSv = stServicios(); });
  });

  // si el navegador pierde el contexto, vuelve el color de siempre
  lienzo.addEventListener("webglcontextlost", (e) => { e.preventDefault(); html.classList.remove("fv-on"); });
  lienzo.addEventListener("webglcontextrestored", () => { medir(); renderer.render(escena, camara); html.classList.add("fv-on"); });

  window.FondoVivo = { ponerAnimo, renderer, uSeda, uPolvo };
}
