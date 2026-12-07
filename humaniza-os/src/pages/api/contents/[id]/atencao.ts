// POST /api/contents/:id/atencao — equipe pede a atenção de alguém num conteúdo (interno, o cliente não vê).
//   { to: e-mail, note }  cria o pedido para a pessoa
//   { resolve: id }       marca o pedido como resolvido
//   { edit: id, note?, to?, demand?, dueDate? }  corrige o pedido (quem pediu ou admin); liga/desliga a demanda
import type { APIRoute } from "astro";
import { requireAccess, requireModule, HttpError } from "../../../../server/access";
import { COLLECTIONS, find, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson, str } from "../../../../server/util";
import { loadContentFor } from "../../../../server/projects";
import { demandFromAttention, closeAttentionDemand } from "../../../../server/auto-demands";
import { getOne } from "../../../../server/db";

export const POST: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin", "team"]);
  requireModule(access, "projetos");
  const { content, client } = await loadContentFor(access, params.id!);
  const b = await readJson(request);
  const list: any[] = Array.isArray(content.attention) ? [...content.attention] : [];
  const title = content.title || "conteúdo";
  let description = "";
  if (b.edit) {
    const i = list.findIndex((a) => a.id === str(b.edit, 60) && !a.done);
    if (i < 0) throw new HttpError(404, "Pedido não encontrado ou já resolvido.");
    const a = { ...list[i] };
    if (a.by !== access.email && access.role !== "admin") throw new HttpError(403, "Só quem fez o pedido (ou um administrador) pode editar.");
    const notes: string[] = [];
    if ("note" in b) { const n = str(b.note, 1000).trim(); if (!n) throw new HttpError(400, "Escreva o que a pessoa precisa olhar."); if (n !== a.note) { a.note = n; notes.push("texto"); } }
    if ("to" in b && str(b.to, 200).toLowerCase() !== a.to) {
      const to = str(b.to, 200).toLowerCase();
      const [user] = await find(COLLECTIONS.users, { email: to }, { limit: 1 });
      if (!user || user.role === "client" || user.active === false) throw new HttpError(400, "Essa pessoa não está na equipe.");
      a.to = to; a.toName = user.name; notes.push(`agora para ${user.name}`);
    }
    if ("dueDate" in b) a.dueDate = /^\d{4}-\d{2}-\d{2}$/.test(str(b.dueDate, 10)) ? str(b.dueDate, 10) : "";
    const wantDemand = "demand" in b ? !!b.demand : !!a.demandId;
    if (wantDemand && !a.demandId) { a.demandId = await demandFromAttention(content, a, a.dueDate ?? "", access.email); notes.push("virou demanda"); }
    else if (!wantDemand && a.demandId) {
      const d = await getOne(COLLECTIONS.demands, a.demandId);
      if (d && !d.trashedAt) await patch(COLLECTIONS.demands, d._id, { trashedAt: new Date().toISOString() });
      a.demandId = ""; notes.push("deixou de ser demanda (foi para a lixeira)");
    } else if (a.demandId) {
      const d = await getOne(COLLECTIONS.demands, a.demandId);
      if (d) await patch(COLLECTIONS.demands, d._id, {
        title: `${a.note.slice(0, 90)} · ${content.title || "conteúdo"}`,
        description: `Pedido de atenção de ${a.byName}: ${a.note}\nConteúdo: ${content.title || "Sem tema"}. Quando concluir aqui, o pedido no roteiro fecha junto.`,
        assignees: [a.to], dueDate: a.dueDate ?? d.dueDate ?? "",
      });
    }
    a.editedAt = new Date().toISOString(); a.editedBy = access.name;
    list[i] = a;
    description = `${access.name} editou o pedido de atenção em “${title}” (${client.name})${notes.length ? `: ${notes.join("; ")}` : ""}.`;
  } else if (b.resolve) {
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
    const att: any = { id: crypto.randomUUID(), to, toName: user.name, by: access.email, byName: access.name, note, at: new Date().toISOString(), done: false, dueDate: /^\d{4}-\d{2}-\d{2}$/.test(str(b.dueDate, 10)) ? str(b.dueDate, 10) : "" };
    if (b.demand) att.demandId = await demandFromAttention(content, att, str(b.dueDate, 10), access.email);
    list.unshift(att);
    description = `${access.name} pediu a atenção de ${user.name} em “${title}” (${client.name}): ${note}`;
  }
  const kept = list.filter((a) => !a.done).concat(list.filter((a) => a.done).slice(0, 10));
  await patch(COLLECTIONS.contents, content._id, { attention: kept, attentionOpen: kept.some((a) => !a.done) });
  await logActivity(access, { action: b.edit ? "content.attention.edit" : b.resolve ? "content.attention.done" : "content.attention", description, entityType: "content", entityId: content._id, clientId: client._id, visibleToClient: false });
  return json({ ok: true });
});
