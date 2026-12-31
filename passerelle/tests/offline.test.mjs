import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { atlas, sites, collectSource, readApproved } from '../reader.mjs';

// Aucune API de navigateur réelle, aucun accès réseau.
const id = '1c92b8fd-1234-479c-9c2c-bc35f0f8e394';
const file = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const enqueue = () => new Promise(resolve => setImmediate(resolve));
globalThis.window = globalThis;
globalThis.top = globalThis;
globalThis.location = { origin: atlas };
globalThis.fetch = () => { throw Error('Réseau interdit'); };

function fixture(source, body, overrides = {}) {
  const { origin, path } = sites[source];
  location.origin = origin;
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    calls.push({ url, opts });
    const stream = new Response(body).body;
    return { url, body: stream, ok: true, redirected: false, ...overrides };
  };
  return { calls, read: () => collectSource(source, origin, path) };
}

test('Permissions limitées aux quatre origines attendues', async () => {
  const manifest = JSON.parse(await file('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  const extensionId = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex')
    .slice(0, 32).replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16)));
  assert.equal(extensionId, 'mfplalllalianakpnkdcalfaiidniilc');
  assert.deepEqual(manifest.permissions, ['scripting', 'alarms', 'storage']);
  assert.deepEqual(manifest.host_permissions, [...Object.values(sites).map(v => v.origin + '/*'), atlas + '/*']);
  assert.deepEqual(manifest.content_scripts.flatMap(c => c.matches), [atlas + '/*']);
  assert.equal(manifest.content_scripts[0].all_frames, false);
  assert.equal(manifest.incognito, 'not_allowed');
  assert.equal(manifest.externally_connectable, undefined);
  assert.equal(manifest.web_accessible_resources, undefined);
});

test('BodyOS utilise le chemin fixe et GET sans suivi de redirection', async () => {
  const { calls, read } = fixture('body', '{"rows":[{"jour":1}],"api_key":"exemple"}');
  assert.deepEqual(await read(), { data: { rows: [{ jour: 1 }] } });
  assert.equal(calls.length, 1);
  const [{ url, opts }] = calls;
  assert.equal(url, sites.body.origin + '/api/bodyos?export=json');
  assert.equal(opts.method, 'GET');
  assert.equal(opts.credentials, 'same-origin');
  assert.equal(opts.mode, 'same-origin');
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.cache, 'no-store');
  assert.equal(opts.referrerPolicy, 'no-referrer');
});

test('STI3D transmet les quatre tableaux et exclut images, fichiers, réglages et binaires', async () => {
  const db = {
    models: [{ id: 1, name: 'Fusée', tags: ['Espace'], cover: 'photo', versions: [{ name: 'v1', file: 'binaire' }] }],
    spools: [{ remaining: null, archived: false, history: [{ photo: 'ne pas transmettre' }] }],
    journal: [{ title: 'Objet', preview: 'image', pending: true, timelapse: 'vidéo' }],
    prints: [{ status: 'success', g: 12, allocations: [{ g: 12, photo: 'image' }] }],
    settings: { name: 'privé' }, live: { device: 'exemple' }
  };
  const value = await fixture('sti', JSON.stringify({ db, rev: 99 })).read();
  assert.deepEqual(value, { data: { db: {
    models: [{ id: 1, name: 'Fusée', tags: ['Espace'], versions: [{ name: 'v1' }] }],
    spools: [{ remaining: null, archived: false }],
    prints: [{ status: 'success', g: 12, allocations: [{ g: 12 }] }],
    journal: [{ title: 'Objet', pending: true }]
  } } });
  assert.ok((await fixture('sti', '{"rev":0,"initial":{}}').read()).error);
});

test('Folio accepte une affectation JSON stricte et rejette le JavaScript supplémentaire', async () => {
  const raw = 'window.FOLIO_DATA = {"rows":[{"nom":"Livre"}]};';
  assert.deepEqual(await fixture('folio', raw).read(), { data: { rows: [{ nom: 'Livre' }] } });
  for (const bad of [raw + ' globalThis.pirate = true;', 'window.FOLIO_DATA={rows:[]};',
    'window.FOLIO_DATA={"rows":42};', 'window.OTHER={"rows":[]};', 'window.FOLIO_DATA = {"rows":alert(1)};']) {
    assert.ok((await fixture('folio', bad).read()).error);
  }
  assert.equal(globalThis.pirate, undefined);
});

test('Refus si origine différente, redirection, session expirée, mauvais document ou erreur réseau', async () => {
  const denied = fixture('body', '{}');
  location.origin = sites.sti.origin;
  assert.ok((await denied.read()).error);
  assert.equal(denied.calls.length, 0);
  for (const opts of [{ redirected: true }, { url: atlas }, { ok: false }]) {
    assert.ok((await fixture('body', '{}', opts).read()).error);
  }
  assert.ok((await fixture('body', '<html>Connexion</html>').read()).error);
  const unavailable = fixture('body', '{}');
  globalThis.fetch = async () => { throw Error('détail confidentiel'); };
  const failure = await unavailable.read();
  assert.ok(failure.error && !failure.error.includes('confidentiel'));
});

class Event {
  listeners = new Set();
  addListener = fn => this.listeners.add(fn);
  removeListener = fn => this.listeners.delete(fn);
  emit = arg => [...this.listeners].forEach(fn => fn(arg));
}
const runtime = {
  id: 'extension-test', getURL: p => 'chrome-extension://extension-test/' + p,
  onConnect: new Event(), onInstalled: new Event(), onStartup: new Event(), onMessage: new Event()
};
function fakePort(name, url, overrides = {}) {
  return {
    name, sender: { id: runtime.id, tab: { id: 123 }, origin: new URL(url).origin, url, frameId: 0, ...overrides },
    onMessage: new Event(), onDisconnect: new Event(), messages: [], closed: false,
    postMessage(value) { this.messages.push(value); },
    disconnect() { this.closed = true; }
  };
}
const opened = [], queries = [], injected = [];
globalThis.chrome = {
  runtime, windows: { create: async opts => opened.push(opts) },
  storage: { local: { get: async () => ({}), setAccessLevel: async () => {} } },
  alarms: { get: async () => ({ periodInMinutes: 30 }), onAlarm: new Event() },
  tabs: { query: async query => {
    queries.push(query);
    return query.url === sites.body.origin + '/*' ? [{ id: 15, url: sites.body.origin + '/', active: true }] : [];
  } },
  scripting: { executeScript: async options => {
    injected.push(options);
    return [{ frameId: 0, result: { data: { rows: [1] } } }];
  } }
};

test('Le service worker exige le bon émetteur puis une décision séparée pour chaque lecture', async () => {
  await import('../worker.mjs');
  const start = (overrides = {}) => {
    const port = fakePort('atlas:read', atlas + '/', overrides);
    runtime.onConnect.emit(port);
    port.onMessage.emit({ source: 'body', id, path: '/autre' });
    return port;
  };
  for (const override of [{ frameId: 1 }, { id: 'intrus' }, { origin: sites.body.origin }, { url: atlas + '.invalid/' }]) {
    assert.ok(start(override).closed);
  }
  assert.equal(opened.length, 0);
  const denied = start();
  assert.equal(opened.length, 1);
  assert.equal(queries.length, 0);
  const forged = fakePort('atlas:consent', runtime.getURL('consent.html'));
  runtime.onConnect.emit(forged);
  assert.ok(forged.closed);
  forged.onMessage.emit('allow');
  assert.equal(queries.length, 0);
  const approve = () => {
    const consent = fakePort('atlas:consent', opened.at(-1).url);
    runtime.onConnect.emit(consent);
    return consent;
  };
  const prompt = approve();
  assert.equal(prompt.messages[0].origin, sites.body.origin);
  assert.equal(prompt.messages[0].atlas, atlas);
  prompt.onMessage.emit('deny');
  assert.ok(denied.messages[0].error);
  assert.equal(queries.length, 0);
  const closed = start();
  approve().onDisconnect.emit();
  assert.ok(closed.messages[0].error);
  const next = start();
  assert.ok(start().messages[0].error);
  assert.equal(queries.length, 0);
  const confirmed = approve();
  confirmed.onMessage.emit('allow');
  confirmed.onMessage.emit('allow');
  await enqueue();
  assert.deepEqual(queries, [{ url: sites.body.origin + '/*' }]);
  assert.deepEqual(next.messages, [{ data: { rows: [1] } }]);
  assert.equal(injected.length, 1);
  assert.equal(injected[0].world, 'ISOLATED');
  assert.deepEqual(injected[0].target, { tabId: 15, frameIds: [0] });
  assert.deepEqual(injected[0].args, ['body', sites.body.origin, sites.body.path]);
  assert.ok((await readApproved('sti')).error);
  assert.equal(injected.length, 1);
});

test('Le script de page refuse un autre onglet et poste un résultat corrélé vers Néora uniquement', async () => {
  location.origin = atlas;
  const events = {}, sent = [];
  globalThis.addEventListener = (name, fn) => { events[name] = fn; };
  globalThis.removeEventListener = name => { delete events[name]; };
  globalThis.postMessage = (msg, target) => sent.push([msg, target]);
  const state = { version: 2, paused: false, last: { body: { ok: true, rows: 1, at: 1 } } };
  const actions = [];
  runtime.sendMessage = async ({type}) => { actions.push(type); return state; };
  let link;
  runtime.connect = ({ name }) => link = fakePort(name, atlas);
  await import('../atlas.js');
  const message = (data, origin = atlas, source = window) => events.message({ data, origin, source });
  const ping = { type: 'atlas:ping' };
  const request = { type: 'atlas:read', id, source: 'folio' };
  message(ping, sites.body.origin);
  message(ping, atlas, {});
  message({ ...request, id: 'non valide' });
  message({ ...request, source: 'autre' });
  assert.equal(sent.length, 0);
  assert.equal(link, undefined);
  message(ping);
  await enqueue();
  assert.deepEqual(sent.shift(), [{ type: 'atlas:ready', ...state }, atlas]);
  message({type: 'atlas:sync-now'}, atlas, {});
  message({type: 'atlas:sync-now'}, sites.sti.origin);
  message({type: 'atlas:sync-now'});
  await enqueue();
  assert.deepEqual(actions, ['atlas:status', 'atlas:sync-now']);
  assert.deepEqual(sent.shift(), [{ type: 'atlas:ready', ...state }, atlas]);
  message(request);
  assert.deepEqual(link.messages, [{ id, source: 'folio' }]);
  link.onMessage.emit({ data: { rows: [42] } });
  assert.deepEqual(sent.shift(), [{ type: 'atlas:result', id, source: 'folio', data: { rows: [42] } }, atlas]);
  message(request);
  link.onMessage.emit({ error: 'Lecture refusée.' });
  assert.deepEqual(sent.shift(), [{ type: 'atlas:result', id, source: 'folio', error: 'Lecture refusée.' }, atlas]);
});

test('La confirmation ignore les clics synthétiques et les doubles clics', async () => {
  const controls = {};
  globalThis.document = { getElementById: key => controls[key] ??= {
    addEventListener(name, fn) { this[name] = fn; }
  } };
  const prompt = fakePort('atlas:consent', runtime.getURL('consent.html'));
  runtime.connect = () => prompt;
  await import('../consent.js');
  controls.allow.click({ isTrusted: true });
  prompt.onMessage.emit({ ...sites.sti, atlas });
  assert.equal(controls.atlas.textContent, atlas);
  assert.equal(controls.origin.textContent, sites.sti.origin);
  controls.allow.click({ isTrusted: false });
  assert.equal(prompt.messages.length, 0);
  controls.allow.click({ isTrusted: true });
  controls.allow.click({ isTrusted: true });
  assert.deepEqual(prompt.messages, ['allow']);
});
