"use client";
import { SyncStrip } from "./Cosmos";
import { InsightTabs, Insights } from "./Insights";
import { Chronology } from "./Chronology";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  RefreshCw,
  FileUp,
  Download,
  Save,
  Trash2,
  History,
  Plus,
  Pencil,
  Search,
  ShieldCheck,
  Plug,
  Check,
} from "lucide-react";
import {
  dataView,
  writeView,
  api,
  download,
  clean,
  dateFR,
  number,
  sum,
  src,
  types,
  Modal,
  Picker,
} from "./shared";
import { parseFile, normalize, toCSV } from "./formats.mjs";
function bridge(source) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const end = () => {
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    const onMessage = (e) => {
      if (
        e.origin !== location.origin ||
        e.source !== window ||
        e.data?.type !== "atlas:result" ||
        e.data.id !== id ||
        e.data.source !== source
      )
        return;
      end();
      if (e.data.error) reject(Error(e.data.error));
      else resolve(e.data.data);
    };
    const timer = setTimeout(() => {
      end();
      reject(
        Error(
          "Délai dépassé. Vérifie que le site est ouvert dans ce navigateur.",
        ),
      );
    }, 55000);
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "atlas:read", source, id }, location.origin);
  });
}
function RowForm({ item, onSave, onClose, onRemove }) {
  const [raw, setRaw] = useState(false),
    [value, setValue] = useState(JSON.stringify(item.row, null, 2)),
    [err, setErr] = useState(""),
    [object, setObject] = useState(item.row);
  function check() {
    try {
      const data = raw ? JSON.parse(value) : object;
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !Object.keys(data).length
      )
        throw Error("Ajoute au moins un champ.");
      normalize([data]);
      setErr("");
      return data;
    } catch {
      setErr("Vérifie les champs et le format JSON.");
      return null;
    }
  }
  const update = (k, v) => setObject((old) => ({ ...old, [k]: v }));
  return (
    <Modal
      title={item.index == null ? "Ajouter une ligne" : "Modifier la ligne"}
      close={onClose}
      wide
    >
      <div className="subhead">
        <p>Changements dans la copie Néora</p>
        <button
          className="link"
          onClick={() => {
            const data = check();
            if (!data) return;
            setObject(data);
            setValue(JSON.stringify(data, null, 2));
            setRaw(!raw);
          }}
        >
          {raw ? "Formulaire" : "Éditer en JSON"}
        </button>
      </div>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const o = check();
          if (o) onSave(o);
        }}
      >
        {raw ? (
          <textarea
            className="raw"
            rows={12}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        ) : (
          <div className="editFields">
            {Object.entries(object).map(([k, v]) => (
              <label key={k}>
                {k}
                {typeof v === "string" ? (
                  <textarea
                    rows={v.length > 65 ? 3 : 1}
                    value={v}
                    onChange={(e) => update(k, e.target.value)}
                  />
                ) : typeof v === "number" ? (
                  <input
                    type="number"
                    step="any"
                    defaultValue={v}
                    required
                    onChange={(e) => update(k, Number(e.target.value))}
                  />
                ) : typeof v === "boolean" ? (
                  <Picker
                    value={String(v)}
                    onChange={(e) => update(k, e.target.value === "true")}
                  >
                    <option value="true">Oui</option>
                    <option value="false">Non</option>
                  </Picker>
                ) : (
                  <textarea
                    rows="2"
                    readOnly
                    value={JSON.stringify(v)}
                    title="Modifiable en JSON"
                  />
                )}
              </label>
            ))}
          </div>
        )}
        {err && <p role="alert">{err}</p>}
        <div className="actions">
          {item.index != null && (
            <button type="button" className="danger" onClick={onRemove}>
              <Trash2 />
              Retirer de la copie
            </button>
          )}
          <button className="primary">
            <Check />
            Appliquer
          </button>
        </div>
      </form>
    </Modal>
  );
}
const details = {
  body: "Dans BodyOS, télécharge ton suivi en JSON ou le journal CSV. Les tableaux peuvent contenir des données de santé.",
  sti: "Dans STI3D, choisis « Exporter tout ». Néora lit le catalogue, les bobines, les impressions et le journal du fichier .strate, sans pièces jointes.",
  folio:
    "Lis le catalogue Folio ou importe le CSV des projets. La sauvegarde folio-1 contient les ajouts et préférences du navigateur.",
  generic:
    "Importe un fichier JSON ou CSV de ce site, ou crée un tableau de notes.",
};
const links = {
  body: [
    ["Export JSON", "/api/bodyos?export=json"],
    ["Journal CSV", "/api/bodyos?export=csv"],
  ],
  sti: [
    ["Collection", "/#collection"],
    ["Journal", "/#journal"],
    ["Stock", "/#stock"],
  ],
  folio: [["Séances", "/temps.html"]],
};
const out = { target: "_blank", rel: "noreferrer noopener" };
function describe(v) {
  return v === null
    ? "null"
    : typeof v === "object"
      ? JSON.stringify(v)
      : String(v ?? "");
}
function allowLeave() {
  return (
    !window.atlasDirty ||
    window.confirm("Abandonner les changements non enregistrés ?")
  );
}
export function DataView({
  initial,
  library,
  versions,
  setVersions,
  tell,
  connection,
  sync,
  refresh,
  running,
}) {
  const [id, setId] = useState(initial || "demo-body"),
    [tables, setTables] = useState(null),
    [tab, setTab] = useState(""),
    [filter, setFilter] = useState(""),
    [page, setPage] = useState(0),
    [dirty, setDirty] = useState(false),
    [loading, setLoading] = useState(""),
    [err, setErr] = useState(""),
    [editing, setEditing] = useState(null),
    [label, setLabel] = useState(""),
    [selected, setSelected] = useState(""),
    [connected, setConnected] = useState(false);
  const picker = useRef();
  const [panel, changePanel] = useState(() => dataView() || "copies");
  function setPanel(view) {
    writeView(view);
    changePanel(view);
  }
  useEffect(() => {
    const onHash = () => {
      const v = dataView();
      if (v) changePanel(v);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  function consult(v) {
    if (!allowLeave()) return;
    run("Chargement…", async () => {
      const tables = normalize(await api("?id=" + encodeURIComponent(v.id)));
      setId(v.site);
      show(tables, v.label, v.id);
      setPanel("copies");
    });
  }
  const site = library.find((s) => s.id === id) || library[0],
    source = src(site);
  const history = versions.filter((v) => v.site === site.id);
  const options = useMemo(
    () => library.slice().sort((a, b) => a.name.localeCompare(b.name, "fr")),
    [library],
  );
  const rows = useMemo(() => tables?.[tab] || [], [tables, tab]);
  const count = tables
    ? Object.values(tables).reduce((a, r) => a + r.length, 0)
    : 0;
  const columns = useMemo(() => {
    let keys = new Set();
    for (const r of rows) {
      for (const k of Object.keys(r)) keys.add(k);
      if (keys.size > 48) break;
    }
    const index = (x) =>
      [
        "name",
        "nom",
        "title",
        "date",
        "day",
        "logDate",
        "material",
        "brand",
        "colorName",
        "category",
        "status",
        "place",
        "cat",
        "tags",
        "remaining",
        "weight",
        "note",
      ].indexOf(x);
    return [...keys].sort(
      (a, b) =>
        (index(a) === -1 ? 100 : index(a)) - (index(b) === -1 ? 100 : index(b)),
    );
  }, [rows]);
  const matches = useMemo(
    () =>
      rows
        .map((r, i) => i)
        .filter(
          (i) =>
            !filter || clean(JSON.stringify(rows[i])).includes(clean(filter)),
        ),
    [rows, filter],
  );
  const pages = Math.max(1, Math.ceil(matches.length / 20)),
    pos = Math.min(page, pages - 1);
  useEffect(() => {
    const handle = (e) => {
      if (
        e.origin === location.origin &&
        e.source === window &&
        e.data?.type === "atlas:ready"
      )
        setConnected(true);
    };
    window.addEventListener("message", handle);
    window.postMessage({ type: "atlas:ping" }, location.origin);
    const warn = (e) => {
      if (window.atlasDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("message", handle);
      window.removeEventListener("beforeunload", warn);
      window.atlasDirty = false;
    };
  }, []);
  function mark(flag) {
    window.atlasDirty = flag;
    setDirty(flag);
  }
  function switchTab(t) {
    setTab(t);
    setFilter("");
    setPage(0);
  }
  function show(t, l, key = "") {
    setTables(t);
    setLabel(l.slice(0, 100));
    setSelected(key);
    switchTab(
      t ? Object.keys(t).find((k) => t[k].length) || Object.keys(t)[0] : "",
    );
    mark(Boolean(t && !key));
    setErr("");
  }
  async function run(status, job) {
    setErr("");
    setLoading(status);
    try {
      await job();
    } catch (e) {
      setErr(e.message || "Lecture impossible.");
    } finally {
      setLoading("");
    }
  }
  function read(fromFile, addon = false) {
    if (!allowLeave()) return;
    run(addon ? "En attente de ton accord…" : "Lecture en cours…", async () => {
      const t = fromFile
        ? await parseFile(fromFile, source)
        : normalize(
            addon ? await bridge(source) : await api("?read=folio"),
            source,
          );
      show(
        t,
        fromFile ? fromFile.name : site.name + " · " + dateFR(Date.now(), true),
      );
    });
  }
  async function save() {
    if (!label.trim()) {
      setErr("Indique un nom de version.");
      return;
    }
    await run("Enregistrement…", async () => {
      const v = await api("", { action: "save", site: site.id, label, tables });
      setVersions([v, ...versions]);
      setSelected(v.id);
      mark(false);
      tell("Nouvelle version enregistrée");
    });
  }
  const load = consult;
  const remove = (v) => {
    if (v.id === selected && !allowLeave()) return;
    if (
      confirm(
        "Supprimer définitivement la version « " +
          v.label +
          " » du " +
          dateFR(v.created, true) +
          " dans Néora ? Le site d’origine reste intact.",
      )
    )
      run("Suppression…", async () => {
        await api("", { action: "remove", id: v.id, confirm: v.id });
        setVersions(versions.filter((x) => x.id !== v.id));
        if (selected === v.id) show(null, "");
        tell("Version supprimée");
      });
  };
  function change(o) {
    const bb = rows.slice();
    if (o == null) bb.splice(editing.index, 1);
    else if (editing.index == null) {
      bb.unshift(o);
      setPage(0);
      setFilter("");
    } else bb[editing.index] = o;
    setTables({ ...tables, [tab]: bb });
    setEditing(null);
    mark(true);
  }
  function add() {
    setEditing({
      row: columns.length
        ? Object.fromEntries(columns.slice(0, 50).map((k) => [k, ""]))
        : { Titre: "", Note: "" },
    });
  }
  function csv() {
    try {
      download(
        site.name + "-" + tab + ".csv",
        toCSV(matches.map((i) => rows[i])),
        "text/csv;charset=utf-8",
      );
    } catch (e) {
      setErr(e.message);
    }
  }
  const isMain = Object.hasOwn(types, site.id);
  return (
    <>
      <InsightTabs {...{ panel, setPanel, loading, dirty }} />
      {panel !== "copies" && loading && <p role="status">{loading}</p>}
      {panel !== "copies" && err && <p role="alert">{err}</p>}
      {panel === "history" && (
        <Chronology
          {...{ versions, library, consult, loading }}
          initial={site.id}
        />
      )}
      {(panel === "chart" || panel === "quality" || panel === "kpis") && (
        <Insights
          {...{ panel, versions, sync, connection, refresh, running }}
        />
      )}
      <fieldset
        hidden={panel !== "copies"}
        disabled={!!loading}
        className="workspace"
      >
        <div className="sourceBar">
          <div>
            {Object.keys(types).map((key) => {
              const x = library.find((v) => v.id === key);
              if (!x) return null;
              return (
                <button
                  key={key}
                  aria-pressed={x.id === site.id}
                  onClick={() => {
                    if (site.id !== key && allowLeave()) {
                      setId(key);
                      show(null, "");
                    }
                  }}
                >
                  {x.name}
                </button>
              );
            })}
          </div>
          <Picker
            value={site.id}
            aria-label="Source des données"
            onChange={(e) => {
              if (allowLeave()) {
                setId(e.target.value);
                show(null, "");
              }
            }}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.hidden ? " · archivé" : ""}
              </option>
            ))}
          </Picker>
        </div>
        {isMain && (
          <SyncStrip
            {...{ connection, sync, refresh, running, site }}
            read={(key) => {
              const v = history.find((x) => x.id === key);
              if (v) load(v);
              else refresh();
            }}
          />
        )}
        <section key={site.id} className={"importPanel " + source}>
          {isMain && <img alt="" src={"/" + types[site.id].img + ".png"} />}
          <h2>{site.name}</h2>
          <p>{details[source]}</p>
          <div className="textlinks">
            {site.url && (
              <a href={site.url} {...out}>
                Ouvrir {site.name}
              </a>
            )}
            {links[source]?.map(([k, path]) => (
              <a key={k} {...out} href={site.url + path}>
                {k}
              </a>
            ))}
          </div>
          <div className="actions">
            <input
              hidden
              ref={picker}
              type="file"
              accept=".csv,.tsv,.json,.strate,.js"
              onChange={(e) => {
                if (e.target.files?.[0]) read(e.target.files[0]);
                e.target.value = "";
              }}
            />
            {source === "folio" && (
              <button className="primary" onClick={() => read(null)}>
                <RefreshCw />
                Lire Folio
              </button>
            )}
            {connected && isMain && (
              <button className="primary" onClick={() => read(null, true)}>
                <Plug />
                Lire l’onglet
              </button>
            )}
            <button
              className={
                source === "folio" || (connected && isMain)
                  ? "bordered"
                  : "primary"
              }
              onClick={() => picker.current.click()}
            >
              <FileUp />
              Importer un fichier
            </button>
            <button
              className="bordered"
              onClick={() => {
                if (allowLeave()) show({ Notes: [] }, "Notes · " + site.name);
              }}
            >
              <Plus />
              Tableau vide
            </button>
          </div>
        </section>
        <div className="helper">
          <ShieldCheck />
          <div>
            Aperçu avant enregistrement · 12 Mio de données par copie, 60 000
            lignes maximum.
            {isMain && (
              <details>
                <summary>
                  {connected
                    ? "Passerelle détectée"
                    : "Synchronisation avec Brave ou Chrome"}
                </summary>
                <p>
                  La passerelle Néora 2 vérifie BodyOS, Folio et STI3D au
                  démarrage puis toutes les 30 minutes quand Brave est ouvert et
                  connecté. Elle conserve une nouvelle version uniquement si les
                  données changent. Tu peux suspendre ou reprendre les
                  vérifications depuis son icône. Pour l’installer, décompresse
                  le ZIP et choisis le dossier de l’extension dans Brave.
                  Recharge Néora après l’installation.{" "}
                </p>
                <a className="blueLink" href="/passerelle.zip" download>
                  Télécharger la passerelle et sa notice
                </a>
              </details>
            )}
          </div>
        </div>
        {loading && <p role="status">{loading}</p>}
        {err && <p role="alert">{err}</p>}

        {tables && (
          <section className="work">
            <div className="subhead">
              <h2>
                {dirty ? "Aperçu non enregistré" : "Copie enregistrée"}{" "}
                <small>{number(count)} lignes</small>
              </h2>
              <button
                className="link"
                onClick={() => {
                  if (allowLeave()) show(null, "");
                }}
              >
                Fermer la copie
              </button>
            </div>
            <div className="actions">
              <input
                className="versionName"
                aria-label="Nom de la version"
                placeholder="Nom de la version"
                value={label}
                maxLength={100}
                onChange={(e) => {
                  setLabel(e.target.value);
                  mark(true);
                }}
              />
              <button className="primary" onClick={save}>
                <Save />
                {dirty ? "Enregistrer la copie" : "Dupliquer la version"}
              </button>
              <button
                className="bordered"
                onClick={() =>
                  download(
                    site.name + "-Néora.json",
                    JSON.stringify({ format: "atlas-1", tables }),
                  )
                }
              >
                <Download />
                JSON complet
              </button>
            </div>
            <div className="tabs">
              {Object.keys(tables).map((k) => (
                <button
                  key={k}
                  aria-pressed={tab === k}
                  onClick={() => switchTab(k)}
                >
                  {k} <small>{number(tables[k].length)}</small>
                </button>
              ))}
            </div>
            <div className="actions">
              <label className="search">
                <Search />
                <input
                  placeholder="Rechercher une ligne…"
                  type="search"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    setPage(0);
                  }}
                />
              </label>
              <button className="bordered" onClick={add}>
                <Plus />
                Ajouter une ligne
              </button>
              <button
                className="bordered"
                onClick={csv}
                disabled={!matches.length}
              >
                <Download />
                {filter ? "CSV filtré" : "CSV du tableau"}
              </button>
            </div>
            {columns.length > 12 && (
              <p className="help">
                Aperçu des 12 premières colonnes. Ouvre une ligne pour voir tous
                ses champs.
              </p>
            )}
            <div className="scrollTable">
              <table>
                <thead>
                  <tr>
                    <th>Ligne</th>
                    {columns.slice(0, 12).map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matches.slice(pos * 20, pos * 20 + 20).map((i) => (
                    <tr key={i}>
                      <td>
                        <button
                          className="link"
                          aria-label={"Modifier la ligne " + (i + 1)}
                          onClick={() => setEditing({ index: i, row: rows[i] })}
                        >
                          <Pencil />
                          {i + 1}
                        </button>
                      </td>
                      {columns.slice(0, 12).map((k) => (
                        <td key={k}>{describe(rows[i][k]).slice(0, 150)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!matches.length && (
                <p>
                  {filter
                    ? "Aucune ligne trouvée."
                    : "Tableau vide. Ajoute une première ligne."}
                </p>
              )}
            </div>
            <div className="pager">
              <span>{number(matches.length)} lignes</span>
              <button disabled={pos === 0} onClick={() => setPage(pos - 1)}>
                Précédent
              </button>
              <span>
                {pos + 1} / {pages}
              </span>
              <button
                disabled={pos >= pages - 1}
                onClick={() => setPage(pos + 1)}
              >
                Suivant
              </button>
            </div>
          </section>
        )}
        <div className="subhead histTitle">
          <h2>
            Versions enregistrées <small>{history.length}</small>
          </h2>
        </div>
        {history.length ? (
          <section className="history">
            {history.map((v) => (
              <div key={v.id} className={selected === v.id ? "chosen" : ""}>
                <History />
                <div>
                  <b>{v.label}</b>
                  <p>
                    {dateFR(v.created, true)} · {number(sum(v.counts))} lignes ·{" "}
                    {Math.ceil(v.bytes / 1024)} Kio
                  </p>
                </div>
                <button className="bordered" onClick={() => load(v)}>
                  Consulter
                </button>
                <button
                  aria-label={"Supprimer " + v.label}
                  className="danger"
                  onClick={() => remove(v)}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </section>
        ) : (
          <p className="blank">Aucune copie de {site.name} pour le moment.</p>
        )}
        {editing && (
          <RowForm
            item={editing}
            onClose={() => setEditing(null)}
            onSave={change}
            onRemove={() => {
              if (confirm("Retirer cette ligne de la copie en cours ?"))
                change(null);
            }}
          />
        )}
      </fieldset>
    </>
  );
}
