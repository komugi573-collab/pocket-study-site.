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
const sessionKey='ps-admin-session',tabs=['pending','approved','rejected','blocked','feedback'];
const emptyTitle={pending:'Новых заявок нет',approved:'Нет одобренных заявок',rejected:'Нет отклонённых заявок',blocked:'Нет заблокированных тестировщиков',feedback:'Обращений пока нет'};
const drafts=new Map();
let token='',tab='pending',epoch=0,seq=0,loading=false,writing=false,apps=[],tickets=null,action=null;
const nameOf=x=>x.nickname||x.beta_applications?.nickname||'Тестировщик';
const count=status=>apps.filter(x=>x.status===status).length;
const unanswered=x=>!x.reply?.trim();
const approved=()=>count('approved');
function setLoading(b){
  loading=b;$('remember').disabled=b;$('refresh').disabled=$('enter').disabled=$('token').disabled=$('tokenPaste').disabled=b;
  $('refresh').setAttribute('aria-busy',String(b));
}
function logout(msg='Выход выполнен.',tone='',forget=true){
  epoch++;seq++;token='';apps=[];tickets=null;drafts.clear();writing=false;action=null;tab='pending';
  if($('confirm').open)$('confirm').close();
  if(forget)save(sessionKey,'');
  setLoading(false);
  $('gate').hidden=false;$('dashboard').hidden=$('logout').hidden=true;
  $('list').replaceChildren();$('empty').hidden=true;
  for(const id of ['detail','question','updated','free','accepted','unanswered','waiting'])$(id).textContent='';
  $('search').value=$('token').value='';$('remember').checked=$('onlyOpen').checked=false;
  $('token').dispatchEvent(new Event('input'));mask('token');note('msg');note('warning');note('authMsg',msg,tone);
}
function selectTab(t,filter=false){
  if(tab!==t)$('search').value='';
  tab=t;$('onlyOpen').checked=filter;note('msg');render();
}
function render(){
  const list=$('list'),isFeed=tab==='feedback',q=$('search').value.trim().toLocaleLowerCase('ru');
  list.replaceChildren();
  $('free').textContent=Math.max(0,20-approved())+' / 20';
  $('accepted').textContent=approved();$('waiting').textContent=count('pending');
  $('unanswered').textContent=tickets?tickets.filter(unanswered).length:'—';
  $('filter').hidden=!isFeed;
  for(const t of tabs){
    $(t).setAttribute('aria-pressed',String(t===tab));
    $(t).querySelector('span').textContent=t==='feedback'?(tickets?.length??'—'):count(t);
  }
  const rows=(isFeed?tickets||[]:apps).filter(x=>(isFeed?(!$('onlyOpen').checked||unanswered(x)):x.status===tab)&&nameOf(x).toLocaleLowerCase('ru').includes(q));
  if(isFeed)rows.sort((a,b)=>Number(unanswered(b))-Number(unanswered(a)));
  $('empty').hidden=Boolean(rows.length);
  if(!rows.length){
    const missing=isFeed&&!tickets;
    $('emptyTitle').textContent=missing?'Нет связи с обращениями':q?'Ничего не найдено':isFeed&&$('onlyOpen').checked?'Все обращения обработаны':emptyTitle[tab];
    $('emptyHelp').textContent=missing?'Нажми «Обновить», чтобы повторить запрос.':q?'Попробуй другой псевдоним.':tab==='pending'?'Здесь появятся новые заявки с сайта ЗБТ.':'Можно выбрать другой раздел.';
  }
  for(const x of rows)list.append(isFeed?ticket(x):application(x));
  $('refresh').disabled=loading||writing;
}
function who(x,details){
  const n=nameOf(x),row=elem('div','who'),box=elem('div');
  const meta=elem('p','meta');
  meta.append(elem('span','',details),elem('span','',when(x.created_at)));
  box.append(elem('h3','',n),meta);row.append(elem('span','avatar',Array.from(n)[0].toUpperCase()),box);return row;
}
function application(x){
  const card=elem('article','panel application'),buttons=elem('div','actions');
  card.append(who(x,x.android==='unknown'?'Версия Android не указана':'Android '+x.android));
  const choices=x.status==='blocked'?[['approved','Разблокировать']]:[['approved','Одобрить'],['rejected',x.status==='approved'?'Отозвать доступ':'Отклонить'],...(x.status==='approved'?[['blocked','Заблокировать']]:[])];
  for(const [status,title] of choices){
    if(status===x.status)continue;
    const yes=status==='approved',full=yes&&approved()>=20;
    const b=elem('button',yes?'primary small':'danger small',full?'Нет мест':title);
    b.disabled=writing||full||loading;
    b.onclick=()=>{
      if(writing||loading)return;
      action={id:x.id,status};
      $('question').textContent=title+'?';
      $('detail').textContent=nameOf(x)+' · '+(status==='blocked'?'Персональный код перестанет работать. Место освободится.':yes?'Тестировщик получит доступ к Pocket AI и займёт одно место.':x.status==='approved'?'Код Pocket AI перестанет работать. Место освободится.':'Заявка перейдёт в отклонённые. Доступ к Pocket AI не откроется.');
      $('confirmAction').textContent=title;$('confirmAction').className=yes?'primary':'danger';
      $('confirm').showModal();
    };
    buttons.append(b);
  }
  card.append(buttons);return card;
}
function ticket(x){
  const a=elem('article','panel'),t=elem('textarea'),b=elem('button','primary small',unanswered(x)?'Отправить ответ':'Сохранить ответ'),line=elem('div','between'),counter=elem('small');
  a.append(who(x,unanswered(x)?'Без ответа':'Ответ отправлен'),elem('p','message',x.message));
  t.value=drafts.get(x.id)??x.reply??'';t.maxLength=1000;t.placeholder='Ответ разработчика';t.setAttribute('aria-label','Ответ для '+nameOf(x));
  function validate(){counter.textContent=t.value.length+' / 1000';b.disabled=loading||writing||!t.value.trim()||t.value.trim()===(x.reply||'').trim()}
  t.oninput=()=>{drafts.set(x.id,t.value);validate()};validate();
  b.onclick=()=>{if(!b.disabled)mutate('feedback-reply',{id:x.id,reply:t.value.trim()},'Ответ сохранён.')};
  line.append(counter,b);a.append(t,line);return a;
}
async function load(key=token,login=false,confirmation=''){
  if(!key||loading||writing)return;
  const id=++seq,session=epoch,remember=$('remember').checked;
  setLoading(true);
  if(login)note('authMsg','Проверяем код…');
  else{note('msg','Обновляем данные…');render()}
  try{
    const data=await api('admin',{},key);
    if(id!==seq||session!==epoch)return;
    if(!Array.isArray(data.applications))throw Error('Сервер не вернул список заявок.');
    if(login){
      token=key;$('token').value='';mask('token');$('gate').hidden=true;
      $('dashboard').hidden=$('logout').hidden=false;note('authMsg');
      const ok=save(sessionKey,remember?key:'');
      if(!ok&&remember){$('remember').checked=false;confirmation='Браузер не разрешил сохранить вход.'}
    }
    apps=data.applications;render();note('warning');
    $('updated').textContent='Заявки · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
    try{
      const feed=await api('feedback-admin',{},key);
      if(id!==seq||session!==epoch)return;
      if(!Array.isArray(feed.items))throw Error();
      tickets=feed.items;
    }catch(e){
      if(id!==seq||session!==epoch)return;
      if(e.status===401)throw e;
      tickets=null;note('warning','Не удалось загрузить обращения. Обнови панель.','bad');
    }
    note('msg',confirmation,confirmation?'good':'');
    if(apps.length>=100||tickets?.length>=100)note('warning','Сервер возвращает до 100 записей в каждом разделе. Счётчики отражают загруженные записи.','bad');
  }catch(e){
    if(session!==epoch||id!==seq)return;
    if(e.status===401){logout('Код не подошёл. Введи код администратора ещё раз.','bad');return}
    if(login&&!token)note('authMsg',e.message,'bad');
    else note('msg',(confirmation?confirmation+' ':'')+'Показаны последние загруженные данные. '+e.message,'bad');
  }finally{if(session===epoch&&id===seq){setLoading(false);if(token)render()}}
}
async function mutate(path,body,confirmation){
  if(!token||loading||writing)return;
  const n=epoch;writing=true;note('msg','Сохраняем…');render();
  try{
    const r=await api(path,body,token);
    if(n!==epoch)return;
    if(!r.updated)throw Error('Запись не найдена. Обнови панель.');
    if(path==='decision'){
      const x=apps.find(a=>a.id===body.id);if(x)x.status=body.status;
      $('search').value='';
    }else{
      const x=tickets?.find(a=>a.id===body.id);if(x)x.reply=body.reply;
      if(drafts.get(body.id)?.trim()===body.reply)drafts.delete(body.id);
    }
    writing=false;await load(token,false,confirmation);
  }catch(e){
    if(n!==epoch)return;
    if(e.status===401){logout('Войди в панель ещё раз.','bad');return}
    writing=false;note('msg',e.message,'bad');render();
  }
}
$('cancel').onclick=()=>$('confirm').close();
$('confirm').onclose=()=>{action=null};
$('confirmAction').onclick=()=>{
  const body=action;action=null;$('confirm').close();
  if(body)mutate('decision',body,body.status==='blocked'?'Тестировщик заблокирован.':body.status==='approved'?'Доступ предоставлен.':'Заявка перенесена в отклонённые.');
};
bindCode('token','authMsg');
function enterPanel(e){
  if(e)e.preventDefault();
  const key=$('token').value.trim();
  if(key)load(key,true).catch(()=>note('authMsg','Ошибка входа. Обнови страницу.','bad'));else note('authMsg','Введи код администратора.','bad');
}
$('login').onsubmit=enterPanel;
$('enter').onclick=enterPanel;
for(const t of tabs)$(t).onclick=()=>selectTab(t);
for(const b of document.querySelectorAll('[data-tab]'))b.onclick=()=>selectTab(b.dataset.tab,b.dataset.tab==='feedback');
$('onlyOpen').onchange=$('search').oninput=render;
$('logout').onclick=()=>logout();
$('refresh').onclick=()=>load();
window.addEventListener('storage',e=>{if((e.key===sessionKey||e.key===null)&&$('remember').checked&&e.newValue!==token)logout('Вход изменён в другой вкладке.','',false)});
function restore(){
  const key=read(sessionKey);
  if(key){$('remember').checked=true;$('token').value=key;load(key,true)}
}
restore();
