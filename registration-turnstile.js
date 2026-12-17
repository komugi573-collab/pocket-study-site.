'use strict';
const $=id=>document.getElementById(id);
const apiRoot='https://jlydiwatuzpjninxeuyt.supabase.co/functions/v1/pocket-ai-edge-staging/beta/';
const read=k=>{try{return localStorage.getItem(k)||''}catch{return ''}};
function save(k,v){
  try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);return true}
  catch{return false}
}
function note(id,msg='',tone=''){
  const el=$(id);
  el.textContent=msg;
  el.classList.toggle('bad',tone==='bad');
  el.classList.toggle('good',tone==='good');
}
function elem(tag,css='',value=''){
  const n=document.createElement(tag);
  n.className=css;
  n.textContent=value;
  return n;
}
const when=iso=>new Date(iso).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
async function api(path,body={},token){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),path==='apply'?45000:20000);
  try{
    const headers={'Content-Type':'application/json'};
    if(token)headers.Authorization='Bearer '+token;
    const r=await fetch(apiRoot+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:ctrl.signal});
    const data=await r.json().catch(()=>null);
    if(!r.ok||!data||typeof data!=='object'){
      const errors={400:'Проверьте введённые данные.',401:'Код администратора не подошёл.',403:'Для этого действия нужно одобрение заявки.',404:'Заявка не найдена. Проверьте код и регистр букв.',413:'Слишком длинное сообщение.',429:'Слишком много запросов. Попробуйте чуть позже.'};
      const ru=typeof data?.error==='string'&&/[а-яё]/i.test(data.error);
      throw Object.assign(new Error(ru?data.error:errors[r.status]||'Сервер временно недоступен. Попробуйте ещё раз.'),{status:r.status,retry:Number(data?.retryAfter)||0});
    }
    return data;
  }catch(e){
    if(e.status)throw e;
    throw new Error(e.name==='AbortError'?'Сервер долго не отвечает. Попробуйте ещё раз.':'Нет связи с сервером. Проверьте интернет и повторите попытку.');
  }finally{clearTimeout(timer)}
}
function mask(id){
  $(id).type='password';
  $(id+'Toggle').setAttribute('aria-pressed','false');
  $(id+'Toggle').setAttribute('aria-label','Показать код');
}
function bindCode(id,msg){
  const input=$(id),toggle=$(id+'Toggle'),paste=$(id+'Paste');
  let rev=0;
  input.addEventListener('input',()=>rev++);
  toggle.onclick=()=>{
    const show=input.type==='password';
    input.type=show?'text':'password';
    toggle.setAttribute('aria-pressed',String(show));
    toggle.setAttribute('aria-label',show?'Скрыть код':'Показать код');
    input.focus();
  };
  paste.onclick=async()=>{
    const n=++rev;
    try{
      const value=(await navigator.clipboard.readText()).trim();
      if(rev!==n||!paste.getClientRects().length||input.disabled)return;
      if(!value){note(msg,'Буфер обмена пуст.');return}
      input.value=value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      note(msg,'Код вставлен.','good');
    }catch{if(rev===n&&paste.getClientRects().length){input.focus();note(msg,'Удерживайте поле и выберите «Вставить».')}}
  };
}
async function copy(id,msg){
  const el=$(id),value=el.value;
  if(!value)return;
  try{await navigator.clipboard.writeText(value);if(el.value===value)note(msg,'Код скопирован.','good')}
  catch{if(el.value===value){el.focus();el.select();note(msg,'Код выделен. Выберите «Копировать».')}}
}
const receiptKey='ps-beta-receipt',timerKey='ps-beta-until';
function storedUntil(){
  const t=Number(read(timerKey));
  return Number.isFinite(t)&&t>0&&t<=Date.now()+1501000?t:0;
}
let until=storedUntil(),full=false,applying=false,checkingPlaces=false,os='unknown';
let session='',state='',version=0,checking=false,feedSeq=0,posting=false;
const modal=$('modal');
const widget=$('humanCheck');
if(innerWidth<380)widget.dataset.size='compact';
let verifiedNow=false,checkWait;
function checkState(message,ok=false,retry=false){
  verifiedNow=ok;
  clearTimeout(checkWait);
  $('verifyHint').textContent=message;
  $('retryVerify').hidden=!retry;
  tick();
}
function waitForCheck(){
  checkState('Проверка Cloudflare…');
  checkWait=setTimeout(()=>checkState('Проверка затянулась. Проверь соединение.',false,true),18000);
}
window.verified=()=>checkState('Проверка пройдена',true);
window.checkError=()=>{checkState('Не удалось завершить проверку.',false,true);return true};
window.checkExpired=()=>checkState('Подтверждение устарело.',false,true);
$('retryVerify').onclick=()=>{
  waitForCheck();
  try{
    if(window.turnstile){window.turnstile.reset(widget);return}
    const loader=$('turnstileLoader');
    const replacement=loader.cloneNode(false);
    replacement.onerror=window.checkError;
    loader.replaceWith(replacement);
  }catch{window.checkError()}
};
modal.addEventListener('close',()=>clearTimeout(checkWait));
const statuses={pending:'Заявка на рассмотрении. Код Pocket AI появится здесь после одобрения.',approved:'Заявка одобрена. Доступ к Pocket AI открыт.',rejected:'Заявка отклонена. Доступ к Pocket AI закрыт.'};
function normalize(raw){
  let s=raw.trim();
  if([19,75].includes(s.length)&&/^ps-/i.test(s))s=s.slice(3);
  return /^[A-Za-z0-9_-]{16}$/.test(s)||/^\S{72}$/.test(s)?s:'';
}
// Prefix once on the wire so even receipts beginning with PS- survive server normalization.
const wire=c=>'PS-'+c;
function remember(c,on){
  const ok=save(receiptKey,on?c:'');
  $('keep').checked=$('saveNew').checked=$('rememberCode').checked=on&&ok;
  if(!ok)note(modal.open?'result':'copyStatus','Браузер блокирует сохранение. Скопируй код вручную.','bad');
}
function tick(){
  const s=Math.max(0,Math.ceil((until-Date.now())/1000));
  const hint=s?'Повторная заявка через '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):'';
  for(const id of ['timer','cooldown'])if($(id).textContent!==hint)$(id).textContent=hint;
  $('submitApply').disabled=Boolean(s||applying||full||!verifiedNow);
  $('join').disabled=full||applying;
}
function timer(n){
  until=Date.now()+1000*n;
  save(timerKey,String(until));tick();
}
async function capacity(){
  if(checkingPlaces)return;
  checkingPlaces=true;
  try{
    const {used,max}=await api('capacity');
    if(!Number.isInteger(used)||!Number.isInteger(max)||max<1||max>100||used<0||used>max)throw Error();
    full=used>=max;
    $('capacity').textContent=full?'Все '+max+' мест заняты':'Свободно '+(max-used)+' из '+max+' мест';
    $('places').replaceChildren(...Array.from({length:max},(_,i)=>elem('span',i<max-used?'open':'')));
    $('retryCap').hidden=true;
    if(full&&modal.open&&!$('apply').hidden)note('result','Все места заняты. Уже поданную заявку можно проверить в кабинете.','bad');
  }catch{
    $('capacity').textContent='Не удалось проверить места';
    $('places').replaceChildren();$('retryCap').hidden=false;
  }finally{checkingPlaces=false;tick()}
}
$('retryCap').onclick=capacity;
for(const v of ['unknown','8','9','10','11','12','13','14','15','16','17']){
  const el=elem('button','androidChoice',v==='unknown'?'Не знаю':v);
  el.type='button';el.dataset.value=v;el.setAttribute('aria-pressed',String(v===os));
  el.onclick=()=>{os=v;for(const b of $('androidChoices').children)b.setAttribute('aria-pressed',String(b===el))};
  $('androidChoices').append(el);
}
$('join').onclick=()=>{
  if(session&&state!=='rejected'){location.hash='cabinet';$('cabinet').scrollIntoView();return}
  $('apply').hidden=false;$('success').hidden=true;$('receipt').value='';
  $('modalTitle').textContent='Заявка на участие';$('toCab').textContent='Уже есть код? Открыть кабинет';
  note('result');tick();modal.showModal();
  if(!verifiedNow&&$('retryVerify').hidden)waitForCheck();
};
$('close').onclick=()=>modal.close();
modal.addEventListener('cancel',e=>{if(applying)e.preventDefault()});
$('toCab').onclick=()=>{modal.close();location.hash='cabinet';$('cabinet').scrollIntoView();if(!session)$('cabCode').focus()};
$('apply').onsubmit=async e=>{
  e.preventDefault();
  if(applying||full||Date.now()<until)return;
  if(checking){note('result','Сначала дождись проверки текущей заявки.');return}
  if(session&&state!=='rejected'){note('result','У тебя уже есть активная заявка. Открой кабинет.');return}
  const nickname=$('nick').value.trim();
  if(!/^[\p{L}\p{N}_ -]{2,24}$/u.test(nickname)){note('result','Используй от 2 до 24 букв, цифр, пробелов, дефисов или знаков подчёркивания.','bad');return}
  const turnstileToken=$('apply').querySelector('[name="cf-turnstile-response"]')?.value;
  if(!verifiedNow||!turnstileToken){window.checkExpired();return;}
  applying=true;tick();note('result','Отправляем заявку…');
  for(const b of modal.querySelectorAll('button,input'))b.disabled=true;
  try{
    const d=await api('apply',{nickname,android:os,turnstileToken});
    const c=normalize(d.code||'');
    if(!c)throw Error('Сервер не вернул код заявки. Проверь статус перед повторной отправкой.');
    timer(d.retryAfter||1500);
    resetCab();
    session=c;state='pending';showStatus({status:state});
    $('receipt').value=c;$('nick').value='';
    $('modalTitle').textContent='Заявка отправлена';$('apply').hidden=true;$('success').hidden=false;
    $('toCab').textContent='Открыть кабинет';note('result');
    capacity();
  }catch(err){
    if(err.retry>0)timer(err.retry);
    if(err.status===409)capacity();
    note('result',err.message,'bad');
  }finally{
    applying=false;
    waitForCheck();
    try{window.turnstile?.reset(widget)}catch{window.checkError()}
    for(const b of modal.querySelectorAll('button,input'))b.disabled=false;
    tick();if(!$('success').hidden)$('copyReceipt').focus();
  }
};
$('copyReceipt').onclick=()=>copy('receipt','result');
$('copySaved').onclick=()=>copy('savedCode','copyStatus');
$('copyAI').onclick=()=>copy('aiCode','copyAIStatus');
for(const id of ['saveNew','keep'])$(id).onchange=()=>remember(session,$(id).checked);
function clearAccess(){
  feedSeq++;posting=false;$('sendFeedback').disabled=false;
  $('cabAccess').hidden=true;$('aiCode').value='';$('feedbackText').value='';
  $('chars').textContent='0 / 1000';$('feedbackList').replaceChildren();
  note('feedbackStatus');note('copyAIStatus');
}
function resetCab(message='',clear=true){
  logoutCount++;version++;checking=false;session=state='';
  if(clear)save(receiptKey,'');
  if(modal.open&&!applying)modal.close();
  for(const id of ['keep','saveNew','rememberCode'])$(id).checked=false;
  for(const id of ['receipt','savedCode','cabCode'])$(id).value='';
  $('cabCode').dispatchEvent(new Event('input'));
  mask('cabCode');clearAccess();note('copyStatus');note('cabStatus',message);
  $('signed').hidden=$('forgetCode').hidden=true;$('cabForm').hidden=false;
  $('verify').disabled=$('refreshCab').disabled=false;
  $('join').hidden=false;$('activeCab').hidden=true;
}
function showStatus(d){
  $('cabForm').hidden=true;$('signed').hidden=$('forgetCode').hidden=false;
  $('savedCode').value=session;$('cabCode').value='';mask('cabCode');
  $('join').hidden=d.status!=='rejected';$('activeCab').hidden=!$('join').hidden;
  note('cabStatus',statuses[d.status],d.status==='approved'?'good':d.status==='rejected'?'bad':'');
  if(d.status==='approved'){
    $('aiCode').value=d.accessCode;$('cabAccess').hidden=false;loadFeedback();
  }else clearAccess();
}
async function check(c,auto=false){
  if(!c){note('cabStatus','Проверь код. Нужно 16 символов заявки или код с PS-.','bad');return}
  if(checking||applying)return;
  checking=true;const n=++version;
  $('verify').disabled=$('refreshCab').disabled=true;
  if(!auto)note('cabStatus','Проверяем статус…');
  try{
    const d=await api('status',{code:wire(c)});
    if(n!==version||applying)return;
    if(!Object.prototype.hasOwnProperty.call(statuses,d.status)||(d.status==='approved'&&d.accessCode!==wire(c)))throw Error('Сервер вернул неожиданный статус. Обнови кабинет.');
    const first=!session;
    session=c;state=d.status;showStatus(d);
    if(first)remember(c,$('rememberCode').checked);
  }catch(err){
    if(n!==version||applying)return;
    if([400,403,404].includes(err.status)){
      if(session)resetCab();
      else if(normalize(read(receiptKey))===c){save(receiptKey,'');$('rememberCode').checked=false}
    }
    if(!auto||!session)note('cabStatus',err.message,'bad');
    else note('cabStatus','Не удалось обновить статус. Показаны последние данные.','bad');
  }finally{if(n===version){checking=false;$('verify').disabled=$('refreshCab').disabled=false}}
}
bindCode('cabCode','cabStatus');
$('cabCode').oninput=()=>{if(!session){version++;checking=false;$('verify').disabled=false;note('cabStatus')}};
$('cabForm').onsubmit=e=>{e.preventDefault();check(normalize($('cabCode').value))};
$('refreshCab').onclick=()=>check(session);
$('forgetCode').onclick=()=>{resetCab('Выход выполнен. Код удалён с этого устройства.');$('cabCode').focus()};
$('rememberCode').onchange=()=>{if(!$('rememberCode').checked)save(receiptKey,'')};
async function loadFeedback(){
  if(!session||state!=='approved')return;
  const n=++feedSeq;
  try{
    const d=await api('feedback-list',{code:wire(session)});
    if(n!==feedSeq)return;
    const items=d.items.map(x=>{
      const el=elem('article');
      el.append(elem('small','',when(x.created_at)),elem('p','',x.message),elem('div','reply',x.reply?'Разработчик · '+x.reply:'Ожидает ответа'));
      return el;
    });
    $('feedbackList').replaceChildren(...(items.length?items:[elem('p','','Здесь появятся твои сообщения и ответы.')]));
  }catch(err){if(n===feedSeq){$('feedbackList').replaceChildren(elem('div','bad',err.message));if(err.status===403){clearAccess();state='';note('cabStatus','Доступ изменился. Проверь статус ещё раз.','bad')}}}
}
$('feedbackRefresh').onclick=()=>{note('feedbackStatus');loadFeedback()};
$('feedbackText').oninput=()=>{$('chars').textContent=$('feedbackText').value.length+' / 1000'};
$('feedbackForm').onsubmit=async e=>{
  e.preventDefault();
  if(posting||state!=='approved')return;
  const message=$('feedbackText').value.trim(),c=session,generation=logoutCount;
  if(message.length<5){note('feedbackStatus','Напиши не меньше 5 символов.','bad');return}
  posting=true;$('sendFeedback').disabled=true;note('feedbackStatus','Отправляем…');
  try{
    const d=await api('feedback',{code:wire(c),message});
    if(c!==session||generation!==logoutCount||state!=='approved')return;
    if(!d.sent)throw Error('Не удалось отправить обращение.');
    if($('feedbackText').value.trim()===message){$('feedbackText').value='';$('feedbackText').oninput()}
    note('feedbackStatus','Обращение отправлено.','good');loadFeedback();
  }catch(err){if(c===session&&generation===logoutCount)note('feedbackStatus',err.message,'bad')}
  finally{if(c===session&&generation===logoutCount){posting=false;$('sendFeedback').disabled=false}}
};
let logoutCount=0;
function sync(){if(!document.hidden){capacity();if(session&&state==='pending')check(session,true)}}
window.addEventListener('storage',e=>{
  if(e.key===timerKey){until=storedUntil();tick()}
  if((e.key===receiptKey||e.key===null)&&e.newValue!==session&&($('keep').checked||$('rememberCode').checked))resetCab('Выполнен выход в другой вкладке.',false);
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){capacity();if(session)check(session,true)}});
setInterval(tick,1000);setInterval(sync,30000);tick();capacity();
function restore(){
  const saved=normalize(read(receiptKey));
  if(saved){$('rememberCode').checked=true;$('cabCode').value=saved;check(saved)}
}
restore();

const motion=matchMedia('(prefers-reduced-motion: reduce)');
const moon=$('moon-motion');
function animateMoon(){
  moon.parentNode.style.visibility=motion.matches?'hidden':'visible';
  if(!motion.matches)moon.beginElement?.();
  else if(moon.getCurrentTime?.()>0)moon.endElement?.();
}
animateMoon();
motion.addEventListener?.('change',animateMoon);
for(const panel of document.querySelectorAll('.hero,#steps li,.support,#cabinet,#limits,dialog')){
  let raf=0;
  panel.addEventListener('pointermove',e=>{
    if(motion.matches||raf)return;
    raf=requestAnimationFrame(()=>{
      raf=0;
      const rect=panel.getBoundingClientRect();
      panel.style.setProperty('--mx',(e.clientX-rect.left)+'px');
      panel.style.setProperty('--my',(e.clientY-rect.top)+'px');
    });
  },{passive:true});
}
function markDay(){
 const d=(new Date(Date.now()+5*3600000).getUTCDay()+6)%7;
 document.querySelectorAll('.days>*').forEach((el,i)=>{
  if(i===d)el.setAttribute('aria-current','date');else el.removeAttribute('aria-current');
 });
}
markDay();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)markDay()});
setInterval(markDay,60000);
