'use strict';

if ('serviceWorker' in navigator) {
  const workers = navigator.serviceWorker;
  const banner = document.querySelector('#pwa-update');
  const applyUpdate = document.querySelector('#pwa-apply');
  let reloadOnControl = false;

  function showUpdate(registration) {
    banner.hidden = !registration.waiting;
  }

  const registrationPromise = workers.register('./sw.js', { updateViaCache: 'none' }).then(registration => {
    showUpdate(registration);
    const watchInstalling = () => {
      registration.installing?.addEventListener('statechange', () => showUpdate(registration));
    };
    watchInstalling();
    registration.addEventListener('updatefound', watchInstalling);
    applyUpdate.addEventListener('click', () => {
      const waiting = registration.waiting;
      if (!waiting) return;
      reloadOnControl = true;
      applyUpdate.disabled = true;
      waiting.postMessage({ type: 'SKIP_WAITING' });
    });
    return registration;
  }).catch(() => null);

  workers.addEventListener('controllerchange', () => {
    if (reloadOnControl) location.reload();
    else banner.hidden = true;
  });

  document.addEventListener('click', async event => {
    if (!event.target.closest('#pwa-check')) return;
    const status = document.querySelector('#pwa-status');
    if (!status) return;
    status.textContent = '確認中…';
    try {
      const registration = await registrationPromise;
      if (!registration) {
        status.textContent = 'この環境では更新を確認できません。';
        return;
      }
      await registration.update();
      const installing = registration.installing;
      if (installing && !['installed', 'activated', 'redundant'].includes(installing.state)) {
        await new Promise(resolve => installing.addEventListener('statechange', () => {
          if (['installed', 'activated', 'redundant'].includes(installing.state)) resolve();
        }));
      }
      showUpdate(registration);
      status.textContent = registration.waiting ? '新しいバージョンがあります' :
        installing?.state === 'redundant' ? '更新を取得できませんでした。' : '最新版です';
    } catch {
      status.textContent = '更新を確認できませんでした。';
    }
  });
}
