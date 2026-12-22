'use strict';
addEventListener('DOMContentLoaded',()=>{
 const nick=document.getElementById('nick'),err=document.createElement('p'),net=document.createElement('p');
 err.id='nickError';err.className='nx-err';err.setAttribute('aria-live','polite');nick.after(err);
 const check=()=>{const bad=nick.value.trim().length<2;err.textContent=bad?'Введи не меньше 2 символов':'';nick.setAttribute('aria-invalid',String(bad))};
 nick.addEventListener('blur',()=>{if(nick.value)check()});
 nick.addEventListener('input',()=>{if(err.textContent)check()});
 net.className='nx-err';net.setAttribute('role','status');document.getElementById('apply').prepend(net);
 const online=()=>{net.textContent=navigator.onLine?'':'Нет сети. Введённые данные останутся в форме.'};
 addEventListener('online',online);addEventListener('offline',online);online();
});
