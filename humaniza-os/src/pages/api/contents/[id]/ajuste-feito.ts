// POST /api/contents/:id/ajuste-feito — equipe marca que o ajuste pedido pelo cliente foi feito.
//   { reply? } recado para o cliente (opcional). O conteúdo volta para "Aguardando aprovação" e sai das pendências.
import type { APIRoute } from "astro";
import { requireAccess, requireModule, HttpError } from "../../../../server/access";
import { COLLECTIONS, getOne, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson, str, historyLine } from "../../../../server/util";
import { loadContentFor } from "../../../../server/projects";
import { markContentDone } from "../../../../server/auto-demands";

export const POST: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin", "team"]);
  requireModule(access, "projetos");
  const { content, client } = await loadContentFor(access, params.id!);
  if (content.clientApproval !== "Ajustes" && content.status !== "Ajustes") throw new HttpError(400, "Este conteúdo não tem ajuste pendente.");
  const b = await readJson(request);
  const reply = str(b.reply, 1500).trim();
  const now = new Date().toISOString();
  const log = [{ request: content.clientNote ?? "", requestedAt: content.clientActionAt ?? "", doneBy: access.name, doneAt: now, reply }, ...(Array.isArray(content.adjustLog) ? content.adjustLog : [])].slice(0, 20);
  await patch(COLLECTIONS.contents, content._id, { clientApproval: "Ajuste feito", clientNote: "", status: "Aguardando aprovação", adjustLog: log, updatedBy: access.name });
  const title = content.title || "conteúdo";
  const project = await getOne(COLLECTIONS.projects, content.projectId);
  if (project) await patch(COLLECTIONS.projects, project._id, { history: [historyLine(access.name, `fez o ajuste pedido em “${title}”${reply ? `: ${reply}` : ""}`), ...(project.history ?? [])].slice(0, 300) });
  await logActivity(access, {
    action: "content.adjusted",
    description: `${access.name} fez o ajuste pedido em “${title}”${reply ? `: ${reply}` : ""} (${client.name}).`,
    entityType: "content", entityId: content._id, clientId: client._id, visibleToClient: true,
  });
  let closed = 0;
  try { closed = await markContentDone("ajuste", content); } catch (e) { console.warn("auto demand", e); }
  return json({ ok: true, closed });
});
