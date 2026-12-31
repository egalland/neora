import { test } from "node:test";
import assert from "node:assert/strict";
import { compareTables } from "./difference.mjs";

const compare = (left, right) =>
  compareTables({ Journal: left }, { Journal: right });

test("distingue tableaux absents, vides et vidés", () => {
  const { tables, changes } = compareTables(
    { A: [], B: [{ n: 1 }], C: [{ n: 2 }] },
    { B: [], D: [], E: [{ n: 1 }] },
  );
  assert.deepEqual(
    tables.map((t) => [t.name, t.before, t.after, t.added, t.removed]),
    [
      ["A", 0, null, 0, 0],
      ["B", 1, 0, 0, 1],
      ["C", 1, null, 0, 1],
      ["D", null, 0, 0, 0],
      ["E", null, 1, 1, 0],
    ],
  );
  assert.deepEqual(
    changes.map((c) => [c.table, c.kind]),
    [
      ["B", "removed"],
      ["C", "removed"],
      ["E", "added"],
    ],
  );
});

test("identifiant français, valeurs absentes, dates et champs complexes", () => {
  const before = {
    Identifiant: 0,
    "Mesuré le": "03/05/2026",
    unité: null,
    Détails: { a: 2, b: [{ x: 1, y: 3 }] },
    Liste: [1, 2],
    quantité: 1,
  };
  const after = {
    Liste: [2, 1],
    "Mesuré le": "2026-05-04",
    Identifiant: 0,
    Détails: { b: [{ y: 3, x: 1 }], a: 2 },
    quantité: "1",
    note: null,
  };
  const result = compare(
    [before, { Identifiant: 1 }],
    [{ Identifiant: 1 }, after],
  );
  assert.deepEqual(result, {
    tables: [
      {
        name: "Journal",
        before: 2,
        after: 2,
        added: 0,
        removed: 0,
        modified: 1,
        key: "Identifiant",
      },
    ],
    changes: [
      {
        table: "Journal",
        kind: "modified",
        before,
        after,
        identity: "0",
        fields: ["Mesuré le", "unité", "Liste", "quantité", "note"],
      },
    ],
  });
});

test("reconnaît les clés explicites sans toucher aux valeurs ni aux originaux", () => {
  for (const key of [" ID ", "uuid", "CLÉ", "k", "uid", "key"]) {
    const row = Object.freeze({ [key]: "001", valeur: 0 });
    const result = compare(Object.freeze([row]), [{ ...row, valeur: false }]);
    assert.equal(result.tables[0].key, key);
    assert.equal(result.changes[0].identity, "001");
    assert.deepEqual(result.changes[0].fields, ["valeur"]);
  }
});

test("sans identifiant, les occurrences identiques s'annulent indépendamment de l'ordre", () => {
  const a = { b: "x", a: { y: 2, z: 3 } };
  const b = { a: { z: 3, y: 2 }, b: "x" };
  const c = { t: [null, false, "x", 1] };
  const d = { t: [null, false, "x", "1"] };
  assert.deepEqual(compare([a, a, c], [c, b, b]).changes, []);
  const { changes } = compare([a, a, c], [c, b, d]);
  assert.deepEqual(changes, [
    {
      table: "Journal",
      kind: "removed",
      before: a,
      after: null,
      fields: [],
      identity: null,
    },
    {
      table: "Journal",
      kind: "added",
      before: null,
      after: d,
      fields: [],
      identity: null,
    },
  ]);
});

test("un doublon reste ambigu même si l'une des occurrences est inchangée", () => {
  const rows = [{ id: 2, n: 3 }, { id: 2, n: 4 }, { id: 1, n: 0 }, { n: 1 }];
  const next = [{ id: 1, n: 1 }, { id: 2, n: 5 }, { n: 1 }, rows[0]];
  for (const { changes, tables } of [
    compare(rows, next),
    compare(next, rows),
  ]) {
    assert.equal(tables[0].removed, 1);
    assert.equal(tables[0].added, 1);
    assert.equal(tables[0].modified, 1);
    assert.equal(changes.find((c) => c.kind === "modified").identity, "1");
  }
});

test("aucun rapprochement par position, date, nom, clé étrangère ou identifiant incertain", () => {
  for (const id of [null, "", "  ", false, { valeur: 1 }, [2], 1.5, 2 ** 54]) {
    const base = { id, date: "2026-03-02", Nom: "A", projetId: 5, ligne: 1 };
    const { changes, tables } = compare([base], [{ ...base, note: "test" }]);
    assert.equal(tables[0].key, null);
    assert.deepEqual(
      changes.map((c) => c.kind),
      ["removed", "added"],
    );
  }
  assert.equal(compare([{ id: 1 }], [{ id: "1" }]).tables[0].modified, 0);
});

test("une clé secondaire commune ne masque pas un changement d'identifiant", () => {
  const first = { id: 1, k: "X" };
  const second = { id: 2, k: "X" };
  assert.equal(compare([first], [second]).tables[0].modified, 0);
  const ambiguous = compare([{ id: 1, ID: "A" }], [{ ID: "B", id: 1 }]);
  assert.equal(ambiguous.tables[0].key, null);
});

test("60 000 lignes réordonnées, y compris de très nombreux doublons", () => {
  const rows = Array.from({ length: 60_000 }, (_, i) =>
    i < 30_000 ? { id: i, valeur: i } : { t: ["a", "b"] },
  );
  const next = [...rows].reverse();
  next[0] = { t: ["b", "a"] };
  next[59_999] = { id: 0, valeur: 99 };
  const { changes, tables } = compare(rows, next);
  assert.equal(changes.length, 3);
  assert.deepEqual(tables[0], {
    name: "Journal",
    before: 60_000,
    after: 60_000,
    removed: 1,
    added: 1,
    modified: 1,
    key: "id",
  });
});
