import { env } from "cloudflare:workers";
import { normalize } from "../../../formats.mjs";
export const dynamic = "force-dynamic";
const extension = "chrome-extension://mfplalllalianakpnkdcalfaiidniilc";
const sources = {
  body: ["demo-body", "BodyOS"],
  sti: ["sti3d", "STI3D"],
  folio: ["folio-inventaire", "Folio"],
};
const fail = (status: number) =>
  Response.json(
    { ok: false },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
const ok = (changed: boolean, rows: number, at: number) =>
  Response.json(
    { ok: true, changed, rows, at },
    { headers: { "Cache-Control": "private, no-store" } },
  );
const max = 13 * 1024 * 1024;
function accepted(req: Request) {
  const origin = req.headers.get("origin");
  return (
    origin === extension ||
    (origin === new URL(req.url).origin &&
      !["cross-site", "same-site"].includes(
        req.headers.get("sec-fetch-site") || "",
      ))
  );
}
export async function OPTIONS(req: Request) {
  if (req.headers.get("origin") !== extension) return fail(403);
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": extension,
      "Access-Control-Allow-Headers": "X-Atlas-Sync, Content-Type",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "POST",
      Vary: "Origin",
    },
  });
}
async function ingest(req: Request) {
  const uid = req.headers.get("oai-authenticated-user-id"),
    owner = (env as unknown as Record<string, string>).ATLAS_OWNER;
  if (Number(req.headers.get("content-length")) > max) return fail(413);
  const raw = await req.arrayBuffer();
  if (
    !uid ||
    !owner ||
    req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase() !==
      owner.trim().toLowerCase()
  )
    return fail(403);
  if (
    !accepted(req) ||
    req.headers.get("X-Atlas-Sync") !== "2" ||
    !req.headers.get("Content-Type")?.startsWith("application/json")
  )
    return fail(403);
  if (raw.byteLength > max) return fail(413);
  const input = JSON.parse(new TextDecoder().decode(raw)),
    src = input?.source as keyof typeof sources,
    data = input?.data;
  if (
    typeof src !== "string" ||
    !Object.hasOwn(sources, src) ||
    !data ||
    data.error ||
    data.format === "atlas-1"
  )
    return fail(400);
  if (
    (src === "body" &&
      (data.format !== "bodyos-backup" || !Array.isArray(data.logs))) ||
    (src === "folio" && !Array.isArray(data.rows)) ||
    (src === "sti" &&
      !["models", "prints", "spools"].every((k) => Array.isArray(data.db?.[k])))
  )
    return fail(422);
  const [site, title] = sources[src];
  let tables: Record<string, unknown[]>;
  try {
    tables = normalize(data, src) as Record<string, unknown[]>;
  } catch {
    return fail(422);
  }
  const counts = Object.fromEntries(
    Object.entries(tables).map(([k, v]) => [k, v.length]),
  );
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!total || Object.keys(counts).length > 150) return fail(422);
  // Date d’export, ordre des champs et en-têtes HTTP ne font pas partie des données.
  const canonical = JSON.stringify({ format: "atlas-1", tables }, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
  const bytes = new TextEncoder().encode(canonical);
  if (bytes.length > 12 * 1024 * 1024) return fail(413);
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  const db = env.DB!,
    bucket = env.BUCKET!,
    key = uid + "/" + site,
    at = Date.now();
  const update = await db
    .prepare(
      "UPDATE sync_states SET checked=max(checked,?) WHERE key=? AND digest=? AND owner=? AND EXISTS(SELECT 1 FROM snapshots WHERE snapshots.id=sync_states.snapshot AND snapshots.owner=sync_states.owner)",
    )
    .bind(at, key, hash, uid)
    .run();
  if (update.meta.changes) return ok(false, total, at);
  const id = crypto.randomUUID(),
    path = "copies/" + encodeURIComponent(uid) + "/" + id + ".json";
  await bucket.put(path, bytes);
  // Toutes les écritures D1 se font ensemble. Une seconde requête identique ne crée pas de doublon.
  const [state, insert] = await db.batch([
    db
      .prepare(
        "INSERT INTO sync_states(key,owner,site,snapshot,digest,checked,changed,total) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET snapshot=excluded.snapshot,digest=excluded.digest,checked=excluded.checked,changed=excluded.changed,total=excluded.total WHERE excluded.checked >= sync_states.checked AND (sync_states.digest<>excluded.digest OR NOT EXISTS(SELECT 1 FROM snapshots WHERE id=sync_states.snapshot AND owner=sync_states.owner))",
      )
      .bind(key, uid, site, id, hash, at, at, total),
    db
      .prepare(
        "INSERT INTO snapshots(id,owner,site,label,created,bytes,counts) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM sync_states WHERE key=? AND snapshot=? AND owner=?)",
      )
      .bind(
        id,
        uid,
        site,
        "Synchro · " + title,
        at,
        bytes.length,
        JSON.stringify(counts),
        key,
        id,
        uid,
      ),
  ]);
  if (!state.meta.changes || !insert.meta.changes) {
    await bucket.delete(path);
    return ok(false, total, at);
  }
  return ok(true, total, at);
}
export async function POST(req: Request) {
  let res;
  try {
    res = await ingest(req);
  } catch (e) {
    res = fail(e instanceof SyntaxError ? 400 : 503);
  }
  if (req.headers.get("origin") === extension) {
    res.headers.set("Access-Control-Allow-Origin", extension);
    res.headers.set("Access-Control-Allow-Credentials", "true");
    res.headers.set("Vary", "Origin");
  }
  return res;
}
