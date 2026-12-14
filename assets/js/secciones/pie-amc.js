// Prado de Animal Medical Center. Hierba flexible y mariposas en Canvas 2D.
(() => {
  "use strict";

  const pie = document.querySelector("footer.pi-amc");
  if (!pie) return;

  // El panel actualiza el número visible. El destino de WhatsApp lo sigue.
  const number = pie.querySelector('[data-cfg="whatsapp"]');
  function updatePhone() {
    const digits = number.textContent.replace(/\D/g, "");
    const phone = digits.replace(/^0/, "593");
    if (/^593\d{9}$/.test(phone)) {
      for (const a of pie.querySelectorAll(".pi-wa,.pi-pedido")) {
        a.href = "https://wa.me/" + phone + a.search;
      }
    }
  }
  if (number) {
    updatePhone();
    new MutationObserver(updatePhone).observe(number, { childList: true, characterData: true, subtree: true });
  }

  const email = pie.querySelector('[data-cfg="email"]');
  if (email) {
    const updateEmail = () => {
      const value = email.textContent.trim();
      if (!/^[^\s@?]+@[^\s@?]+$/.test(value)) return;
      const link = email.closest("a");
      link.href = "mailto:" + value;
      link.title = value;
    };
    updateEmail();
    new MutationObserver(updateEmail).observe(email, { childList: true, characterData: true, subtree: true });
  }

  const meadow=pie.querySelector('.pi-prado');
  const grass=pie.querySelector('canvas.pi-cesped');
  const air=pie.querySelector('canvas.pi-vuelo');
  if (!meadow || !grass || !air) return;
  const source=new Image();
  const wings=new Image();
  let visible=false, loading=false, ready=false;
  const ink = grass.getContext('2d');
  const sky = air.getContext('2d');
  if (!sky || !ink) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  function ease(value) {
    const x=clamp(value,0,1);
    return x*x*(3-2*x);
  }
  const random = (a,b) => a + Math.random()*(b-a);
  const hand = {active:false, x:0, pressure:0, until:0, previous:0, last:-1000};
  let W=0, H=0, h=0, ratio=1, step=0;
  let field=[], layers=[], tufts=[], flights=[], serial=0;
  let under, shade, last=0, frame=0, dirtyUntil=0;

  // Mechones de la imagen original con bordes suaves, preparados solo una vez.
  const textures = [];
  const atlas=document.createElement('canvas');
  function prepareTextures() {
    // El fino borde de tinta conserva la silueta al reducir las alas.
    atlas.width=wings.naturalWidth;
    atlas.height=wings.naturalHeight;
    const trace=atlas.getContext('2d');
    for (let i=0; i<8; i++) {
      trace.drawImage(wings,2*Math.cos(i*tau/8),2*Math.sin(i*tau/8));
    }
    trace.globalCompositeOperation='source-in';
    trace.fillStyle='rgba(70,51,28,.80)';
    trace.fillRect(0,0,atlas.width,atlas.height);
    trace.globalCompositeOperation='source-over';
    trace.drawImage(wings,0,0);
    const height=source.naturalHeight;
    const width=Math.round(height*.38);
    for (let i=0; i<16; i++) {
      const piece=document.createElement('canvas');
      piece.width=width;
      piece.height=height;
      const brush=piece.getContext('2d');
      const left=Math.floor((source.naturalWidth-width)*i/15);
      brush.drawImage(source,left,0,width,height,0,0,width,height);
      brush.globalCompositeOperation='destination-in';
      const mask=brush.createLinearGradient(0,0,width,0);
      mask.addColorStop(0,'transparent');
      mask.addColorStop(.27,'black');
      mask.addColorStop(.73,'black');
      mask.addColorStop(1,'transparent');
      brush.fillStyle=mask;
      brush.fillRect(0,0,width,height);
      textures.push(piece);
    }
  }

  function gradient(length,colors) {
    const g=ink.createLinearGradient(0,0,0,-length);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  }

  function plant() {
    // Una semilla fija mantiene el mismo contorno al cambiar de resolución.
    let seed=872;
    function pick(a,b) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return a+(b-a)*seed/4294967296;
    }
    const unit=clamp(h/114,.76,1.72);
    step=1.4*unit;
    field=Array.from({length:Math.ceil((W+2*h)/step)+2},(_,i)=>({
      x:i*step-h, lean:0, speed:0, dip:0, fall:0
    }));
    const cell=x=>field[Math.round((x+h)/step)];
    under=gradient(h*.42,['#245d12','#40831e','#55a32300']);
    shade=gradient(h*.29,['#1432092f','#203b120b','#48742900']);
    const ridge=x=>1+.058*Math.cos(x*.0138/unit+.42)+.023*Math.cos(x*.033/unit+.44);
    const tilt=x=>.062*Math.sin(x*.025/unit)+.051*Math.sin(x*.013/unit);
    tufts=[];
    for (let x=-h; x<W+h; x+=h*.158) {
      const height=h*ridge(x)*pick(.94,1.044);
      tufts.push({x, cell:cell(x), height, width:.38*height, lean:tilt(x)+pick(-.07,.07),
        img:textures[Math.floor(pick(0,16))]});
    }
    // Cada brizna guarda su raíz, longitud, color a contraluz y flexibilidad.
    layers=[
      [1, 1.01, 4.7, ['#285407','#45881e','#6ca92b'],['#266712','#56a525','#83c93b']],
      [.925,.81, 4.75, ['#194711','#307812','#54a420'],['#357722','#51a526','#89d425']],
      [.76,.72, 4.6, ['#144a0e','#337b14','#5eaf1c'],['#2e7714','#4da625','#76c931']],
      [.52,.72, 3.2, ['#15480e','#216313','#508a18'],['#2c7717','#409316','#75bc30']],
      [.33,.54, 2.9, ['#144d0b','#216313','#459118'],['#2f7718','#4c9126','#78b82a']]
    ].map(([height,density,thickness,dark,light],i)=>{
      const batches=[];
      const shades=[dark,light].map(colors=>gradient(h*height,colors));
      const spacing=unit/density;
      for (let j=0; j*spacing<W+2*h-1; j++) {
        const x=-h+(j+pick(.05,.91))*spacing;
        const length=h*height*ridge(x)*pick(i ? .62 : .866,1.018);
        const tone=+(pick(0,1)<.5+.20*Math.sin(x*.024/unit+i*.76));
        const key=2*Math.floor(j/(i<2?26:9))+tone;
        if (!batches[key]) batches[key]={color:shades[tone],leaves:[]};
        batches[key].leaves.push({x,cell:cell(x),length,
          tilt:tilt(x+i*9)+pick(-.105,.105), curve:pick(-.057,.057),
          width:unit*thickness*pick(.42,.91), flex:pick(.83,1.12)});
      }
      return batches.filter(Boolean);
    });
  }

  // Los resortes cercanos comparten la presión, pero las hojas se doblan
  // de forma independiente. Las raíces no cambian de sitio.
  function springs(dt) {
    const radius=Math.min(2.77*h,W*.53);
    const n=Math.ceil(dt*120);
    for (const p of field) {
      const dx=p.x-hand.x, d=Math.abs(dx);
      const force=hand.active?hand.pressure*ease((1-d/radius)*1.27):0;
      const bend=force*clamp(dx/(h*.105),-1,1);
      const drop=force*(.195+.347*Math.exp(-d/(h*.085)));
      if (!dt) {
        p.lean=bend; p.dip=drop; p.speed=p.fall=0;
      }
      for (let i=0; i<n; i++) {
        const delta=dt/n;
        p.speed+=((bend-p.lean)*235-21*p.speed)*delta;
        p.lean+=p.speed*delta;
        p.fall+=((drop-p.dip)*294-26*p.fall)*delta;
        p.dip+=p.fall*delta;
      }
    }
  }

  function drawGrass(dt) {
    springs(dt);
    const base=grass.height+2*ratio;
    ink.setTransform(ratio,0,0,ratio,0,base);
    ink.clearRect(0,-h*1.24,W+1,h*1.25);
    ink.fillStyle=under;
    ink.fillRect(0,-h,W+1,h);
    layers.forEach((batches,i)=>{
      if (i===1) {
        ink.globalAlpha=.72;
        for (const t of tufts) {
          const lean=t.lean+t.cell.lean*.64;
          const height=t.height*(1-t.cell.dip-.159*lean*lean);
          ink.setTransform(ratio,0,-ratio*lean,ratio,t.x*ratio,base);
          ink.drawImage(t.img,-t.width*.5,-height,t.width,height);
        }
        ink.setTransform(ratio,0,0,ratio,0,base);
      }
      if (i===4) {
        // Segunda pasada de textura entre las raíces y la luz frontal.
        ink.globalAlpha=.145;
        for (const t of tufts) {
          const lean=t.lean+t.cell.lean*.86;
          const height=t.height*(.63+.118*Math.sin(t.x*1.14)-.28*t.cell.dip);
          ink.setTransform(ratio,0,-ratio*lean,ratio,t.x*ratio,base);
          ink.drawImage(t.img,-t.width*.47,-height,t.width*.94,height);
        }
        ink.setTransform(ratio,0,0,ratio,0,base);
        ink.globalAlpha=1;
      }
      ink.globalAlpha=[1,.81,.875,.9,.78][i];
      for (const batch of batches) {
        ink.fillStyle=batch.color;
        ink.beginPath();
        for (const leaf of batch.leaves) {
          const {x,cell,length,tilt,curve,width,flex}=leaf;
          const a=clamp(tilt+cell.lean*flex*(i ? .85 : .308),-1.13,1.13);
          const tip=x+a*length;
          const rise=length*(1-cell.dip-.124*a*a);
          const cx=x+length*(curve+.148*a);
          const cy=-rise*Math.min(1.115,.65+cell.dip*2.46);
          ink.moveTo(x-width,0);
          ink.quadraticCurveTo(cx-width*.61,cy,tip,-rise);
          ink.quadraticCurveTo(cx+width*.61,cy,x+width,0);
          ink.closePath();
        }
        ink.fill();
      }
    });
    ink.globalAlpha=1;
    ink.fillStyle=shade;
    ink.fillRect(0,-h*.35,W+1,h*.35);
  }

  // Un cuerpo central fijo y dos alas que giran sobre su unión al tórax.
  function butterfly(f,x,y,angle,fold,bank,opacity) {
    const center=(f.kind+.5)*176;
    const scale=f.width/138;
    sky.save();
    sky.globalAlpha=opacity;
    sky.translate(x,y);
    sky.rotate(angle);
    sky.scale(scale,scale*.79);
    const far=bank>0 ? -1 : 1;
    for (const side of [far,-far]) {
      const spread=clamp(Math.cos(fold-side*bank),.086,1);
      const pitch=-side*(.235*Math.sin(fold)-.06);
      sky.save();
      sky.translate(side*2,0);
      sky.transform(spread,pitch,0,1,0,0);
      sky.drawImage(atlas,center+(side<0?-70:2),0,68,126,side<0?-68:0,-61,68,126);
      sky.restore();
    }
    sky.drawImage(atlas,center-2.5,0,5,126,-2.5,-61,5,126);
    sky.restore();
  }

  function launch(x,sign=0,delay=0) {
    if (flights.length>=(W<600?7:12)) return;
    const index=serial++;
    const size=[1,.62,.43,.57,.49,.70,.36,.55][index%8];
    const width=Math.min(W*.103,clamp(h*.49,36,74))*size;
    const drift=sign || (x>W*.7?-1:x<W*.3?1:Math.sign(random(-1,1)));
    flights.push({
      x, y:H-h*.68, age:-delay, width, kind:[0,1,4,2,3,1,2,0][index%8],
      phase:random(0,tau), flap:random(0,tau), rate:random(2.6,4.1),
      speed:random(.62,1.12), drift:drift*random(.45,1), life:random(16,21), climb:random(.38,.475)*H,
      pace:random(.156,.228), lastX:null, lastY:null
    });
  }

  function fly(dt) {
    // Limpiar solo los lugares que ocupaban las alas en el cuadro anterior.
    for (const f of flights) {
      if (f.lastX!==null) sky.clearRect(f.lastX-f.width,f.lastY-f.width,f.width*2,f.width*2);
    }
    for (let i=flights.length-1; i>=0; i--) {
      const f=flights[i];
      f.age+=dt;
      const age=f.age;
      if (age<0) continue;
      const t=age/f.life;
      if (t>=1) { flights.splice(i,1); continue; }
      const a=f.phase+age*f.speed;
      const sin=Math.sin, cos=Math.cos;
      const sway=sin(a)-sin(f.phase)+.26*(sin(a*2.4)-sin(f.phase*2.4));
      const span=Math.min(105,W*.108);
      const lift=1-Math.exp(-age*2.4);
      const margin=f.width*.56;
      let x=f.x+span*(sway*.8+f.drift*(lift*.82+Math.sin(age*.47)*.63));
      let side=1;
      if (x<margin) { x=2*margin-x; side=-1; }
      if (x>W-margin) { x=2*(W-margin)-x; side=-1; }
      const glide=ease((sin(a*1.76)-.47)/.49);
      const rhythm=f.flap+tau*age*f.rate+.7*sin(a*2.4);
      const fold=.13+1.24*(.5+.5*cos(rhythm))*(1-.92*glide);
      const y=f.y-f.climb*(1-Math.exp(-age*f.pace))-lift*(h*.57+f.width*.12)
        +lift*(sin(a*2.18)*13+cos(4.4*a)*4.4+sin(rhythm)*1.15+sin(a*.72)*15);
      f.lastX=x;
      f.lastY=y;
      const dir=1.13*(cos(a)+.62*cos(a*2.4))+f.drift*(.31*cos(age*.47)+1.3*(1-lift));
      const angle=side*(Math.atan(dir)+.54*sin(a*1.8));
      const bank=.31*sin(a*1.5)+.12*dir;
      const opacity=ease(age/.2)*ease((1-t)/.14)*ease((y+margin)/f.width);
      butterfly(f,x,y,angle,fold,bank,opacity);
    }
  }

  function tick(now) {
    frame=0;
    const dt=last?clamp((now-last)/1000,.001,.05):1/60;
    last=now;
    if (hand.until && now>=hand.until) release();
    if (dirtyUntil) {
      if (now>=dirtyUntil) dirtyUntil=0;
      drawGrass(dirtyUntil?dt:0);
    }
    if (flights.length) fly(dt);
    if (dirtyUntil || flights.length || hand.until) wake();
    else last=0;
  }

  function wake() {
    if (ready && visible && !frame && !motion.matches && !document.hidden) frame=requestAnimationFrame(tick);
  }

  function release() {
    if (!hand.active) return;
    hand.active=false;
    hand.until=0;
    dirtyUntil=performance.now()+830;
    wake();
  }

  function brush(e) {
    if (!ready || !visible || motion.matches || e.isPrimary===false) return;
    const rect=meadow.getBoundingClientRect();
    const depth=(e.clientY-rect.top)/rect.height;
    if (depth<-.39 || depth>1 || e.target.closest('a,button,summary,iframe')) return release();
    const now=performance.now();
    const x=clamp(e.clientX-rect.left,0,W);
    const tap=e.type==='pointerdown';
    hand.x=x;
    hand.active=true;
    hand.pressure=ease((depth+.39)/.53);
    hand.until=e.pointerType==='mouse'?0:now+920;
    dirtyUntil=now+790;
    if (hand.pressure>.28 && now-hand.last>(tap?90:370) &&
      (tap || Math.abs(x-hand.previous)>Math.min(83,W*.15) || now-hand.last>1850)) {
      launch(x,tap?-1:0);
      if (tap) launch(x,1,.12);
      hand.previous=x;
      hand.last=now;
    }
    wake();
  }

  function layout() {
    if (!ready || !visible) return;
    const rect=air.getBoundingClientRect();
    const dpr=Math.min(devicePixelRatio||1,rect.width>1100?1.5:2);
    const height=meadow.clientHeight;
    if (W===rect.width && H===rect.height && h===height && ratio===dpr) return;
    if (!rect.width || !rect.height || !height) return;
    W=rect.width; H=rect.height; h=height; ratio=dpr;
    air.width=grass.width=Math.round(W*ratio);
    air.height=Math.round(H*ratio);
    grass.height=Math.round(grass.getBoundingClientRect().height*ratio);
    sky.setTransform(ratio,0,0,ratio,0,0);
    sky.imageSmoothingQuality='high';
    flights=[];
    hand.active=false;
    hand.until=dirtyUntil=0;
    plant();
    meadow.classList.add('pi-listo');
    resetScene();
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame=last=0;
  }

  function resetScene() {
    stop();
    if (!W || !ready) return;
    flights=[];
    serial=0;
    hand.active=false;
    hand.until=dirtyUntil=0;
    sky.clearRect(0,0,W+1,H+1);
    drawGrass(0);
    if (motion.matches) {
      butterfly({kind:0,width:Math.min(48,W*.092)},W*.73,H-h*1.31,.38,.34,.26,.97);
      butterfly({kind:1,width:Math.min(30,W*.061)},W*.26,H-h*1.17,-.54,.51,.1,.96);
    } else if (visible) {
      launch(W*.74,1,.08);
      launch(W*.47,-1,.58);
      launch(W*.29,-1,1.44);
      wake();
    }
  }


  // La portada no descarga las texturas hasta que aparece la zona del prado.
  async function load() {
    if (loading) return;
    loading=true;
    source.src=meadow.dataset.hierba;
    wings.src=meadow.dataset.alas;
    try {
      await Promise.all([source.decode(),wings.decode()]);
      prepareTextures();
      ready=true;
    } catch {
      // Si no se puede decodificar una imagen, queda la composición estática.
      return;
    }
    sync();
  }

  function sync() {
    if (!visible || document.hidden) {
      release();
      stop();
      return;
    }
    if (!ready) return load();
    layout();
    if (motion.matches) return;
    if (!flights.length) resetScene();
    else wake();
  }

  pie.addEventListener('pointermove',brush,{passive:true});
  pie.addEventListener('pointerdown',brush,{passive:true});
  pie.addEventListener('pointerleave',e=>{ if (e.pointerType!=='touch') release(); });
  pie.addEventListener('pointerup',e=>{
    if (e.pointerType!=='mouse' && hand.active) hand.until=performance.now()+310;
  });
  pie.addEventListener('pointercancel',release);
  window.addEventListener('blur',release);
  window.addEventListener('resize',layout,{passive:true});
  if (window.ResizeObserver) {
    const sizing=new ResizeObserver(layout);
    sizing.observe(air);
    sizing.observe(meadow);
  }
  motion.addEventListener('change',resetScene);
  document.addEventListener('visibilitychange',sync);
  if (window.IntersectionObserver) {
    const observer=new IntersectionObserver(entries=>{
      for (const entry of entries) {
        if (entry.target===pie) document.body.classList.toggle('pi-en-vista',entry.isIntersecting);
        if (entry.target===air) visible=entry.isIntersecting;
      }
      sync();
    });
    observer.observe(pie);
    observer.observe(air);
  } else {
    visible=true;
    sync();
  }
})();
