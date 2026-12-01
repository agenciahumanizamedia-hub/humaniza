// POST /api/admin/compactar-metricas[?cliente=ID] — converte os números do Meta do formato antigo
// (1 item por dia/publicação/campanha) para pacotes mensais por cliente. Admin. Pode rodar de novo
// sem risco: clientes já convertidos não mudam.
import type { APIRoute } from "astro";
import { requireAccess } from "../../../server/access";
import { COLLECTIONS, findAll } from "../../../server/db";
import { handle, json } from "../../../server/http";
import { compactClient } from "../../../server/metrics-store";

export const POST: APIRoute = handle(async (_req, { url }) => {
  await requireAccess(["admin"]);
  const only = url.searchParams.get("cliente");
  const ids = only ? [only] : (await findAll(COLLECTIONS.clients)).map((c) => c._id);
  const results: Record<string, unknown>[] = [];
  for (const id of ids) {
    try {
      results.push({ clientId: id, ...(await compactClient(id)) });
    } catch (e) {
      results.push({ clientId: id, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return json({ results });
});
