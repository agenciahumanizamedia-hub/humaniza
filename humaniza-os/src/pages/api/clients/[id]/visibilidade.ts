// PATCH /api/clients/:id/visibilidade — equipe escolhe quais blocos de resultado o cliente vê.
//       { hidden: string[] } (ids dos blocos ocultos). Vale para a tela do cliente e para o PDF.
import type { APIRoute } from "astro";
import { requireAccess, loadClientFor, requireModule, HttpError } from "../../../../server/access";
import { COLLECTIONS, patch } from "../../../../server/db";
import { handle, json } from "../../../../server/http";
import { readJson } from "../../../../server/util";

export const PATCH: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess();
  if (access.role === "client") throw new HttpError(403, "Só a equipe escolhe o que aparece para o cliente.");
  requireModule(access, "gerenciamento", "trafego");
  const client = await loadClientFor(access, params.id!);
  const b = await readJson(request);
  if (!Array.isArray(b.hidden)) throw new HttpError(400, "Lista inválida.");
  const hidden = [...new Set(b.hidden.map((x: unknown) => String(x).slice(0, 80)).filter((x: string) => /^[\w.:-]+$/.test(x)))].slice(0, 400);
  await patch(COLLECTIONS.clients, client._id, { resultsHidden: hidden });
  return json({ ok: true, hidden });
});
