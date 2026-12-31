import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFile, normalize, toCSV } from "./formats.mjs";
const csv = (text) => new File([text], "test.csv");
const json = (data) => new File([JSON.stringify(data)], "test.json");
const inventory = (code) => new File([code], "inventory.js");
const utf8 = (text) => new TextEncoder().encode(text);

test("BodyOS, schéma ouvert et normalisation des valeurs simples", async () => {
  const data = {
    format: "bodyos-backup",
    logs: [{ id: 1 }],
    measurements: [],
    autres: ["a", 0, false, null],
  };
  const expected = {
    Journal: [{ id: 1 }],
    Mensurations: [],
    autres: [
      { valeur: "a" },
      { valeur: 0 },
      { valeur: false },
      { valeur: null },
    ],
  };
  assert.deepEqual(await parseFile(json(data), "body"), expected);
  assert.deepEqual(normalize(data), expected);
  assert.throws(() => normalize({ rows: [{}] }, "body"));
});
test("STI3D, uniquement les listes choisies", () => {
  const db = {
    models: [{ id: 2 }],
    spools: [],
    prints: [],
    journal: [],
    settings: {},
    other: [{}],
  };
  assert.deepEqual(normalize({ db }, "sti"), {
    Modèles: [{ id: 2 }],
    Bobines: [],
    Impressions: [],
    Journal: [],
  });
  assert.throws(() => normalize({ db: { settings: {} } }, "sti"));
});
test("Folio, inventaire et personnalisation", async () => {
  const list = await parseFile(
    inventory(' \n window.FOLIO_DATA = {"rows":[{"titre":"a;b"}]};\n'),
    "folio",
  );
  assert.deepEqual(list, { Projets: [{ titre: "a;b" }] });
  const prefs = { abc: { status: "clos" } };
  assert.deepEqual(
    normalize({ format: "folio-1", custom: [], prefs }, "folio"),
    { Projets: [], Préférences: [{ k: "abc", status: "clos" }] },
  );
  await assert.rejects(
    parseFile(
      inventory('window.FOLIO_DATA = {"rows":[]};alert("erreur");'),
      "folio",
    ),
  );
  await assert.rejects(
    parseFile(inventory('window.FOLIO_DATA = ({"rows":[]});'), "folio"),
  );
});
test("Atlas, réimport multi-tableaux et exceptions", async () => {
  const tables = { Mesures: [{ a: 1 }], Fiches: [{ collection: ["a", "b"] }] };
  for (const source of ["body", "sti", "folio", "generic"]) {
    assert.deepEqual(
      await parseFile(json({ format: "atlas-1", tables }), source),
      tables,
    );
  }
  assert.throws(() => normalize({ format: "atlas-1", tables: {} }));
  assert.throws(() =>
    normalize({ format: "atlas-1", tables: { a: [], "a ": [] } }),
  );
  assert.throws(() => normalize({ ["a".repeat(61)]: [] }));
});
test("Aucun nom dangereux, y compris les clés imbriquées", async () => {
  for (const key of ["constructor", "prototype", "__proto__"]) {
    assert.throws(() => normalize({ data: [{ a: { [key]: 1 } }] }));
    await assert.rejects(parseFile(csv(key + ";valeur\r\nt;1")));
    await assert.rejects(
      parseFile(json({ format: "atlas-1", tables: { [key]: [] } })),
    );
  }
  assert.throws(() => normalize([Infinity]));
  assert.throws(() => normalize({ a: Object.create({ test: 1 }) }));
});
test("CSV, séparateurs, retours, guillemets, BOM, valeurs vides et sources", async () => {
  for (const sep of [";", ",", "\t"]) {
    const text =
      '\uFEFF"a"' + sep + 'b\r\n"ab\r\nc""d"' + sep + '"a;,b"\n' + sep + "\r\n";
    const result = await parseFile(csv(text), "sti");
    assert.deepEqual(result, {
      Données: [
        { a: 'ab\r\nc"d', b: "a;,b" },
        { a: "", b: "" },
      ],
    });
  }
  for (const invalid of [
    "a;a\n1;2",
    ";a\n1;2",
    'a;b\n"1;2',
    "a;b\n1;2;3",
    'a;b\n"1"2;3',
  ]) {
    await assert.rejects(parseFile(csv(invalid)));
  }
});
test("CSV, édition sur plusieurs colonnes, prévention des formules", async () => {
  const input = [
    { a: "  =1", b: 'x";y', c: -22 },
    { a: "@a", b: "+10", d: { a: "b" } },
    { a: "\tcmd", b: "-23" },
  ];
  const output = toCSV(input);
  assert.match(output, /^\uFEFF"a";"b";"c";"d"/);
  const { Données } = await parseFile(csv(output));
  assert.deepEqual(Données[0], { a: "'  =1", b: 'x";y', c: "-22", d: "" });
  assert.deepEqual(Données[1], { a: "'@a", b: "'+10", c: "", d: '{"a":"b"}' });
  assert.equal(Données[2].a, "'\tcmd");
  assert.equal(Données[2].b, "'-23");
});
test("Bornes cumulées et fichiers trop volumineux", async () => {
  const rows = new Array(60000).fill(1);
  assert.throws(() => normalize({ liste: rows, autre: [0] }), /60 000/);
  assert.throws(() => normalize({ rows: [...rows, 0] }), /60 000/);
  await assert.rejects(
    parseFile({ name: "f.json", size: 12 * 1024 * 1024 + 1 }),
    /12 Mio/,
  );
  assert.throws(() => normalize(["é".repeat(7 * 1024 * 1024)]), /12 Mio/);
});
async function archive({
  corruptHeader,
  corruptData,
  offset = 0,
  extra = "",
} = {}) {
  const binary = utf8("test");
  const hash = Buffer.from(
    await crypto.subtle.digest("SHA-256", binary),
  ).toString("hex");
  const manifest = utf8(
    JSON.stringify({
      format: "strate-3d",
      version: 1,
      db: {
        models: [{ id: "abc", photos: [{ size: 4, hash, name: "test.txt" }] }],
        spools: [],
        prints: [],
        journal: [],
      },
      files: [{ hash, size: 4, name: "test.txt", offset }],
    }),
  );
  const hdr = new Uint8Array(48);
  hdr.set(utf8("STRATE\r\n"));
  const view = new DataView(hdr.buffer);
  view.setUint32(8, 1, true);
  view.setUint32(12, manifest.length, true);
  hdr.set(new Uint8Array(await crypto.subtle.digest("SHA-256", manifest)), 16);
  if (corruptHeader) hdr[22] ^= 1;
  if (corruptData) binary[2] ^= 1;
  const file = new File([hdr, manifest, binary, extra], "demo.strate");
  file.arrayBuffer = () => {
    throw Error("Ne pas charger l’archive en entier");
  };
  return file;
}
test("Archive .strate, lecture par tranches et intégrité du manifeste et des pièces", async () => {
  const tables = await parseFile(await archive(), "sti");
  assert.equal(tables.Modèles[0].id, "abc");
  assert.deepEqual(Object.keys(tables), [
    "Modèles",
    "Bobines",
    "Impressions",
    "Journal",
  ]);
  await assert.rejects(
    parseFile(await archive({ corruptHeader: true })),
    /Manifeste/,
  );
  await assert.rejects(
    parseFile(await archive({ corruptData: true })),
    /Pièce/,
  );
  await assert.rejects(parseFile(await archive({ offset: 1 })), /Archive/);
  await assert.rejects(parseFile(await archive({ extra: "!" })), /Archive/);
});
