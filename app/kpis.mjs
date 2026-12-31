// Les indicateurs ne dépendent que de la copie choisie et du calendrier de Paris.
import { dayOf, numeric, periodFor, buckets, today } from "./trends.mjs";

const valid = (value) => {
  const n = numeric(value);
  return n != null && n >= 0 ? n : null;
};
const count = (value) =>
  Number.isSafeInteger(valid(value)) ? valid(value) : null;
const key = (k) =>
  typeof k === "string" || Number.isFinite(k) ? String(k).trim() : "";
const on = (flag) => [true, 1, "1", "true"].includes(flag);
const sum = (list) => list.reduce((s, n) => s + n, 0);
const average = (list) => (list.length ? sum(list) / list.length : null);
const values = (rows, get) => rows.map(get).filter((v) => v != null);
const metric = (label, value, unit = "", note = "") => ({
  label,
  value,
  unit,
  note,
});
const coverage = (n, total, subject) =>
  total ? n + " / " + total + " " + subject : "";
function measured(label, rows, get, unit, subject, method = sum) {
  const ns = values(rows, get);
  return metric(
    label,
    ns.length ? method(ns) : null,
    unit,
    coverage(ns.length, rows.length, subject),
  );
}
function unique(rows, getKeys) {
  const seen = new Set(),
    kept = [];
  for (const row of rows) {
    const ids = getKeys(row)
      .map(key)
      .map((id, i) => (id ? i + "-" + id : ""))
      .filter(Boolean);
    if (ids.length && !ids.some((id) => seen.has(id))) {
      kept.push(row);
      for (const id of ids) seen.add(id);
    }
  }
  return kept;
}
const byId = (rows) => unique(rows, (r) => [r.id]);
const inRange = (day, { from, to }) => day && day >= from && day <= to;
const across = (rows, get, range) =>
  rows.filter((row) => inRange(dayOf(get(row)), range));
const dated = (rows, get, now) =>
  rows
    .map((r) => ({ ...r, day: dayOf(get(r)) }))
    .filter((r) => r.day && r.day <= now);

// Bornes du format d’import de la montre. Un champ absent reste absent.
function bpm(value) {
  const n = count(value);
  return n > 0 && n <= 300 ? n : null;
}
function reading(value) {
  const n = valid(value);
  return n > 0 && n <= 100 ? n : null;
}
const summaries = {
  Moyenne: average,
  Total: sum,
  Minimum: (ns) => ns.reduce((a, b) => Math.min(a, b)),
  Maximum: (ns) => ns.reduce((a, b) => Math.max(a, b)),
};
function watchDetails(days, sessions) {
  const rows = [];
  function add(data, label, get, unit, grouping = "Moyenne", divisor = 1) {
    const subject =
      (data === days ? "jour" : "séance") + (data.length > 1 ? "s" : "");
    const entry = measured(
      label,
      data,
      get,
      unit,
      subject,
      summaries[grouping],
    );
    if (entry.value == null) return;
    entry.value /= divisor;
    entry.note = grouping + " · " + entry.note;
    rows.push(entry);
  }
  add(days, "Distance", (r) => valid(r.distanceMeters), "km", "Total", 1000);
  add(
    days,
    "Calories actives",
    (r) => valid(r.activeCalories),
    "kcal",
    "Total",
  );
  for (const [field, label] of [
    ["light", "Sommeil léger"],
    ["deep", "Sommeil profond"],
    ["rem", "Sommeil paradoxal"],
    ["awake", "Éveil"],
  ]) {
    add(days, label, (r) => valid(r.sleepStages?.[field]), "min");
  }
  add(days, "Pouls moyen par jour", (r) => bpm(r.averageBpm), "bpm");
  add(days, "Pouls minimal", (r) => bpm(r.minBpm), "bpm", "Minimum");
  add(days, "Pouls maximal", (r) => bpm(r.maxBpm), "bpm", "Maximum");
  add(days, "Pouls au repos", (r) => bpm(r.restingBpm), "bpm");
  add(days, "SpO₂", (r) => reading(r.oxygenPercent), "%");
  add(
    days,
    "Fréquence respiratoire",
    (r) => reading(r.respiratoryRate),
    "resp./min",
  );
  add(sessions, "Pouls moyen en séance", (r) => bpm(r.averageBpm), "bpm");
  add(
    sessions,
    "Pouls maximal en séance",
    (r) => bpm(r.maxBpm),
    "bpm",
    "Maximum",
  );
  return rows;
}

function body(t, range) {
  const days = new Map();
  const watchDays = [];
  let repeated = 0;
  for (const [name, dayKey] of [
    ["Journal", "logDate"],
    ["Montre · Journées", "date"],
  ]) {
    const seen = new Set();
    for (const r of t[name] || []) {
      const day = dayOf(r[dayKey]);
      if (!inRange(day, range)) continue;
      if (seen.has(day)) {
        repeated++;
        continue;
      }
      seen.add(day);
      const d = days.get(day) || { day };
      d.steps ??= count(r.steps);
      if (dayKey === "logDate") {
        d.sleep = valid(r.sleepHours) == null ? null : valid(r.sleepHours) * 60;
        d.water = valid(r.waterMl);
      } else {
        d.sleep ??= valid(r.sleepMinutes);
        watchDays.push(r);
      }
      days.set(day, d);
    }
  }
  const daily = [...days.values()];
  const steps = daily.filter((d) => d.steps != null);
  const watch = unique(
    across(t["Montre · Séances"] || [], (r) => r.date, range),
    (r) => [r.sourceId, r.id],
  );
  const lifts = byId(
    across(
      (t["Séances de musculation"] || []).filter(
        (r) => dayOf(r.completedAt) && dayOf(r.completedAt) <= range.to,
      ),
      (r) => r.startedAt,
      range,
    ),
  );
  const main = metric(
    "Pas par jour",
    average(steps.map((r) => r.steps)),
    "",
    steps.length
      ? steps.length + (steps.length > 1 ? " jours mesurés" : " jour mesuré")
      : "",
  );
  return {
    main,
    series: steps,
    reduce: (rs) => average(rs.map((r) => r.steps)),
    metrics: [
      measured("Sommeil moyen", daily, (r) => r.sleep, "min", "jours", average),
      measured("Total de pas", daily, (r) => r.steps, "", "jours"),
      metric(
        "Séances de la montre",
        t["Montre · Séances"] ? watch.length : null,
      ),
      measured(
        "Durée des séances",
        watch,
        (r) => valid(r.durationMinutes),
        "min",
        "séances de la montre",
      ),
    ],
    extra: [
      measured("Eau par jour", daily, (r) => r.water, "ml", "jours", average),
      metric(
        "Musculation",
        t["Séances de musculation"] ? lifts.length : null,
        "",
        "Séances terminées",
      ),
      measured(
        "Volume soulevé",
        lifts,
        (r) => valid(r.totalVolumeKg),
        "kg",
        "séances terminées",
      ),
      ...watchDetails(watchDays, watch),
    ],
    method:
      "Le journal est prioritaire pour les pas et la durée du sommeil. Chaque moyenne de la montre compte une fois chaque jour ou séance avec un relevé de cette mesure. Les séances de montre et de musculation restent séparées.",
    skipped: repeated,
  };
}
function folio(t, range) {
  const rows = t.Projets || [];
  const projects = unique(rows, (r) => [r.k]);
  const known = dated(projects, (r) => r.t?.last, range.to);
  const recent = known.filter((r) => r.day >= range.from);
  const available = !!t.Projets && (projects.length > 0 || !rows.length);
  return {
    main: metric(
      "Projets avec un échange",
      known.length ? recent.length : null,
      "",
      coverage(known.length, projects.length, "projets datés"),
    ),
    series: recent,
    reduce: (rs) => rs.length,
    scope: "Inventaire complet",
    metrics: [
      metric("Projets", available ? projects.length : null),
      measured(
        "Temps de séances",
        projects,
        (r) => valid(r.t?.span),
        "s",
        "projets",
      ),
      measured("Temps IA", projects, (r) => valid(r.t?.ai), "s", "projets"),
      measured("Lignes de code", projects, (r) => count(r.n), "", "projets"),
    ],
    extra: [
      measured("Échanges", projects, (r) => count(r.t?.n), "", "projets"),
      measured("Séances", projects, (r) => count(r.t?.sessions), "", "projets"),
      measured(
        "Priorité A hors portfolio",
        projects,
        (r) =>
          !key(r.rank) || !key(r.place)
            ? null
            : Number(r.rank === "A" && r.place === "Absent"),
        "",
        "projets",
      ),
    ],
    method:
      "Chaque projet compte une seule fois à son dernier échange connu. Les temps et les lignes couvrent tout l’inventaire. Les séances peuvent se chevaucher. La passerelle lit l’inventaire publié, sans les ajouts locaux du navigateur.",
    skipped: rows.length - projects.length,
  };
}

const successes = (rows) => rows.filter((r) => r.status === "success");
const rate = (rows) =>
  rows.length ? (100 * successes(rows).length) / rows.length : null;
function sti(t, range) {
  const all = [...(t.Impressions || []), ...(t.Journal || [])];
  const done = dated(
    all.filter(
      (r) =>
        !on(r.pending) && ["success", "failed", "cancelled"].includes(r.status),
    ),
    (r) => r.date,
    range.to,
  );
  const distinct = unique(done, (r) => [r.jobId, r.id]);
  const jobs = distinct.filter((r) => r.day >= range.from);
  const wins = successes(jobs);
  const spools = byId(t.Bobines || []);
  const active = spools.filter((r) => !on(r.archived) && !on(r.incoming));
  const weighed = active.filter(
    (r) => !on(r.unweighed) && valid(r.remaining) != null,
  );
  const estimates = weighed.filter((r) => on(r.estimatedStock)).length;
  const stock = measured(
    "Stock restant",
    weighed,
    (r) => valid(r.remaining),
    "g",
    "bobines",
  );
  stock.note =
    coverage(weighed.length, active.length, "bobines en stock") +
    (estimates ? " · " + estimates + " avec estimation" : "");
  const models = byId(t["Modèles"] || []);
  const failed = jobs.filter((r) => r.status === "failed").length;
  return {
    main: metric(
      "Taux de réussite",
      rate(jobs),
      "%",
      coverage(wins.length, jobs.length, "essais terminés"),
    ),
    series: jobs,
    reduce: rate,
    metrics: [
      metric(
        "Essais terminés",
        distinct.length || (!all.length && (t.Impressions || t.Journal))
          ? jobs.length
          : null,
        "",
        jobs.length
          ? failed +
              (failed > 1 ? " échecs · " : " échec · ") +
              (jobs.length - wins.length - failed) +
              (jobs.length - wins.length - failed > 1
                ? " annulations"
                : " annulation")
          : "",
      ),
      measured(
        "Pièces réussies",
        wins,
        (r) => count(r.qty) || null,
        "",
        "réussites",
      ),
      measured("Durée mesurée", jobs, (r) => valid(r.s), "s", "essais"),
      measured("Filament mesuré", jobs, (r) => valid(r.g), "g", "essais"),
    ],
    extra: [
      metric(
        "Modèles",
        t["Modèles"] && (!t["Modèles"].length || models.length)
          ? models.length
          : null,
      ),
      metric(
        "Bobines en stock",
        t.Bobines && (!t.Bobines.length || spools.length)
          ? active.length
          : null,
      ),
      stock,
    ],
    extraScope: "Inventaire complet",
    method:
      "Le taux inclut les échecs et les annulations, hors tâches en cours. Les pièces exigent une réussite et une quantité positive. Les prévisions de durée et de filament sont exclues. Le stock écarte les bobines archivées ou en transit.",
    skipped: done.length - distinct.length,
  };
}

const compute = { body, folio, sti };
export function indicators(mode, tables, preset = "30", now = today()) {
  const range =
    preset === "all"
      ? { from: "1000-01-01", to: now }
      : periodFor([], preset, null, null, now);
  const { series, reduce, ...result } = compute[mode](tables, range);
  // Les groupes vides restent vides, même lorsque d’autres groupes valent zéro.
  const first = series.reduce((day, r) => (r.day < day ? r.day : day), now);
  const intervals = buckets({
    from: preset === "all" ? first : range.from,
    to: now,
  });
  const groups = intervals.map(() => []);
  const start = Date.parse(intervals[0].from);
  for (const row of series) {
    const index = Math.floor(
      (Date.parse(row.day) - start) / (86400000 * intervals[0].step),
    );
    groups[index].push(row);
  }
  const points = intervals.map((b, i) => ({
    ...b,
    value: groups[i].length ? reduce(groups[i]) : null,
  }));
  return { ...result, points };
}
