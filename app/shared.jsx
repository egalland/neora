import React, { useEffect, useRef } from "react";
import { ChevronDown, X } from "lucide-react";
export const types = {
  "demo-body": { img: "bodyos", mode: "body", desc: "Santé et activité" },
  "folio-inventaire": {
    img: "folio",
    mode: "folio",
    desc: "Projets et portfolio",
  },
  sti3d: { img: "sti3d", mode: "sti", desc: "Atelier et impressions" },
};
export const src = (s) => types[s.id]?.mode || "generic";
export const views = {
  kpis: "#indicateurs",
  copies: "#copies",
  chart: "#comparer",
  history: "#historique",
  quality: "#anomalies",
};
export const dataView = () =>
  typeof window !== "undefined" &&
  Object.keys(views).find((k) => views[k] === window.location.hash);
export function writeView(view) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.hash = views[view] || "";
  window.history.replaceState(window.history.state, "", url);
}
export const clean = (v) =>
  String(v)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
export const dateFR = (d, long = false) =>
  new Date(d).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(long ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
export const number = (n) => n.toLocaleString("fr-FR");
export const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);
export async function api(search = "", body, signal) {
  const res = await fetch("/api/atlas" + search, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal,
    headers: body ? { "Content-Type": "application/json", "X-Atlas": "1" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Connexion expirée ou service indisponible. Recharge la page.");
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Opération impossible.");
  return data;
}
export function download(name, data, type = "application/json") {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export function Picker({ children, ...props }) {
  return (
    <span className="picker">
      <select {...props}>{children}</select>
      <ChevronDown />
    </span>
  );
}
export function Modal({ title, close, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="subhead">
        <h2>{title}</h2>
        <button onClick={close} aria-label="Fermer">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
