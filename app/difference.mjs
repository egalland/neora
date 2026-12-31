// Les copies sont les objets JSON déjà validés par les adaptateurs de Néora.
// Conserver les types, les dates telles que reçues et l'ordre des listes imbriquées.
export function content(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(content).join(",") + "]";
  return (
    "{" +
    Object.keys(value)
      .sort()
      .map((key) => JSON.stringify(key) + ":" + content(value[key]))
      .join(",") +
    "}"
  );
}

function changedFields(left, right) {
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].filter(
    (key) =>
      !Object.hasOwn(left, key) ||
      !Object.hasOwn(right, key) ||
      (left[key] !== right[key] && content(left[key]) !== content(right[key])),
  );
}

// Ni date, ni nom, ni référence à une autre table (ex. projetId).
const identifiers = ["uuid", "id", "identifiant", "uid", "cle", "key", "k"];
function indexIdentifiers(rows) {
  const columns = new Map();
  rows.forEach((row, i) => {
    for (const key of Object.keys(row)) {
      const value = row[key];
      if (
        !Number.isSafeInteger(value) &&
        !(typeof value === "string" && value.trim())
      )
        continue;
      let column = columns.get(key);
      if (!column) {
        const label = key
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/\p{M}/gu, "");
        const rank = identifiers.indexOf(label);
        if (rank < 0) continue;
        column = { rank, values: new Map() };
        columns.set(key, column);
      }
      const { values } = column;
      // Garder les collisions visibles même après annulation des lignes égales.
      values.set(value, values.has(value) ? null : i);
    }
  });
  return columns;
}

function matchingKey(left, right) {
  let best = null;
  let ambiguous = false;
  for (const [name, { rank, values }] of left) {
    const other = right.get(name)?.values;
    if (!other || (best && best.rank < rank)) continue;
    if (best?.rank === rank) {
      ambiguous = true;
      continue;
    }
    best = { name, rank, left: values, right: other };
    ambiguous = false;
  }
  // Ne pas se rabattre sur une clé secondaire si les identifiants divergent.
  if (!best || ambiguous) return null;
  for (const [value, index] of best.left) {
    if (index !== null && best.right.get(value) != null) return best;
  }
  return null;
}

export function compareTables(before, after) {
  const changes = [],
    tables = [];
  for (const table of new Set([
    ...Object.keys(before),
    ...Object.keys(after),
  ])) {
    const left = Object.hasOwn(before, table) ? before[table] : null;
    const right = Object.hasOwn(after, table) ? after[table] : null;
    const key =
      left?.length && right?.length
        ? matchingKey(indexIdentifiers(left), indexIdentifiers(right))
        : null;
    const summary = {
      name: table,
      before: left?.length ?? null,
      after: right?.length ?? null,
      added: 0,
      removed: 0,
      modified: 0,
      key: key?.name ?? null,
    };
    tables.push(summary);
    function record(kind, from, to, fields = [], identity = null) {
      summary[kind]++;
      changes.push({ table, kind, before: from, after: to, fields, identity });
    }
    if (!left?.length || !right?.length) {
      for (const row of left ?? []) record("removed", row, null);
      for (const row of right ?? []) record("added", null, row);
      continue;
    }

    // Sans identifiant commun non ambigu, chaque occurrence exacte ne peut
    // compenser qu'une seule ligne. Les indices ne servent qu'à la retrouver.
    const exact = new Map();
    const used = new Uint8Array(right.length);
    right.forEach((row, i) => {
      if (
        key &&
        key.right.get(row[key.name]) === i &&
        key.left.get(row[key.name]) != null
      )
        return;
      const signature = content(row);
      if (!exact.has(signature)) exact.set(signature, []);
      exact.get(signature).push(i);
    });
    left.forEach((row, i) => {
      const id = key && row[key.name];
      const match = key && key.left.get(id) === i ? key.right.get(id) : null;
      if (match != null) {
        used[match] = 1;
        const fields = changedFields(row, right[match]);
        if (fields.length)
          record("modified", row, right[match], fields, String(id));
        return;
      }
      const same = exact.get(content(row))?.pop();
      if (same != null) used[same] = 1;
      else record("removed", row, null);
    });
    right.forEach((row, i) => {
      if (!used[i]) record("added", null, row);
    });
  }
  return { changes, tables };
}
