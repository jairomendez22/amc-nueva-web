/* Navegación elástica y tinta local. Los enlaces y los formularios siguen siendo nativos. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = matchMedia('(forced-colors: active)');
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const nav = document.querySelector('#menu.nav-links');
  if (nav) dock(nav);

  function dock(menu) {
    const links = [...menu.querySelectorAll('a:not(.nav-cta-mobile)')];
    if (!links.length) return;
    const vertical = matchMedia('(max-width:760px)');
    const sections = links.map(a => a.getAttribute('href').startsWith('#') && document.getElementById(a.hash.slice(1)));
    const page = links.find(a => a.getAttribute('aria-current')==='page');
    const edges = [0,1].map(()=>({x:0,v:0,target:0}));
    let active = page || links[0], preview, drag, frame=0, last=0, check=0;
    let cross, thickness, size, ignore=false;
    menu.classList.add('amc-dock');
    function draw() {
      const [a,b] = edges;
      const length = Math.max(22,b.x-a.x);
      const h = thickness*clamp(Math.sqrt(size/length),.70,1.04);
      const pos = cross+(thickness-h)/2;
      const values = vertical.matches ? [pos,a.x,h,length] : [a.x,pos,length,h];
      ['x','y','w','h'].forEach((key,i)=>menu.style.setProperty('--dock-'+key,values[i]+'px'));
    }
    function tick(now) {
      const dt = Math.min((now-last)/1000 || 1/60,1/30)/4;
      last=now;
      for (const s of edges) {
        for(let i=0;i<4;i++){
          s.v += ((s.target-s.x)*s.k-s.v*s.c)*dt;
          s.x += s.v*dt;
        }
        if(Math.abs(s.target-s.x)<.05 && Math.abs(s.v)<.35){s.x=s.target;s.v=0}
      }
      draw();
      frame=edges.some(s=>s.x!==s.target || s.v) ? requestAnimationFrame(tick) : 0;
      if(!frame) last=0;
    }
    function move(a, instant=false, center=null) {
      const y=vertical.matches;
      cross=y?a.offsetLeft:a.offsetTop;
      thickness=y?a.offsetWidth:a.offsetHeight;
      size=y?a.offsetHeight:a.offsetWidth;
      const start=center===null ? (y?a.offsetTop:a.offsetLeft) : center-size/2;
      const right=start+size/2>(edges[0].x+edges[1].x)/2;
      edges.forEach((s,i)=>{
        s.target=start+i*size;
        const lead=Boolean(i)===right;
        [s.k,s.c]=drag?.live ? (lead?[1100,56]:[320,26]) : (lead?[640,38]:[150,16]);
        if(instant || reduce.matches){s.x=s.target;s.v=0}
      });
      if (instant || reduce.matches) {cancelAnimationFrame(frame);frame=last=0;draw()}
      else if(!frame) frame=requestAnimationFrame(tick);
    }
    function select(a) {
      active=a;
      links.forEach(l=>{
        if(l===page) return;
        if(l===a && sections[links.indexOf(l)]) l.setAttribute('aria-current','location');
        else l.removeAttribute('aria-current');
      });
      if(!preview && !drag) move(active);
    }
    function followScroll(){
      check=0;
      if(page || !sections.some(Boolean)) return;
      let index=0, top=-Infinity;
      sections.forEach((section,i)=>{
        if(!section) return;
        const y=section.getBoundingClientRect().top;
        if(y<=innerHeight*.38 && y>top){index=i;top=y}
      });
      if(links[index]!==active) select(links[index]);
    }
    links.forEach((a,i)=>{
      a.draggable=false;
      const show=()=>{if(!drag){preview=a;move(a)}};
      a.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')show()});
      a.addEventListener('focus',()=>{if(a.matches(':focus-visible'))show()});
      a.addEventListener('click',e=>{
        if(ignore && e.detail){e.preventDefault();return}
        preview=null;select(a);
      });
      a.addEventListener('keydown',e=>{
        const delta={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key];
        if(delta){e.preventDefault();links[(i+delta+links.length)%links.length].focus()}
      });
    });
    const restore=()=>{preview=null;if(!drag)move(active)};
    menu.addEventListener('pointerleave',restore);
    menu.addEventListener('focusout',restore);
    menu.addEventListener('pointerdown',e=>{
      if(vertical.matches || e.button!==0 || !e.isPrimary || e.ctrlKey || e.metaKey)return;
      drag={id:e.pointerId,x:e.clientX};
    });
    menu.addEventListener('pointermove',e=>{
      if(!drag || drag.id!==e.pointerId)return;
      if(!drag.live && Math.abs(e.clientX-drag.x)<5)return;
      if(!drag.live){menu.setPointerCapture(e.pointerId);drag.live=true}
      const x=e.clientX-menu.getBoundingClientRect().left;
      const mid=a=>a.offsetLeft+a.offsetWidth/2;
      drag.link=links.reduce((a,b)=>Math.abs(mid(a)-x)<Math.abs(mid(b)-x)?a:b);
      const limit=clamp(x,mid(links[0]),mid(links.at(-1)));
      move(drag.link,false,limit+10*Math.tanh((x-limit)/28));
    });
    function release(e){
      if(!drag || e.pointerId!==drag.id)return;
      const link=drag.link;
      drag=null;
      if(link && e.type==='pointerup'){
        ignore=true;setTimeout(()=>{ignore=false},0);link.click();
      }else restore();
    }
    window.addEventListener('pointerup',release);
    window.addEventListener('pointercancel',release);
    const layout=()=>move(preview || active,true);
    if(window.ResizeObserver){
      const ro=new ResizeObserver(layout);
      [menu,...links].forEach(a=>ro.observe(a));
    }
    window.addEventListener('resize',layout);
    reduce.addEventListener('change',layout);
    if(!page && sections.some(Boolean)) window.addEventListener('scroll',()=>{
      if(!check)check=requestAnimationFrame(followScroll);
    },{passive:true});
    followScroll();layout();
  }

  // Un SVG por control en interacción. El texto permanece por encima de la tinta.
  const selector='button,a.btn,a.burbuja,a.wa-float,a.asist-wa,a.cat-buy,a.sc-btn,[role="button"],.co-dia,.co-chip,.co-modo__op';
  const live=new Map();
  let seq=0;
  function ink(el) {
    const ns='http://www.w3.org/2000/svg';
    function svg(parent,name,attrs){
      const node=document.createElementNS(ns,name);
      for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
      parent.appendChild(node);
      return node;
    }
    const style=getComputedStyle(el);
    if(style.position==='static')el.classList.add('amc-tinta-base');
    const canvas=svg(el,'svg',{class:'amc-tinta','aria-hidden':true,focusable:false});
    const id='amc-fluido-'+ ++seq;
    const filter=svg(svg(canvas,'defs',{}),'filter',{id,filterUnits:'userSpaceOnUse',x:'-10%',y:'-30%',width:'120%',height:'160%','color-interpolation-filters':'sRGB'});
    const noise=svg(filter,'feTurbulence',{type:'fractalNoise',baseFrequency:'.035 .08',numOctaves:2,seed:8,result:'ruido'});
    const distortion=svg(filter,'feDisplacementMap',{in:'SourceGraphic',in2:'ruido',scale:5,xChannelSelector:'R',yChannelSelector:'G'});
    const group=svg(canvas,'g',{filter:'url(#'+id+')'});
    const drop=svg(group,'ellipse',{fill:'#DDBB63'});
    const ring=svg(group,'circle',{fill:'none',stroke:'#fff8df',r:0});
    let x=0,y=0,w,h,v=0,r=0,speed=0,angle=0,then=0,frame=0,last=0,pulse=null;
    function clear(){
      cancelAnimationFrame(frame);canvas.remove();el.classList.remove('amc-tinta-base');live.delete(el);
    }
    function tick(now){
      frame=0;
      if(!canvas.isConnected || reduce.matches || contrast.matches || el.matches(':disabled,[aria-disabled=true]'))return clear();
      const dt=clamp((now-last)/1000,1/240,1/30);last=now;
      const age=pulse ? Math.max(0,(now-pulse.time)/680) : 1;
      const active=state.hover || state.focus || age<.45;
      const far=Math.hypot(Math.max(x,w-x),Math.max(y,h-y));
      const target=active ? far*1.13 : 0;
      v+=((target-r)*150-v*24)*dt;
      r=Math.max(0,r+v*dt);
      speed*=Math.exp(-dt*10);
      const stretch=Math.sqrt(1+speed*.55);
      drop.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
      drop.setAttribute('rx',r*stretch);
      drop.setAttribute('ry',r/stretch);
      const breath=Math.sin(now*.003)*.004;
      noise.setAttribute('baseFrequency',(.035+breath)+' '+(.08-breath));
      distortion.setAttribute('scale',5+speed*17+Math.max(0,1-age)*10);
      if(age<1){
        const peak=Math.min(w,h)*.58;
        const progress=clamp((age-.55)/.45,0,1);
        const radius=age<.36 ? peak*(1-(1-age/.36)**3) :
          peak*(1-.14*Math.sin(clamp((age-.36)/.19,0,1)*Math.PI))+progress*far;
        ring.setAttribute('r',Math.max(0,radius));
        ring.setAttribute('stroke-width',2.4-progress);
        ring.setAttribute('opacity',.85*(1-progress));
      }else ring.setAttribute('opacity',0);
      if(age>=1 && Math.abs(target-r)<.12 && Math.abs(v)<2 && speed<.01){
        if(!active)clear();
        return;
      }
      frame=requestAnimationFrame(tick);
    }
    const state={clear,update(e,center,press){
      const rect=canvas.getBoundingClientRect();
      if(!rect.width || !rect.height)return clear();
      w=el.clientWidth;h=el.clientHeight;
      if(center || e.type.startsWith('pointer')){
        const nx=center?w/2:clamp((e.clientX-rect.left)*w/rect.width,0,w);
        const ny=center?h/2:clamp((e.clientY-rect.top)*h/rect.height,0,h);
        if(then && !center){
          speed=Math.min(1,Math.hypot(nx-x,ny-y)/Math.max(9,e.timeStamp-then)/1.65);
          angle=Math.atan2(ny-y,nx-x)*180/Math.PI;
        }
        x=nx;y=ny;then=e.timeStamp;
      }
      if(press){
        pulse={time:performance.now()};v+=155;
        ring.setAttribute('cx',x);ring.setAttribute('cy',y);
      }
      if(!frame){last=performance.now()-16;frame=requestAnimationFrame(tick)}
    }};
    live.set(el,state);
    return state;
  }
  function handle(e){
    if(reduce.matches || contrast.matches)return;
    const el=e.target.closest?.(selector);
    if(!el || el.matches('.pu-marca,:disabled,[aria-disabled=true]'))return;
    const type=e.type;
    const keyboard=type==='keydown';
    const focus=type==='focusin';
    const exit=type==='pointerout'||type==='pointercancel'||type==='focusout';
    if((type==='pointerout'||type==='pointerover') && el.contains(e.relatedTarget))return;
    if(keyboard && (e.repeat || !['Enter',' '].includes(e.key)))return;
    if(focus && !el.matches(':focus-visible'))return;
    if(e.pointerType==='touch' && type!=='pointerdown')return;
    if(type==='pointerdown' && e.button!==0)return;
    if(exit && !live.has(el))return;
    const state=live.get(el) || ink(el);
    if(focus || keyboard || type==='focusout')state.focus=!exit;
    else state.hover=!exit && e.pointerType!=='touch';
    state.update(e,focus || keyboard,keyboard || type==='pointerdown');
  }
  for(const type of ['pointerover','pointermove','pointerout','pointercancel','pointerdown','focusin','focusout','keydown'])
    document.addEventListener(type,handle,{passive:true,capture:true});
  function stop(){for(const state of live.values())state.clear()}
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',stop);
  reduce.addEventListener('change',stop);
  contrast.addEventListener('change',stop);
})();
