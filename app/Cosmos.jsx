"use client";
import React, { useEffect, useRef, useState } from "react";
import {
  Search,
  RefreshCw,
  Orbit,
  CloudCheck,
  Activity,
  Box,
  Layers3,
  CloudOff,
  Radio,
} from "lucide-react";
import { src, dateFR, number, types } from "./shared";
export function Sky() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas.getContext("2d");
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    let w,
      h,
      pts = [],
      last = 0,
      frame,
      dx = 0,
      dy = 0,
      x = 0,
      y = 0;
    function resize() {
      w = innerWidth;
      h = innerHeight;
      const d = Math.min(devicePixelRatio, 1.7);
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      let seed = 932;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      pts = Array.from(
        { length: Math.min(810, Math.floor((w * h) / 1900)) },
        () => [
          rnd() * w,
          rnd() * h,
          rnd() ** 4 * 1.1 + 0.32,
          rnd() * 6.28,
          rnd() * 1.7 + 0.2,
        ],
      );
      paint(0);
    }
    function paint(t) {
      x += (dx - x) * 0.07;
      y += (dy - y) * 0.07;
      ctx.clearRect(0, 0, w, h);
      for (const [a, b, r, s, k] of pts) {
        const u = (a + x * k + w + Math.sin(s + t * 0.00009) * k * 6) % w,
          v = (b + y * k + h + Math.cos(s + t * 0.00011) * k * 4) % h;
        ctx.fillStyle = s > 4 ? "#aabaff" : "#ede7ff";
        ctx.globalAlpha =
          (0.46 + 0.33 * Math.sin(s + t * 0.0008 * k)) *
          (v < h * 0.6 ? 1 : 0.4);
        ctx.beginPath();
        ctx.arc(u, v, r, 0, Math.PI * 2);
        ctx.fill();
        if (r > 1.3) {
          ctx.globalAlpha *= 0.55;
          ctx.fillRect(u - 3.5, v - 0.35, 7, 0.7);
          ctx.fillRect(u - 0.35, v - 3.5, 0.7, 7);
        }
      }
    }
    function tick(t) {
      if (!mq.matches && !document.hidden && t - last > 33) {
        paint(t);
        last = t;
      }
      if (!mq.matches) frame = requestAnimationFrame(tick);
    }
    const move = (e) => {
      if (!mq.matches) {
        dx = (e.clientX / w - 0.5) * 12;
        dy = (e.clientY / h - 0.5) * 12;
      }
    };
    function start() {
      cancelAnimationFrame(frame);
      resize();
      if (!mq.matches) frame = requestAnimationFrame(tick);
    }
    start();
    addEventListener("pointermove", move, { passive: true });
    addEventListener("resize", resize);
    mq.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", move);
      removeEventListener("resize", resize);
      mq.removeEventListener("change", start);
    };
  }, []);
  return <canvas className="sky" ref={ref} aria-hidden="true" />;
}
export function SearchBox({ inp, term, setTerm }) {
  return (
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
  );
}
export function stageLabel(sync, connection, source) {
  if (connection?.paused) return "En pause";
  const status = connection?.last?.[source];
  if (status?.at && !status.ok && (!sync || status.at > sync.checked))
    return "À reconnecter";
  if (!sync) return "En attente";
  const dt = Date.now() - sync.checked;
  if (dt < 3600000) return "À jour";
  return "Vérifié le " + dateFR(sync.checked, true);
}
export function SyncStrip({ connection, refresh, running, sync, site, read }) {
  const row = sync.find((s) => s.site === site.id),
    status = stageLabel(row, connection, src(site));
  return (
    <div className="syncline">
      <div className="signal">
        <Radio />
      </div>
      <div>
        <b>{status === "À jour" ? "Synchronisation active" : status}</b>
        <p>
          {row
            ? number(row.total) +
              " lignes · vérifié le " +
              dateFR(row.checked, true)
            : "Aucune copie automatique reçue."}{" "}
          {connection?.paused
            ? "Reprends la synchronisation dans Brave."
            : connection
              ? "Passerelle Brave · toutes les 30 min."
              : "La passerelle fonctionne depuis ton profil Brave."}
        </p>
      </div>
      {row && read && (
        <button className="bordered" onClick={() => read(row.snapshot)}>
          Voir la copie
        </button>
      )}
      <button
        className="bordered"
        disabled={running || connection?.paused}
        onClick={refresh}
      >
        <RefreshCw className={running ? "spin" : ""} />
        {running ? "Vérification…" : connection ? "Synchroniser" : "Actualiser"}
      </button>
    </div>
  );
}
export function Hero({ library, inp, term, setTerm, pick, sync, connection }) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const h = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(h);
  }, []);
  function parallax(e) {
    if (
      e.pointerType !== "mouse" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const t = e.currentTarget,
      r = t.getBoundingClientRect();
    t.style.setProperty(
      "--x",
      ((e.clientX - r.left) / r.width - 0.5) * 18 + "px",
    );
    t.style.setProperty(
      "--y",
      ((e.clientY - r.top) / r.height - 0.5) * 13 + "px",
    );
  }
  const total = library.filter((s) => s.url).length;
  return (
    <section
      className="universe"
      onPointerMove={parallax}
      onPointerLeave={(e) => {
        e.currentTarget.style.setProperty("--x", "0px");
        e.currentTarget.style.setProperty("--y", "0px");
      }}
    >
      <div className="ambient" aria-hidden="true" />
      <div className="heroText">
        <div className="eyeline">
          <span className="twinkle">✦</span>
          {now?.toLocaleDateString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
          <i />
          {now?.toLocaleTimeString("fr-FR", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </div>
        <h1>
          Mon <em>univers</em>
        </h1>
        <div className="tally">
          <span>{total} en ligne</span>
          <i />
          <span>
            {library.filter((s) => s.access === "Privé").length} privés
          </span>
          <i />
          <span>
            {library.filter((s) => s.access === "Public").length} publics
          </span>
        </div>
        <SearchBox {...{ inp, term, setTerm }} />
      </div>
      <div className="system">
        <div className="flight">
          <div className="object">
            <img
              className="paths"
              src="/orbites-arriere.webp"
              alt=""
              fetchPriority="high"
            />
            <img
              className="sphere"
              src="/astre.webp"
              alt=""
              fetchPriority="high"
            />
            <img
              className="paths"
              src="/orbites-avant.webp"
              alt=""
              fetchPriority="high"
            />
          </div>
          {Object.keys(types).map((key) => {
            const s = library.find((l) => l.id === key);
            if (!s) return null;
            const state = sync.find((x) => x.site === key);
            const status = stageLabel(state, connection, src(s));
            const Icon = { sti: Box, body: Activity, folio: Layers3 }[src(s)];
            return (
              <button
                key={key}
                className={"moon " + src(s)}
                onClick={() => pick(s)}
                aria-label={"Données de " + s.name}
                title={
                  state ? status + " · " + dateFR(state.checked, true) : status
                }
              >
                <span>
                  <Icon />
                </span>
                <b>{s.name}</b>
                <i
                  className={
                    status === "À jour"
                      ? "alive"
                      : status === "À reconnecter"
                        ? "issue"
                        : ""
                  }
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
export function Nebula({ site: s, Logo }) {
  const art = {
    "rewind-videoclub": "rewind",
    "solvane-arene": "solvane",
    kikalmo: "kikalmo",
    "le-conseil-crypto": "conseil",
    sti3d: "sti3d",
    "demo-body": "bodyos",
    "folio-inventaire": "folio",
  }[s.id];
  let key = [...s.id].reduce((n, c) => n + c.charCodeAt(0), 0);
  return (
    <div
      className={"cover " + (art || "geometry")}
      style={{ "--tone": (key * 37) % 360 }}
      aria-hidden="true"
    >
      {art ? (
        <img alt="" src={"/" + art + ".png"} loading="lazy" />
      ) : (
        <>
          <div className="contours" style={{ "--angle": (key % 145) + "deg" }}>
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} style={{ "--n": i }} />
            ))}
          </div>
          <Logo site={s} />
        </>
      )}
    </div>
  );
}
