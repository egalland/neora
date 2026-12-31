'use strict';
const port = chrome.runtime.connect({ name: 'atlas:consent' });
const get = id => document.getElementById(id);
let ready = false;
let sent = false;
port.onDisconnect.addListener(() => {
  void chrome.runtime.lastError;
  window.close();
});
port.onMessage.addListener(message => {
  if (sent || ready) return;
  for (const key of ['name', 'origin', 'path', 'atlas', 'details']) get(key).textContent = message[key];
  ready = true;
  get('allow').disabled = false;
});
for (const id of ['allow', 'deny']) {
  get(id).addEventListener('click', event => {
    if (!event.isTrusted || sent || (id === 'allow' && !ready)) return;
    sent = true;
    get('allow').disabled = get('deny').disabled = true;
    port.postMessage(id);
  });
}
