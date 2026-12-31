"use client";
import { useEffect, useState } from "react";
import { api, number, sum } from "./shared";

export const versionTitle = (v) =>
  new Date(v.created).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Europe/Paris",
  }) +
  " · " +
  v.label +
  " · " +
  number(sum(v.counts)) +
  " lignes";
export function useCopy(id) {
  const [attempt, retry] = useState(0);
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!id) {
      setData(null);
      return;
    }
    let active = true;
    const controller = new AbortController();
    api("?id=" + encodeURIComponent(id), undefined, controller.signal)
      .then((result) => {
        if (!result?.tables || result.format !== "atlas-1") throw Error();
        if (active) setData({ id, attempt, tables: result.tables });
      })
      .catch(() => {
        if (active) setData({ id, attempt, error: true });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [id, attempt]);
  if (!id) return { empty: true };
  if (data?.id !== id || attempt !== data?.attempt) return { pending: true };
  return { ...data, retry: () => retry((n) => n + 1) };
}
export function Feedback({ data, subject }) {
  if (data.pending) return <span role="status">Lecture de {subject}…</span>;
  if (data.error)
    return (
      <span role="status">
        Copie indisponible · {subject}{" "}
        <button className="link" onClick={data.retry}>
          Réessayer
        </button>
      </span>
    );
  if (data.empty) return <span>Pas de copie pour {subject}.</span>;
  return null;
}
