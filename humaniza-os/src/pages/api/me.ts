// GET /api/me — perfil de quem está logado. 401 quando não há login liberado.
import type { APIRoute } from "astro";
import { requireAccess } from "../../server/access";
import { getOne, COLLECTIONS } from "../../server/db";
import { handle, json } from "../../server/http";

export const GET: APIRoute = handle(async () => {
  const a = await requireAccess();
  const previewName = a.preview && a.clientId ? ((await getOne(COLLECTIONS.clients, a.clientId).catch(() => null)) as any)?.name ?? "" : "";
  return json({ name: a.preview ? previewName || "Cliente" : a.name, email: a.preview ? "" : a.email, role: a.role, clientId: a.clientId, permission: a.permission, modules: a.modules, preview: !!a.preview, previewName });
});
