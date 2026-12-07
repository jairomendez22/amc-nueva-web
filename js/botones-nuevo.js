/* ============================================================
   Botones «globo» — Animal Medical Center (js/botones-nuevo.js)
   Recreación del «Balloon Button» de Malay (@pmalay694): papel metalizado inflado
   que se hunde donde lo presionas y vuelve a llenarse.

   - Un solo contexto WebGL para toda la página. Pinta cada botón en su propio
     <canvas> 2D y solo vuelve a pintar al presionar, al cambiar de tamaño o de paleta.
   - El texto es el del propio botón (DOM): nítido, accesible y traducible.
     Al presionar, una copia aria-hidden de las letras se junta hacia el dedo
     y desaparece al volver al reposo (en reposo se ve siempre el texto original).
   - Sin JS o sin WebGL queda la piel hecha con degradados de css/botones-nuevo.css.
   - «Reducir movimiento»: piel quieta, sin hundimiento ni inflado.
   - El inflado al pasar el cursor solo corre con (hover:hover) y (pointer:fine).
   - Compatible con la CSP del sitio: sin estilos ni scripts en línea
     (los estilos se escriben con el CSSOM, que la CSP permite).

   Uso: <a class="globo globo--oro" href="…">Agenda tu cita</a>
   Variantes en CSS: --oro, --linea, --noche, --chip, --wa (y --negro, la referencia).
   Para botones que aparezcan después: window.Globo.iniciar(elementoPadre).
   ============================================================ */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.matchMedia || !document.querySelectorAll) return;

  var doc = document;
  var mqFino = window.matchMedia('(hover: hover) and (pointer: fine)');
  var mqQuieto = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* Ritmo medido cuadro a cuadro en la referencia (video a 30 cps):
     entra al 72 % en 67 ms y al 96 % en 133 ms; sale igual; sin rebote.
     Eso es un resorte con amortiguación crítica de ω ≈ 38 rad/s. */
  var OMEGA = 38;
  var OMEGA_INFLADO = 16;   // inflado al pasar el cursor (solo versiones de marca)
  var OMEGA_DEDO = 30;      // el hundimiento sigue al dedo si se arrastra
  var SOSTEN = 140;         // ms mínimos hundido, para que un clic corto se note
  /* Pellizco del texto, medido en la referencia:
     desplazamiento = A · d · e^(−(d/σ)²), con A = 0,3 y σ = 1,26 × alto del botón. */
  var PELLIZCO_A = 0.30, PELLIZCO_S = 1.26;
  var ENCOGE = 0.019;       // el contorno se mete 3 px por lado en un botón de 160 px

  var hosts = [];
  var activos = [];
  var raf = 0, tPrevio = 0;

  /* ---------------- WebGL compartido ---------------- */
  var gl = null, glLienzo = null, glOk = false, loc = {}, MAXW = 48;

  var VERT = 'attribute vec2 aP;void main(){gl_Position=vec4(aP,0.0,1.0);}';

  function fragmento(maxw) {
    return [
      'precision highp float;',
      '#define MAXW ' + maxw,
      'uniform vec2 uRes;uniform vec2 uOff;uniform vec2 uSize;uniform float uRad;uniform float uG;uniform float uHund;',
      'uniform vec3 uPress;uniform float uInfl;',
      'uniform vec3 uC0;uniform vec3 uC1;uniform vec3 uC2;',
      'uniform vec4 uEnv;uniform vec4 uEnv2;uniform vec4 uBand;uniform vec2 uBandLim;',
      'uniform vec4 uN;uniform vec4 uW[MAXW];',
      'float sdRR(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+vec2(r);return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;}',
      'float smin(float a,float b,float k){float h=max(k-abs(a-b),0.0)/k;return min(a,b)-h*h*k*0.25;}',
      'float lobulo(vec3 R,vec3 L,float k){return pow(max(dot(R,normalize(L)),0.0),k);}',
      'float alto(vec2 p){',
      '  vec2 c=0.5*uSize;float E=c.y;',
      '  float dv=min(p.y,uSize.y-p.y);float dh=min(p.x,uSize.x-p.x);',
      /* Distancia al borde con las esquinas suavizadas (almohada, no caja) y que llega a 0
         justo en el contorno redondeado que recorta el CSS. */
      '  float e=min(smin(dv,dh,0.06*uSize.y),-sdRR(p-c,c,uRad));',
      '  float u=1.0-clamp(e/E,0.0,1.0);',
      '  float h=uInfl*(1.0-0.25*uPress.z)*0.8*E*(1.0-pow(u,1.8));',
      /* Costura fina en la diagonal de cada esquina (se apaga hacia adentro). */
      '  float cw=max(1.0,0.01*uSize.y);float dl=abs(dv-dh);',
      '  h+=uEnv2.z*cw*0.8*exp(-(dl*dl)/(cw*cw))*(1.0-smoothstep(0.04*E,0.6*E,min(dv,dh)));',
      /* Pliegues cortos en estrella en cada esquina (cada esquina con su propio ángulo). */
      '  vec2 q=vec2(min(p.x,uSize.x-p.x),min(p.y,uSize.y-p.y));',
      '  float ci=(p.x>c.x?1.0:0.0)+(p.y>c.y?2.0:0.0);',
      '  vec2 vq=q-vec2(0.3*uRad);float rq=length(vq);float aq=atan(vq.y,vq.x+1e-4);',
      '  float cw2=max(0.9,0.008*uSize.y);float fq=1.0-smoothstep(0.04*uSize.y,0.26*uSize.y,rq);',
      '  float s1=rq*sin(aq-1.115-0.05*ci);float s2=rq*sin(aq-0.425-0.04*ci);',
      '  h+=uEnv2.z*cw2*0.7*fq*(0.8*exp(-(s1*s1)/(cw2*cw2))+0.6*exp(-(s2*s2)/(cw2*cw2)));',
      /* Arrugas junto a los bordes: lista sembrada en JS (igual en cualquier GPU). */
      '  vec2 P=uPress.xy;float D=uPress.z;vec2 v=p-P;float r2=dot(v,v);',
      '  float a1=uN.x;float a2=a1+uN.y;float a3=a2+uN.z;float tot=a3+uN.w;float suma=0.0;',
      '  float lp=0.55*uSize.y;',
      '  for(int i=0;i<MAXW;i++){',
      '    float fi=float(i);if(fi>=tot)break;',
      '    vec4 w=uW[i];',
      '    float s=(fi<a2?p.x:p.y)-uG;',
      '    float n=fi<a1?p.y:(fi<a2?uSize.y-p.y:(fi<a3?p.x:uSize.x-p.x));',
      /* Al presionar, las arrugas del borde más cercano al dedo se alargan y marcan hacia él. */
      '    float ps=fi<a2?P.x:P.y;',
      '    float pn=fi<a1?P.y:(fi<a2?uSize.y-P.y:(fi<a3?P.x:uSize.x-P.x));',
      '    float k=D*exp(-((w.x-ps)*(w.x-ps))/(lp*lp))*exp(-pn/uSize.y);',
      '    float tt=n/(w.y*(1.0+0.45*k));',
      '    if(tt<1.0){float an=w.w*(1.0-0.3*tt);float aa=abs(s-w.x)/an;',
      '      if(aa<1.0){suma+=(w.z+1.3*k*abs(w.z))*(1.0-aa*aa*(3.0-2.0*aa))*(1.0-tt*tt*(3.0-2.0*tt));}}',
      '  }',
      '  h+=suma*uEnv2.y;',
      /* Hundimiento ancho y suave donde presiona el dedo. */
      '  float rho=0.44*uSize.y;h-=D*uHund*E*exp(-r2/(rho*rho));',
      '  return h;',
      '}',
      'void main(){',
      '  vec2 f=gl_FragCoord.xy-uOff;',
      '  vec2 p=vec2(f.x,uRes.y-f.y)*(uSize/uRes);',
      '  float e=0.75*uSize.x/uRes.x;',
      '  float h0=alto(p);float hx=alto(p+vec2(e,0.0));float hy=alto(p+vec2(0.0,e));',
      '  vec3 n=normalize(vec3(-(hx-h0)/e,(hy-h0)/e,1.0));',
      '  vec3 R=vec3(2.0*n.z*n.x,2.0*n.z*n.y,2.0*n.z*n.z-1.0);',
      /* Estudio con luces suaves: caja grande arriba y al frente (algo a la izquierda),
         techo tenue detrás, pared clara a la izquierda, piso tenue y la cámara al frente. */
      '  float inclina=mix(1.0+uEnv2.x,1.0-uEnv2.x,clamp(p.x/uSize.x,0.0,1.0));',
      '  float b=uEnv.x*lobulo(R,vec3(0.0,0.0,1.0),2.0)',
      '    +uEnv.y*lobulo(R,vec3(-0.12,0.8,0.5),5.0)*inclina*(1.0+0.6*uPress.z*exp(-dot(p-uPress.xy,p-uPress.xy)/(0.8*uSize.y*0.8*uSize.y)))',
      '    +0.15*uEnv.y*lobulo(R,vec3(0.0,0.75,-0.66),2.0)',
      '    +uEnv.z*lobulo(R,vec3(-1.0,-0.1,0.3),4.0)',
      '    +uEnv.w*lobulo(R,vec3(0.0,-0.75,-0.66),4.0);',
      /* Bajo el texto el tono se queda entre un mínimo y un máximo: contraste AA siempre. */
      /* Límite suave (sin escalones) y difuminado amplio: no deja un recuadro visible. */
      '  vec2 bq=max(uBand.xy-p,p-uBand.zw);',
      '  float m=1.0-smoothstep(0.0,0.45*uSize.y,max(max(bq.x,bq.y),0.0));',
      '  float bc=b;float kk=0.07;',
      '  if(uBandLim.x>0.0){bc=uBandLim.x+kk*log(1.0+exp((bc-uBandLim.x)/kk));}',
      '  if(uBandLim.y<5.0){bc=uBandLim.y-kk*log(1.0+exp((uBandLim.y-bc)/kk));}',
      '  b=mix(b,bc,m);',
      '  vec3 col=b<0.5?mix(uC0,uC1,b*2.0):mix(uC1,uC2,clamp(b*2.0-1.0,0.0,1.0));',
      '  col+=uEnv2.w*max(b-1.0,0.0);',
      '  gl_FragColor=vec4(col,1.0);',
      '}'
    ].join('\n');
  }

  function compilar(tipo, src) {
    var s = gl.createShader(tipo);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
    return s;
  }

  function iniciarGL() {
    glOk = false;
    try {
      if (!glLienzo) {
        glLienzo = doc.createElement('canvas');
        glLienzo.width = 2; glLienzo.height = 2;
        glLienzo.addEventListener('webglcontextlost', function (e) {
          e.preventDefault(); glOk = false;
          hosts.forEach(function (h) { h.gl = false; h.el.classList.remove('globo--gl'); });
        });
        glLienzo.addEventListener('webglcontextrestored', function () {
          if (iniciarGL()) hosts.forEach(function (h) { h.sucio = true; if (h.visto) pintar(h); });
        });
      }
      var op = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false };
      gl = glLienzo.getContext('webgl', op) || glLienzo.getContext('experimental-webgl', op);
      if (!gl) return false;
      var alta = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!alta || alta.precision < 16) return false;
      var lim = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) || 64;
      MAXW = Math.max(8, Math.min(48, lim - 24));
      var vs = compilar(gl.VERTEX_SHADER, VERT), fs = compilar(gl.FRAGMENT_SHADER, fragmento(MAXW));
      if (!vs || !fs) return false;
      var pr = gl.createProgram();
      gl.attachShader(pr, vs); gl.attachShader(pr, fs);
      gl.bindAttribLocation(pr, 0, 'aP');
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      ['uRes', 'uOff', 'uSize', 'uG', 'uHund', 'uRad', 'uPress', 'uInfl', 'uC0', 'uC1', 'uC2', 'uEnv', 'uEnv2', 'uBand', 'uBandLim', 'uN', 'uW']
        .forEach(function (k) { loc[k] = gl.getUniformLocation(pr, k); });
      glOk = true;
    } catch (err) { glOk = false; }
    return glOk;
  }

  /* ---------------- utilidades ---------------- */
  function semilla(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function azar(s) {
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function color(txt, def) {
    txt = (txt || '').trim() || def;
    var m;
    if (txt.charAt(0) === '#') {
      var s = txt.slice(1);
      if (s.length === 3) s = s.replace(/./g, '$&$&');
      var n = parseInt(s.slice(0, 6), 16);
      return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
    }
    if ((m = txt.match(/rgba?\(([^)]+)\)/))) {
      var p = m[1].split(/[\s,\/]+/).map(parseFloat);
      return [p[0] / 255, p[1] / 255, p[2] / 255];
    }
    return color(def, '#000');
  }
  function num(cs, k, def) { var v = parseFloat(cs.getPropertyValue(k)); return isFinite(v) ? v : def; }

  function leerPaleta(h) {
    var cs = getComputedStyle(h.el);
    h.pal = {
      c0: color(cs.getPropertyValue('--globo-c0'), '#000000'),
      c1: color(cs.getPropertyValue('--globo-c1'), '#7a7a7a'),
      c2: color(cs.getPropertyValue('--globo-c2'), '#f2f2f2'),
      env: [num(cs, '--globo-relleno', 0.03), num(cs, '--globo-arriba', 0.62), num(cs, '--globo-lado', 0.3), num(cs, '--globo-suelo', 0.15)],
      env2: [num(cs, '--globo-inclina', 0.3), num(cs, '--globo-arrugas', 1), num(cs, '--globo-pliegue', 1), num(cs, '--globo-destello', 0.4)],
      bmin: num(cs, '--globo-banda-min', 0),
      bmax: num(cs, '--globo-banda-max', 9),
      infl: num(cs, '--globo-inflado', 1),
      hover: num(cs, '--globo-hover', 1) > 0,
      pellizco: num(cs, '--globo-pellizco', PELLIZCO_A),
      hundir: num(cs, '--globo-hundir', 0.6)
    };
    var br = parseFloat(cs.borderTopLeftRadius) || 0;
    h.rCss = Math.max(0, br);
    h.r = Math.max(0, Math.min(br, h.H / 2, h.W / 2));
  }

  /* Arrugas sembradas: posición a lo largo del borde, largo, altura y ancho (px CSS).
     Ancho mínimo de 1,1 px y separación mínima de 9 px: en botones chicos salen menos
     y no se vuelven polvo. */
  function arrugas(h) {
    var W = h.W, H = h.H, rnd = azar(h.semilla), lista = [], n = [0, 0, 0, 0], tope = MAXW;
    function borde(k, largo, p0, p1, l0, l1, a0, a1, margen, ancho) {
      var s = margen + rnd() * Math.max(9, p1 * H);
      while (s < largo - margen && lista.length / 4 < tope) {
        var w = Math.max(1.1, H * (ancho[0] + rnd() * (ancho[1] - ancho[0])));
        var L = Math.max(3, H * (l0 + rnd() * (l1 - l0)));
        var a = w * (a0 + rnd() * (a1 - a0)) * (rnd() < 0.72 ? -1 : 1);
        lista.push(s, L, a, w); n[k]++;
        s += Math.max(9, H * (p0 + Math.pow(rnd(), 1.6) * (p1 - p0) * 1.4));
      }
    }
    var R = Math.max(h.r, H * 0.12);
    borde(0, W, 0.06, 0.15, 0.08, 0.25, 0.25, 0.6, R * 0.7, [0.025, 0.05]);   // arriba
    borde(1, W, 0.12, 0.26, 0.05, 0.16, 0.1, 0.3, R * 0.8, [0.02, 0.04]); // abajo
    borde(2, H, 0.14, 0.28, 0.06, 0.16, 0.2, 0.45, R * 0.8, [0.016, 0.035]); // izquierda
    borde(3, H, 0.14, 0.28, 0.06, 0.16, 0.2, 0.45, R * 0.8, [0.016, 0.035]); // derecha
    var arr = new Float32Array(MAXW * 4);
    arr.set(lista.slice(0, MAXW * 4));
    h.arr = arr; h.nW = n;
  }

  /* Rectángulo del texto (px CSS, relativo al botón), para fijar el tono debajo. */
  function medirBanda(h) {
    var hr = h.el.getBoundingClientRect();
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    var rg = doc.createRange();
    recorrerTexto(h.el, function (nodo) {
      rg.selectNodeContents(nodo);
      var rs = rg.getClientRects();
      for (var i = 0; i < rs.length; i++) {
        var r = rs[i]; if (!r.width) continue;
        x0 = Math.min(x0, r.left - hr.left); y0 = Math.min(y0, r.top - hr.top);
        x1 = Math.max(x1, r.right - hr.left); y1 = Math.max(y1, r.bottom - hr.top);
      }
    });
    h.el.querySelectorAll('svg').forEach(function (sv) {
      if (sv.closest('.globo__piel,.globo__letras')) return;
      var r = sv.getBoundingClientRect(); if (!r.width) return;
      x0 = Math.min(x0, r.left - hr.left); y0 = Math.min(y0, r.top - hr.top);
      x1 = Math.max(x1, r.right - hr.left); y1 = Math.max(y1, r.bottom - hr.top);
    });
    h.banda = x1 > x0 ? [x0 - 4, y0 - 2, x1 + 4, y1 + 2] : [1e5, 1e5, -1e5, -1e5];
  }

  function recorrerTexto(raiz, fn) {
    var w = doc.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!p || (p.closest && p.closest('.globo__piel,.globo__letras,svg'))) return NodeFilter.FILTER_REJECT;
        return /\S/.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var n;
    while ((n = w.nextNode())) fn(n);
  }

  /* ---------------- pintar ---------------- */
  function pintar(h) {
    if (!glOk || !h.ctx || !h.bw || !h.bh || !h.pal) return;
    if (gl.isContextLost()) return;
    if (glLienzo.width < h.bw || glLienzo.height < h.bh) {
      glLienzo.width = Math.max(glLienzo.width, h.bw);
      glLienzo.height = Math.max(glLienzo.height, h.bh);
    }
    var gh = glLienzo.height, p = h.pal;
    gl.viewport(0, gh - h.bh, h.bw, h.bh);
    gl.uniform2f(loc.uRes, h.bw, h.bh);
    gl.uniform2f(loc.uOff, 0, gh - h.bh);
    var g = h.gm;   /* la piel puede estar g px más grande por lado (inflado al pasar el cursor) */
    gl.uniform2f(loc.uSize, h.SW, h.SH);
    gl.uniform1f(loc.uG, g);
    gl.uniform1f(loc.uHund, p.hundir);
    gl.uniform1f(loc.uRad, Math.min(h.rCss, h.SH / 2, h.SW / 2));
    gl.uniform3f(loc.uPress, h.px + g, h.py + g, h.D);
    gl.uniform1f(loc.uInfl, p.infl * (1 + 0.07 * h.inf));
    gl.uniform3fv(loc.uC0, p.c0); gl.uniform3fv(loc.uC1, p.c1); gl.uniform3fv(loc.uC2, p.c2);
    gl.uniform4fv(loc.uEnv, p.env);
    gl.uniform4f(loc.uEnv2, p.env2[0], p.env2[1], p.env2[2], p.env2[3]);
    gl.uniform4f(loc.uBand, h.banda[0] + g, h.banda[1] + g, h.banda[2] + g, h.banda[3] + g);
    gl.uniform2f(loc.uBandLim, p.bmin, p.bmax);
    gl.uniform4f(loc.uN, h.nW[0], h.nW[1], h.nW[2], h.nW[3]);
    gl.uniform4fv(loc.uW, h.arr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    h.ctx.drawImage(glLienzo, 0, 0, h.bw, h.bh, 0, 0, h.bw, h.bh);
    h.sucio = false;
    if (!h.gl) { h.gl = true; h.el.classList.add('globo--gl'); }
  }

  /* ---------------- medir ---------------- */
  function medir(h, W, H, bw, bh) {
    if (!W || !H) return;
    /* W, H: tamaño de la piel. Al inflarse crece por maquetación (inset negativo) y el lienzo
       se vuelve a pintar a su tamaño exacto: nunca se reescala, así no se suaviza. Las arrugas
       se siembran con el tamaño del botón (sin el inflado) para que no «naden». */
    var g = h.g || 0, Wb = W - 2 * g, Hb = H - 2 * g;
    var cambio = Math.abs(Wb - h.W) > 0.1 || Math.abs(Hb - h.H) > 0.1;
    h.gm = g; h.SW = W; h.SH = H;
    if (cambio || !h.W) { h.W = Wb; h.H = Hb; }
    if (h.lienzo.width !== bw) h.lienzo.width = bw;
    if (h.lienzo.height !== bh) h.lienzo.height = bh;
    h.bw = bw; h.bh = bh;
    if (!h.ctx) h.ctx = h.lienzo.getContext('2d', { alpha: false });
    leerPaleta(h);
    if (cambio || !h.arr) { arrugas(h); }
    medirBanda(h);
    if (h.capa) { quitarCapa(h); if (h.D > 0.001) construirCapa(h); }
    aplicarDemo(h);
    h.sucio = true;
    if (h.visto) pintar(h); else pintarEnRatosLibres();
  }

  /* ---------------- letras que se juntan ---------------- */
  var PROPS = ['font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant',
    'font-feature-settings', 'font-variation-settings', 'font-kerning', 'letter-spacing', 'text-transform',
    'color', 'text-shadow', '-webkit-font-smoothing'];

  function construirCapa(h) {
    if (h.capa) return;
    var host = h.el, hr = host.getBoundingClientRect();
    var capa = doc.createElement('span');
    capa.className = 'globo__letras';
    capa.setAttribute('aria-hidden', 'true');
    var items = [], rg = doc.createRange();
    recorrerTexto(host, function (nodo) {
      var cs = getComputedStyle(nodo.parentNode), txt = nodo.data, i = 0;
      while (i < txt.length) {
        var cp = txt.codePointAt(i), lg = cp > 0xFFFF ? 2 : 1, ch = txt.substr(i, lg);
        if (/\S/.test(ch)) {
          rg.setStart(nodo, i); rg.setEnd(nodo, i + lg);
          var rs = rg.getClientRects();
          if (rs.length && rs[0].width) {
            var r = rs[0], sp = doc.createElement('span');
            sp.className = 'globo__l';
            sp.textContent = ch;
            var st = sp.style;
            PROPS.forEach(function (k) { var v = cs.getPropertyValue(k); if (v) st.setProperty(k, v); });
            st.setProperty('left', (r.left - hr.left) + 'px');
            st.setProperty('top', (r.top - hr.top) + 'px');
            st.setProperty('height', r.height + 'px');
            st.setProperty('line-height', r.height + 'px');
            capa.appendChild(sp);
            items.push({ el: sp, cx: r.left - hr.left + r.width / 2, cy: r.top - hr.top + r.height / 2 });
          }
        }
        i += lg;
      }
    });
    host.querySelectorAll('svg').forEach(function (sv) {
      if (sv.closest('.globo__piel,.globo__letras')) return;
      var r = sv.getBoundingClientRect(); if (!r.width) return;
      var cl = sv.cloneNode(true);
      cl.removeAttribute('id');
      cl.querySelectorAll('[id]').forEach(function (x) { x.removeAttribute('id'); });
      cl.setAttribute('class', 'globo__l globo__l--svg');
      var st = cl.style;
      st.setProperty('left', (r.left - hr.left) + 'px');
      st.setProperty('top', (r.top - hr.top) + 'px');
      st.setProperty('width', r.width + 'px');
      st.setProperty('height', r.height + 'px');
      st.setProperty('color', getComputedStyle(sv).color);
      capa.appendChild(cl);
      items.push({ el: cl, cx: r.left - hr.left + r.width / 2, cy: r.top - hr.top + r.height / 2 });
    });
    host.appendChild(capa);
    host.classList.add('globo--pellizco');
    h.capa = capa; h.items = items;
  }

  function quitarCapa(h) {
    if (!h.capa) return;
    h.capa.remove(); h.capa = null; h.items = null;
    h.el.classList.remove('globo--pellizco');
  }

  function aplicar(h) {
    var D = h.D, inf = h.inf;
    if (D > 0.0005 || inf > 0.0005) {
      /* Al presionar se mete ~1,9 % del alto por lado (transitorio: transform).
         Al inflarse crece 1,5 px por lado con inset negativo (se puede quedar así: sin reescalar). */
      var e = ENCOGE * D, sx = 1 - 2 * e * h.H / h.W, sy = 1 - 2 * e;
      if (D > 0.0005) h.piel.style.setProperty('transform', 'scale(' + sx.toFixed(5) + ',' + sy.toFixed(5) + ')');
      else h.piel.style.removeProperty('transform');
      var g = Math.round(1.5 * inf * 64) / 64;
      if (g !== h.g) { h.g = g; if (g > 0) h.piel.style.setProperty('inset', (-g) + 'px'); else h.piel.style.removeProperty('inset'); }
    } else {
      h.piel.style.removeProperty('transform');
      if (h.g) { h.g = 0; h.piel.style.removeProperty('inset'); }
    }
    if (!h.items) return;
    /* Campo de desplazamiento medido en la referencia: cada punto va hacia el dedo
       u = (P − c)·k, con k = D·A·e^(−d²/σ²). A cada letra le aplico su matriz local
       (jacobiana) M = (1−k)·I + (2k/σ²)·v·vᵀ: así se encogen y se juntan sin abrir huecos. */
    var sig2 = Math.pow(PELLIZCO_S * h.H, 2);
    for (var i = 0; i < h.items.length; i++) {
      var it = h.items[i], vx = it.cx - h.px, vy = it.cy - h.py;
      var k = D * (h.pal ? h.pal.pellizco : PELLIZCO_A) * Math.exp(-(vx * vx + vy * vy) / sig2);
      if (k < 0.0005) { it.el.style.removeProperty('transform'); continue; }
      var g = 2 * k / sig2;
      var m00 = 1 - k + g * vx * vx, m11 = 1 - k + g * vy * vy, m01 = g * vx * vy;
      it.el.style.setProperty('transform', 'translate(' + (-vx * k).toFixed(3) + 'px,' + (-vy * k).toFixed(3) + 'px) matrix(' +
        m00.toFixed(4) + ',' + m01.toFixed(4) + ',' + m01.toFixed(4) + ',' + m11.toFixed(4) + ',0,0)');
    }
  }

  /* ---------------- resortes ---------------- */
  function resorte(h, k, vk, meta, w, dt) {
    var x = h[k] - meta, v = h[vk], ex = Math.exp(-w * dt), c = v + w * x;
    h[k] = meta + (x + c * dt) * ex;
    h[vk] = (v - w * c * dt) * ex;
  }

  function despertar(h) {
    if (activos.indexOf(h) < 0) activos.push(h);
    if (!raf) { tPrevio = performance.now(); raf = requestAnimationFrame(cuadro); }
  }

  function cuadro() {
    raf = 0;
    /* Siempre performance.now(): la marca del rAF no comparte base en todos los navegadores. */
    var ahora = performance.now();
    var dt = Math.min(0.05, Math.max(0, (ahora - tPrevio) / 1000));
    tPrevio = ahora;
    for (var i = activos.length - 1; i >= 0; i--) {
      var h = activos[i];
      if (h.soltarEn && ahora >= h.soltarEn) { h.soltarEn = 0; h.metaD = 0; }
      resorte(h, 'D', 'vD', h.metaD, OMEGA, dt);
      resorte(h, 'inf', 'vInf', h.metaInf, OMEGA_INFLADO, dt);
      var a = 1 - Math.exp(-OMEGA_DEDO * dt);
      h.px += (h.mpx - h.px) * a; h.py += (h.mpy - h.py) * a;
      var quieto = !h.prensado && !h.soltarEn &&
        Math.abs(h.D - h.metaD) < 0.002 && Math.abs(h.vD) < 0.02 &&
        Math.abs(h.inf - h.metaInf) < 0.002 && Math.abs(h.vInf) < 0.02;
      if (quieto) {
        h.D = h.metaD; h.vD = 0; h.inf = h.metaInf; h.vInf = 0;
        if (h.D === 0) quitarCapa(h);
        activos.splice(i, 1);
      }
      aplicar(h);
      if (h.visto) pintar(h);
    }
    if (activos.length) raf = requestAnimationFrame(cuadro);
  }

  /* ---------------- interacción ---------------- */
  function presionar(h, x, y) {
    if (mqQuieto.matches || h.demo) return;
    var r = h.el.getBoundingClientRect();
    var px = Math.max(0, Math.min(r.width, x - r.left)), py = Math.max(0, Math.min(r.height, y - r.top));
    h.mpx = px; h.mpy = py;
    if (h.D < 0.05) { h.px = px; h.py = py; }
    h.metaD = 1; h.prensado = true; h.t0 = performance.now(); h.soltarEn = 0;
    construirCapa(h);
    despertar(h);
  }
  function soltar(h) {
    if (!h.prensado) return;
    h.prensado = false;
    var t = performance.now();
    if (t - h.t0 < SOSTEN) h.soltarEn = h.t0 + SOSTEN; else h.metaD = 0;
    despertar(h);
  }

  function eventos(h) {
    var el = h.el;
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      presionar(h, e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', function (e) {
      if (!h.prensado) return;
      var r = el.getBoundingClientRect();
      h.mpx = Math.max(0, Math.min(r.width, e.clientX - r.left));
      h.mpy = Math.max(0, Math.min(r.height, e.clientY - r.top));
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { el.addEventListener(t, function () { soltar(h); }); });
    el.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse' || !mqFino.matches || mqQuieto.matches || h.demo || !h.pal || !h.pal.hover) return;
      h.metaInf = 1; despertar(h);
    });
    el.addEventListener('pointerleave', function () {
      soltar(h);
      if (h.metaInf) { h.metaInf = 0; despertar(h); }
    });
    el.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      var esBoton = el.tagName === 'BUTTON';
      if (e.key === 'Enter' || (esBoton && e.key === ' ')) {
        var r = el.getBoundingClientRect();
        presionar(h, r.left + r.width / 2, r.top + r.height / 2);
      }
    });
    el.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') soltar(h); });
    el.addEventListener('blur', function () { soltar(h); });
  }

  /* Estados fijos para la página de muestra: data-globo-demo="press" | "hover". */
  function aplicarDemo(h) {
    var d = h.el.getAttribute('data-globo-demo');
    h.demo = d || '';
    if (!d) return;
    if (d === 'press') {
      h.D = 1; h.metaD = 1;
      h.px = h.mpx = h.W * 0.42; h.py = h.mpy = h.H * 0.46;
      if (!h.capa) construirCapa(h);
    } else if (d === 'hover') {
      h.inf = 1; h.metaInf = 1;
    }
    aplicar(h);
  }

  /* ---------------- montaje ---------------- */
  var ro = null, io = null;
  var porLienzo = typeof WeakMap === 'function' ? new WeakMap() : null;

  function alCambiarTamano(entradas) {
    entradas.forEach(function (en) {
      var h = porLienzo.get(en.target); if (!h) return;
      var cb = en.contentBoxSize && (en.contentBoxSize[0] || en.contentBoxSize);
      var W = cb && cb.inlineSize != null ? cb.inlineSize : en.contentRect.width;
      var H = cb && cb.blockSize != null ? cb.blockSize : en.contentRect.height;
      var dp = en.devicePixelContentBoxSize && en.devicePixelContentBoxSize[0];
      var dpr = window.devicePixelRatio || 1;
      var bw = dp ? dp.inlineSize : Math.max(1, Math.round(W * dpr));
      var bh = dp ? dp.blockSize : Math.max(1, Math.round(H * dpr));
      if (!W || !H) return;
      medir(h, W, H, bw, bh);
    });
  }

  function montar(el) {
    if (el.__globo) return;
    var piel = doc.createElement('span');
    piel.className = 'globo__piel';
    piel.setAttribute('aria-hidden', 'true');
    var lienzo = doc.createElement('canvas');
    lienzo.className = 'globo__lienzo';
    lienzo.width = 1; lienzo.height = 1;
    piel.appendChild(lienzo);
    el.insertBefore(piel, el.firstChild);
    el.classList.add('globo--listo');
    var h = {
      el: el, piel: piel, lienzo: lienzo, ctx: null, W: 0, H: 0, bw: 0, bh: 0, r: 0,
      semilla: semilla((el.textContent || '').trim() + '|' + hosts.length),
      D: 0, vD: 0, metaD: 0, inf: 0, vInf: 0, metaInf: 0,
      px: 0, py: 0, mpx: 0, mpy: 0, prensado: false, t0: 0, soltarEn: 0,
      capa: null, items: null, visto: false, sucio: true, gl: false, demo: '',
      g: 0, gm: 0, SW: 0, SH: 0, rCss: 0
    };
    el.__globo = h;
    hosts.push(h);
    porLienzo.set(lienzo, h);
    eventos(h);
    try { ro.observe(lienzo, { box: 'device-pixel-content-box' }); } catch (err) { ro.observe(lienzo); }
    if (io) io.observe(el); else h.visto = true;
  }

  function iniciar(raiz) {
    if (!porLienzo || typeof ResizeObserver !== 'function') return;
    if (!ro) {
      ro = new ResizeObserver(alCambiarTamano);
      if (typeof IntersectionObserver === 'function') {
        io = new IntersectionObserver(function (ents) {
          ents.forEach(function (en) {
            var h = en.target.__globo; if (!h || !en.isIntersecting) return;
            h.visto = true;
            if (h.sucio) pintar(h);
          });
        }, { rootMargin: '300px 0px' });
      }
      iniciarGL();
      /* Cambio de paleta por atributo (filtros con aria-pressed) o de clase. */
      if (typeof MutationObserver === 'function') {
        new MutationObserver(function (ms) {
          ms.forEach(function (m) {
            var h = m.target.__globo; if (!h || !h.W) return;
            leerPaleta(h); medirBanda(h); h.sucio = true; if (h.visto) pintar(h);
          });
        }).observe(doc.documentElement, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'data-globo-paleta'] });
      }
      var quieto = function () {
        if (!mqQuieto.matches) return;
        hosts.forEach(function (h) {
          if (h.demo) return;
          h.D = h.metaD = h.vD = 0; h.inf = h.metaInf = h.vInf = 0; h.prensado = false; h.soltarEn = 0;
          quitarCapa(h); aplicar(h); if (h.visto) pintar(h);
        });
      };
      if (mqQuieto.addEventListener) mqQuieto.addEventListener('change', quieto);
    }
    (raiz || doc).querySelectorAll('.globo').forEach(montar);
    pintarEnRatosLibres();
  }

  /* Después de pintar lo visible, pinta el resto en ratos libres (uno por vez), para que
     al bajar nunca se vea el cambio del respaldo CSS a la piel WebGL. */
  var esperaLibre = 0;
  function pintarEnRatosLibres() {
    if (esperaLibre) return;
    var pedir = window.requestIdleCallback || function (fn) { return setTimeout(fn, 120); };
    esperaLibre = pedir(function paso() {
      esperaLibre = 0;
      if (!glOk) return;
      for (var i = 0; i < hosts.length; i++) {
        var h = hosts[i];
        if (!h.gl && h.W && h.sucio) { h.visto = true; pintar(h); esperaLibre = pedir(paso); return; }
      }
    });
  }

  window.Globo = { iniciar: iniciar };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { iniciar(); });
  else iniciar();
})();
