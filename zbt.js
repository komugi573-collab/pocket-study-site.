'use strict';
if (location.hostname === 'pocketstudy-cbt.pages.dev') {
  let saved = true;
  try {
    saved = Boolean(localStorage.getItem('ps-beta-receipt')) ||
      Number(localStorage.getItem('ps-beta-until')) > Date.now();
  } catch { /* Keep access to the original cabinet if storage is unavailable. */ }
  if (saved) {
    document.getElementById('old-site').hidden = false;
  } else {
    const target = new URL('https://pocketstudy-zbt.pages.dev/');
    if (['#cabinet','#steps','#limits','#manager-hours'].includes(location.hash)) target.hash = location.hash;
    location.replace(target.href);
  }
}
