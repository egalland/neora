import { atlas, sites, readApproved } from './reader.mjs';
import { installSync } from './sync.mjs';

installSync();

const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
let pending = null;

function finish(task, payload) {
  if (pending !== task) return;
  pending = null;
  clearTimeout(task.timeout);
  task.prompt?.disconnect();
  if (payload) {
    try { task.atlas.postMessage(payload); }
    catch { task.atlas.disconnect(); }
  }
}

function request(port, message) {
  const { source, id } = message || {};
  if (typeof source !== 'string' || !Object.hasOwn(sites, source) ||
      typeof id !== 'string' || !uuid.test(id)) return port.disconnect();
  if (pending) return port.postMessage({ error: 'Une autre demande est en cours.' });
  const url = chrome.runtime.getURL('consent.html') + '?demande=' + crypto.randomUUID();
  const task = { atlas: port, source, url, prompt: null, reading: false };
  pending = task;
  task.timeout = setTimeout(() => finish(task, { error: 'Confirmation expirée. Relance la lecture.' }), 25000);
  port.onDisconnect.addListener(() => finish(task, null));
  chrome.windows.create({ url, type: 'popup', width: 520, height: 520, focused: true })
    .catch(() => finish(task, { error: 'Impossible d’ouvrir la fenêtre de confirmation.' }));
}

function consent(port) {
  const task = pending;
  if (!task || task.prompt || port.sender.url !== task.url) return port.disconnect();
  task.prompt = port;
  port.onDisconnect.addListener(() => {
    if (!task.reading) finish(task, { error: 'Lecture annulée.' });
  });
  port.onMessage.addListener(async decision => {
    if (pending !== task || task.reading) return;
    if (decision !== 'allow') return finish(task, { error: 'Lecture refusée.' });
    task.reading = true;
    clearTimeout(task.timeout);
    task.timeout = setTimeout(() => finish(task, { error: 'Délai de lecture dépassé.' }), 22000);
    port.disconnect();
    task.prompt = null;
    const result = await readApproved(task.source);
    finish(task, result);
  });
  const { name, origin, path, details } = sites[task.source];
  port.postMessage({ name, origin, path, details, atlas });
}

chrome.runtime.onConnect.addListener(port => {
  const sender = port.sender;
  if (sender?.id !== chrome.runtime.id) return port.disconnect();
  if (port.name === 'atlas:consent') return consent(port);
  if (port.name !== 'atlas:read' || sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) ||
      sender.origin !== atlas || !sender.url?.startsWith(atlas + '/')) {
    return port.disconnect();
  }
  const once = message => {
    port.onMessage.removeListener(once);
    request(port, message);
  };
  port.onMessage.addListener(once);
});
