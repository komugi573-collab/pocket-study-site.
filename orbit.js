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
  const count = lite ? 42 : 72;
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
  const surface=scene.querySelector('.orbit-surface');
  const grip=hit.querySelector('.planet-grip');
  if(!surface || !grip) return; // A cached page may still have the previous SVG.
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const motes=Array.from({length:count}, (_,i)=>({
    angle:tau*i/count, radius:random(180,220), height:random(75,89),
    size:i%5 ? random(8,21) : random(36,46),
    tile:i%5 ? dots[i%3] : glyphs[(i/5)%glyphs.length],
    delay:((i*17)%count)/count, phase:tau*i/count+random(-.035,.035), radiusScale:random(.92,1.09)
  }));
  let raf=0, inView=false, last=0, time=0, phase=0, spin=0, texture=0;
  let active=null, moved=false, downAt=0, sampleAt=0, hoverUntil=0;
  let x=250,y=110,originX=x,originY=y,dx=0,dy=0;
  let grabX=0,grabY=0,charge=0,bank=0,focus=0;
  const planet={x:250,y:110,vx:0,vy:0};
  const history=[];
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

  function point(e){
    const b=hit.getBoundingClientRect();
    return [clamp((e.clientX-b.left)*500/b.width,5,495),clamp((e.clientY-b.top)*340/b.height,5,335)];
  }
  // An exact damped spring step keeps the flick stable at low frame rates.
  function spring(key,goal,dt,held){
    const v='v'+key;
    const drag=held?24:5.7, freq=held?10:8;
    const p=planet[key]-goal, speed=planet[v], fall=Math.exp(-drag*dt);
    const c=Math.cos(freq*dt), s=Math.sin(freq*dt)/freq;
    planet[key]=goal+fall*(p*c+(speed+drag*p)*s);
    planet[v]=fall*(speed*c-(drag*speed+(freq*freq+drag*drag)*p)*s);
  }
  function movePlanet(dt,held){
    const follow=held && moved;
    const gx=follow?clamp(x-grabX,112,388):250;
    const gy=follow?clamp(y-grabY,88,228):110;
    spring('x',gx,dt,held);
    spring('y',gy,dt,held);
    planet.x=clamp(planet.x,94,406);
    planet.y=clamp(planet.y,82,243);
    bank+=(clamp((planet.x-250)*.065+spin*2.6,-12,28)-bank)*(1-Math.exp(-9*dt));
    texture+=spin*dt;
    const zoom=1-.1*charge;
    const interactive=held || Math.abs(planet.x-250)+Math.abs(planet.y-110)+Math.abs(bank)+charge>.03;
    if(interactive){
      tilt.setAttribute('transform','translate('+planet.x+' '+planet.y+') rotate('+bank+') scale('+zoom+') translate(-250 -110)');
      grip.style.transform='translate('+((planet.x-250)/1.6)+'%,'+((planet.y-110)/1.598)+'%)';
    }else if(tilt.hasAttribute('transform')){
      tilt.removeAttribute('transform');
      grip.style.transform='';
    }
    if(Math.abs(spin)>.002)surface.setAttribute('transform','rotate('+(texture*180/Math.PI%360)+')');
  }
  // Sample the hand path by elapsed time, independent of pointer event frequency.
  function remember(now){
    history.push({at:now,x,y});
    while(history.length>1 && history[1].at<now-620)history.shift();
  }
  function drawSwarm(now){
    const cx=planet.x, cy=planet.y;
    if(focus>.01){
      draw(dots[0],x,y,180,.38*focus);
      ctx.lineCap='round';
      for(let i=1;i<history.length;i++){
        const a=history[i-1],b=history[i],k=1-(now-b.at)/620;
        if(k<=0 || Math.abs(b.x-a.x)+Math.abs(b.y-a.y)<1)continue;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        ctx.strokeStyle='#9275ff';ctx.globalAlpha=k*focus*.32;ctx.lineWidth=12*k;ctx.stroke();
        ctx.strokeStyle='#cfffff';ctx.globalAlpha=k*focus*.85;ctx.lineWidth=2.2*k;ctx.stroke();
      }
    }
    for(const p of motes){
      const a=p.angle+phase;
      const ox=Math.cos(a)*p.radius,oy=Math.sin(a)*p.height;
      let mx=cx+ox*.978+oy*.208, my=cy+oy*.978-ox*.208;
      const idleFade=clamp((212-my)/34,0,1);
      const mix=focus;
      if(mix>.001 && history.length){
        // The swarm winds around a moving target, then forms a vortex on hold.
        const at=now-590*p.delay;
        let i=history.length-1;
        while(i>0 && history[i-1].at>at)i--;
        const b=history[i],prev=history[Math.max(0,i-1)];
        const f=clamp((at-prev.at)/Math.max(1,b.at-prev.at),0,1);
        const hx=prev.x+(b.x-prev.x)*f, hy=prev.y+(b.y-prev.y)*f;
        const spread=clamp(Math.hypot(x-hx,y-hy)/85,0,1);
        const angle=p.phase+phase*1.35+time*1.9;
        const r=(78+34*p.delay)*p.radiusScale*(1-.79*spread);
        mx+=(hx+Math.cos(angle)*r-mx)*mix;
        my+=(hy+Math.sin(angle)*r*.86-my)*mix;
      }
      const opacity=(.68+.21*Math.sin(time*2+p.angle*7))*(idleFade+(1-idleFade)*focus);
      draw(p.tile,mx,my,p.size*(1+mix*.2),opacity);
    }
    if(focus>.05){
      draw(dots[1],x,y,53,.9*focus);
      ctx.globalAlpha=.78*focus;ctx.strokeStyle='#bafef7';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(x,y,16,0,tau);ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function render(now){
    raf=requestAnimationFrame(render);
    const held=active!==null;
    const moving=held||now<hoverUntil||Math.abs(spin)>.1||focus>.01;
    const fps=moving?(lite?30:60):(lite?18:30);
    if(now-last<1000/fps-1)return;
    const dt=last?Math.min((now-last)/1000,.06):.016;
    last=now;time+=dt;
    const gather=held&&(moved||now-downAt>125);
    if(held && now-sampleAt>65)spin*=Math.exp(-dt*12);
    if(!held)spin*=Math.exp(-dt*1.55);
    phase+=dt*(.21+spin);
    const target=gather ? 1 : (now<hoverUntil ? .72 : 0);
    charge+=((gather?1:0)-charge)*(1-Math.exp(-dt*9));
    focus+=(target-focus)*(1-Math.exp(-dt*(target>focus?9:3.5)));
    if(target||focus>.001)remember(now);
    else history.length=0;
    movePlanet(dt,held);
    ctx.clearRect(0,0,500,340);
    drawSwarm(now);
  }
  function release(cancel=false){
    if(active===null)return;
    if(!cancel && !moved && performance.now()-downAt<180){
      spin=x<planet.x?-1.6:1.6;
    }else if(!cancel && moved){
      const fade=Math.exp(-Math.max(0,performance.now()-sampleAt-50)/75);
      planet.vx=clamp(dx*fade,-580,580);
      planet.vy=clamp(dy*fade,-480,480);
      spin=clamp(spin*fade,-10,10);
    }else if(cancel)spin=0;
    active=null;
    hoverUntil=0;
  }
  hit.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0 || !raf)return;
    active=e.pointerId;
    hit.setPointerCapture(active);
    [x,y]=point(e);
    originX=x;originY=y;
    grabX=clamp(x-planet.x,-55,55);
    grabY=clamp(y-planet.y,-55,55);
    downAt=sampleAt=performance.now();
    moved=false; dx=dy=spin=hoverUntil=0;
    history.length=0;remember(downAt);
  });
  hit.addEventListener('pointermove',e=>{
    if(!e.isPrimary || !raf)return;
    const now=performance.now();
    if(active===null){
      if(e.pointerType!=='mouse')return;
      if(now>hoverUntil+450)history.length=0;
      [x,y]=point(e);
      hoverUntil=now+380;
      return;
    }
    if(active!==e.pointerId)return;
    const [nx,ny]=point(e);
    if(!moved && Math.hypot(nx-originX,ny-originY)<4)return;
    scene.classList.add('explored');
    moved=true;
    const dt=clamp((now-sampleAt)*.001,.008,.085);
    const blend=1-Math.exp(-dt*24);
    dx+=((nx-x)/dt-dx)*blend;
    dy+=((ny-y)/dt-dy)*blend;
    spin=clamp((dx-.38*dy)*.014,-10,10);
    x=nx;y=ny;sampleAt=now;
  },{passive:true});
  hit.addEventListener('pointerup',e=>{if(active===e.pointerId)release()});
  for(const name of ['pointercancel','lostpointercapture']){
    hit.addEventListener(name,e=>{if(active===e.pointerId)release(true)});
  }
  hit.addEventListener('pointerleave',()=>{hoverUntil=0});
  hit.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      spin=clamp(spin+(e.key==='ArrowRight'?4:-4),-10,10);
    }
  });
  hit.addEventListener('click',e=>{
    if(e.detail===0 && raf)spin=7;
  });
  function sync(){
    hit.hidden=reduce.matches;
    const run=inView && !document.hidden && !modal?.open && !reduce.matches;
    if(run && !raf){fit();last=0;raf=requestAnimationFrame(render)}
    if(!run && raf){
      cancelAnimationFrame(raf);raf=0;release(true); history.length=0;
      hoverUntil=spin=bank=charge=focus=0;
      Object.assign(planet,{x:250,y:110,vx:0,vy:0});
      grip.style.transform='';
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
  window.addEventListener('blur',()=>release(true));
  sync();
})();
