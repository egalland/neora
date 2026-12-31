"use client";
import React, { useState, useMemo, useDeferredValue } from "react";
import {
  History,
  ChevronDown,
  Search,
  Plus,
  Minus,
  PencilLine,
  Rows3,
} from "lucide-react";
import { useCopy, Feedback, versionTitle } from "./versions";
import { compareTables } from "./difference.mjs";
import { Picker, number, clean, sum } from "./shared";
import { dayOf, nice } from "./trends.mjs";

const kinds = {
  added: ["Ajout", Plus],
  removed: ["Retrait", Minus],
  modified: ["Modification", PencilLine],
};
function ref(v, all) {
  return "#" + (all.length - all.indexOf(v)) + " · " + v.label;
}
function cell(row, key) {
  if (!row || !Object.hasOwn(row, key)) return <em>Absent</em>;
  if (row[key] === "") return <em>Texte vide</em>;
  return <pre>{JSON.stringify(row[key], null, 2)}</pre>;
}
function Change({ entry }) {
  const { table, kind, before, after, fields, identity } = entry;
  const [open, toggle] = useState(false);
  const row = after ?? before;
  const label = [
    row.name,
    row.title,
    row.nom,
    row.titre,
    row.logDate,
    row.date,
    row.label,
    row.k,
    identity,
  ].find((v) => typeof v === "string" && v.trim());
  const [word, Icon] = kinds[kind];
  const keys = fields.length ? fields : Object.keys(row);
  return (
    <details
      className={"ixDiff " + kind}
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>
        <span className="ixKind">
          <Icon />
          {word}
        </span>
        <span className="ixWhat">
          <b>{label || "Ligne sans libellé"}</b>
          <small>
            {table}
            {identity ? " · " + identity : ""}
          </small>
        </span>
        <span className="ixFields">
          {keys.slice(0, 4).map(nice).join(", ")}
          {keys.length > 4 ? " + " + (keys.length - 4) : ""}
        </span>
        <ChevronDown />
      </summary>
      {open && (
        <div className="ixVals">
          {!keys.length && <p>Ligne vide.</p>}
          {keys.map((k) => (
            <div key={k}>
              <b>
                {nice(k) || "Champ sans nom"}
                {nice(k) !== k && <small>{k}</small>}
              </b>
              <div>
                <small>Avant</small>
                {cell(before, k)}
              </div>
              <div>
                <small>Après</small>
                {cell(after, k)}
              </div>
            </div>
          ))}
        </div>
      )}
    </details>
  );
}
function Diff({ left, right }) {
  const a = useCopy(left.id),
    b = useCopy(right.id);
  const [kind, pick] = useState(""),
    [query, search] = useState(""),
    [table, choose] = useState(""),
    [page, move] = useState(0);
  const value = useDeferredValue(clean(query.trim()));
  const diff = useMemo(
    () => (a.tables && b.tables ? compareTables(a.tables, b.tables) : null),
    [a.tables, b.tables],
  );
  const selected = diff?.tables.find((x) => x.name === table);
  const changes = useMemo(
    () =>
      diff?.changes.filter(
        (x) =>
          (!table || x.table === table) &&
          (!kind || x.kind === kind) &&
          (!value ||
            clean(
              x.table +
                " " +
                (x.fields.length ? x.fields : Object.keys(x.after ?? x.before))
                  .map(nice)
                  .join(" ") +
                " " +
                JSON.stringify(x.before) +
                " " +
                JSON.stringify(x.after),
            ).includes(value)),
      ) || [],
    [diff, table, kind, value],
  );
  const counts = useMemo(
    () =>
      Object.keys(kinds).map((k) =>
        (selected ? [selected] : diff?.tables || []).reduce(
          (n, t) => n + t[k],
          0,
        ),
      ),
    [diff, selected],
  );
  if (!diff)
    return (
      <div className="ixEmpty">
        <Feedback data={a} subject="la version de départ" />
        <Feedback data={b} subject="la version d’arrivée" />
      </div>
    );
  const structures = diff.tables.filter(
    (t) =>
      (!table || table === t.name) && (t.before === null || t.after === null),
  );
  const pages = Math.max(1, Math.ceil(changes.length / 15)),
    pos = Math.min(page, pages - 1);
  return (
    <>
      <div className="ixCounters">
        {Object.entries(kinds).map(([k, [label, Icon]], i) => (
          <button
            key={k}
            className={k}
            aria-pressed={kind === k}
            onClick={() => {
              pick(kind === k ? "" : k);
              move(0);
            }}
          >
            <Icon />
            {label}
            {counts[i] !== 1 ? "s" : ""} <b>{number(counts[i])}</b>
          </button>
        ))}
      </div>
      <div className="ixDiffFilters">
        <Picker
          value={table}
          aria-label="Filtrer par tableau"
          onChange={(e) => {
            choose(e.target.value);
            move(0);
          }}
        >
          <option value="">Tous les tableaux</option>
          {diff.tables.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name} · {number(t.added + t.removed + t.modified)}
            </option>
          ))}
        </Picker>
        <label className="search">
          <Search />
          <input
            type="search"
            aria-label="Rechercher un changement"
            placeholder="Rechercher un champ ou une valeur…"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              move(0);
            }}
          />
        </label>
        {(kind || table || query) && (
          <button
            className="link"
            onClick={() => {
              pick("");
              choose("");
              search("");
              move(0);
            }}
          >
            Effacer les filtres
          </button>
        )}
      </div>
      <p className="ixMeta" role="status">
        {number(changes.length)} changement{changes.length !== 1 ? "s" : ""} de
        ligne{changes.length !== 1 ? "s" : ""}
        {selected?.key
          ? " · Clé utilisée si unique dans les deux copies · " + selected.key
          : ""}
      </p>
      {structures.map((t) => (
        <p className="ixMeta" key={t.name}>
          {t.before === null ? "Nouveau tableau" : "Tableau retiré"} · {t.name}
        </p>
      ))}
      {changes.slice(pos * 15, pos * 15 + 15).map((entry, i) => (
        <Change
          key={
            entry.table + "-" + entry.kind + "-" + diff.changes.indexOf(entry)
          }
          entry={entry}
        />
      ))}
      {!changes.length && (
        <p className="ixEmpty">
          {kind || table || query
            ? "Aucune ligne ne correspond aux filtres."
            : structures.length
              ? "Aucun changement de ligne."
              : "Ces versions contiennent les mêmes lignes."}
        </p>
      )}
      {pages > 1 && (
        <div className="pager">
          <button disabled={pos === 0} onClick={() => move(pos - 1)}>
            Précédent
          </button>
          <span>
            {pos + 1} / {pages}
          </span>
          <button disabled={pos === pages - 1} onClick={() => move(pos + 1)}>
            Suivant
          </button>
        </div>
      )}
      <p className="ixMeta">
        Les lignes sont associées par identifiant unique. Sans clé fiable, les
        contenus identiques sont rapprochés et les autres sont comptés comme des
        ajouts ou des retraits. Le tri seul ne crée pas de modification.
      </p>
    </>
  );
}
function Versions({ versions, consult, loading }) {
  const [from, start] = useState(""),
    [to, end] = useState(""),
    [before, pickBefore] = useState(""),
    [after, pickAfter] = useState(""),
    [limit, more] = useState(8);
  const filtered = versions.filter((v) => {
    const d = dayOf(v.created);
    return (!from || d >= from) && (!to || d <= to);
  });
  const right = filtered.find((v) => v.id === after) || filtered[0],
    rightAt = filtered.indexOf(right);
  const older = filtered.slice(rightAt + 1);
  const left = older.find((v) => v.id === before) || older[0];
  function reset() {
    pickBefore("");
    pickAfter("");
    more(8);
  }
  return (
    <>
      <div className="ixHistoryBar">
        <div className="ixRange">
          <label>
            Du
            <input
              type="date"
              aria-label="Versions du"
              value={from}
              onChange={(e) => {
                start(e.target.value);
                reset();
              }}
            />
          </label>
          <label>
            Au
            <input
              type="date"
              aria-label="Versions au"
              value={to}
              onChange={(e) => {
                end(e.target.value);
                reset();
              }}
            />
          </label>
        </div>
        {(from || to) && (
          <button
            className="link"
            onClick={() => {
              start("");
              end("");
              reset();
            }}
          >
            Toutes les dates
          </button>
        )}
        <small>
          {filtered.length} sur {versions.length} · Dates des copies à Paris
        </small>
      </div>
      {!!from && !!to && from > to ? (
        <p role="alert">
          La date de début doit précéder ou égaler la date de fin.
        </p>
      ) : !filtered.length ? (
        <p className="ixEmpty">
          {versions.length
            ? "Aucune version dans cet intervalle."
            : "Aucune copie enregistrée pour cette source."}
        </p>
      ) : (
        <>
          <section className="ixSurface ixHistory">
            <h2>Changements entre versions</h2>
            {left ? (
              <>
                <div className="ixPair">
                  <label>
                    Avant
                    <Picker
                      aria-label="Version de départ"
                      value={left.id}
                      onChange={(e) => pickBefore(e.target.value)}
                    >
                      {older.map((v) => (
                        <option key={v.id} value={v.id}>
                          #{versions.length - versions.indexOf(v)} ·{" "}
                          {versionTitle(v)}
                        </option>
                      ))}
                    </Picker>
                  </label>
                  <label>
                    Après
                    <Picker
                      aria-label="Version d’arrivée"
                      value={right.id}
                      onChange={(e) => {
                        pickAfter(e.target.value);
                        pickBefore("");
                      }}
                    >
                      {filtered.slice(0, -1).map((v) => (
                        <option key={v.id} value={v.id}>
                          #{versions.length - versions.indexOf(v)} ·{" "}
                          {versionTitle(v)}
                        </option>
                      ))}
                    </Picker>
                  </label>
                </div>
                <Diff key={left.id + right.id} {...{ left, right }} />
              </>
            ) : (
              <p className="ixEmpty">
                {versions.length > 1
                  ? "Élargis les dates pour inclure deux versions."
                  : "Une seule copie enregistrée. Les changements apparaîtront à la prochaine version distincte."}
              </p>
            )}
          </section>
          <section className="ixLog">
            <h2>Chronologie des copies</h2>
            {filtered.slice(0, limit).map((v, i) => (
              <article
                key={v.id}
                className={right === v || left === v ? "highlight" : ""}
              >
                <History />
                <div>
                  <b>{ref(v, versions)}</b>
                  <p>
                    {new Date(v.created).toLocaleString("fr-FR", {
                      dateStyle: "medium",
                      timeStyle: "medium",
                      timeZone: "Europe/Paris",
                    })}{" "}
                    · {number(sum(v.counts))} lignes
                  </p>
                </div>
                <div className="ixTools">
                  {i < filtered.length - 1 && (
                    <button
                      className="link"
                      onClick={() => {
                        pickAfter(v.id);
                        pickBefore(filtered[i + 1].id);
                        document
                          .querySelector(".ixHistory")
                          ?.scrollIntoView({ block: "start" });
                      }}
                    >
                      Comparer à la précédente
                    </button>
                  )}
                  <button
                    className="bordered"
                    disabled={!!loading}
                    onClick={() => consult(v)}
                  >
                    Consulter
                  </button>
                </div>
              </article>
            ))}
            {filtered.length > limit && (
              <button className="bordered" onClick={() => more(limit + 12)}>
                Voir les versions précédentes
              </button>
            )}
          </section>
        </>
      )}
    </>
  );
}
export function Chronology({ initial, versions, library, consult, loading }) {
  const [site, select] = useState(initial);
  const items = library
    .filter((x) => x.id === site || versions.some((v) => v.site === x.id))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const groups = versions.filter((v) => v.site === site);
  return (
    <div className="ixWrap">
      <div className="ixBySite">
        <Rows3 />
        <label>
          Source
          <Picker
            value={site}
            aria-label="Source de l’historique"
            onChange={(e) => select(e.target.value)}
          >
            {items.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({versions.filter((v) => v.site === s.id).length})
              </option>
            ))}
          </Picker>
        </label>
      </div>
      <Versions
        key={site}
        versions={groups}
        consult={consult}
        loading={loading}
      />
    </div>
  );
}
