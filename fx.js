'use strict';
addEventListener('DOMContentLoaded',()=>{
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 const all=s=>document.querySelectorAll(s);
 all('#steps li,#official-channel,#limits,.nx-card').forEach(el=>{
  const g=document.createElement('span');g.className='fx-glare';g.setAttribute('aria-hidden','true');
  el.classList.add('fx');el.append(g);
  el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect();g.style.setProperty('--gx',e.clientX-r.left+'px');g.style.setProperty('--gy',e.clientY-r.top+'px')},{passive:true});
 });
 // Точечные цифры загораются волной слева направо
 const light=li=>li.querySelectorAll('.digit circle:not([opacity])').forEach(c=>{
  if(!still.matches)c.animate([{opacity:.11},{opacity:1}],{duration:260,delay:c.cx.baseVal.value*14,fill:'backwards'});
 });
 const once=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){light(e.target);once.unobserve(e.target)}}),{threshold:.6});
 all('#steps li').forEach(li=>{once.observe(li);li.addEventListener('pointerenter',()=>light(li))});
 const pause=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('fx-off',!e.isIntersecting)));
 all('main>section:not(.hero),.lower').forEach(s=>pause.observe(s));
});
