import type { DB } from "./auth";
import { metrics, validRings } from "./src/features/measurement/saved";
import { inBrazil } from "./src/config/brazil";

export async function savedAreas(request: Request, db: DB, account: string, headers: Headers) {
  const error = (status: number) => new Response(null, { headers, status });
  if (request.method === "GET") {
    const rows = await db
      .prepare("SELECT id,name,rings,updated FROM saved_areas WHERE account=? ORDER BY updated DESC")
      .bind(account)
      .all<{ id: string; name: string; rings: string; updated: number }>();
    return Response.json(
      rows.results.map((r) => ({ ...r, rings: JSON.parse(r.rings) })),
      { headers },
    );
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) return error(415);
  if (Number(request.headers.get("content-length")) > 100000) return error(413);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return error(400);
  const { action, id, rings } = body;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (action !== "delete" && (!name || name.length > 80)) return error(400);
  if (action === "create") {
    if (!validRings(rings) || !rings.every((r) => r.every(inBrazil))) return error(400);
    try {
      if (!(metrics(rings).area > 0)) return error(400);
    } catch {
      return error(400);
    }
    const row = await db
      .prepare(
        "INSERT INTO saved_areas(account,id,name,rings,updated) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM saved_areas WHERE account=?)<100 RETURNING id",
      )
      .bind(account, crypto.randomUUID(), name, JSON.stringify(rings), Date.now(), account)
      .first();
    return row ? Response.json(row, { headers, status: 201 }) : error(409);
  }
  if (typeof id !== "string") return error(400);
  if (action !== "delete" && action !== "rename") return error(400);
  const row =
    action === "delete"
      ? await db.prepare("DELETE FROM saved_areas WHERE account=? AND id=? RETURNING id").bind(account, id).first()
      : await db
          .prepare("UPDATE saved_areas SET name=?,updated=? WHERE account=? AND id=? RETURNING id")
          .bind(name, Date.now(), account, id)
          .first();
  return row ? Response.json(row, { headers }) : error(404);
}
