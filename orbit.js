// Coordinates are in the same 500 x 340 viewBox as the illustration.
(() => {
  'use strict';
  const scene = document.querySelector('.orbit-scene');
  if (!scene || !window.PointerEvent) return;
  const canvas = scene.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const hit = scene.querySelector('.orbit-hit');
  const tilt = scene.querySelector('.orbit-tilt');
  const modal = document.getElementById('modal');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const lite = navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4 ||
    navigator.connection?.saveData;
  const count = lite ? 28 : 46;
  const budget = lite ? 55 : 105;
  const tau = 2 * Math.PI;
  const random = (lo, hi) => lo + Math.random() * (hi - lo);
  const symbols = ['5','π','x²','√','4','Δ','3','+','∞','α','∑','½','a²','7'];
  const colors = ['#b8a4ff','#89ffed','#ffe0a6','#a8ccff'];
  // Cache the small glowing shapes once, rather than blurring text per frame.
  function sprite(label, color) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 96;
    const c = tile.getContext('2d');
    const gradient = c.createRadialGradient(48,48,1,48,48,48);
    gradient.addColorStop(0, color + (label ? '50' : 'ee'));
    gradient.addColorStop(.32, color + (label ? '22' : '62'));
    gradient.addColorStop(1, color + '00');
    c.fillStyle = gradient;
    c.fillRect(0,0,96,96);
    c.fillStyle = label ? color : '#fff';
    if (label) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 42px system-ui, sans-serif';
      c.lineWidth = 6;
      c.strokeStyle = '#1b144ec2';
      c.strokeText(label,48,48);
      c.fillText(label,48,48);
    } else {
      c.beginPath(); c.arc(48,48,10,0,tau); c.fill();
    }
    return tile;
  }
  const glyphs = symbols.map((label,i) => sprite(label,colors[i%4]));
  const dots = colors.map(color => sprite('',color));
  const motes = Array.from({length:count}, (_,i) => ({
    angle: tau * i/count, radius: random(179,219), height: random(75,90),
    size: i%4 ? random(8,19) : random(37,44),
    tile: i%4 ? dots[i%3] : glyphs[(i/4)%glyphs.length],
    x:0, y:0, dx:0, dy:0, vx:0, vy:0
  }));
  const sparks = [];
  const waves = [];
  const trail = [];
  let active = null, over = false, inView = false, raf = 0, last = 0, t = 0;
  let px = 250, py = 110, glow = 0, kick = 0, tx = 0, ty = 0;
  let hotUntil = 0, stamp = 0;
  function fit() {
    const width = scene.clientWidth;
    if (!width) return;
    const scale = Math.min(2, width / 500 * Math.min(Math.max(devicePixelRatio || 1,1.3), lite ? 1.4 : 2));
    canvas.width = Math.round(500 * scale);
    canvas.height = Math.round(340 * scale);
    ctx.setTransform(canvas.width/500,0,0,canvas.height/340,0,0);
  }
  function draw(tile,x,y,size,alpha) {
    ctx.globalAlpha = Math.min(1,alpha);
    ctx.drawImage(tile,x-size/2,y-size/2,size,size);
  }
  function emit(x,y,speed,big) {
    if (sparks.length >= budget) sparks.shift();
    const a = random(0,tau);
    const life = big ? random(.65,1.25) : random(.34,.84);
    const glyph = Math.random() < (big ? .29 : .19);
    const pool = glyph ? glyphs : dots;
    sparks.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,
      life,age:0, tile:pool[Math.floor(random(0,pool.length))],
      size:glyph ? random(39,53) : random(10,25)});
  }
  function burst(x,y) {
    px=x; py=y; kick=1; glow=1;
    hotUntil=performance.now()+1450;
    if (waves.length>=3) waves.shift();
    waves.push({x,y,age:0});
    for (let i=0;i<(lite?21:36);i++) emit(x,y,random(210,595),true);
    for (const p of motes) {
      const dx=p.x-x, dy=p.y-y, d=Math.hypot(dx,dy)||1;
      const push=320/(1+d/120);
      p.vx+=dx/d*push; p.vy+=dy/d*push;
    }
  }
  function render(now) {
    raf=requestAnimationFrame(render);
    const moving = now < hotUntil;
    const fps = moving ? (lite?30:60) : (lite?18:30);
    if(now-last < 1000/fps-1) return;
    const dt = last ? Math.min((now-last)/1000,.055) : .016;
    last=now; t+=dt;
    ctx.clearRect(0,0,500,340);
    const follow = active!==null || over;
    const ease = 1-Math.exp(-dt*8);
    tx += ((follow ? (px-250)*.044 : 0)-tx)*ease;
    ty += ((follow ? (py-110)*.046 : 0)-ty)*ease;
    kick *= Math.exp(-dt*5);
    glow *= Math.exp(-dt*3);
    if (follow || Math.abs(tx)+Math.abs(ty)+kick>.008) {
      const zoom=1+.075*kick+.022*glow;
      tilt.setAttribute('transform','translate('+(250+tx)+' '+(110+ty)+') rotate('+(tx*.54)+') scale('+zoom+') translate(-250 -110)');
    } else if (tilt.hasAttribute('transform')) tilt.removeAttribute('transform');
    ctx.globalCompositeOperation='lighter';
    if (glow>.01) draw(dots[0],250+tx,114+ty,330,.26*glow);
    for(const p of motes) {
      const a=p.angle+t*.21;
      const ox=Math.cos(a)*p.radius, oy=Math.sin(a)*p.height;
      const homeX=250+ox*.978+oy*.208, homeY=115+oy*.978-ox*.208;
      // Each particle retains its place in the moving orbit after a touch.
      const distance=Math.hypot(px-p.x,py-p.y);
      const pull=follow ? Math.max(0,1-distance/148) : 0;
      const damp=Math.exp(-dt*6.8);
      p.vx=(p.vx+dt*(pull*(px-p.x)*76-p.dx*27))*damp;
      p.vy=(p.vy+dt*(pull*(py-p.y)*76-p.dy*27))*damp;
      p.dx+=p.vx*dt; p.dy+=p.vy*dt;
      p.x=homeX+p.dx; p.y=homeY+p.dy;
      const fade=Math.min(1,Math.max(0,(211-p.y)/34));
      draw(p.tile,p.x,p.y,p.size*(1+pull*.24),(.68+.18*Math.sin(t*2+p.angle*7))*fade);
    }
    for(let i=sparks.length-1;i>=0;i--) {
      const s=sparks[i];
      s.age+=dt;
      if(s.age>=s.life){sparks.splice(i,1);continue}
      const left=1-s.age/s.life;
      s.x+=s.vx*dt; s.y+=s.vy*dt;
      s.vx*=Math.exp(-dt*2.7); s.vy*=Math.exp(-dt*2.7);
      s.vy-=dt*22;
      draw(s.tile,s.x,s.y,s.size*(.6+.4*left),left);
    }
    ctx.globalCompositeOperation='lighter';
    for(let i=waves.length-1;i>=0;i--){
      const w=waves[i];
      w.age+=dt;
      if(w.age>.62){waves.splice(i,1);continue}
      const k=1-w.age/.62;
      ctx.globalAlpha=k*k*.8; ctx.strokeStyle='#c8c0ff';ctx.lineWidth=2*k;
      ctx.beginPath();ctx.arc(w.x,w.y,10+106*(1-k*k),0,tau);ctx.stroke();
    }
    if(glow>.02){
      draw(dots[1],px,py,66,glow*.7);
      ctx.beginPath();ctx.arc(px,py,16+4*(1-glow),0,tau);
      ctx.lineWidth=1.5;ctx.strokeStyle='#a5fff0';ctx.globalAlpha=glow*.75;ctx.stroke();
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation='source-over';
  }
  function point(e) {
    const b=hit.getBoundingClientRect();
    return [(e.clientX-b.left)*500/b.width,(e.clientY-b.top)*340/b.height];
  }
  function release(){
    active=null;over=false;stamp=0;
  }
  hit.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0 || !raf)return;
    active=e.pointerId;
    hit.setPointerCapture(active);
    scene.classList.add('explored');
    burst(...point(e)); stamp=performance.now();
    trail.length=0; trail.push({x:px,y:py,at:stamp});
  });
  hit.addEventListener('pointermove',e=>{
    if(!e.isPrimary || !raf || (e.pointerType!=='mouse' && active!==e.pointerId))return;
    const [x,y]=point(e),now=performance.now();
    over=true;
    const distance=Math.hypot(x-px,y-py);
    if(stamp && distance<2)return;
    if(!stamp || now-stamp>180 || distance>175)trail.length=0;
    if(trail.length>=40)trail.shift();
    trail.push({x,y,at:now});
    const n=stamp ? Math.min(lite?5:10,Math.ceil(distance/6)) : 1;
    for(let i=1;i<=n;i++)emit(px+(x-px)*i/n,py+(y-py)*i/n,random(20,99),false);
    px=x;py=y;stamp=now;glow=1;hotUntil=now+1000;
  },{passive:true});
  for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave']){
    hit.addEventListener(name,e=>{if(e.isPrimary) release()});
  }
  hit.addEventListener('click',e=>{
    if(e.detail===0 && raf)burst(250,110);
  });
  function sync(){
    hit.hidden=reduce.matches;
    const run=inView && !document.hidden && !modal?.open && !reduce.matches;
    if(run && !raf){fit();last=0;raf=requestAnimationFrame(render)}
    if(!run && raf){
      cancelAnimationFrame(raf);raf=0;release();sparks.length=waves.length=trail.length=0;
      tilt.removeAttribute('transform');
      ctx.clearRect(0,0,500,340);
    }
  }
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;sync()}).observe(scene);
  } else inView=true;
  if('ResizeObserver' in window)new ResizeObserver(()=>{if(raf)fit()}).observe(scene);
  else window.addEventListener('resize',fit);
  if(modal)new MutationObserver(sync).observe(modal,{attributes:true,attributeFilter:['open']});
  reduce.addEventListener?.('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('blur',release);
  sync();
})();
