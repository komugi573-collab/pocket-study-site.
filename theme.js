'use strict';
(()=>{
 const root=document.documentElement, mq=matchMedia('(prefers-color-scheme: light)');
 const saved=()=>{try{return localStorage.getItem('ps-theme')}catch{return null}};
 let chosen=saved();
 const apply=t=>{root.dataset.theme=t;document.querySelector('meta[name=theme-color]')?.setAttribute('content',t==='light'?'#f6f5fb':'#09090e')};
 apply(chosen||(mq.matches?'light':'dark'));
 mq.addEventListener?.('change',()=>{if(!chosen)apply(mq.matches?'light':'dark')});
 addEventListener('DOMContentLoaded',()=>{
  const b=document.getElementById('themeBtn');
  const label=()=>b.textContent=root.dataset.theme==='light'?'Тёмная':'Светлая';
  b.hidden=false;label();mq.addEventListener?.('change',label);
  b.addEventListener('click',()=>{
   chosen=root.dataset.theme==='light'?'dark':'light';
   try{localStorage.setItem('ps-theme',chosen)}catch{}
   const swap=()=>{apply(chosen);label()};
   if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches)return swap();
   const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   const end=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
   document.startViewTransition(swap).ready.then(()=>root.animate({clipPath:[`circle(0 at ${x}px ${y}px)`,`circle(${end}px at ${x}px ${y}px)`]},{duration:450,easing:'ease-out',pseudoElement:'::view-transition-new(root)'})).catch(()=>{});
  });
  const links=[...document.querySelectorAll('.nav a[href^="#"]')];
  const seen=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)links.forEach(a=>a.hash==='#'+e.target.id?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'))}),{rootMargin:'-30% 0px -60%'});
  links.forEach(a=>{const s=document.querySelector(a.hash);if(s)seen.observe(s)});
 });
})();
