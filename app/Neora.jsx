"use client";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  LayoutGrid,
  Layers3,
  Database,
  Star,
  Plus,
  LockKeyhole,
  Globe2,
  Ellipsis,
  Archive,
  Download,
  FileText,
  List,
  Activity,
  Clapperboard,
  Gamepad2,
  Box,
  Blocks,
  Sparkles,
  CodeXml,
  Film,
  Palette,
  Heart,
  BarChart3,
  BriefcaseBusiness,
  ChevronDown,
  PanelsTopLeft,
  FolderOpen,
  AppWindow,
  NotebookPen,
  Copy,
  ArchiveRestore,
  SlidersHorizontal,
  ChartNoAxesCombined,
  Armchair,
  Castle,
  Focus,
  Dice5,
  MessagesSquare,
} from "lucide-react";
import { Hero, Sky, Nebula, SearchBox } from "./Cosmos";
import { Orbit, Cloud, RefreshCw, CloudCheck } from "lucide-react";
import { DataView } from "./workspace";
import { dataView, writeView } from "./shared";
import { api, download, clean, dateFR, Modal, Picker } from "./shared";
const nav = [
  ["home", "Accueil", Orbit],
  ["sites", "Sites", PanelsTopLeft],
  ["stars", "Favoris", Star],
  ["data", "Mes données", Database],
  ["archive", "Archives", Archive],
];
const cats = {
  Jeux: "#8760f3",
  Cinéma: "#ee6494",
  "Atelier 3D": "#f18a38",
  Création: "#387ef0",
  Outils: "#0db69d",
  Travail: "#d7a01a",
  Personnel: "#7488ae",
};
const brands = {};
const shapes = {
  Jeux: Gamepad2,
  "Atelier 3D": Box,
  Création: Palette,
  Cinéma: Film,
  Outils: Blocks,
  Travail: BriefcaseBusiness,
  Personnel: Heart,
};
const priority = ["rewind-videoclub","solvane-arene","kikalmo","le-conseil-crypto"];
const defaultStars = ["demo-body","folio-inventaire","sti3d"];
function Logo({ site }) {
  const [Icon, bg] = brands[site.id] || [
    shapes[site.category] || AppWindow,
    cats[site.category] || "#4569ea",
  ];
  return (
    <span className="logo" style={{ background: bg }}>
      <Icon size={20} strokeWidth={2} />
    </span>
  );
}
const choices = Object.keys(cats);
const anchor = {
  target: "_blank",
  rel: "noopener noreferrer",
  referrerPolicy: "no-referrer",
};
function SiteForm({ site, onSave, onHide, onClose, onData, toast }) {
  const [edit, setEdit] = useState(!site);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    const o = Object.fromEntries(new FormData(e.target));
    setErr("");
    setPending(true);
    try {
      if (o.url) {
        const u = new URL(o.url);
        if (u.protocol !== "https:" || u.username || u.password)
          throw Error("Indique une adresse HTTPS sans identifiants.");
        o.url = u.href;
      }
      if (!o.name.trim()) throw Error("Le nom est obligatoire.");
      await onSave(o);
      onClose();
    } catch (err) {
      setErr(err.message);
    } finally {
      setPending(false);
    }
  };
  return (
    <Modal
      title={!site ? "Ajouter un site" : edit ? "Modifier la fiche" : site.name}
      close={onClose}
    >
      {!edit ? (
        <>
          <div className="inline">
            <Logo site={site} />
            <div>
              <b>{site.category}</b>
              <p>
                {site.access} {site.version ? " · Version " + site.version : ""}
              </p>
            </div>
          </div>
          <p className="copy">{site.desc}</p>
          {site.note && <p className="memo">{site.note}</p>}
          {site.url && (
            <div className="address">
              <a href={site.url} {...anchor}>
                {site.url}
              </a>
              <button
                aria-label="Copier le lien"
                onClick={() =>
                  navigator.clipboard.writeText(site.url).then(
                    () => toast("Lien copié"),
                    () => toast("Copie impossible"),
                  )
                }
              >
                <Copy />
              </button>
            </div>
          )}
          {site.other && (
            <a className="blueLink" {...anchor} href={site.other}>
              Autre adresse · {new URL(site.other).hostname}
            </a>
          )}
          <div className="actionList">
            <button onClick={() => onData(site)}>
              <Database />
              Gérer les données
            </button>
            <button onClick={() => setEdit(true)}>
              <NotebookPen />
              Modifier la fiche et les notes
            </button>
            <button onClick={() => onHide(site)}>
              {site.hidden ? <ArchiveRestore /> : <Archive />}
              {site.hidden
                ? "Restaurer dans l’annuaire"
                : "Archiver dans Néora"}
            </button>
          </div>
          {site.url && (
            <a href={site.url} {...anchor} className="primary full">
              Ouvrir le site
            </a>
          )}
        </>
      ) : (
        <form onSubmit={submit} className="form">
          <label>
            Nom du site
            <input
              name="name"
              required
              maxLength={100}
              defaultValue={site?.name}
              placeholder="Mon projet"
            />
          </label>
          {(!site || site.id.startsWith("ext-")) && (
            <label>
              Adresse HTTPS
              <input
                name="url"
                required
                type="url"
                maxLength={800}
                defaultValue={site?.url}
                placeholder="https://"
              />
            </label>
          )}
          <label>
            Catégorie
            <Picker name="category" defaultValue={site?.category || "Outils"}>
              {choices.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </Picker>
          </label>
          {!site && (
            <label>
              Accès indiqué
              <Picker name="access" defaultValue="Externe">
                <option>Externe</option>
                <option>Public</option>
                <option>Privé</option>
              </Picker>
            </label>
          )}
          <label>
            Notes privées
            <textarea
              name="note"
              maxLength={2500}
              rows="4"
              defaultValue={site?.note}
              placeholder="À retenir pour ce site…"
            />
          </label>
          {err && <p role="alert">{err}</p>}
          <button disabled={pending} className="primary">
            {pending
              ? "Enregistrement…"
              : site
                ? "Enregistrer"
                : "Ajouter le site"}
          </button>
        </form>
      )}
    </Modal>
  );
}
export default function Neora() {
  const [store, setStore] = useState(null),
    [fail, setFail] = useState(""),
    [section, setSection] = useState(() => (dataView() ? "data" : "home")),
    [term, setTerm] = useState(""),
    [access, setAccess] = useState("Tous"),
    [sort, setSort] = useState("Défaut"),
    [view, setView] = useState("grid"),
    [expand, setExpand] = useState(false),
    [selected, setSelected] = useState(null),
    [drawer, setDrawer] = useState(false),
    [source, setSource] = useState(""),
    [toast, setToast] = useState(""),
    [filters, setFilters] = useState(false),
    [busy, setBusy] = useState(false);

  const [connection, setConnection] = useState(null),
    [running, setRunning] = useState(false),
    [filterBy, setFilterBy] = useState("Tout");
  const [checkedAt, setCheckedAt] = useState(Date.now);
  const awaiting = useRef(false);
  const timer = useRef(),
    inp = useRef();
  const tell = useCallback((message) => {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3600);
  }, []);
  const pull = useCallback(async () => {
    try {
      const next = await api();
      setStore((prev) =>
        prev ? { ...prev, versions: next.versions, sync: next.sync } : next,
      );
    } catch {
      tell("Actualisation impossible. Vérifie ta connexion.");
    } finally {
      setCheckedAt(Date.now());
    }
  }, [tell]);
  function refresh() {
    if (connection?.version === 2 && !connection.paused) {
      if (awaiting.current) return;
      awaiting.current = true;
      setRunning(true);
      window.postMessage({ type: "atlas:sync-now" }, location.origin);
      setTimeout(() => {
        if (awaiting.current) {
          awaiting.current = false;
          setRunning(false);
          pull();
          tell("Délai dépassé. Vérifie la passerelle dans Brave.");
        }
      }, 90000);
    } else {
      setRunning(true);
      pull().finally(() => setRunning(false));
    }
  }
  useEffect(() => {
    const ping = () => {
      if (!document.hidden && !awaiting.current) {
        window.postMessage({ type: "atlas:ping" }, location.origin);
        pull();
      }
    };
    const recv = (e) => {
      if (
        e.origin !== location.origin ||
        e.source !== window ||
        e.data?.type !== "atlas:ready" ||
        e.data.version !== 2
      )
        return;
      setConnection({ version: 2, paused: !!e.data.paused, last: e.data.last });
      if (awaiting.current) {
        awaiting.current = false;
        setRunning(false);
        pull();
        const n = Object.values(e.data.last || {}).filter((x) => x.ok).length;
        tell(
          n === 3
            ? "Les trois sources sont à jour."
            : n + " sur 3 · vérifie tes connexions dans Brave.",
        );
      }
    };
    window.addEventListener("message", recv);
    window.postMessage({ type: "atlas:ping" }, location.origin);
    document.addEventListener("visibilitychange", ping);
    const tick = setInterval(ping, 45000);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("message", recv);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [pull, tell]);
  useEffect(() => {
    const showView = () => {
      if (dataView()) setSection("data");
    };
    window.addEventListener("hashchange", showView);
    api()
      .then(setStore)
      .catch((e) => setFail(e.message));
    const key = (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        inp.current
      ) {
        e.preventDefault();
        inp.current.focus();
        inp.current.select();
      }
      if (e.key === "Escape") setDrawer(false);
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("hashchange", showView);
    };
  }, []);
  const library = useMemo(
    () =>
      !store
        ? []
        : [...store.catalogue, ...store.settings.added].map((s) => ({
            ...s,
            hidden: false,
            favorite: defaultStars.includes(s.id),
            note: "",
            ...store.settings.prefs[s.id],
          })),
    [store],
  );
  if (fail)
    return (
      <main className="landing">
        <img src="/favicon.svg" width="48" alt="" />
        <h2>Néora</h2>
        <p>{fail}</p>
        <button className="primary" onClick={() => location.reload()}>
          Réessayer
        </button>
      </main>
    );
  if (!store)
    return (
      <main className="landing">
        <img src="/favicon.svg" width="48" alt="" />
        <p>Ouverture de l’annuaire…</p>
      </main>
    );
  const live = library.filter((x) => !x.hidden),
    stars = live.filter((x) => x.favorite),
    main = section === "home",
    data = section === "data";
  const count = {
    sites: live.length,
    stars: stars.length,
    archive: library.length - live.length,
  };
  const title = nav.find((x) => x[0] === section)?.[1] || section;
  function go(to, id = "") {
    if (to === "data" && section === to && source === id) {
      window.scrollTo(0, 0);
      return;
    }
    if (
      window.atlasDirty &&
      !window.confirm(
        "Quitter sans enregistrer les changements de cette copie ?",
      )
    )
      return;
    window.atlasDirty = false;
    if (to !== "data" && dataView()) writeView("");
    if (to === "data") writeView(id ? "copies" : "kpis");
    setSource(id);
    setSection(to);
    setFilterBy("Tout");
    setTerm("");
    setAccess("Tous");
    setSort("Défaut");
    setDrawer(false);
    setSelected(null);
    setExpand(false);
    setFilters(false);
    window.scrollTo(0, 0);
  }
  async function persist(settings) {
    if (busy) throw Error("Enregistrement en cours.");
    setBusy(true);
    try {
      const res = await api("", {
        action: "config",
        revision: store.revision,
        settings,
      });
      setStore((prev) => ({ ...prev, revision: res.revision, settings }));
    } finally {
      setBusy(false);
    }
  }
  async function change(s, delta) {
    const prev = store.settings.prefs[s.id] || {
      hidden: s.hidden,
      favorite: s.favorite,
      note: s.note,
    };
    await persist({
      ...store.settings,
      prefs: { ...store.settings.prefs, [s.id]: { ...prev, ...delta } },
    });
  }
  async function submit(o) {
    if (selected.id) {
      await change(selected, o);
      tell("Fiche enregistrée");
      return;
    }
    if (library.some((s) => s.url && new URL(s.url).href === o.url))
      throw Error("Cette adresse existe déjà dans l’annuaire.");
    const id = "ext-" + crypto.randomUUID();
    const { note, ...rest } = o;
    await persist({
      added: [
        { ...rest, id, date: new Date().toISOString().slice(0, 10), desc: "" },
        ...store.settings.added,
      ],
      prefs: {
        ...store.settings.prefs,
        [id]: { favorite: false, hidden: false, note },
      },
    });
    go("sites");
    tell("Site ajouté à l’annuaire");
  }
  const pick = (s) => go("data", s.id);
  const match = (s) =>
    clean(
      [s.name, s.desc, s.url, s.other, s.note, s.category, s.id].join(" "),
    ).includes(clean(term.trim()));
  const candidates =
    section === "archive"
      ? library.filter((s) => s.hidden)
      : section === "stars"
        ? stars
        : cats[section]
          ? live.filter((s) => s.category === section)
          : live;
  const filtered = candidates.filter(
    (s) =>
      (filterBy === "Tout" || s.category === filterBy) &&
      match(s) &&
      (access === "Tous" || s.access === access),
  );
  const rank = (s) =>
    s.id.startsWith("ext-")
      ? -1
      : priority.includes(s.id)
        ? priority.indexOf(s.id)
        : 99;
  filtered.sort((a, b) =>
    sort === "Nom"
      ? a.name.localeCompare(b.name, "fr")
      : sort === "Mise à jour"
        ? b.date.localeCompare(a.date)
        : rank(a) - rank(b) || b.date.localeCompare(a.date),
  );
  const drafts = filtered.filter((s) => s.access === "Brouillon").length;
  const limited =
    main && !term && !expand && access === "Tous" && filtered.length > 12;
  const quick = main;
  const sync = store.sync || [];
  const fresh = sync.filter((s) => checkedAt - s.checked < 3600000).length;
  const skyProps = {
    library: live,
    inp,
    term,
    setTerm,
    pick,
    sync,
    connection,
  };
  const syncProps = { connection, sync, refresh, running };
  const exportFile = () =>
    download(
      "Néora-annuaire.json",
      JSON.stringify({ sites: library, versions: store.versions }, null, 2),
    );

  return (
    <div className="shell">
      <Sky />
      <header className="top">
        <div className="topInner">
          <button
            className="wordmark"
            onClick={() => go("home")}
            aria-label="Accueil Néora"
          >
            <img src="/favicon.svg" alt="" />
            Néora
          </button>
          <nav className="rail">
            {nav.slice(0, 4).map(([key, label, Icon]) => (
              <button
                key={key}
                aria-pressed={section === key}
                onClick={() => go(key)}
              >
                <Icon />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className="endTop">
            <button
              className="network"
              title={
                connection?.paused
                  ? "Synchronisation en pause"
                  : fresh + " sources synchronisées sur 3"
              }
              onClick={() => go("data")}
            >
              {fresh === 3 ? <CloudCheck /> : <Cloud />}
              <span>{connection?.paused ? "Pause" : fresh + "/3"}</span>
            </button>
            <button
              className="create"
              title="Ajouter un site"
              aria-label="Ajouter un site"
              onClick={() => setSelected({})}
            >
              <Plus />
            </button>
            <button
              className="avatar"
              onClick={() => setDrawer(!drawer)}
              aria-label="Mon espace"
              aria-expanded={drawer}
            >N</button>
          </div>
          {drawer && (
            <>
              <button
                className="curtain"
                aria-label="Fermer le menu"
                onClick={() => setDrawer(false)}
              />
              <div className="dropdown">
                <div>
                  <LockKeyhole /> Espace privé
                </div>
                <button onClick={() => go("archive")}>
                  <Archive />
                  Archives ({count.archive})
                </button>
                <button
                  onClick={() => {
                    setDrawer(false);
                    exportFile();
                  }}
                >
                  <Download />
                  Exporter l’annuaire
                </button>
                <button
                  onClick={() => {
                    setDrawer(false);
                    refresh();
                  }}
                  disabled={running || connection?.paused}
                >
                  <RefreshCw />
                  {connection ? "Synchroniser" : "Actualiser"}
                </button>
              </div>
            </>
          )}
        </div>
      </header>
      <main className="scene" key={section}>
        {data ? (
          <DataView
            {...syncProps}
            key={source}
            initial={source}
            library={library}
            versions={store.versions}
            setVersions={(versions) =>
              setStore((prev) => ({ ...prev, versions }))
            }
            tell={tell}
          />
        ) : (
          <>
            {quick ? (
              <Hero {...skyProps} />
            ) : (
              <div className="heading plainHead">
                <h1>{section === "sites" ? "Tous les sites" : title}</h1>
                <SearchBox {...{ inp, term, setTerm }} />
              </div>
            )}
            <div className="catalog">
              <div className="subhead tools">
                <h2>
                  {term ? "Résultats" : main ? "Mes sites" : "Sélection"}{" "}
                  <small>
                    {filtered.length}
                    {drafts > 0 && drafts < filtered.length
                      ? ` · ${drafts} brouillon${drafts > 1 ? "s" : ""}`
                      : ""}
                  </small>
                </h2>
                <div className="categories">
                  {["Tout", ...choices].map((c) => (
                    <button
                      key={c}
                      aria-pressed={filterBy === c}
                      onClick={() => setFilterBy(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <div className="toolGroup">
                  <button
                    className={
                      "bordered " +
                      (filters || sort !== "Défaut" || access !== "Tous"
                        ? "pressed"
                        : "")
                    }
                    aria-label="Filtres"
                    aria-expanded={filters}
                    onClick={() => setFilters(!filters)}
                  >
                    <SlidersHorizontal />
                    <span>Filtres</span>
                  </button>
                  <div className="switch">
                    <button
                      aria-label="Liste"
                      onClick={() => setView("list")}
                      aria-pressed={view === "list"}
                    >
                      <List />
                    </button>
                    <button
                      aria-label="Grille"
                      onClick={() => setView("grid")}
                      aria-pressed={view === "grid"}
                    >
                      <LayoutGrid />
                    </button>
                  </div>
                </div>
              </div>
              {filters && (
                <div className="filters">
                  <label>
                    Accès
                    <Picker
                      value={access}
                      onChange={(e) => setAccess(e.target.value)}
                    >
                      {["Tous", "Public", "Privé", "Externe", "Brouillon"].map(
                        (x) => (
                          <option key={x}>{x}</option>
                        ),
                      )}
                    </Picker>
                  </label>
                  <label>
                    Tri
                    <Picker
                      value={sort}
                      onChange={(e) => setSort(e.target.value)}
                    >
                      {["Défaut", "Nom", "Mise à jour"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </Picker>
                  </label>
                  <button
                    className="link"
                    onClick={() => {
                      setAccess("Tous");
                      setFilterBy("Tout");
                      setSort("Défaut");
                      setTerm("");
                    }}
                  >
                    Réinitialiser
                  </button>
                </div>
              )}
              <section
                key={view + filterBy + access + sort}
                className={"collection " + view}
              >
                {view === "list" && filtered.length > 0 && (
                  <div className="labels">
                    <span>Site</span>
                    <span>Catégorie</span>
                    <span>Accès</span>
                    <span>Mise à jour</span>
                    <span></span>
                  </div>
                )}
                {filtered.slice(0, limited ? 12 : undefined).map((s, i) => (
                  <article
                    key={s.id}
                    className="row"
                    style={{ "--delay": Math.min(i, 11) * 34 + "ms" }}
                  >
                    {s.url ? (
                      <a className="site" href={s.url} {...anchor}>
                        {view === "grid" ? (
                          <Nebula site={s} Logo={Logo} />
                        ) : (
                          <Logo site={s} />
                        )}
                        <div>
                          <b>{s.name}</b>
                          <small>
                            {view === "grid"
                              ? s.category
                              : new URL(s.url).hostname}
                          </small>
                        </div>
                      </a>
                    ) : (
                      <button className="site" onClick={() => setSelected(s)}>
                        {view === "grid" ? (
                          <Nebula site={s} Logo={Logo} />
                        ) : (
                          <Logo site={s} />
                        )}
                        <b>{s.name}</b>
                      </button>
                    )}
                    <span className="category">
                      <i style={{ background: cats[s.category] }} />
                      {s.category}
                    </span>
                    <span
                      className={
                        "access " + (s.access === "Public" ? "public" : "")
                      }
                    >
                      {s.access === "Privé" ? (
                        <LockKeyhole />
                      ) : s.access === "Brouillon" ? (
                        <FileText />
                      ) : (
                        <Globe2 />
                      )}
                      {s.access}
                    </span>
                    <time>{s.date ? dateFR(s.date + "T12:00:00") : "—"}</time>
                    <div className="rowButtons">
                      <button
                        aria-label={"Données de " + s.name}
                        title="Gérer les données"
                        onClick={() => pick(s)}
                      >
                        <Database />
                      </button>
                      <button
                        disabled={busy}
                        className={s.favorite ? "star" : ""}
                        aria-label={"Favori · " + s.name}
                        aria-pressed={s.favorite}
                        title="Favori"
                        onClick={() =>
                          change(s, { favorite: !s.favorite }).catch((e) =>
                            tell(e.message),
                          )
                        }
                      >
                        <Star />
                      </button>
                      <button
                        aria-label={"Fiche de " + s.name}
                        title="Fiche et notes"
                        onClick={() => setSelected(s)}
                      >
                        <Ellipsis />
                      </button>
                    </div>
                  </article>
                ))}
              </section>
              {!filtered.length && (
                <div className="empty">
                  <FolderOpen />
                  <h3>
                    {term || access !== "Tous"
                      ? "Aucun résultat"
                      : "Aucun site ici"}
                  </h3>
                  <button className="link" onClick={() => go("sites")}>
                    Tous les sites
                  </button>
                </div>
              )}
              {limited && (
                <button className="more" onClick={() => setExpand(true)}>
                  Afficher les {filtered.length} fiches <ChevronDown />
                </button>
              )}
              <footer>
                <span>
                  <LockKeyhole />
                  Espace privé
                </span>
                <button onClick={exportFile}>
                  <Download />
                  Exporter l’annuaire
                </button>
              </footer>
            </div>
          </>
        )}
      </main>
      {selected && (
        <SiteForm
          site={selected.id ? selected : null}
          onSave={submit}
          onClose={() => setSelected(null)}
          onHide={(s) =>
            change(s, { hidden: !s.hidden })
              .then(() => {
                tell(s.hidden ? "Site restauré" : "Site archivé dans Néora");
                setSelected(null);
              })
              .catch((e) => tell(e.message))
          }
          onData={pick}
          toast={tell}
        />
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </div>
  );
}
