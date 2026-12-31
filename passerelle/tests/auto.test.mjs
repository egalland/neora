import test from 'node:test';
import assert from 'node:assert/strict';
import { atlas, sites, collectSource } from '../reader.mjs';
import { deliver, installSync, synchronize, status } from '../sync.mjs';

class Event {
  listeners = [];
  addListener = fn => this.listeners.push(fn);
  emit = (...args) => this.listeners.map(fn => fn(...args))[0];
}
const runtime = {
  id: 'mfplalllalianakpnkdcalfaiidniilc',
  getURL: path => 'chrome-extension://mfplalllalianakpnkdcalfaiidniilc/' + path,
  onStartup: new Event(), onInstalled: new Event(), onMessage: new Event()
};
const page = { id: runtime.id, tab: { id: 8 }, url: atlas + '/', origin: atlas, frameId: 0 };
const popup = { id: runtime.id, url: runtime.getURL('popup.html') };
const sent = [], queried = [], scripts = [], stored = {};
const schedule = new Map();
let attempts = 0, concurrentPosts = 0, maxPosts = 0;
const wait = () => new Promise(resolve => setImmediate(resolve));
async function settled() {
  for (let i = 0; i < 50; i++) {
    await wait();
    if (!(await status(true)).running) return;
  }
  assert.fail('Le cycle ne s’est pas terminé.');
}
const opened = new Map();
const chromeMock = globalThis.chrome = {
  runtime,
  storage: { local: {
    get: async keys => Object.fromEntries([keys].flat().map(k => [k, stored[k]])),
    set: async obj => { Object.assign(stored, obj); },
    setAccessLevel: async level => assert.deepEqual(level, { accessLevel: 'TRUSTED_CONTEXTS' })
  } },
  alarms: {
    onAlarm: new Event(),
    create: async (name, value) => schedule.set(name, value),
    get: async name => schedule.get(name),
    clear: async name => schedule.delete(name)
  },
  tabs: { query: async ({ url }) => {
    queried.push(url);
    return opened.has(url) ? [{ id: opened.get(url), url: url.slice(0, -1) }] : [];
  } },
  scripting: { executeScript: async opts => {
    scripts.push(opts);
    const result = opts.func === collectSource ? { data: { rows: ['repli'] } } :
      { ok: true, rows: 1, at: 12345, changed: false };
    return [{ frameId: 0, result }];
  } }
};
function command(type, sender = popup) {
  return new Promise(resolve => {
    const handled = runtime.onMessage.emit({ type, url: 'https://invalide.example', source: 'other' }, sender, resolve);
    if (!handled) resolve(null);
  });
}
const sourcePayloads = {
  body: JSON.stringify({ rows: ['donnée-fictive'], apiToken: 'à exclure' }),
  sti: JSON.stringify({ db: { models: [{ id: 'a', cover: 'à exclure' }], prints: [], spools: [], journal: [], settings: 'à exclure' } }),
  folio: 'window.FOLIO_DATA = {"rows":["donnée-fictive"]};'
};
const ack = { ok: true, changed: true, at: 1798727490000, rows: 3, irrelevant: 'à exclure' };
const sourceUrls = Object.fromEntries(Object.entries(sites).map(([source, site]) => [site.origin + site.path, source]));
function response(url, text, status = 200) {
  return { url, body: new Response(text).body, status, ok: status === 200, json: async () => JSON.parse(text), redirected: false };
}
const normal = async (url, opts) => {
  sent.push({ url, opts });
  if (opts.method === 'POST') {
    concurrentPosts++;
    maxPosts = Math.max(maxPosts, concurrentPosts);
    await wait();
    concurrentPosts--;
    return response(url, JSON.stringify(ack));
  }
  attempts++;
  return response(url, sourcePayloads[sourceUrls[url]]);
};
globalThis.fetch = normal;
installSync();

test('Démarrage et alarme de 30 min, sans onglet ni stockage des données', async () => {
  await wait();
  assert.equal(sent.length, 0);
  runtime.onStartup.emit();
  await settled();
  assert.deepEqual(schedule.get('atlas-sync-30m'), { periodInMinutes: 30, delayInMinutes: 30 });
  assert.equal(sent.length, 6);
  assert.equal(maxPosts, 1);
  assert.equal(queried.length, 0);
  assert.equal(scripts.length, 0);
  const uploaded = [];
  for (const { url, opts } of sent) {
    assert.equal(opts.credentials, 'include');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.cache, 'no-store');
    if (opts.method === 'GET') {
      assert.ok(sourceUrls[url]);
      assert.equal(opts.headers, undefined);
      continue;
    }
    assert.equal(opts.method, 'POST');
    assert.equal(url, atlas + '/api/atlas/sync');
    assert.deepEqual(opts.headers, { 'Content-Type': 'application/json', 'X-Atlas-Sync': '2' });
    const payload = JSON.parse(opts.body);
    uploaded.push(payload.source);
    assert.deepEqual(Object.keys(payload), ['source', 'data']);
    assert.ok(!opts.body.includes('à exclure'));
  }
  assert.deepEqual(uploaded.sort(), ['body','folio','sti']);
  assert.deepEqual(Object.keys(stored).sort(), ['body','folio','sti']);
  for (const value of Object.values(stored)) {
    assert.deepEqual(value, { ok: true, rows: 3, at: ack.at, changed: true });
  }
  chromeMock.alarms.onAlarm.emit({ name: 'autre' });
  await wait();
  assert.equal(attempts, 3);
  chromeMock.alarms.onAlarm.emit({ name: 'atlas-sync-30m' });
  await settled();
  assert.equal(attempts, 6);
});

test('Néora ne peut que lire les statuts ou lancer un cycle dédupliqué', async () => {
  for (const sender of [{ ...page, id: 'intrus' }, { ...page, origin: 'https://invalid.test' },
    { ...page, frameId: 1 }, { ...page, url: atlas + '.example/' }]) {
    assert.equal(await command('atlas:sync-now', sender), null);
  }
  assert.equal(await command('atlas:pause', page), null);
  const before = attempts;
  const [direct, requested] = await Promise.all([command('atlas:sync-now'), command('atlas:sync-now', page)]);
  assert.equal(attempts, before + 3);
  assert.equal(direct.running, false);
  assert.equal(requested.version, 2);
  assert.equal(requested.paused, false);
  assert.deepEqual(requested.last.body, { ok: true, rows: 3, at: ack.at });
  assert.equal(requested.running, undefined);
});

test('Pause persistante au redémarrage, reprise immédiate et remise en place de l’alarme', async () => {
  const before = attempts;
  assert.equal((await command('atlas:pause')).paused, true);
  assert.equal(schedule.size, 0);
  runtime.onStartup.emit();
  chromeMock.alarms.onAlarm.emit({ name: 'atlas-sync-30m' });
  await settled();
  assert.equal((await command('atlas:sync-now', page)).paused, true);
  assert.equal(attempts, before);
  assert.equal((await command('atlas:resume')).paused, false);
  assert.equal(schedule.size, 1);
  assert.equal(attempts, before + 3);
});

test('Une pause interrompt le cycle avant de transmettre les corps en attente', async () => {
  const signals = [];
  globalThis.fetch = async (_, options) => new Promise((resolve, reject) => {
    signals.push(options.signal);
    options.signal.addEventListener('abort', () => reject(new Error('annulation')));
  });
  const job = synchronize();
  await wait();
  assert.equal(signals.length, 3);
  await command('atlas:pause');
  await job;
  assert.ok(signals.every(signal => signal.aborted));
  globalThis.fetch = normal;
  await command('atlas:resume');
});

test('Si la session directe échoue, seuls les onglets des origines attendues servent de repli', async () => {
  queried.length = scripts.length = 0;
  for (const [index, origin] of [atlas, ...Object.values(sites).map(site => site.origin)].entries()) {
    opened.set(origin + '/*', index + 10);
  }
  globalThis.fetch = async url => response(url, 'erreur confidentielle', 403);
  await synchronize();
  assert.equal(scripts.length, 6);
  assert.ok(scripts.every(script => script.world === 'ISOLATED' && script.target.frameIds[0] === 0));
  for (const item of scripts) {
    const source = item.args[0];
    if (item.func === collectSource) {
      assert.equal(item.target.tabId, opened.get(sites[source].origin + '/*'));
      assert.deepEqual(item.args, [source, sites[source].origin, sites[source].path]);
    } else {
      assert.equal(item.func, deliver);
      assert.equal(item.target.tabId, 10);
      assert.deepEqual(item.args[1], { rows: ['repli'] });
    }
  }
  assert.equal((await status()).last.sti.ok, true);
  opened.clear();
  await synchronize();
  assert.equal(scripts.length, 6);
  assert.equal((await status()).last.folio.ok, false);
  assert.equal(stored.folio.code, 'source');
  assert.ok(!JSON.stringify(stored).includes('confidentielle'));
});

test('Refus Néora, format inattendu et incident réseau restent isolés et sans donnée privée', async () => {
  globalThis.fetch = async (url, opts) => {
    if (url === sites.body.origin + sites.body.path) throw Error('détail confidentiel');
    if (url === sites.folio.origin + sites.folio.path) return response(url, '<html>Connexion</html>');
    if (url.startsWith(atlas)) return response(url, 'détail confidentiel', 422);
    return normal(url, opts);
  };
  await synchronize();
  assert.equal(stored.body.code, 'source');
  assert.equal(stored.folio.code, 'format');
  assert.equal(stored.sti.code, 'rejected');
  assert.ok(!JSON.stringify(stored).includes('confidentiel'));
});

test('Le POST de repli refuse une page autre qu’Néora et garde le chemin et les en-têtes attendus', async () => {
  const before = sent.length;
  globalThis.window = globalThis;
  globalThis.top = globalThis;
  globalThis.location = { origin: sites.body.origin };
  globalThis.fetch = normal;
  assert.equal((await deliver('body', {})).ok, false);
  location.origin = atlas;
  assert.equal((await deliver('other', {})).ok, false);
  assert.equal(sent.length, before);
  assert.equal((await deliver('body', { rows: [] })).ok, true);
  assert.equal(sent.at(-1).opts.mode, 'same-origin');
  assert.equal(sent.at(-1).opts.headers['X-Atlas-Sync'], '2');
  assert.equal(sent.at(-1).opts.referrerPolicy, 'origin');
  assert.equal(sent.at(-1).url, atlas + '/api/atlas/sync');
  delete globalThis.window;
  delete globalThis.location;
  delete globalThis.top;
});
