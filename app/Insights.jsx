"use client";
import React, { useMemo, useState } from "react";
import {
  Activity,
  ChartColumn,
  Box,
  Layers3,
  Database,
  ChartNoAxesCombined,
  History,
  ScanSearch,
  SlidersHorizontal,
  ChevronDown,
  RefreshCw,
  Check,
  CalendarDays,
  TriangleAlert,
  ListFilter,
  CloudOff,
  Copy,
  ChartSpline,
  CalendarX2,
} from "lucide-react";
import { types, Picker, number, dateFR } from "./shared";
import { useCopy, Feedback, versionTitle } from "./versions";
import {
  inspectTables,
  seriesFor,
  periodFor,
  buckets,
  aggregate,
  displayDate,
  nice,
} from "./trends.mjs";
import { inspectCopy, checkSync, issueNames } from "./signals.mjs";
import { Indicators } from "./Indicators";
const tabs = [
  ["kpis", "Indicateurs", ChartColumn, "Les chiffres clés de tes trois sites."],
  [
    "copies",
    "Copies",
    Database,
    "Tes modifications restent dans Néora. Les sites d’origine sont préservés.",
  ],
  [
    "chart",
    "Comparer",
    ChartNoAxesCombined,
    "Observe les trois sources sur une même période.",
  ],
  [
    "history",
    "Historique",
    History,
    "Retrouve ce qui a changé entre deux versions d’une même source.",
  ],
  [
    "quality",
    "Anomalies",
    ScanSearch,
    "Vérifie les données des copies sans les modifier.",
  ],
];
const sources = Object.entries(types).map(([id, { mode, img }], index) => ({
  id,
  mode,
  img,
  name: ["BodyOS", "Folio", "STI3D"][index],
  Icon: [Activity, Layers3, Box][index],
  hue: ["#6ad8ff", "#c5a5ff", "#ffac73"][index],
}));
const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 4 });
function show(value) {
  return value == null
    ? "—"
    : value !== 0 && Math.abs(value) < 0.0001
      ? value.toExponential(2)
      : fmt.format(value);
}
function bandLabel(b) {
  return b.from === b.to
    ? displayDate(b.from)
    : displayDate(b.from, b.from.slice(0, 4) !== b.to.slice(0, 4)) +
        " – " +
        displayDate(b.to);
}
export function InsightTabs({ panel, setPanel, dirty, loading }) {
  return (
    <>
      <div className="heading dataHeading insightHead">
        <div>
          <h1>Mes données</h1>
          <p>{tabs.find((x) => x[0] === panel)[3]}</p>
        </div>
        <nav className="dataNav" aria-label="Explorer les données">
          {tabs.map(([id, text, Icon]) => (
            <button
              key={id}
              disabled={!!loading}
              aria-pressed={id === panel}
              onClick={() => setPanel(id)}
            >
              <Icon aria-hidden="true" />
              {text}
            </button>
          ))}
        </nav>
      </div>
      {dirty && panel !== "copies" && (
        <p className="ixNotice">
          L’aperçu en cours est conservé dans Copies. Seules les versions
          enregistrées sont analysées.
        </p>
      )}
    </>
  );
}
function useSeries(source, versions, sync, selected, panel) {
  const related = versions.filter((v) => v.site === source.id);
  const state = sync.find((s) => s.site === source.id);
  const latest = related.find((v) => v.id === state?.snapshot) || related[0];
  const version = related.find((v) => v.id === selected?.version) || latest;
  const data = useCopy(version?.id);
  const specs = useMemo(
    () => (panel === "kpis" ? [] : inspectTables(data.tables, source.mode)),
    [data.tables, source.mode, panel],
  );
  const series = useMemo(() => seriesFor(specs, selected), [specs, selected]);
  const issues = useMemo(
    () =>
      panel === "quality" && data.tables ? inspectCopy(specs, source.mode) : [],
    [panel, data.tables, specs, source.mode],
  );
  return {
    ...source,
    related,
    state,
    latest,
    version,
    data,
    specs,
    series,
    issues,
  };
}
function sourceName(item) {
  return (
    <span className="sourceName" style={{ "--tone": item.hue }}>
      <item.Icon aria-hidden="true" />
      {item.name}
    </span>
  );
}
function lineLabel({ series: s, mode }) {
  if (!s.table) return "Aucune donnée";
  if (!s.field) return s.table.name + " · sans date";
  if (s.metric)
    return (s.mode === "sum" ? "Somme" : "Moyenne") + " · " + nice(s.metric);
  if (mode === "folio" && s.field === "t.last")
    return "Projets par dernier échange";
  if (mode === "folio" && s.field === "t.first")
    return "Projets par premier échange";
  return s.table.name + " · lignes";
}
function Chooser({ item, adjust, options, quality }) {
  const s = item.series;
  function select(v) {
    adjust({ ...options, ...v });
  }
  const modeName = item.name;
  return (
    <section className="ixSource" style={{ "--tone": item.hue }}>
      <div>
        {sourceName(item)}
        <small>
          {item.version && item.state?.snapshot === item.version.id
            ? "Dernière synchro"
            : item.version
              ? "Version enregistrée"
              : "En attente"}
        </small>
      </div>
      {item.version && (
        <label>
          Version
          <Picker
            aria-label={"Version " + modeName}
            value={options?.version === item.version.id ? item.version.id : ""}
            onChange={(e) => adjust({ version: e.target.value })}
          >
            <option value="">
              Automatique ·{" "}
              {item.latest.id === item.state?.snapshot
                ? "synchro"
                : "copie la plus récente"}
            </option>
            {item.related.map((v, i) => (
              <option value={v.id} key={v.id}>
                #{item.related.length - i} · {versionTitle(v)}
              </option>
            ))}
          </Picker>
        </label>
      )}
      {!s.table ? (
        <Feedback data={item.data} subject={item.name} />
      ) : quality ? null : (
        <>
          <label>
            Tableau
            <Picker
              aria-label={"Tableau " + modeName}
              value={s.table.name}
              onChange={(e) =>
                adjust({ version: options?.version, table: e.target.value })
              }
            >
              {item.specs.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} · {number(t.rows.length)}
                </option>
              ))}
            </Picker>
          </label>
          {s.field ? (
            <label>
              Date
              <Picker
                aria-label={"Date " + modeName}
                value={s.field}
                onChange={(e) => select({ field: e.target.value })}
              >
                {s.table.fields.map((k) => (
                  <option key={k} value={k}>
                    {nice(k)} {nice(k) !== k ? "· " + k : ""}
                  </option>
                ))}
              </Picker>
            </label>
          ) : (
            <p>Ce tableau n’a pas de date exploitable.</p>
          )}
          {!!s.table.metrics.length && s.field && (
            <label>
              Mesure
              <Picker
                aria-label={"Mesure " + modeName}
                value={s.metric}
                onChange={(e) =>
                  select({ metric: e.target.value, mode: "mean" })
                }
              >
                <option value="">Nombre de lignes</option>
                {s.table.metrics.map((k) => (
                  <option key={k} value={k}>
                    {nice(k)}
                  </option>
                ))}
              </Picker>
            </label>
          )}
          {s.metric && (
            <label>
              Calcul
              <Picker
                aria-label={"Calcul " + modeName}
                value={s.mode}
                onChange={(e) => select({ mode: e.target.value })}
              >
                <option value="mean">Moyenne des valeurs</option>
                <option value="sum">Somme des valeurs</option>
              </Picker>
            </label>
          )}
        </>
      )}
      {item.version && (
        <small>Copie du {dateFR(item.version.created, true)}</small>
      )}
    </section>
  );
}
function Track({ item, selected, setCursor }) {
  const { cells, value, seen, skipped } = item.stats;
  const count = cells.length,
    step = 900 / count,
    cell = cells[selected];
  const low = Math.min(0, ...cells.map((c) => c.value ?? 0)),
    high = Math.max(0, ...cells.map((c) => c.value ?? 0));
  const y = (n) => 89 - 78 * ((n - low) / (high - low || 1)),
    x = (i) => (i + 0.5) * step;
  const showNotice = !item.series.field
    ? "Aucune date reconnue"
    : !item.series.points.length
      ? "Aucune date valide"
      : skipped
        ? "Aucune mesure renseignée"
        : "Aucune observation sur cette période";
  const gradient = "glow-" + item.mode;
  const missed = item.series.invalid + item.series.empty + item.series.excluded;
  return (
    <div className="ixTrack" style={{ "--tone": item.hue }}>
      <div className="ixLegend">
        {sourceName(item)}
        <span>{lineLabel(item)}</span>
        {item.series.field && (
          <small>
            {item.series.metric
              ? item.series.table.name
              : nice(item.series.field)}{" "}
            · {show(value)} sur la période
          </small>
        )}
      </div>
      <div
        className="ixPlot"
        onPointerMove={(e) => {
          if (e.pointerType !== "touch") setCursor(e, count);
        }}
        onClick={(e) => setCursor(e, count)}
      >
        {!item.data.tables ? (
          <Feedback data={item.data} subject={item.name} />
        ) : !seen ? (
          <span className="ixNoData">{showNotice}</span>
        ) : (
          <svg
            viewBox="0 0 900 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor={item.hue} />
                <stop offset="1" stopColor={item.hue} stopOpacity=".26" />
              </linearGradient>
            </defs>
            {[11, 50, 89].map((v) => (
              <path
                key={v}
                d={"M0 " + v + "H900"}
                stroke="currentColor"
                opacity=".14"
                strokeDasharray="3 6"
              />
            ))}
            <path
              d={"M0 " + y(0) + "H900"}
              opacity=".18"
              stroke="currentColor"
            />
            {cells.map((c, i) => {
              if (c.value == null) return null;
              const w = Math.min(80, step * 0.6),
                h = Math.abs(y(c.value) - y(0));
              return (
                <rect
                  key={i}
                  x={x(i) - w / 2}
                  y={Math.min(y(c.value), y(0)) - (h < 2 ? 1 : 0)}
                  width={w}
                  height={Math.max(h, 2)}
                  rx={Math.min(5, w / 3, h / 2)}
                  fill={i === selected ? item.hue : "url(#" + gradient + ")"}
                  opacity={i === selected ? 1 : 0.86}
                />
              );
            })}
            <rect
              x={selected * step}
              y="0"
              width={step}
              height="100"
              fill={item.hue}
              opacity=".08"
              rx="6"
            />
            <line
              x1={x(selected)}
              x2={x(selected)}
              y1="0"
              y2="100"
              stroke={item.hue}
              opacity=".84"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        {seen > 0 && (
          <small className="ixMax">
            {show(high)}
            {low < 0 ? " / " + show(low) : ""}
          </small>
        )}
      </div>
      <div className="ixNumber">
        <strong>{show(cell?.value)}</strong>
        <small>
          {cell?.value == null
            ? "Sans donnée"
            : number(cell.n) + (cell.n > 1 ? " lignes" : " ligne")}
        </small>
        {missed + skipped > 0 && (
          <small>
            {missed ? missed + " sans date valide" : ""}
            {missed && skipped ? " · " : ""}
            {skipped ? skipped + " sans valeur" : ""}
          </small>
        )}
      </div>
    </div>
  );
}
function Comparison({ items }) {
  const [preset, setPreset] = useState("30"),
    [manual, change] = useState({}),
    [cursor, set] = useState(null);
  const allSeries = items.map((x) => x.series);
  const range = periodFor(allSeries, preset, manual.from, manual.to);
  const groups = useMemo(
    () => buckets({ from: range.from, to: range.to }),
    [range.from, range.to],
  );
  const enriched = useMemo(
    () => items.map((i) => ({ ...i, stats: aggregate(i.series, groups) })),
    [items, groups],
  );
  const lastObserved = groups.findLastIndex((_, idx) =>
    enriched.some((i) => i.stats.cells[idx].n),
  );
  const selected =
    cursor == null
      ? Math.max(0, lastObserved)
      : Math.min(cursor, groups.length - 1);
  const current = groups[selected],
    available = enriched.filter((i) => i.stats.seen).length;
  const pending = items.some((i) => i.data.pending),
    skipped = items.some((i) => i.data.error);
  function choose(n) {
    setPreset(n);
    set(null);
  }
  function update(k, v) {
    change({ ...range, [k]: v });
    choose("custom");
  }
  function locate(e, count) {
    const box = (
      e.currentTarget.querySelector("svg") || e.currentTarget
    ).getBoundingClientRect();
    set(
      Math.min(
        count - 1,
        Math.max(0, Math.floor(((e.clientX - box.left) * count) / box.width)),
      ),
    );
  }
  const summary = (idx) =>
    enriched
      .map(
        (i) =>
          i.name +
          " " +
          (i.stats.cells[idx].value == null
            ? "sans donnée"
            : show(i.stats.cells[idx].value)),
      )
      .join(", ");
  return (
    <>
      <div className="ixPeriod">
        <div className="ixPresets" role="group" aria-label="Période commune">
          {[
            ["7", "7 jours"],
            ["30", "30 jours"],
            ["90", "90 jours"],
            ["365", "1 an"],
            ["all", "Tout"],
          ].map(([key, title]) => (
            <button
              key={key}
              onClick={() => choose(key)}
              aria-pressed={preset === key}
            >
              {title}
            </button>
          ))}
        </div>
        <div className="ixRange">
          {[
            ["from", "Du"],
            ["to", "Au"],
          ].map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                type="date"
                min="1000-01-01"
                max="9999-12-31"
                value={range[key]}
                onChange={(e) => update(key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </div>
      {!groups.length ? (
        <p role="alert">
          Choisis deux dates valides, de la plus ancienne à la plus récente.
        </p>
      ) : (
        <section className="ixChart ixSurface">
          <div className="ixTitle">
            <div>
              <h2>Activité comparée</h2>
              <p>
                {current.step === 1
                  ? "Par jour"
                  : "Par tranches de " + current.step + " jours"}{" "}
                · Échelles indépendantes
              </p>
            </div>
            <div className="ixSelected">
              <CalendarDays />
              {bandLabel(current)}
            </div>
          </div>
          {enriched.map((item) => (
            <Track key={item.id} {...{ item, selected, setCursor: locate }} />
          ))}
          <div className="ixSeek">
            <small>{displayDate(range.from)}</small>
            <input
              type="range"
              min="0"
              max={groups.length - 1}
              disabled={groups.length === 1}
              value={selected}
              aria-label="Parcourir les dates"
              aria-valuetext={bandLabel(current) + ". " + summary(selected)}
              onChange={(e) => set(Number(e.target.value))}
            />
            <small>{displayDate(range.to)}</small>
          </div>
          {!pending && available < 2 && (
            <p className="ixHint">
              {!available
                ? "Aucune série à afficher."
                : "Une seule série disponible."}{" "}
              Choisis une autre période ou vérifie les dates des tableaux.
            </p>
          )}
          {skipped && (
            <p className="ixHint">
              Comparaison partielle. Une copie n’a pas pu être lue.
            </p>
          )}
          <div className="ixFoot">
            <p>
              Survole une barre, touche le graphique ou déplace le curseur. Un
              tiret indique une valeur absente. Un zéro vient des données.
            </p>
          </div>
          <details className="ixDetails">
            <summary>
              Consulter les valeurs en tableau <ChevronDown />
            </summary>
            <div
              className="ixScroll"
              tabIndex={0}
              role="region"
              aria-label="Tableau des séries"
            >
              <table>
                <thead>
                  <tr>
                    <th>Période</th>
                    {items.map((i) => (
                      <th key={i.id}>
                        {i.name}
                        <small>{lineLabel(i)}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g, idx) => (
                    <tr
                      key={g.from}
                      className={idx === selected ? "isSelected" : ""}
                    >
                      <th scope="row">
                        <button onClick={() => set(idx)}>{bandLabel(g)}</button>
                      </th>
                      {enriched.map((i) => (
                        <td key={i.id}>{show(i.stats.cells[idx].value)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      )}
      <details className="ixDetails ixMethod">
        <summary>
          Comment lire ces séries ? <ChevronDown />
        </summary>
        <p>
          Les séries comptent les lignes datées de chaque tableau, doublons
          compris. Les dates civiles restent celles du fichier. Les horodatages
          avec fuseau sont convertis à l’heure de Paris. Les tranches commencent
          à la date choisie et la dernière peut être plus courte.
        </p>
        <p>
          Les lignes sans date valide sont comptées sur la copie entière et
          exclues. Les calculs numériques ignorent les valeurs absentes ou non
          numériques de la période. La moyenne porte sur les lignes renseignées.
          Les hauteurs ne se comparent qu’au sein d’une même série.
        </p>
        <p>
          Folio situe les projets par date de premier ou dernier échange. Ses
          durées cumulées ne sont pas réparties entre les jours. Les tableaux
          Impressions et Journal de STI3D sont consultés séparément. Leurs
          lignes peuvent inclure des tâches en cours ou annulées.
        </p>
      </details>
    </>
  );
}
const issueIcons = {
  absent: ListFilter,
  stale: CloudOff,
  failed: TriangleAlert,
  duplicate: Copy,
  invalid: CalendarX2,
  spread: ChartSpline,
};
function Quality({ items, connection, refresh, running }) {
  const [site, select] = useState(""),
    [kind, filter] = useState(""),
    [limit, more] = useState(12);
  const issues = items.flatMap((i) => {
    const failures = checkSync(i.state, connection?.last?.[i.mode]);
    if (i.data.error)
      failures.push({
        kind: "failed",
        title: "Copie indisponible",
        reason:
          "Impossible d’analyser cette version. Réessaie ou sélectionne une autre copie.",
      });
    return [...failures, ...i.issues].map((a) => ({
      ...a,
      item: i,
    }));
  });
  const shown = issues.filter(
    (x) => (!site || x.item.id === site) && (!kind || x.kind === kind),
  );
  const pending = items.some((i) => i.data.pending);
  return (
    <>
      <div className="ixSummary">
        {items.map((i) => (
          <button
            key={i.id}
            style={{ "--tone": i.hue }}
            aria-pressed={site === i.id}
            onClick={() => {
              select(site === i.id ? "" : i.id);
              more(12);
            }}
          >
            {sourceName(i)}
            <strong>
              {i.data.pending
                ? "…"
                : issues.filter((x) => x.item.id === i.id).length}
            </strong>
            <small>
              {i.state?.checked
                ? "Contrôle du " + dateFR(i.state.checked, true)
                : "Aucun contrôle reçu"}
            </small>
          </button>
        ))}
      </div>
      <section className="ixSurface ixQuality">
        <div className="ixTitle">
          <div>
            <h2>Points à vérifier</h2>
            <p role="status">
              {pending
                ? "Analyse en cours…"
                : shown.length +
                  " résultat" +
                  (shown.length > 1 ? "s" : "") +
                  " sur " +
                  issues.length}
              {connection?.paused ? " · Passerelle en pause" : ""}
            </p>
          </div>
          <div className="ixTools">
            <Picker
              aria-label="Type d’anomalie"
              value={kind}
              onChange={(e) => {
                filter(e.target.value);
                more(12);
              }}
            >
              <option value="">Tous les types</option>
              {Object.entries(issueNames).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Picker>
            <button
              className="bordered"
              onClick={refresh}
              disabled={running || connection?.paused}
            >
              <RefreshCw className={running ? "spin" : ""} />
              {connection ? "Synchroniser" : "Actualiser"}
            </button>
          </div>
        </div>
        {shown
          .slice(0, limit)
          .map(({ kind, item, title, table, reason }, index) => {
            const Icon = issueIcons[kind];
            return (
              <article className="ixProblem" key={index}>
                <Icon aria-hidden="true" />
                <div>
                  <small>
                    {item.name}
                    {table ? " · " + table : ""} · {issueNames[kind]}
                  </small>
                  <h3>{title}</h3>
                  <p>{reason}</p>
                </div>
              </article>
            );
          })}
        {!pending && !shown.length && (
          <p className="ixEmpty">
            <Check />
            {site || kind
              ? "Aucun résultat avec ces filtres."
              : "Aucun signal détecté par les contrôles disponibles."}
          </p>
        )}
        {shown.length > limit && (
          <button className="bordered" onClick={() => more(limit + 12)}>
            Voir la suite
          </button>
        )}
      </section>
      <details className="ixDetails ixMethod">
        <summary>
          Quelles règles sont appliquées ? <ChevronDown />
        </summary>
        <p>
          Le contrôle de la passerelle concerne la synchronisation en direct,
          même si tu consultes une ancienne copie. L’alerte apparaît après une
          heure sans vérification réussie. La date de modification peut être
          bien plus ancienne.
        </p>
        <p>
          Les autres contrôles portent sur tous les tableaux des versions
          choisies. Ils signalent les répétitions exactes, les clés réutilisées
          et les dates manquantes ou invalides dans la première colonne de date
          reconnue. Les numéros de ligne suivent l’ordre de la copie.
        </p>
        <p>
          À partir de huit jours renseignés par tableau, Néora compare les
          nombres de lignes par jour. Les bornes sont les premier et troisième
          quartiles, étendus de 1,5 fois leur écart. Ni les jours absents ni les
          valeurs de santé ne participent au calcul. Aucun changement
          automatique.
        </p>
      </details>
    </>
  );
}
export function Insights({
  panel,
  versions,
  sync,
  connection,
  refresh,
  running,
}) {
  const [choices, update] = useState({});
  const items = [
    useSeries(sources[0], versions, sync, choices.body, panel),
    useSeries(sources[1], versions, sync, choices.folio, panel),
    useSeries(sources[2], versions, sync, choices.sti, panel),
  ];
  const stale = items.filter(
    (i) => checkSync(i.state, connection?.last?.[i.mode]).length,
  );
  const changed = items.filter(
    (i) => i.version && i.version.id !== i.state?.snapshot,
  );
  const quality = panel === "quality";
  const kpis = panel === "kpis";
  return (
    <section className="ixWrap">
      <details className="ixSettings ixDetails">
        <summary>
          <SlidersHorizontal />
          <span>
            {quality || kpis ? "Copies analysées" : "Choisir les séries"}
            <small>
              {changed.length
                ? "Version choisie ou import manuel · " +
                  changed.map((i) => i.name).join(", ")
                : items.every((i) => i.version)
                  ? "Dernières copies synchronisées"
                  : "Dernières copies disponibles"}
            </small>
          </span>
          <ChevronDown />
        </summary>
        <div className="ixOptions">
          {items.map((item) => (
            <Chooser
              key={item.id}
              item={item}
              options={choices[item.mode]}
              adjust={(opt) =>
                update((prev) => ({ ...prev, [item.mode]: opt }))
              }
              quality={quality || kpis}
            />
          ))}
        </div>
      </details>
      {!quality && (!!stale.length || connection?.paused) && (
        <p className="ixNotice">
          {connection?.paused ? "Passerelle en pause. " : ""}
          {stale.length
            ? "Synchronisation à vérifier pour " +
              stale.map((i) => i.name).join(", ") +
              ". "
            : ""}
          Seules les copies disponibles sont affichées.
        </p>
      )}
      {kpis ? (
        <Indicators {...{ items, connection, refresh, running }} />
      ) : quality ? (
        <Quality {...{ items, connection, refresh, running }} />
      ) : (
        <Comparison items={items} />
      )}
    </section>
  );
}
