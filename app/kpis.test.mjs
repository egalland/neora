import test from "node:test";
import assert from "node:assert/strict";
import { indicators } from "./kpis.mjs";
import { normalize } from "./formats.mjs";
const now = "2026-03-30";
const report = (mode, data, period = "7") =>
  indicators(mode, data, period, now);
const totals = (r) => r.metrics.map((m) => m.value);
const extra = (r) => r.extra.map((m) => m.value);
test("Les copies manquantes ne produisent aucun indicateur à zéro", () => {
  for (const mode of ["body", "folio", "sti"]) {
    const r = report(mode, {});
    assert.equal(r.main.value, null);
    assert.deepEqual(totals(r), [null, null, null, null]);
    assert.deepEqual(extra(r), [null, null, null]);
    assert.ok(r.points.every((p) => p.value === null));
  }
});
test("BodyOS garde les vrais zéros, complète chaque mesure séparément et ne mélange pas les séances", () => {
  const data = normalize({
    format: "bodyos-backup",
    logs: [
      { logDate: now, steps: 0, sleepHours: "7,5", waterMl: 300 },
      { logDate: now, steps: 99 },
      { logDate: "2026-03-28", steps: 9000 },
    ],
    watchDaily: [
      { date: now, steps: 300, sleepMinutes: 360 },
      { date: "2026-03-29", steps: 3000, sleepMinutes: 390 },
      { date: "2026-03-28", steps: 8100 },
    ],
    watchSessions: [
      { id: 1, date: now, sourceId: "x", durationMinutes: 0 },
      { id: 2, date: now, sourceId: "x", durationMinutes: 120 },
    ],
    strengthSessions: [
      {
        id: 1,
        startedAt: "2026-03-29T22:30:00Z",
        completedAt: "2026-03-29T23:30:00Z",
        totalVolumeKg: 115,
      },
      { id: 2, startedAt: now, completedAt: null, totalVolumeKg: 31 },
    ],
  });
  const r = report("body", data);
  assert.equal(r.main.value, 4000);
  assert.deepEqual(
    r.points.map((p) => p.value),
    [null, null, null, null, 9000, 3000, 0],
  );
  assert.deepEqual(totals(r), [420, 12000, 1, 0]);
  assert.deepEqual(extra(r), [300, 1, 115]);
  assert.equal(r.skipped, 1);
});
test("Les mesures absentes, dates hors période et invalides n’altèrent pas les moyennes", () => {
  const t = {
    Journal: [
      { logDate: now, sleepHours: 0, steps: "" },
      { logDate: "2026-03-29", steps: -100 },
      { logDate: "2026-02-31", steps: 34 },
      { logDate: "2026-03-23", steps: 45 },
      { logDate: "2026-03-31", steps: 90000 },
    ],
  };
  assert.equal(report("body", t).main.value, null);
  assert.equal(report("body", t, "all").main.value, 45);
  assert.equal(report("body", t).metrics[0].value, 0);
});
test("Montre, les relevés des jours et des séances restent distincts et ne changent pas la carte", () => {
  const data = normalize({
    format: "bodyos-backup",
    logs: [
      { logDate: now, sleepHours: 7, steps: 0 },
      { logDate: "2026-03-26", steps: 2400 },
    ],
    watchDaily: [
      {
        date: now,
        sleepMinutes: 330,
        sleepStages: { light: 140, deep: 70, rem: 80, awake: 0 },
        distanceMeters: 1200,
        activeCalories: 130,
        averageBpm: 75,
        minBpm: 52,
        maxBpm: 110,
        restingBpm: 60,
        oxygenPercent: "98,5",
        respiratoryRate: 14.5,
      },
      { date: now, minBpm: 1, distanceMeters: 8000, averageBpm: 101 },
      {
        date: "2026-03-23T23:15:00Z",
        sleepStages: { light: 160, deep: 0, awake: 15 },
        distanceMeters: 1800,
        activeCalories: 0,
        averageBpm: 81,
        minBpm: 48,
        maxBpm: 109,
        oxygenPercent: 97,
      },
      { date: "2026-03-28", steps: 600, maxBpm: null, sleepStages: null },
      { date: "2026-03-23", minBpm: 4, averageBpm: 133 },
      { date: "2026-03-31", maxBpm: 200, respiratoryRate: 80 },
    ],
    watchSessions: [
      {
        date: now,
        id: 1,
        sourceId: "a",
        durationMinutes: 40,
        averageBpm: 100,
        maxBpm: 180,
      },
      {
        date: now,
        id: 2,
        sourceId: "a",
        durationMinutes: 80,
        averageBpm: 160,
        maxBpm: 200,
      },
      {
        date: now,
        id: 3,
        sourceId: "b",
        durationMinutes: 10,
        averageBpm: 120,
        maxBpm: 170,
      },
      { date: now, id: 4, sourceId: "c", averageBpm: null },
      { date: "2026-03-23", id: 5, maxBpm: 250 },
    ],
  });
  const r = report("body", data);
  assert.equal(r.main.value, 1000);
  assert.deepEqual(totals(r), [420, 3000, 3, 50]);
  assert.equal(r.skipped, 1);
  assert.deepEqual(
    r.extra.slice(3).map((m) => [m.label, m.value, m.unit, m.note]),
    [
      ["Distance", 3, "km", "Total · 2 / 3 jours"],
      ["Calories actives", 130, "kcal", "Total · 2 / 3 jours"],
      ["Sommeil léger", 150, "min", "Moyenne · 2 / 3 jours"],
      ["Sommeil profond", 35, "min", "Moyenne · 2 / 3 jours"],
      ["Sommeil paradoxal", 80, "min", "Moyenne · 1 / 3 jours"],
      ["Éveil", 7.5, "min", "Moyenne · 2 / 3 jours"],
      ["Pouls moyen par jour", 78, "bpm", "Moyenne · 2 / 3 jours"],
      ["Pouls minimal", 48, "bpm", "Minimum · 2 / 3 jours"],
      ["Pouls maximal", 110, "bpm", "Maximum · 2 / 3 jours"],
      ["Pouls au repos", 60, "bpm", "Moyenne · 1 / 3 jours"],
      ["SpO₂", 97.75, "%", "Moyenne · 2 / 3 jours"],
      ["Fréquence respiratoire", 14.5, "resp./min", "Moyenne · 1 / 3 jours"],
      ["Pouls moyen en séance", 110, "bpm", "Moyenne · 2 / 3 séances"],
      ["Pouls maximal en séance", 180, "bpm", "Maximum · 2 / 3 séances"],
    ],
  );
});
test("Montre, seuls les champs valides apparaissent, même sans pas ni sommeil total", () => {
  const r = report("body", {
    "Montre · Journées": [
      {
        date: now,
        distanceMeters: -5,
        activeCalories: 0,
        sleepStages: { light: null, rem: "", deep: -8, awake: 0 },
        averageBpm: 0,
        minBpm: 25.5,
        maxBpm: 301,
        restingBpm: false,
        oxygenPercent: 100.1,
        respiratoryRate: 0,
      },
    ],
    "Montre · Séances": [{ date: now, id: 7, averageBpm: 91, maxBpm: null }],
  });
  assert.equal(r.main.value, null);
  assert.deepEqual(totals(r), [null, null, 1, null]);
  assert.deepEqual(
    r.extra.slice(3).map((m) => [m.label, m.value, m.note]),
    [
      ["Calories actives", 0, "Total · 1 / 1 jour"],
      ["Éveil", 0, "Moyenne · 1 / 1 jour"],
      ["Pouls moyen en séance", 91, "Moyenne · 1 / 1 séance"],
    ],
  );
});
test("Folio filtre les derniers échanges en heure de Paris et préserve les cumuls de l’inventaire", () => {
  const t = normalize(
    {
      rows: [
        {
          k: "a",
          t: {
            last: "2026-03-23T23:05:00Z",
            span: 600,
            ai: 50,
            n: 5,
            sessions: 2,
          },
          n: 30,
          rank: "A",
          place: "Absent",
        },
        { k: "b", t: { last: "2026-03-19", span: 3600, ai: 0, n: 1 }, n: 0 },
        { k: "c", excerpt: 5000 },
        { k: "a", n: 555 },
        { k: "d", t: { last: "2026-04-04" } },
        { n: 800 },
      ],
    },
    "folio",
  );
  const r = report("folio", t);
  assert.equal(r.main.value, 1);
  assert.equal(r.points[0].value, 1);
  assert.equal(r.skipped, 2);
  assert.deepEqual(totals(r), [4, 4200, 50, 30]);
  assert.deepEqual(extra(r), [6, 2, 1]);
  assert.equal(report("folio", t, "all").main.value, 2);
  assert.deepEqual(totals(report("folio", t, "all")), totals(r));
  assert.equal(
    report("folio", { Projets: [{ k: "a", t: { first: now } }] }).main.value,
    null,
  );
});
test("STI3D rapproche les tables, inclut les échecs et les annulations, exclut les projections", () => {
  const win = {
    jobId: "x",
    id: 0,
    date: now,
    status: "success",
    qty: 2,
    g: 15,
    s: 320,
  };
  const rows = [
    { ...win, id: 1 },
    { ...win, jobId: "y" },
    {
      id: 2,
      date: now,
      status: "failed",
      qty: 99,
      estimatedS: 550,
      estimatedG: 480,
      forecastOnly: true,
    },
    { id: 3, date: now, status: "cancelled", g: 5, s: 0 },
    { id: 4, date: now, status: "success", qty: 0, observedS: 95 },
    { id: 5, date: now, status: "printing" },
    { id: 6, date: now, status: "success", pending: true },
    { id: 7, date: "2026-03-31", status: "success" },
    { id: 8, status: "success" },
  ];
  const data = normalize({ db: { prints: [win], journal: rows } }, "sti");
  const r = report("sti", data);
  assert.equal(r.skipped, 2);
  assert.equal(r.main.value, 50);
  assert.deepEqual(totals(r), [4, 2, 320, 20]);
  assert.match(r.metrics[2].note, /2 \/ 4/);
  const noWeight = report("sti", {
    Journal: [{ id: 1, date: now, status: "failed", estimatedG: 5 }],
  });
  assert.equal(noWeight.main.value, 0);
  assert.equal(noWeight.metrics[3].value, null);
});
test("L’inventaire de l’atelier sépare les bobines en transit et les pesées absentes", () => {
  const r = report("sti", {
    Modèles: [{ id: 1 }, { id: 1 }, { id: 2 }],
    Bobines: [
      { id: 1, remaining: 250 },
      { id: 2, remaining: 350, estimatedStock: true },
      { id: 3, remaining: 700, archived: true },
      { id: 4, remaining: 1000, incoming: true },
      { id: 5, unweighed: true, remaining: 1000 },
      { id: 6, remaining: 0 },
    ],
  });
  assert.equal(r.main.value, null);
  assert.deepEqual(extra(r), [2, 4, 600]);
  assert.match(r.extra[2].note, /3 \/ 4.*1 avec estimation/);
});
test("Les agrégats des tranches conservent une moyenne pondérée et des intervalles absents", () => {
  const t = {
    Journal: [
      { logDate: now, steps: 900 },
      { logDate: "2026-02-01", steps: 0 },
      { logDate: "2026-02-02", steps: 0 },
    ],
  };
  const r = report("body", t, "90");
  assert.equal(r.main.value, 300);
  assert.equal(r.points.length, 13);
  assert.equal(r.points.at(-1).value, 900);
  assert.ok(r.points.some((p) => p.value == null));
});
