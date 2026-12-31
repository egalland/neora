export const atlas = 'https://neora.demo.example';
export const sites = Object.freeze({
  body: {
    name: 'BodyOS',
    origin: 'https://demo-body.demo.example',
    path: '/api/bodyos?export=json',
    details: 'L’export JSON personnel, qui peut inclure des données de santé.'
  },
  sti: {
    name: 'STI3D',
    origin: 'https://sti3d.demo.example',
    path: '/api/vault',
    details: 'Les modèles, les bobines, les impressions et le journal, sans fichiers ni images.'
  },
  folio: {
    name: 'Folio',
    origin: 'https://folio-inventaire.demo.example',
    path: '/inventory.js',
    details: 'L’inventaire Folio au format JSON.'
  }
});

// Cette fonction est sérialisée par Chrome et s’exécute dans le monde isolé
// de l’onglet source. Les arguments viennent exclusivement du service worker.
export async function collectSource(source, origin, path, signal) {
  const background = typeof window === 'undefined';
  const invalid = { error: 'Le format de la réponse est inattendu. Vérifie la connexion au site source.', code: 'format' };
  const changed = { error: 'L’onglet source a changé. Ouvre le site et réessaie.' };
  if (background) {
    if (sites[source]?.origin !== origin || sites[source]?.path !== path) return changed;
  } else if (location.origin !== origin || window !== window.top) return changed;
  const url = new URL(path, origin);
  if (url.origin !== origin || url.protocol !== 'https:') return changed;
  let raw = '';
  try {
    const response = await fetch(url.href, {
      method: 'GET', mode: background ? 'cors' : 'same-origin', credentials: background ? 'include' : 'same-origin',
      redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(15000)
    });
    if ((!background && location.origin !== origin) || response.url !== url.href || response.redirected) return changed;
    if (!response.ok || !response.body) {
      return { error: 'Lecture impossible. Vérifie la connexion au site source et tes droits d’accès.',
        code: response.status >= 500 ? 'unavailable' : 'source' };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 24 * 1024 * 1024) {
        await reader.cancel();
        return { error: 'L’export dépasse la limite de 24 Mio.', code: 'size' };
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } catch {
    return { error: 'Lecture interrompue, redirigée ou trop longue. Vérifie l’onglet source.' };
  }
  if (!background && location.origin !== origin) return changed;
  try {
    if (source === 'folio') {
      const match = /^\s*window\.FOLIO_DATA\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(raw);
      if (!match) return invalid;
      raw = match[1];
    }
    const record = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
    const data = JSON.parse(raw, (key, value) => {
      if (/^(?:__proto__|constructor|prototype)$/i.test(key) ||
          /(?:password|passwd|secret|token|cookies?|authorization|apikey|privatekey|sessionid)/i.test(key.replace(/[-_ ]/g, ''))) return undefined;
      return value;
    });
    if (!record(data) || data.error || data.ok === false) return invalid;
    if (source === 'body') return { data };
    if (source === 'folio') return Array.isArray(data.rows) ? { data } : invalid;
    if (source !== 'sti' || !record(data.db)) return invalid;
    // Liste positive de métadonnées. Aucune pièce jointe, aucun réglage,
    // aucun chemin local, aucune miniature ou télémétrie de l’imprimante.
    const scalar = value => typeof value === 'boolean' || Number.isFinite(value) ||
      (typeof value === 'string' && value.length <= 2048 && !/^\s*(?:blob:|data:)/i.test(value));
    function pick(row, fields) {
      if (!record(row)) throw new TypeError();
      return Object.fromEntries(fields.filter(key => Object.hasOwn(row, key) &&
        (row[key] === null || scalar(row[key]))).map(key => [key, row[key]]));
    }
    const common = ['id','name','title','date','time','status','material','color','brand'];
    const jobs = [...common,'jobId','modelId','versionId','qty','origin','pending','g',
      'estimatedG','forecastOnly','s','estimatedS','observedS','partial','machine','cost','kwh'];
    const fields = {
      models: [...common,'main','category','source','favorite','createdAt','updatedAt'],
      spools: [...common,'colorName','slot','total','remaining','archived','incoming',
        'unweighed','estimatedStock','price','refill'],
      prints: jobs,
      journal: jobs
    };
    const db = {};
    for (const [table, keys] of Object.entries(fields)) {
      const rows = data.db[table] ?? (table === 'journal' ? [] : null);
      if (!Array.isArray(rows)) return invalid;
      db[table] = rows.map(row => {
        const out = pick(row, keys);
        if (table === 'models') {
          if (Array.isArray(row.tags)) out.tags = row.tags.filter(tag => typeof tag === 'string' && scalar(tag));
          if (Array.isArray(row.versions)) out.versions = row.versions.map(v =>
            pick(v, [...common,'label','g','s','estimatedG','estimatedS']));
        }
        if (table === 'prints' && Array.isArray(row.allocations)) out.allocations =
          row.allocations.map(item => pick(item, ['material','g','spoolId']));
        return out;
      });
    }
    return { data: { db } };
  } catch { return invalid; }
}

export async function findConnectedTab(origin, signal) {
  if (origin !== atlas && !Object.values(sites).some(site => site.origin === origin)) return;
  if (signal?.aborted) return;
  const tabs = await chrome.tabs.query({ url: origin + '/*' });
  if (signal?.aborted) return;
  return tabs.filter(t => t.id != null && !t.discarded && t.url?.startsWith(origin + '/'))
    .sort((a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
}

export async function readApproved(source, signal) {
  const { origin, path, name } = sites[source];
  try {
    const tab = await findConnectedTab(origin, signal);
    if (!tab) return { error: 'Ouvre ' + name + ' dans un onglet connecté du même profil, puis réessaie.' };
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: tab.id, frameIds: [0] },
      world: 'ISOLATED',
      func: collectSource,
      args: [source, origin, path]
    });
    if (frame?.frameId === 0 && (frame.result?.data || frame.result?.error)) return frame.result;
  } catch { /* Ne jamais exposer le contenu d’une erreur réseau ou de l’onglet. */ }
  return { error: 'Impossible de lire ' + name + '. Vérifie l’onglet et les autorisations de l’extension.' };
}
