import test from "node:test";
import assert from "node:assert/strict";
import {
  dayOf,
  inspectTables,
  seriesFor,
  buckets,
  periodFor,
  aggregate,
  numeric,
} from "./trends.mjs";
import { checkSync, fences, inspectCopy } from "./signals.mjs";
const range = { from: "2026-03-28", to: "2026-03-30" };
test("Dates civiles et passage à l’heure d’été de Paris", () => {
  assert.equal(dayOf("2026-03-29T22:30:00Z"), "2026-03-30");
  assert.equal(dayOf("2026-03-29 22:30:00"), "2026-03-29");
  assert.equal(dayOf("2026-03-29T00:30:00+02:00"), "2026-03-28");
  assert.equal(dayOf("29/02/2024"), "2024-02-29");
  assert.equal(dayOf(Date.parse("2026-03-29T22:30:00Z")), "2026-03-30");
  for (const bad of [
    "29/02/2025",
    "2026-04-31",
    "2026-13-01",
    "2026-01",
    "2026-10-25T25:00",
    42,
    null,
    "",
    false,
  ])
    assert.equal(dayOf(bad), null);
  assert.equal(buckets(range).length, 3);
  assert.deepEqual(periodFor([], 7, null, null, "2026-03-30"), {
    from: "2026-03-24",
    to: "2026-03-30",
  });
  assert.deepEqual(buckets({ ...range, to: "2026-03-25" }), []);
  assert.deepEqual(buckets({ ...range, from: "" }), []);
});
test("Un vrai zéro se distingue des mesures manquantes et des jours vides", () => {
  const specs = inspectTables(
    {
      Journal: [
        { logDate: range.from, steps: 0, id: 8 },
        { logDate: range.to, steps: null },
        { logDate: "2026-13-18", steps: 7 },
        { steps: 500 },
      ],
    },
    "body",
  );
  const series = seriesFor(specs, { metric: "steps" });
  const { cells, skipped, value } = aggregate(series, buckets(range));
  assert.deepEqual(
    cells.map((c) => c.value),
    [0, null, null],
  );
  assert.equal(skipped, 1);
  assert.equal(value, 0);
  assert.equal(series.empty, 1);
  assert.equal(series.invalid, 1);
  assert.deepEqual(specs[0].metrics, ["steps"]);
  for (const missing of [null, "", false, "inconnu", {}, [], "3 g", Infinity])
    assert.equal(numeric(missing), null);
});
test("Agrégation sur les valeurs des lignes, sans moyenne de moyennes", () => {
  const specs = inspectTables(
    {
      Impressions: [
        { g: "2,5", date: range.from },
        { g: 7.5, date: range.from },
        { g: 20, date: range.to },
        { g: 12, date: "2026-03-31" },
      ],
    },
    "sti",
  );
  assert.equal(
    aggregate(seriesFor(specs, { metric: "g" }), buckets(range)).value,
    10,
  );
  assert.equal(
    aggregate(seriesFor(specs, { metric: "g", mode: "sum" }), buckets(range))
      .value,
    30,
  );
  assert.equal(aggregate(seriesFor(specs), buckets(range)).value, 3);
});
test("Folio ne répartit aucune durée sur les jours de projet", () => {
  const specs = inspectTables(
    {
      Projets: [
        {
          t: { first: "2026-01-02", last: range.from, ai: 120 },
          from: 180,
          n: 11,
        },
        { name: "sans date" },
      ],
    },
    "folio",
  );
  assert.deepEqual(specs[0].metrics, []);
  const series = seriesFor(specs);
  assert.equal(series.field, "t.last");
  assert.equal(series.points[0].day, range.from);
  assert.equal(series.points[0].value, 1);
  assert.equal(seriesFor(specs, { field: "t.first" }).first, "2026-01-02");
  assert.equal(series.empty, 1);
});
test("La période commune réunit les extrêmes, même avec un tableau non daté", () => {
  const data = [
    { Bobines: [{ id: 2, remaining: 300 }] },
    { Données: [{ Date: "28/03/2026" }, { Date: "30/03/2026" }] },
  ].map((t) => seriesFor(inspectTables(t, "sti")));
  assert.deepEqual(periodFor(data, "all"), range);
  assert.equal(data[0].points.length, 0);
  const long = buckets({ from: "2000-01-01", to: range.to });
  assert.ok(long.length <= 46);
  assert.equal(long.at(-1).to, range.to);
});
test("Synchronisation absente, périmée ou échouée", () => {
  const now = 100000000;
  assert.equal(checkSync(null, null, now)[0].kind, "absent");
  assert.equal(
    checkSync({ checked: now - 3600000 }, null, now)[0].kind,
    "stale",
  );
  assert.deepEqual(
    checkSync(
      { checked: now - 3599999, changed: 5 },
      { at: 1, ok: false },
      now,
    ),
    [],
  );
  assert.equal(
    checkSync({ checked: now - 6000 }, { at: now, ok: false }, now)[0].kind,
    "failed",
  );
});
test("Doublons, absence et invalidité sont distingués", () => {
  const specs = inspectTables(
    {
      Journal: [
        { id: 1, date: range.to },
        { date: range.to, id: 1 },
        { id: 1, date: "2026-02-30" },
        { id: 2 },
      ],
    },
    "body",
  );
  assert.deepEqual(
    inspectCopy(specs, "body").map((x) => x.kind),
    ["duplicate", "duplicate", "absent", "invalid"],
  );
  const sti = inspectTables(
    {
      Impressions: [{ jobId: 19, date: range.to }],
      Journal: [{ jobId: 19, date: range.to }],
    },
    "sti",
  );
  assert.deepEqual(
    inspectCopy(sti, "sti").map((x) => x.kind),
    ["duplicate"],
  );
});
test("Les écarts portent uniquement sur les volumes journaliers observés", () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({
    id: i,
    logDate: "2026-01-0" + (i + 1),
    weightKg: i === 7 ? 2500 : 2,
  }));
  const check = () =>
    inspectCopy(inspectTables({ Journal: rows }, "body"), "body");
  assert.deepEqual(check(), []);
  assert.equal(fences([1, 1, 1, 4, 9, 1, 1]), null);
  rows.push({ id: 42, logDate: "2026-01-08", weightKg: 2 });
  assert.deepEqual(
    check().map((i) => i.kind),
    ["spread"],
  );
});
