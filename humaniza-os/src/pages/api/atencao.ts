// GET /api/atencao[?todos=1] — pedidos de atenção em aberto: os meus (ou todos, para o admin).
import type { APIRoute } from "astro";
import { requireAccess, canSeeClient } from "../../server/access";
import { COLLECTIONS, find, getOne } from "../../server/db";
import { handle, json } from "../../server/http";

export const GET: APIRoute = handle(async (_req, { url }) => {
  const access = await requireAccess(["admin", "team"]);
  const all = access.role === "admin" && url.searchParams.get("todos") === "1";
  const rows = await find(COLLECTIONS.contents, { attentionOpen: true }, { limit: 500 });
  const out: any[] = [];
  const clients = new Map<string, any>();
  for (const c of rows) {
    if (c.trashedAt) continue;
    if (!clients.has(c.clientId)) clients.set(c.clientId, await getOne(COLLECTIONS.clients, c.clientId));
    const client = clients.get(c.clientId);
    if (!canSeeClient(access, client)) continue;
    for (const a of (c.attention ?? []) as any[]) {
      if (a.done || (!all && a.to !== access.email)) continue;
      out.push({ ...a, contentId: c._id, projectId: c.projectId, title: c.title || "Sem tema", type: c.type, clientId: c.clientId, clientName: client?.name ?? "" });
    }
  }
  out.sort((x, y) => String(y.at).localeCompare(String(x.at)));
  return json(out);
});
