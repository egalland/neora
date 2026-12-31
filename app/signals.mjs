import { content } from "./difference.mjs";
import { dayOf, displayDate, missing, readField } from "./trends.mjs";

export const issueNames = {
  absent: "Données absentes",
  stale: "Synchronisation périmée",
  failed: "Lecture interrompue",
  duplicate: "Doublons possibles",
  invalid: "Dates invalides",
  spread: "Écarts de volume",
};
const round = (n) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const stamp = (n) =>
  new Date(n).toLocaleString("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  });
export function checkSync(state, last, now = Date.now()) {
  const problems = [];
  if (!state?.checked)
    problems.push({
      kind: "absent",
      title: "Aucune synchronisation reçue",
      reason:
        "Une copie importée manuellement ne confirme pas la connexion de la passerelle.",
    });
  else if (now - state.checked >= 3600000)
    problems.push({
      kind: "stale",
      title: "Aucune vérification depuis au moins une heure",
      reason:
        "Dernier contrôle réussi le " +
        stamp(state.checked) +
        " (Paris). Deux intervalles de 30 minutes sont écoulés. Vérifie que Brave est ouvert et connecté.",
    });
  if (last?.at && !last.ok && last.at > (state?.checked || 0))
    problems.push({
      kind: "failed",
      title: "Dernier envoi en échec",
      reason:
        "La passerelle signale un échec depuis le dernier contrôle. Vérifie ses indications dans Brave.",
    });
  return problems;
}
export function fences(values) {
  if (values.length < 8) return null;
  const a = [...values].sort((a, b) => a - b);
  function quantile(p) {
    const x = (a.length - 1) * p,
      i = Math.floor(x);
    return a[i] + (a[Math.ceil(x)] - a[i]) * (x - i);
  }
  const q1 = quantile(0.25),
    q3 = quantile(0.75),
    iqr = q3 - q1;
  return { low: q1 - 1.5 * iqr, high: q3 + 1.5 * iqr, q1, q3 };
}
function sample(rows, unit = "lignes") {
  return (
    (unit === "entrées"
      ? "Entrées "
      : rows.length === 1 && typeof rows[0] === "number"
        ? "Ligne "
        : "Lignes ") +
    rows.slice(0, 5).join(", ") +
    (rows.length > 5 ? "…" : ".")
  );
}
export function inspectCopy(specs, source) {
  const issues = [];
  if (!specs.some((t) => t.rows.length))
    return [
      {
        kind: "absent",
        title: "Copie vide",
        reason: "Aucun tableau ne contient de ligne.",
      },
    ];
  const tasks = new Map(),
    intersections = [];
  for (const { name, rows, fields } of specs) {
    const field = fields[0];
    const push = (kind, title, reason) =>
      issues.push({ kind, title, reason, table: name });
    const isPrint =
      source === "sti" && ["Impressions", "Journal"].includes(name);
    if (!rows.length) continue;
    const repeated = [],
      exact = new Map(),
      ids = new Map(),
      collisions = [],
      invalid = [],
      absent = [],
      days = new Map();
    const key = ["uuid", "id", "k", "identifiant"].find((k) =>
      rows.some((r) => !missing(r[k])),
    );
    rows.forEach((row, i) => {
      const sig = content(row),
        id = key && row[key];
      if (exact.has(sig)) repeated.push(exact.get(sig) + 1 + " et " + (i + 1));
      else if (
        key &&
        !missing(id) &&
        ["string", "number"].includes(typeof id) &&
        ids.has(id)
      )
        collisions.push(ids.get(id) + 1 + " et " + (i + 1));
      if (!exact.has(sig)) exact.set(sig, i);
      if (key && !missing(id) && !ids.has(id)) ids.set(id, i);
      if (
        isPrint &&
        !missing(row.jobId) &&
        ["string", "number"].includes(typeof row.jobId)
      ) {
        if (tasks.has(row.jobId))
          intersections.push(
            tasks.get(row.jobId) + " et " + name + " " + (i + 1),
          );
        else tasks.set(row.jobId, name + " " + (i + 1));
      }
      if (!field) return;
      const raw = readField(row, field),
        day = dayOf(raw);
      if (missing(raw) || row.undated === true) absent.push(i + 1);
      else if (!day) invalid.push(i + 1);
      else days.set(day, (days.get(day) || 0) + 1);
    });
    if (repeated.length)
      push(
        "duplicate",
        repeated.length === 1
          ? "1 répétition exacte"
          : round(repeated.length) + " répétitions exactes",
        "Tous les champs coïncident, quel que soit leur ordre. " +
          sample(repeated),
      );
    if (collisions.length)
      push(
        "duplicate",
        collisions.length === 1
          ? "1 identifiant réutilisé"
          : round(collisions.length) + " réutilisations d’identifiants",
        "Même valeur du champ « " +
          key +
          " » avec des contenus différents. " +
          sample(collisions),
      );
    if (absent.length)
      push(
        "absent",
        absent.length === 1
          ? "1 ligne sans date"
          : round(absent.length) + " lignes sans date",
        "Champ « " +
          field +
          " » vide, absent ou signalé sans date. " +
          sample(absent),
      );
    if (invalid.length)
      push(
        "invalid",
        invalid.length === 1
          ? "1 date non reconnue"
          : round(invalid.length) + " dates non reconnues",
        "Le champ « " +
          field +
          " » contient une date invalide ou un format non pris en charge. " +
          sample(invalid),
      );
    if (
      !field &&
      ((source === "body" && name === "Journal") ||
        (source === "folio" && name === "Projets") ||
        isPrint)
    ) {
      push(
        "absent",
        "Aucun champ de date reconnu",
        "Ce tableau ne peut pas être placé sur la chronologie. La date de copie n’est pas utilisée à sa place.",
      );
    }
    const limits = fences([...days.values()]);
    if (limits) {
      const outside = [...days]
        .filter(([, n]) => n < limits.low || n > limits.high)
        .sort(([a], [b]) => b.localeCompare(a));
      if (outside.length)
        push(
          "spread",
          outside.length === 1
            ? "1 journée au volume inhabituel"
            : round(outside.length) + " journées au volume inhabituel",
          "Sur " +
            days.size +
            " jours renseignés (« " +
            field +
            " »), " +
            (limits.low === limits.high
              ? "la référence est de " +
                round(limits.high) +
                (limits.high === 1 ? " ligne" : " lignes")
              : "les bornes calculées sont " +
                round(limits.low) +
                " et " +
                round(limits.high) +
                " lignes") +
            " par jour. " +
            outside
              .slice(0, 5)
              .map(([d, n]) => displayDate(d) + " (" + n + ")")
              .join(", ") +
            (outside.length > 5 ? "…" : "."),
        );
    }
  }
  if (intersections.length)
    issues.push({
      kind: "duplicate",
      title: "Référence d’impression répétée",
      reason:
        "Même jobId dans les données d’impression. " +
        sample(intersections, "entrées"),
    });
  return issues;
}
