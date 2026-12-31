"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutGrid,
  Layers3,
  Database,
  Star,
  Search,
  Plus,
  LockKeyhole,
  Globe2,
  Ellipsis,
  Menu,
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
  ChevronRight,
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
import { DataView } from "./workspace";
import {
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
const nav = [
  ["home", "Vue d’ensemble", LayoutGrid],
  ["sites", "Tous les sites", PanelsTopLeft],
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
const priority = [];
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
                : "Archiver dans Atlas"}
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
export default function Atlas() {
  const [store, setStore] = useState(null),
    [fail, setFail] = useState(""),
    [section, setSection] = useState("home"),
    [term, setTerm] = useState(""),
    [access, setAccess] = useState("Tous"),
    [sort, setSort] = useState("Défaut"),
    [view, setView] = useState("list"),
    [expand, setExpand] = useState(false),
    [selected, setSelected] = useState(null),
    [drawer, setDrawer] = useState(false),
    [source, setSource] = useState(""),
    [toast, setToast] = useState(""),
    [filters, setFilters] = useState(false),
    [busy, setBusy] = useState(false);
  const timer = useRef(),
    inp = useRef();
  function tell(message) {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3600);
  }
  useEffect(() => {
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
    return () => window.removeEventListener("keydown", key);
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
        <img src="/favicon.svg" width="48" />
        <h2>Atlas</h2>
        <p>{fail}</p>
        <button className="primary" onClick={() => location.reload()}>
          Réessayer
        </button>
      </main>
    );
  if (!store)
    return (
      <main className="landing">
        <img src="/favicon.svg" width="48" />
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
    if (
      window.atlasDirty &&
      !window.confirm(
        "Quitter sans enregistrer les changements de cette copie ?",
      )
    )
      return;
    window.atlasDirty = false;
    setSource(id);
    setSection(to);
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
    (s) => match(s) && (access === "Tous" || s.access === access),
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
  const limited =
    main && !term && !expand && access === "Tous" && filtered.length > 10;
  const quick = main && !term;
  return (
    <div className="shell">
      {drawer && (
        <button
          className="veil"
          aria-label="Fermer le menu"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside className={drawer ? "show" : ""}>
        <button className="brand" onClick={() => go("home")}>
          <img src="/favicon.svg" alt="" />
          Atlas
        </button>
        <nav>
          <h4>Bibliothèque</h4>
          {nav.map(([key, label, Icon]) => (
            <button
              key={key}
              className={section === key ? "on" : ""}
              onClick={() => go(key)}
            >
              <Icon />
              {label}
              {count[key] > 0 && <small>{count[key]}</small>}
            </button>
          ))}
          <h4>Catégories</h4>
          {choices.map((c) => (
            <button
              key={c}
              className={c === section ? "on" : ""}
              onClick={() => go(c)}
            >
              <i style={{ background: cats[c] }} />
              {c}
              <small>{live.filter((x) => x.category === c).length}</small>
            </button>
          ))}
        </nav>
        <div className="sideEnd">
          <button
            className="sideExport"
            onClick={() =>
              download(
                "Atlas-annuaire.json",
                JSON.stringify(
                  { sites: library, versions: store.versions },
                  null,
                  2,
                ),
              )
            }
          >
            <Download />
            Exporter l’annuaire
          </button>
          <div className="owner">
            <span>A</span>
            <div>
              <b>Mon compte</b>
              <small>Espace privé</small>
            </div>
            <LockKeyhole size={16} />
          </div>
        </div>
      </aside>
      <div className="page">
        <header>
          <button
            className="mob"
            aria-label="Menu"
            onClick={() => setDrawer(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <span>Mon espace</span>
            <ChevronRight size={15} />
            <b>{title}</b>
          </div>
          {!data ? (
            <label className="search">
              <Search />
              <input
                ref={inp}
                value={term}
                type="search"
                placeholder="Rechercher un site…"
                onChange={(e) => setTerm(e.target.value)}
              />
              <kbd>Ctrl K</kbd>
            </label>
          ) : (
            <span className="secure">
              <LockKeyhole />
              Accès privé
            </span>
          )}
        </header>
        <main>
          {data ? (
            <DataView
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
              <div className="heading">
                <div>
                  <h1>{title}</h1>
                  <p>
                    {main
                      ? live.filter((s) => s.access !== "Brouillon").length +
                        " sites en ligne · " +
                        live.filter((s) => s.access === "Privé").length +
                        " privés · " +
                        live.filter((s) => s.access === "Public").length +
                        " publics"
                      : candidates.length +
                        " fiche" +
                        (candidates.length === 1 ? "" : "s") +
                        (section === "archive"
                          ? " masquées dans Atlas"
                          : " dans cette sélection")}
                  </p>
                </div>
                <button className="primary" onClick={() => setSelected({})}>
                  <Plus />
                  Ajouter un site
                </button>
              </div>
              {quick && (
                <div className="quick">
                  <div className="subhead">
                    <h2>Mes données</h2>
                    <button className="link" onClick={() => go("data")}>
                      Tout gérer
                    </button>
                  </div>
                  <div className="tiles">
                    {Object.entries(types).map(([id, t]) => {
                      const s = library.find((x) => x.id === id);
                      if (!s || s.hidden) return null;
                      const latest = store.versions.find((v) => v.site === id);
                      return (
                        <article className={"tile " + src(s)} key={s.id}>
                          <img alt="" src={"/" + t.img + ".png"} />
                          <button className="tileMain" onClick={() => pick(s)}>
                            <strong>{s.name}</strong>
                            <span>
                              {latest
                                ? number(sum(latest.counts)) +
                                  " lignes · " +
                                  dateFR(latest.created)
                                : t.desc}
                            </span>
                          </button>
                          <div>
                            <button onClick={() => pick(s)}>
                              <Database />
                              Données
                            </button>
                            <a {...anchor} href={s.url}>
                              Ouvrir
                            </a>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="subhead tools">
                <h2>
                  {term ? "Résultats" : main ? "Mes sites" : "Sites"}{" "}
                  <small>{filtered.length}</small>
                </h2>
                <div className="toolGroup">
                  <button
                    className={
                      "bordered " +
                      (filters || sort !== "Défaut" || access !== "Tous"
                        ? "pressed"
                        : "")
                    }
                    aria-expanded={filters}
                    onClick={() => setFilters(!filters)}
                  >
                    <SlidersHorizontal />
                    Filtres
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
                      setSort("Défaut");
                      setTerm("");
                    }}
                  >
                    Réinitialiser
                  </button>
                </div>
              )}
              <section className={"collection " + view}>
                {view === "list" && filtered.length > 0 && (
                  <div className="labels">
                    <span>Site</span>
                    <span>Catégorie</span>
                    <span>Accès</span>
                    <span>Mise à jour</span>
                    <span></span>
                  </div>
                )}
                {filtered.slice(0, limited ? 10 : undefined).map((s) => (
                  <article key={s.id} className="row">
                    {s.url ? (
                      <a className="site" href={s.url} {...anchor}>
                        <Logo site={s} />
                        <div>
                          <b>{s.name}</b>
                          <small>{new URL(s.url).hostname}</small>
                        </div>
                      </a>
                    ) : (
                      <button className="site" onClick={() => setSelected(s)}>
                        <Logo site={s} />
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
                Catalogue de démonstration · Les données et les notes
                restent privées.
              </footer>
            </>
          )}
        </main>
      </div>
      {selected && (
        <SiteForm
          site={selected.id ? selected : null}
          onSave={submit}
          onClose={() => setSelected(null)}
          onHide={(s) =>
            change(s, { hidden: !s.hidden })
              .then(() => {
                tell(s.hidden ? "Site restauré" : "Site archivé dans Atlas");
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
