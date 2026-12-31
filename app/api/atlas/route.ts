import { env } from "cloudflare:workers";
import catalogue from "./catalogue.json";
import { folioOrigin } from "./origin";
import { z } from "zod";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Type": "application/json; charset=utf-8",
};
const json = (data: unknown, status = 200) =>
  Response.json(data, { headers, status });
const fail = (error: string, status = 400) => json({ error }, status);
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,89}$/);
const https = z
  .string()
  .max(800)
  .refine((s) => {
    try {
      const u = new URL(s);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  });
const prefs = z
  .object({
    favorite: z.boolean(),
    hidden: z.boolean(),
    note: z.string().max(2500),
    name: z.string().trim().min(1).max(100).optional(),
    category: z.string().min(1).max(50).optional(),
    url: https.optional(),
  })
  .strict();
const settings = z
  .object({
    prefs: z.record(id, prefs),
    added: z
      .array(
        z.object({
          id: id.refine((s) => s.startsWith("ext-")),
          name: z.string().trim().min(1).max(100),
          url: https,
          category: z.string().min(1).max(50),
          desc: z.string().max(500),
          date: z.string().max(20),
          access: z.enum(["Public", "Privé", "Externe"]),
        }),
      )
      .max(500),
  })
  .strict();
const unsafe = (s: string) =>
  ["__proto__", "prototype", "constructor"].includes(s);
function checked(t: unknown, level = 0): boolean {
  if (level > 32) return false;
  if (t == null || typeof t !== "object")
    return typeof t !== "number" || Number.isFinite(t);
  return Object.entries(t).every(
    ([k, v]) => !unsafe(k) && checked(v, level + 1),
  );
}
function summary(tables: any) {
  if (
    !tables ||
    typeof tables !== "object" ||
    Array.isArray(tables) ||
    Object.keys(tables).length > 150 ||
    !Object.keys(tables).length ||
    !checked(tables)
  )
    return null;
  const counts: Record<string, number> = {};
  let n = 0;
  for (const [k, rows] of Object.entries(tables)) {
    if (
      !k.trim() ||
      k.length > 60 ||
      !Array.isArray(rows) ||
      !rows.every((r) => r && typeof r === "object" && !Array.isArray(r))
    )
      return null;
    counts[k] = rows.length;
    n += rows.length;
  }
  return n <= 60000 ? counts : null;
}
async function handle(req: Request) {
  const vars = env as unknown as Record<string, string>;
  const user = req.headers.get("oai-authenticated-user-id");
  const email = req.headers
    .get("oai-authenticated-user-email")
    ?.trim()
    .toLowerCase();
  if (
    !user ||
    !email ||
    !vars.ATLAS_OWNER ||
    email !== vars.ATLAS_OWNER.trim().toLowerCase()
  )
    return fail("Accès réservé au propriétaire connecté.", 403);
  const db = env.DB!,
    bucket = env.BUCKET!;
  const url = new URL(req.url);
  const file = (key: string) =>
    "copies/" + encodeURIComponent(user) + "/" + key + ".json";
  const row = (key: string) =>
    db
      .prepare("SELECT id FROM snapshots WHERE id=? AND owner=?")
      .bind(key, user)
      .first();
  if (req.method === "GET") {
    const key = url.searchParams.get("id");
    if (key) {
      if (!z.string().uuid().safeParse(key).success || !(await row(key)))
        return fail("Version introuvable.", 404);
      const obj = await bucket.get(file(key));
      return obj
        ? new Response(obj.body, { headers })
        : fail("Copie indisponible.", 404);
    }
    if (url.searchParams.get("read") === "folio") {
      if (!vars.FOLIO_READ || !folioOrigin)
        return fail("Import par fichier disponible.", 409);
      const res = await fetch(folioOrigin + "/inventory.js", {
        headers: { "OAI-Sites-Authorization": "Bearer " + vars.FOLIO_READ },
        redirect: "error",
        signal: AbortSignal.timeout(16000),
      });
      if (!res.ok)
        return fail("Folio est indisponible. Utilise son export CSV.", 502);
      const src = await res.text();
      if (src.length > 12000000 || !/^\s*window\.FOLIO_DATA\s*=/.test(src))
        return fail("Inventaire non reconnu.", 502);
      const result = JSON.parse(
        src.replace(/^\s*window\.FOLIO_DATA\s*=\s*/, "").replace(/;\s*$/, ""),
      );
      if (!Array.isArray(result.rows))
        return fail("Inventaire non reconnu.", 502);
      return json({ rows: result.rows });
    }
    const [config, versions, receivers] = await Promise.all([
      db
        .prepare("SELECT revision,settings FROM libraries WHERE owner=?")
        .bind(user)
        .first<{ revision: number; settings: string }>(),
      db
        .prepare(
          "SELECT id,site,label,created,bytes,counts FROM snapshots WHERE owner=? ORDER BY created DESC",
        )
        .bind(user)
        .all(),
      db
        .prepare(
          "SELECT site,checked,changed,snapshot,total FROM sync_states WHERE owner=?",
        )
        .bind(user)
        .all(),
    ]);
    return json({
      catalogue,
      sync: receivers.results,
      revision: config?.revision || 0,
      settings: config ? JSON.parse(config.settings) : { prefs: {}, added: [] },
      versions: versions.results.map((v) => ({
        ...v,
        counts: JSON.parse(v.counts as string),
      })),
    });
  }
  const max = 13 * 1024 * 1024;
  if (Number(req.headers.get("Content-Length")) > max)
    return fail("Fichier trop volumineux.", 413);
  const raw = await req.arrayBuffer();
  if (raw.byteLength > max) return fail("Fichier trop volumineux.", 413);
  if (
    req.headers.get("X-Atlas") !== "1" ||
    !req.headers.get("content-type")?.startsWith("application/json") ||
    ["same-site", "cross-site"].includes(
      req.headers.get("sec-fetch-site") || "",
    ) ||
    (req.headers.get("origin") && req.headers.get("origin") !== url.origin)
  )
    return fail("Origine refusée.", 403);
  const body = JSON.parse(new TextDecoder().decode(raw));
  if (body.action === "config") {
    const cfg = settings.safeParse(body.settings);
    if (
      !cfg.success ||
      !Number.isSafeInteger(body.revision) ||
      !checked(body.settings)
    )
      return fail("Vérifie les champs du site.");
    const v = JSON.stringify(cfg.data);
    if (new TextEncoder().encode(v).length > 850000)
      return fail("Annuaire trop volumineux.", 413);
    const op =
      body.revision === 0
        ? db
            .prepare(
              "INSERT OR IGNORE INTO libraries(owner,revision,settings) VALUES(?,1,?)",
            )
            .bind(user, v)
        : db
            .prepare(
              "UPDATE libraries SET settings=?,revision=revision+1 WHERE owner=? AND revision=?",
            )
            .bind(v, user, body.revision);
    if (!(await op.run()).meta.changes)
      return fail("Modifié dans un autre onglet. Actualise l’annuaire.", 409);
    return json({ revision: body.revision + 1 });
  }
  if (body.action === "save") {
    const counts = summary(body.tables);
    const label = z.string().trim().min(1).max(100).safeParse(body.label);
    if (!counts || !label.success || !id.safeParse(body.site).success)
      return fail(
        "Copie invalide. Vérifie le nom, les champs ou le nombre de lignes.",
      );
    const data = JSON.stringify({ format: "atlas-1", tables: body.tables }),
      bytes = new TextEncoder().encode(data).length;
    if (bytes > 12 * 1024 * 1024)
      return fail("Copie supérieure à 12 Mio.", 413);
    const key = crypto.randomUUID(),
      created = Date.now();
    await bucket.put(file(key), data);
    try {
      await db
        .prepare(
          "INSERT INTO snapshots(id,owner,site,label,created,bytes,counts) VALUES(?,?,?,?,?,?,?)",
        )
        .bind(
          key,
          user,
          body.site,
          label.data,
          created,
          bytes,
          JSON.stringify(counts),
        )
        .run();
    } catch (e) {
      await bucket.delete(file(key));
      throw e;
    }
    return json(
      { id: key, site: body.site, label: label.data, created, bytes, counts },
      201,
    );
  }
  if (
    body.action === "remove" &&
    z.string().uuid().safeParse(body.id).success &&
    body.confirm === body.id
  ) {
    if (!(await row(body.id))) return fail("Version introuvable.", 404);
    await db
      .prepare("DELETE FROM sync_states WHERE snapshot=? AND owner=?")
      .bind(body.id, user)
      .run();
    await bucket.delete(file(body.id));
    await db
      .prepare("DELETE FROM snapshots WHERE owner=? AND id=?")
      .bind(user, body.id)
      .run();
    return json({ removed: true });
  }
  return fail("Action inconnue.");
}
async function route(req: Request) {
  try {
    return await handle(req);
  } catch (e) {
    if (e instanceof SyntaxError) return fail("Format invalide.");
    return fail(
      "Opération indisponible. Réessaie ou utilise un fichier local.",
      503,
    );
  }
}
export const GET = route;
export const POST = route;
