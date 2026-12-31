(() => {
  'use strict';
  const origin = 'https://neora.demo.example';
  if (window !== window.top || location.origin !== origin) return;
  const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
  const sources = ['body', 'sti', 'folio'];
  const send = payload => window.postMessage(payload, origin);
  let busy = false;
  let syncing = false;
  async function notify(sync) {
    if (sync && syncing) return;
    if (sync) syncing = true;
    try {
      const state = await chrome.runtime.sendMessage({ type: sync ? 'atlas:sync-now' : 'atlas:status' });
      if (state?.version === 2) {
        send({ type: 'atlas:ready', version: 2, paused: state.paused, last: state.last });
      }
    } catch { /* L’extension a pu être rechargée pendant la demande. */ }
    finally { if (sync) syncing = false; }
  }
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== origin || location.origin !== origin) return;
    const request = event.data;
    if (request?.type === 'atlas:ping' || request?.type === 'atlas:sync-now') {
      return notify(request.type === 'atlas:sync-now');
    }
    if (request?.type !== 'atlas:read') return;
    const { source, id } = request;
    if (!sources.includes(source) || typeof id !== 'string' || !uuid.test(id)) return;
    const reply = result => send({ type: 'atlas:result', source, id, ...result });
    if (busy) return reply({ error: 'Une lecture est déjà en cours. Réessaie ensuite.' });
    busy = true;
    let port;
    let done = false;
    function finish(payload) {
      if (done) return;
      done = true;
      busy = false;
      window.removeEventListener('pagehide', leave);
      if (payload) reply(payload);
      port?.disconnect();
    }
    function leave() { finish(null); }
    function interrupted() {
      void chrome.runtime.lastError;
      finish({ error: 'Passerelle interrompue. Recharge Néora et réessaie.' });
    }
    try {
      port = chrome.runtime.connect({ name: 'atlas:read' });
      port.onDisconnect.addListener(interrupted);
      port.onMessage.addListener(message => {
        if (typeof message?.error === 'string') finish({ error: message.error });
        else if (message?.data && typeof message.data === 'object') finish({ data: message.data });
        else interrupted();
      });
      window.addEventListener('pagehide', leave, { once: true });
      port.postMessage({ source, id });
    } catch { interrupted(); }
  });
})();
