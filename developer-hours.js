(()=>{const root=document.getElementById('developer-hours');if(!root)return;const days=[...root.querySelectorAll('.days>*')];const status=root.querySelector('#supportStatus');function update(){const now=new Date(Date.now()+5*3600000);const day=(now.getUTCDay()+6)%7;const minutes=now.getUTCHours()*60+now.getUTCMinutes();const working=[1,2,4,5].includes(day);const open=working&&minutes>=960&&minutes<1430;days.forEach((el,i)=>{if(i===day)el.setAttribute('aria-current','date');else el.removeAttribute('aria-current');});status.textContent=!working?'Сегодня выходной':open?'Сейчас часы поддержки':'Поддержка вне рабочих часов';status.dataset.state=open?'open':working?'closed':'off';}update();setInterval(update,15000);})();

// Свечение под пальцем: переливается вокруг точки касания и следует за пальцем.
(()=>{
 const card=document.getElementById('developer-hours');if(!card)return;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let raf=0;
 const light=(x,y)=>{card.style.setProperty('--mx',x+'px');card.style.setProperty('--my',y+'px')};
 const stop=()=>{cancelAnimationFrame(raf);raf=0};
 card.addEventListener('pointerdown',e=>{
  if(motion.matches)return;stop();
  const r=card.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  let start;
  const step=now=>{
   start??=now;const t=Math.min((now-start)/1400,1),swing=(1-t)*Math.sin(t*Math.PI*3);
   light(x+swing*r.width*.45,y+swing*r.height*.2);
   raf=t<1?requestAnimationFrame(step):0;
  };
  light(x,y);raf=requestAnimationFrame(step);
 },{passive:true});
 card.addEventListener('touchmove',e=>{
  if(motion.matches)return;stop();
  const r=card.getBoundingClientRect(),p=e.touches[0];
  light(p.clientX-r.left,p.clientY-r.top);
 },{passive:true});
})();
