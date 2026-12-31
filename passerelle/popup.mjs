import { atlas, sites } from './reader.mjs';

const get = key => document.getElementById(key);
const stamp = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const count = new Intl.NumberFormat('fr-FR');
const labels = {
  source: 'Connexion au site à vérifier',
  atlas: 'Connexion à Néora à vérifier',
  format: 'Connexion ou format à vérifier',
  size: 'Export trop volumineux',
  unavailable: 'Service indisponible',
  rejected: 'Données refusées par Néora'
};
const lines = {};
let paused = false;
let revision = 0;
get('atlas').href = atlas + '/';
for (const [source, site] of Object.entries(sites)) {
  const row = document.createElement('li');
  const badge = document.createElement('span');
  badge.className = 'mark ' + source;
  badge.textContent = site.name[0];
  badge.setAttribute('aria-hidden', 'true');
  const text = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = site.name;
  lines[source] = document.createElement('small');
  lines[source].textContent = 'Vérification…';
  text.append(title, lines[source]);
  const link = document.createElement('a');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.href = site.origin + '/';
  link.textContent = 'Ouvrir';
  link.setAttribute('aria-label', 'Ouvrir ' + site.name);
  row.append(badge, text, link);
  get('sources').append(row);
}

function render(state) {
  paused = state.paused;
  let issue = false;
  for (const [key, line] of Object.entries(lines)) {
    const item = state.last[key];
    const time = item.at > 0 ? stamp.format(item.at < 1e12 ? item.at * 1000 : item.at) : '';
    const failed = !item.ok && !!time;
    issue ||= failed;
    line.classList.toggle('issue', failed);
    if (item.ok) {
      line.textContent = (item.changed ? 'Mis à jour' : 'À jour') + ' · ' + count.format(item.rows) +
        (item.rows > 1 ? ' éléments' : ' élément') + ' · ' + time;
    } else if (failed) line.textContent = (labels[item.code] || 'Échec') + ' · ' + time;
    else line.textContent = state.running ? 'Lecture en cours…' : 'En attente';
  }
  get('state').textContent = paused ? 'En pause' : state.running ? 'Synchronisation…' : issue ? 'À vérifier' : 'Toutes les 30 min';
  get('state').dataset.tone = paused || issue ? 'wait' : 'ok';
  get('now').disabled = paused || state.running;
  get('now').textContent = state.running ? 'Synchronisation…' : 'Synchroniser maintenant';
  get('toggle').disabled = false;
  get('toggle').textContent = paused ? 'Reprendre' : 'Pause';
  get('hint').textContent = paused ? 'Les synchronisations sont suspendues. Reprendre lancera une mise à jour immédiate.' :
    issue ? 'Si une connexion manque, ouvre le site concerné et Néora, connecte-toi puis relance la synchronisation.' :
    'Brave ouvert, tes trois sources sont envoyées à Néora au démarrage puis toutes les 30 minutes, même sans onglet ouvert.';
}

async function update(action = 'status') {
  const current = ++revision;
  if (action !== 'status') {
    get('now').disabled = true;
    if (action !== 'sync-now') get('toggle').disabled = true;
    get('state').textContent = action === 'pause' ? 'Mise en pause…' : 'Synchronisation…';
  }
  try {
    const state = await chrome.runtime.sendMessage({ type: 'atlas:' + action });
    if (current !== revision) return;
    if (state?.version !== 2) throw new Error();
    render(state);
  } catch {
    if (current !== revision) return;
    get('state').textContent = 'Indisponible';
    get('state').dataset.tone = 'wait';
    get('hint').textContent = 'Impossible de joindre la passerelle. Ferme puis rouvre ce panneau.';
  }
}
get('now').addEventListener('click', () => update('sync-now'));
get('toggle').addEventListener('click', () => update(paused ? 'resume' : 'pause'));
update();
setInterval(() => update(), 2000);
