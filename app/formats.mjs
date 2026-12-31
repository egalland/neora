// Adaptateurs locaux. Aucun chargement de code issu d'une sauvegarde.
const SIZE = 12 * 1024 * 1024;
const ROWS = 60_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const reserved = new Set(["__proto__", "constructor", "prototype"]);
const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const bodyLabels = {
  profiles: "Profils",
  settings: "Paramètres",
  logs: "Journal",
  measurements: "Mensurations",
  workouts: "Entraînements",
  foods: "Aliments",
  supplements: "Compléments",
  activities: "Activités",
  programs: "Programmes",
  programDays: "Jours de programme",
  programExercises: "Exercices",
  strengthSessions: "Séances de musculation",
  strengthSets: "Séries de musculation",
  tasks: "Tâches",
  taskStates: "Suivi des tâches",
  produce: "Produits du jardin",
  producePrices: "Prix des produits",
  harvests: "Récoltes",
  watchDaily: "Montre · Journées",
  watchSessions: "Montre · Séances",
};
const stiLabels = {
  models: "Modèles",
  spools: "Bobines",
  prints: "Impressions",
  journal: "Journal",
};

function assert(ok, message) {
  if (!ok) throw new Error(message);
}
function checkSize(bytes) {
  assert(bytes <= SIZE, "Les données dépassent la limite de 12 Mio.");
}
function safeKey(key) {
  assert(
    !reserved.has(key.trim()) && !key.includes("\0"),
    "Clé de données interdite.",
  );
}
function checkTree(value, depth = 0) {
  assert(depth <= 40, "Données trop imbriquées.");
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    Number.isFinite(value)
  )
    return;
  assert(value && typeof value === "object", "Valeur JSON incorrecte.");
  if (Array.isArray(value)) {
    for (const child of value) checkTree(child, depth + 1);
    return;
  }
  const proto = Object.getPrototypeOf(value);
  assert(
    proto === null || proto === Object.prototype,
    "Type de donnée non autorisé.",
  );
  for (const key of Object.keys(value)) {
    safeKey(key);
    checkTree(value[key], depth + 1);
  }
}
function measure(value) {
  const json = JSON.stringify(value);
  checkSize(json.length);
  checkSize(encoder.encode(json).byteLength);
}
function makeTables(entries) {
  const result = {};
  let count = 0;
  for (const [label, rows] of entries) {
    const key = label.trim();
    safeKey(key);
    assert(
      key && key.length <= 60 && !/[\u0000-\u001f]/.test(key),
      "Nom de tableau incorrect ou trop long.",
    );
    assert(!own(result, key), "Deux tableaux portent le même nom.");
    assert(Array.isArray(rows), "Liste de données attendue.");
    count += rows.length;
    assert(count <= ROWS, "La limite de 60 000 lignes est dépassée.");
    result[key] = rows.map((row) => (object(row) ? row : { valeur: row }));
  }
  assert(
    Object.keys(result).length > 0,
    "Aucun tableau reconnu dans ce fichier.",
  );
  measure(result);
  return result;
}

export function normalize(data, source = "generic") {
  checkTree(data);
  measure(data);
  if (data?.format === "atlas-1") {
    assert(object(data.tables), "Export Atlas incorrect.");
    return makeTables(Object.entries(data.tables));
  }
  if (source === "generic") {
    if (data?.format === "bodyos-backup") source = "body";
    else if (
      data?.format === "strate-3d" ||
      (object(data?.db) &&
        Object.keys(stiLabels).some((k) => Array.isArray(data.db[k])))
    )
      source = "sti";
    else if (data?.format === "folio-1") source = "folio";
  }
  if (source === "sti") {
    const db = data?.db ?? data;
    assert(object(db), "Sauvegarde STI3D attendue.");
    return makeTables(
      Object.entries(stiLabels)
        .filter(([id]) => own(db, id))
        .map(([id, name]) => [name, db[id]]),
    );
  }
  if (source === "folio") {
    if (data?.format === "folio-1") {
      assert(
        object(data.prefs) && Array.isArray(data.custom),
        "Sauvegarde Folio incorrecte.",
      );
      const prefs = Object.entries(data.prefs).map(([id, p]) =>
        object(p) && !own(p, "k") ? { k: id, ...p } : { k: id, valeur: p },
      );
      return makeTables([
        ["Projets", data.custom],
        ["Préférences", prefs],
      ]);
    }
    return makeTables([["Projets", Array.isArray(data) ? data : data?.rows]]);
  }
  if (Array.isArray(data)) return makeTables([["Données", data]]);
  assert(object(data), "Un objet ou une liste JSON est attendu.");
  const lists = Object.entries(data).filter(([, value]) =>
    Array.isArray(value),
  );
  if (source === "body") {
    assert(
      data.format === "bodyos-backup" ||
        lists.some(([key]) => own(bodyLabels, key)),
      "Fichier BodyOS attendu.",
    );
    return makeTables(
      lists.map(([key, rows]) => [
        own(bodyLabels, key) ? bodyLabels[key] : key,
        rows,
      ]),
    );
  }
  if (
    lists.length &&
    (lists.length === Object.keys(data).length || Array.isArray(data.rows))
  )
    return makeTables(lists);
  return makeTables([["Données", [data]]]);
}

function separator(text) {
  const scores = new Map([
    [";", 0],
    ["\t", 0],
    [",", 0],
  ]);
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    if (c === "\r" || c === "\n") break;
    if (scores.has(c)) scores.set(c, scores.get(c) + 1);
  }
  return [...scores].sort((a, b) => b[1] - a[1])[0][0];
}
function parseCSV(input) {
  const text = input.replace(/^[\r\n]+/, "");
  const sep = separator(text);
  let header,
    field = "",
    line = [],
    quoted = false,
    closed = false,
    bytes = 2;
  const rows = [];
  function pushField() {
    assert(line.length < 4096, "Trop de colonnes dans le fichier CSV.");
    line.push(field);
    field = "";
    closed = false;
  }
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      assert(c !== undefined, "Guillemet non fermé dans le CSV.");
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === sep) pushField();
    else if (c === "\n" || c === "\r" || c === undefined) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      if (!line.length && !field && !closed) continue;
      pushField();
      if (!header) {
        header = line.map((name) => name.trim());
        header.forEach(safeKey);
        assert(
          header.every(Boolean) && new Set(header).size === header.length,
          "En-têtes CSV vides ou en double.",
        );
      } else {
        assert(
          line.length === header.length,
          "Nombre de colonnes CSV incohérent.",
        );
        assert(rows.length < ROWS, "La limite de 60 000 lignes est dépassée.");
        const row = Object.fromEntries(header.map((key, j) => [key, line[j]]));
        bytes += encoder.encode(JSON.stringify(row)).byteLength + 1;
        checkSize(bytes);
        rows.push(row);
      }
      line = [];
    } else if (c === '"') {
      assert(!closed && !field, "Guillemet inattendu dans le CSV.");
      quoted = true;
    } else {
      assert(!closed, "Caractère inattendu après un guillemet CSV.");
      field += c;
    }
  }
  assert(header, "Le fichier CSV est vide.");
  return makeTables([["Données", rows]]);
}

function csvCell(value) {
  let text =
    value == null
      ? ""
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  if (
    typeof value === "string" &&
    /^(?:[\t\r\n]|[\s\u0000-\u001f]*[=+\-@＝＋－＠])/.test(text)
  )
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function toCSV(rows) {
  assert(
    Array.isArray(rows) && rows.every(object),
    "Liste de lignes attendue.",
  );
  assert(rows.length <= ROWS, "La limite de 60 000 lignes est dépassée.");
  checkTree(rows);
  measure(rows);
  const keys = new Set();
  for (const row of rows) for (const key of Object.keys(row)) keys.add(key);
  const fields = [...keys];
  assert(
    fields.length <= 4096 && fields.length * rows.length <= 4_000_000,
    "Le tableau est trop large pour un export CSV. Utilise le JSON.",
  );
  const lines = [fields.map(csvCell).join(";")];
  for (const row of rows)
    lines.push(
      fields.map((key) => csvCell(own(row, key) ? row[key] : null)).join(";"),
    );
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

function readJSON(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Fichier JSON invalide ou incomplet.");
  }
}
async function sha256(bytes) {
  assert(
    globalThis.crypto?.subtle,
    "La vérification STI3D nécessite une connexion HTTPS.",
  );
  return new Uint8Array(
    await globalThis.crypto.subtle.digest("SHA-256", bytes),
  );
}
async function readStrate(file) {
  const invalid = "Archive STI3D invalide ou incomplète.";
  assert(file.size >= 48, invalid);
  const header = new Uint8Array(await file.slice(0, 48).arrayBuffer());
  const view = new DataView(header.buffer);
  assert(
    decoder.decode(header.subarray(0, 8)) === "STRATE\r\n" &&
      view.getUint32(8, true) === 1,
    invalid,
  );
  const length = view.getUint32(12, true);
  checkSize(length);
  const start = 48 + length;
  assert(length && start <= file.size, invalid);
  const manifest = await file.slice(48, start).arrayBuffer();
  assert(
    (await sha256(manifest)).every((b, i) => b === header[i + 16]),
    "Manifeste STI3D endommagé.",
  );
  const data = readJSON(decoder.decode(manifest));
  assert(
    data?.format === "strate-3d" &&
      data.version === 1 &&
      Array.isArray(data.files) &&
      object(data.db),
    invalid,
  );
  const tables = normalize(data, "sti");
  let cursor = start;
  const seen = new Set();
  for (const item of data.files) {
    assert(
      object(item) &&
        typeof item.hash === "string" &&
        /^[a-f0-9]{64}$/.test(item.hash) &&
        !seen.has(item.hash) &&
        item.offset === cursor - start &&
        Number.isSafeInteger(item.size) &&
        item.size >= 0 &&
        item.size <= 90 * 1024 * 1024 &&
        cursor + item.size <= file.size,
      invalid,
    );
    seen.add(item.hash);
    cursor += item.size;
  }
  assert(cursor === file.size, invalid);
  // Les pièces jointes ne quittent pas ce fichier et ne sont jamais ajoutées aux tableaux.
  for (const { offset, size, hash } of data.files) {
    const bytes = await file
      .slice(start + offset, start + offset + size)
      .arrayBuffer();
    const digest = Array.from(await sha256(bytes), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    assert(digest === hash, "Pièce jointe STI3D endommagée.");
  }
  return tables;
}
export async function parseFile(file, source = "generic") {
  const name = String(file?.name ?? "").toLowerCase();
  assert(
    file && Number.isSafeInteger(file.size) && file.size > 0,
    "Fichier vide ou introuvable.",
  );
  if (name.endsWith(".strate")) {
    assert(
      source === "sti" || source === "generic",
      "Sélectionne STI3D pour cette archive.",
    );
    return readStrate(file);
  }
  checkSize(file.size);
  const text = decoder.decode(await file.arrayBuffer());
  if (/\.(csv|tsv)$/.test(name) || file.type === "text/csv")
    return parseCSV(text);
  const folio = /^\s*window\.FOLIO_DATA\s*=\s*/.exec(text);
  if (folio) {
    assert(
      source === "generic" || source === "folio",
      "Sélectionne Folio pour cet inventaire.",
    );
    return normalize(
      readJSON(text.slice(folio[0].length).trim().replace(/;$/, "")),
      "folio",
    );
  }
  return normalize(readJSON(text), source);
}
