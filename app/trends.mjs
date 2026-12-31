// Journées civiles en France. Jamais de date d'import à la place d'une observation.
const dayMs = 86400000;
const paris = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const iso = (d) => new Date(d).toISOString().slice(0, 10);
export const today = () => paris.format(new Date());
export const displayDate = (d, year = true) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    ...(year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
const epoch = (d) => Date.parse(d + "T00:00:00Z");
export function dayOf(raw) {
  if (raw == null || !["string", "number"].includes(typeof raw)) return null;
  const value = String(raw).trim();
  if (/^\d{10}(?:\d{3})?$/.test(value)) {
    const instant = Number(value) * (value.length === 10 ? 1000 : 1);
    return paris.format(instant);
  }
  const fr = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const str = fr
    ? fr[3] + "-" + fr[2].padStart(2, "0") + "-" + fr[1].padStart(2, "0")
    : value;
  const m = str.match(
    /^([1-9]\d{3}-\d\d-\d\d)(?:[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(Z|[+-](?:0\d|1[0-4]):?[0-5]\d)?)?$/i,
  );
  if (!m || !Number.isFinite(epoch(m[1])) || iso(epoch(m[1])) !== m[1])
    return null;
  if (!m[2]) return m[1];
  const t = Date.parse(str.replace(" ", "T"));
  return Number.isFinite(t) ? paris.format(t) : null;
}
export function numeric(raw) {
  if (Number.isFinite(raw)) return raw;
  if (typeof raw !== "string" || !/^[-+]?\d+(?:[.,]\d+)?$/.test(raw.trim()))
    return null;
  const n = Number(raw.trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
export const missing = (x) => x == null || (typeof x === "string" && !x.trim());
export function readField(row, key) {
  if (!row || !key) return undefined;
  if (Object.hasOwn(row, key)) return row[key];
  if (key === "t.last" || key === "t.first") return row.t?.[key.slice(2)];
}
export const titles = {
  logDate: "Jour du journal",
  activityDate: "Date d’activité",
  workoutDate: "Date d’entraînement",
  measuredAt: "Date de mesure",
  date: "Date",
  day: "Jour",
  createdAt: "Création",
  updatedAt: "Modification",
  startedAt: "Début",
  endedAt: "Fin",
  "t.last": "Dernier échange",
  "t.first": "Premier échange",
  last: "Dernière séance",
  steps: "Pas",
  sleepHours: "Sommeil (h)",
  trainingMinutes: "Entraînement (min)",
  waterMl: "Eau (ml)",
  durationMinutes: "Durée (min)",
  sleepMinutes: "Sommeil (min)",
  activeCalories: "Calories actives (kcal)",
  distanceMeters: "Distance (m)",
  averageBpm: "Pouls moyen (bpm)",
  minBpm: "Pouls minimal (bpm)",
  maxBpm: "Pouls maximal (bpm)",
  restingBpm: "Pouls au repos (bpm)",
  oxygenPercent: "SpO₂ (%)",
  respiratoryRate: "Fréquence respiratoire (resp./min)",
  weightKg: "Poids (kg)",
  waistCm: "Tour de taille (cm)",
  g: "Masse renseignée (g)",
  s: "Durée renseignée (s)",
  kwh: "Énergie (kWh)",
  qty: "Quantité renseignée",
  estimatedG: "Masse estimée (g)",
  estimatedS: "Durée estimée (s)",
  cost: "Coût renseigné",
  calories: "Énergie (kcal)",
};
export function nice(key) {
  return Object.hasOwn(titles, key) ? titles[key] : key;
}
const normalizeKey = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[ _-]/g, "");
const dateNames = [
  "logDate",
  "activityDate",
  "workoutDate",
  "measuredAt",
  "date",
  "day",
  "jour",
  "t.last",
  "last",
  "startedAt",
  "startDate",
  "endDate",
  "endedAt",
  "publishedAt",
  "timestamp",
  "createdAt",
  "updatedAt",
  "created",
  "updated",
  "creation",
  "modification",
  "début",
  "fin",
  "t.first",
].map(normalizeKey);
const order = {
  body: [
    "Journal",
    "Activités",
    "Entraînements",
    "Montre · Journées",
    "Mensurations",
  ],
  folio: ["Projets"],
  sti: ["Impressions", "Journal", "Modèles"],
};
const dateKey = (key) =>
  dateNames.includes(normalizeKey(key)) ||
  /^(?:date|jour)(?: |[A-Z_])|(?:Date|_date)$/.test(key);
const isId = (key) =>
  /^(?:id|ID|Id|k|uuid|identifier|identifiant|key|clé|timestamp|year|année)$|(?:Id|ID|_id)$/u.test(
    key,
  );
export function inspectTables(tables, source) {
  const specs = Object.entries(tables || {}).map(([name, rows]) => {
    const dates = new Map(),
      metrics = new Set(),
      roles = new Map();
    for (const row of rows) {
      const keys = Object.keys(row);
      if (source === "folio" && row.t && typeof row.t === "object") {
        for (const k of ["last", "first"])
          if (Object.hasOwn(row.t, k)) keys.push("t." + k);
      }
      for (const key of keys) {
        if (!key) continue;
        const value = readField(row, key);
        if (!roles.has(key))
          roles.set(key, dateKey(key) ? "date" : isId(key) ? "skip" : "value");
        if (roles.get(key) === "date") {
          if (!dates.has(key)) dates.set(key, 0);
          if (dayOf(value)) dates.set(key, dates.get(key) + 1);
        } else if (
          roles.get(key) === "value" &&
          numeric(value) !== null &&
          source !== "folio"
        )
          metrics.add(key);
      }
    }
    const rank = (k) => {
      const i = dateNames.indexOf(normalizeKey(k));
      return i === -1 ? dateNames.length : i;
    };
    const fields = [...dates.keys()].sort(
      (a, b) =>
        Number(!!dates.get(b)) - Number(!!dates.get(a)) ||
        rank(a) - rank(b) ||
        dates.get(b) - dates.get(a),
    );
    return {
      name,
      rows,
      fields,
      metrics: [...metrics],
      usable: !!dates.get(fields[0]),
    };
  });
  const priority = (n) => {
    const i = order[source]?.indexOf(n) ?? -1;
    return i < 0 ? 100 : i;
  };
  return specs.sort(
    (a, b) =>
      Number(b.usable) - Number(a.usable) ||
      priority(a.name) - priority(b.name) ||
      b.rows.length - a.rows.length,
  );
}
export function seriesFor(specs, options = {}) {
  const table = specs.find((t) => t.name === options.table) || specs[0];
  const field = table?.fields.includes(options.field)
    ? options.field
    : table?.fields[0];
  const metric = table?.metrics.includes(options.metric) ? options.metric : "";
  const mode = !metric ? "count" : options.mode === "sum" ? "sum" : "mean";
  let invalid = 0,
    empty = 0,
    excluded = 0,
    first = null,
    last = null;
  const points = [];
  if (field)
    for (let i = 0; i < table.rows.length; i++) {
      const row = table.rows[i],
        value = readField(row, field),
        day = dayOf(value);
      if (!day) {
        if (missing(value)) empty++;
        else invalid++;
        continue;
      }
      if (row.undated === true) {
        excluded++;
        continue;
      }
      if (!first || day < first) first = day;
      if (!last || day > last) last = day;
      points.push({ day, value: metric ? numeric(row[metric]) : 1, index: i });
    }
  return {
    table,
    field,
    metric,
    mode,
    invalid,
    empty,
    excluded,
    points,
    first,
    last,
  };
}
export function periodFor(series, preset, from, to, now = today()) {
  if (preset === "custom") return { from, to };
  if (preset === "all") {
    const starts = series
        .map((x) => x.first)
        .filter(Boolean)
        .sort(),
      ends = series
        .map((x) => x.last)
        .filter(Boolean)
        .sort();
    if (starts.length) return { from: starts[0], to: ends.at(-1) };
  }
  return {
    from: iso(epoch(now) - ((Number(preset) || 30) - 1) * dayMs),
    to: now,
  };
}
export function buckets({ from, to }) {
  if (dayOf(from) !== from || dayOf(to) !== to || !from || !to || from > to)
    return [];
  const start = epoch(from),
    end = epoch(to);
  const n = Math.round((end - start) / dayMs) + 1;
  const step = n <= 46 ? 1 : n <= 322 ? 7 : n <= 1380 ? 30 : Math.ceil(n / 46);
  return Array.from({ length: Math.ceil(n / step) }, (_, i) => ({
    from: iso(start + i * step * dayMs),
    to: iso(Math.min(end, start + ((i + 1) * step - 1) * dayMs)),
    step,
  }));
}
export function aggregate(series, groups) {
  const cells = groups.map(() => ({ n: 0, skipped: 0, total: 0, value: null }));
  let seen = 0,
    skipped = 0,
    total = 0;
  if (groups.length) {
    const start = epoch(groups[0].from),
      end = groups.at(-1).to;
    for (const p of series.points) {
      if (p.day < groups[0].from || p.day > end) continue;
      const cell =
        cells[Math.floor((epoch(p.day) - start) / dayMs / groups[0].step)];
      if (p.value === null) {
        cell.skipped++;
        skipped++;
        continue;
      }
      cell.n++;
      cell.total += p.value;
      seen++;
      total += p.value;
    }
  }
  const get = (n, sum) =>
    n && Number.isFinite(sum) ? (series.mode === "mean" ? sum / n : sum) : null;
  for (const cell of cells) cell.value = get(cell.n, cell.total);
  return { cells, seen, skipped, value: get(seen, total) };
}
