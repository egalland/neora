import { atlas, sites, collectSource, findConnectedTab, readApproved } from './reader.mjs';

const sources = Object.keys(sites);
const alarmName = 'atlas-sync-30m';
const interval = 30;
const allowedCodes = ['source', 'atlas', 'unavailable', 'format', 'size', 'rejected'];
let cycle = null;
let configuration = Promise.resolve();

// Exécution dans le service worker ou, en repli, dans le monde isolé d’Néora.
// La destination n’est jamais fournie par la page appelante.
export async function deliver(source, data, signal) {
  const destination = 'https://neora.demo.example';
  const url = destination + '/api/atlas/sync';
  const background = typeof window === 'undefined';
  const denied = { ok: false, code: 'atlas' };
  if (!['body', 'sti', 'folio'].includes(source) || !data || typeof data !== 'object') return denied;
  if (!background && (window !== window.top || location.origin !== destination)) return denied;
  try {
    const response = await fetch(url, {
      method: 'POST', credentials: 'include', mode: background ? 'cors' : 'same-origin',
      cache: 'no-store', redirect: 'error', referrerPolicy: 'origin',
      headers: { 'Content-Type': 'application/json', 'X-Atlas-Sync': '2' },
      body: JSON.stringify({ source, data }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000)
    });
    if (response.redirected || response.url !== url) return denied;
    if (!response.ok) {
      if (response.status === 413) return { ok: false, code: 'size' };
      if ([400, 409, 422].includes(response.status)) return { ok: false, code: 'rejected' };
      if (response.status >= 500) return { ok: false, code: 'unavailable' };
      return denied;
    }
    const value = await response.json();
    if (value?.ok !== true || typeof value.changed !== 'boolean' || !Number.isSafeInteger(value.rows) ||
        value.rows < 0 || !Number.isSafeInteger(value.at) || value.at <= 0) return denied;
    return { ok: true, changed: value.changed, rows: value.rows, at: value.at };
  } catch { return denied; }
}

async function upload(source, data, signal) {
  const result = await deliver(source, data, signal);
  if (result.ok || result.code !== 'atlas' || signal.aborted) return result;
  const tab = await findConnectedTab(atlas, signal);
  if (!tab || signal.aborted) return result;
  const [frame] = await chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [0] }, world: 'ISOLATED',
    func: deliver, args: [source, data]
  });
  return frame?.frameId === 0 && frame.result ? frame.result : result;
}

async function download(source, signal) {
  const { origin, path } = sites[source];
  const result = await collectSource(source, origin, path, signal);
  if (result.data || ['size', 'unavailable'].includes(result.code) || signal.aborted) return result;
  const fallback = await readApproved(source, signal);
  if (fallback.data || fallback.code) return fallback;
  return { code: result.code || 'source' };
}

function summary(value) {
  const ok = value?.ok === true;
  return {
    ok,
    at: Number.isSafeInteger(value?.at) && value.at > 0 ? value.at : 0,
    rows: ok && Number.isSafeInteger(value.rows) && value.rows >= 0 ? value.rows : 0
  };
}

async function save(source, result) {
  const value = summary(result);
  if (value.ok) value.changed = result.changed === true;
  else {
    value.at = Date.now();
    value.code = allowedCodes.includes(result?.code) ? result.code : 'unavailable';
  }
  await chrome.storage.local.set({ [source]: value });
}

async function run(signal) {
  const { paused } = await chrome.storage.local.get('paused');
  if (paused || signal.aborted) return;
  // Lectures parallèles. Une seule écriture à la fois sur le coffre Néora.
  let queue = Promise.resolve();
  await Promise.allSettled(sources.map(async source => {
    try {
      const read = await download(source, signal);
      if (signal.aborted) return;
      if (!read.data) return save(source, { ok: false, code: read.code || 'source' });
      const work = queue.then(async () => {
        if (signal.aborted) return;
        const result = await upload(source, read.data, signal);
        if (!signal.aborted) await save(source, result);
      });
      queue = work.catch(() => {});
      await work;
    } catch {
      if (!signal.aborted) await save(source, { ok: false, code: 'unavailable' });
    }
  }));
}

export function synchronize() {
  if (cycle) return cycle.done;
  const controller = new AbortController();
  const task = { controller };
  cycle = task;
  task.done = run(controller.signal).finally(() => { if (cycle === task) cycle = null; });
  return task.done;
}

export async function status(detailed = false) {
  const stored = await chrome.storage.local.get(['paused', ...sources]);
  const last = {};
  for (const source of sources) {
    const item = stored[source];
    last[source] = summary(item);
    if (detailed && item) {
      if (last[source].ok) last[source].changed = item.changed === true;
      else if (allowedCodes.includes(item.code)) last[source].code = item.code;
    }
  }
  return { version: 2, paused: stored.paused === true, last, ...(detailed ? { running: !!cycle } : {}) };
}

async function schedule(action) {
  await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  if (action === 'pause') {
    const stopped = cycle;
    stopped?.controller.abort();
    if (stopped) cycle = null;
    await chrome.storage.local.set({ paused: true });
    await chrome.alarms.clear(alarmName);
    return;
  }
  if (action === 'resume') await chrome.storage.local.set({ paused: false });
  if ((await chrome.storage.local.get('paused')).paused) {
    await chrome.alarms.clear(alarmName);
    return;
  }
  const alarm = await chrome.alarms.get(alarmName);
  if (!alarm || alarm.periodInMinutes !== interval || action === 'startup' || action === 'resume') {
    await chrome.alarms.create(alarmName, { delayInMinutes: interval, periodInMinutes: interval });
  }
}

function configure(action) {
  const current = configuration.then(() => schedule(action));
  configuration = current.catch(() => {});
  return current;
}

function start() {
  configure('startup').then(synchronize).catch(() => {});
}

export function installSync() {
  chrome.runtime.onInstalled.addListener(start);
  chrome.runtime.onStartup.addListener(start);
  chrome.alarms.onAlarm.addListener(alarm => {
    if (alarm.name === alarmName) configuration.then(synchronize).catch(() => {});
  });
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    const popup = sender.url === chrome.runtime.getURL('popup.html');
    const page = sender.origin === atlas && sender.url?.startsWith(atlas + '/') &&
      sender.frameId === 0 && Number.isInteger(sender.tab?.id);
    if (!popup && !page) return;
    const action = message?.type;
    const config = ['atlas:pause', 'atlas:resume'].includes(action);
    if (config ? !popup : !['atlas:status', 'atlas:sync-now'].includes(action)) return;
    (async () => {
      if (config) await configure(action === 'atlas:pause' ? 'pause' : 'resume');
      else await configuration;
      if (action === 'atlas:sync-now' || action === 'atlas:resume') await synchronize();
      return status(popup);
    })().then(reply, () => reply({ error: true }));
    return true;
  });
  // Vérifie la présence de l’alarme à chaque réveil, sans importer à chaque ping.
  configure('verify').catch(() => {});
}
