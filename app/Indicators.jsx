"use client";
import { useMemo, useState } from "react";
import { ChevronDown, RefreshCw, Clock3 } from "lucide-react";
import { Feedback } from "./versions";
import { displayDate, periodFor, today } from "./trends.mjs";
import { indicators } from "./kpis.mjs";
import { checkSync } from "./signals.mjs";

const stamp = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Paris",
});
const formatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
function format(value, unit = "") {
  if (value == null || !Number.isFinite(value)) return "—";
  if (unit === "s" || unit === "min") {
    const minutes = Math.round(unit === "s" ? value / 60 : value);
    if (value > 0 && !minutes) return "< 1 min";
    if (minutes < 60) return minutes + " min";
    return (
      formatter.format(Math.floor(minutes / 60)) +
      " h" +
      (minutes % 60 ? " " + String(minutes % 60).padStart(2, "0") : "")
    );
  }
  if (unit === "g" && value >= 1000)
    return (
      (value / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 3 }) +
      " kg"
    );
  return (
    (value > 0 && value < 0.05 ? "< 0,1" : formatter.format(value)) +
    (unit ? " " + unit : "")
  );
}
function interval(p) {
  return p.from === p.to
    ? displayDate(p.from)
    : displayDate(p.from, p.from.slice(0, 4) !== p.to.slice(0, 4)) +
        " – " +
        displayDate(p.to);
}
function Histogram({ report }) {
  const { main, points } = report;
  const top =
    main.unit === "%" ? 100 : Math.max(...points.map((p) => p.value ?? 0), 1);
  return (
    <div className="kpPlot" aria-hidden="true">
      {main.value == null ? (
        <small>Aucune mesure sur la période</small>
      ) : (
        points.map((p, i) => (
          <span
            key={p.from}
            title={interval(p) + " · " + format(p.value, main.unit)}
            style={{ "--h": (100 * p.value) / top + "%", "--i": i }}
            className={p.value == null ? "gap" : p.value === 0 ? "zero" : ""}
          />
        ))
      )}
    </div>
  );
}
function MetricList({ entries }) {
  return (
    <dl className="kpMetrics">
      {entries.map(({ label, value, unit, note }) => (
        <div key={label}>
          <dt>
            {label}
            {note && <small>{note}</small>}
          </dt>
          <dd>{format(value, unit)}</dd>
        </div>
      ))}
    </dl>
  );
}
function SourceReport({ item, preset, now, connection }) {
  const { data, mode, state, version, name, img, Icon, hue } = item;
  const report = useMemo(
    () => (data.tables ? indicators(mode, data.tables, preset, now) : null),
    [data.tables, mode, preset, now],
  );
  const live = state?.snapshot && state.snapshot === version?.id;
  const warning = checkSync(state, connection?.last?.[mode])[0];
  const { main, metrics, points, extra, scope, extraScope, method, skipped } =
    report || {};
  return (
    <article className="kpSource" style={{ "--tone": hue }} aria-label={name}>
      <div>
        <span
          className="kpMoon"
          aria-hidden="true"
          style={{ "--icon": "url(/" + img + ".png)" }}
        />
        <h2>
          <Icon aria-hidden="true" />
          {name}
        </h2>
        <small className={"kpStamp" + (warning || !live ? " attention" : "")}>
          <Clock3 aria-hidden="true" />
          {live
            ? "Vérifié le " + stamp.format(state.checked)
            : version
              ? "Copie du " + stamp.format(version.created)
              : "En attente"}
        </small>
      </div>
      {warning && <p className="kpWarning">{warning.title}</p>}
      {!report ? (
        <div className="kpEmpty">
          <Feedback data={data} subject={name} />
        </div>
      ) : (
        <>
          <div className="kpFocus" key={preset + version.id}>
            <h3>{main.label}</h3>
            <div className="kpBig">
              <strong>
                {mode === "body" && main.value != null
                  ? format(Math.round(main.value))
                  : format(main.value, main.unit)}
              </strong>
              {main.note && <small>{main.note}</small>}
            </div>
            <Histogram report={report} />
          </div>
          <div className="kpScope">{scope || "Sur la période"}</div>
          <MetricList entries={metrics} />
          <details className="ixDetails kpMore">
            <summary>
              Voir le détail <ChevronDown aria-hidden="true" />
            </summary>
            <div className="kpScope">
              {extraScope || scope || "Sur la période"}
            </div>
            <MetricList entries={extra} />
            <p>{method}</p>
            {skipped > 0 && (
              <p>Lignes écartées pour doublon ou clé manquante · {skipped}</p>
            )}
            <p>
              Copie enregistrée le {stamp.format(version.created)}.{" "}
              {state?.checked &&
                "Dernier contrôle réussi le " +
                  stamp.format(state.checked) +
                  "."}
            </p>
            {main.value !== null && (
              <table>
                <caption>{main.label}</caption>
                <thead>
                  <tr>
                    <th>Période</th>
                    <th>Valeur</th>
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.from}>
                      <th scope="row">{interval(p)}</th>
                      <td>{format(p.value, main.unit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </details>
        </>
      )}
    </article>
  );
}
export function Indicators({ items, connection, refresh, running }) {
  const [preset, setPreset] = useState("30");
  const now = today();
  const { from } = periodFor([], preset, null, null, now);
  return (
    <>
      <div className="kpBar">
        <div
          role="group"
          aria-label="Période des indicateurs"
          className="ixPresets"
        >
          {["7", "30", "90", "all"].map((n) => (
            <button
              key={n}
              aria-pressed={preset === n}
              onClick={() => setPreset(n)}
            >
              {n === "all" ? "Tout" : n + " jours"}
            </button>
          ))}
        </div>
        <small role="status">
          {preset === "all"
            ? "Jusqu’au " + displayDate(now)
            : displayDate(from, from.slice(0, 4) !== now.slice(0, 4)) +
              " – " +
              displayDate(now)}
        </small>
        <button className="bordered" onClick={refresh} disabled={running}>
          <RefreshCw aria-hidden="true" className={running ? "spin" : ""} />
          {running
            ? "Actualisation…"
            : connection && !connection.paused
              ? "Synchroniser"
              : "Actualiser"}
        </button>
      </div>
      <div className="kpSources">
        {items.map((item) => (
          <SourceReport key={item.id} {...{ item, preset, now, connection }} />
        ))}
      </div>
      <p className="kpHint">
        Heure de Paris · Les barres suivent la période, avec une échelle par
        site. Un tiret indique une valeur indisponible. Les inventaires couvrent
        la copie entière.
      </p>
    </>
  );
}
