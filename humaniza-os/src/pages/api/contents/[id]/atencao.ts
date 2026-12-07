// POST /api/contents/:id/atencao — equipe pede a atenção de alguém num conteúdo (interno, o cliente não vê).
//   { to: e-mail, note }  cria o pedido para a pessoa
//   { resolve: id }       marca o pedido como resolvido
import type { APIRoute } from "astro";
import { requireAccess, requireModule, HttpError } from "../../../../server/access";
import { COLLECTIONS, find, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson, str } from "../../../../server/util";
import { loadContentFor } from "../../../../server/projects";
import { demandFromAttention, closeAttentionDemand } from "../../../../server/auto-demands";

export const POST: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin", "team"]);
  requireModule(access, "projetos");
  const { content, client } = await loadContentFor(access, params.id!);
  const b = await readJson(request);
  const list: any[] = Array.isArray(content.attention) ? [...content.attention] : [];
  const title = content.title || "conteúdo";
  let description = "";
  if (b.resolve) {
    const i = list.findIndex((a) => a.id === str(b.resolve, 60));
    if (i < 0) throw new HttpError(404, "Pedido não encontrado.");
    list[i] = { ...list[i], done: true, doneBy: access.name, doneAt: new Date().toISOString() };
    if (list[i].demandId) { try { await closeAttentionDemand(list[i].demandId); } catch (e) { console.warn("auto demand", e); } }
    description = `${access.name} resolveu o pedido de atenção em “${title}” (${client.name}).`;
  } else {
    const to = str(b.to, 200).toLowerCase();
    const note = str(b.note, 1000).trim();
    if (!to) throw new HttpError(400, "Escolha quem precisa ver.");
    if (!note) throw new HttpError(400, "Escreva o que a pessoa precisa olhar.");
    const [user] = await find(COLLECTIONS.users, { email: to }, { limit: 1 });
    if (!user || user.role === "client" || user.active === false) throw new HttpError(400, "Essa pessoa não está na equipe.");
    const att: any = { id: crypto.randomUUID(), to, toName: user.name, by: access.email, byName: access.name, note, at: new Date().toISOString(), done: false };
    if (b.demand) att.demandId = await demandFromAttention(content, att, str(b.dueDate, 10), access.email);
    list.unshift(att);
    description = `${access.name} pediu a atenção de ${user.name} em “${title}” (${client.name}): ${note}`;
  }
  const kept = list.filter((a) => !a.done).concat(list.filter((a) => a.done).slice(0, 10));
  await patch(COLLECTIONS.contents, content._id, { attention: kept, attentionOpen: kept.some((a) => !a.done) });
  await logActivity(access, { action: b.resolve ? "content.attention.done" : "content.attention", description, entityType: "content", entityId: content._id, clientId: client._id, visibleToClient: false });
  return json({ ok: true });
});
