// POST /api/projects/:id/acao — aprovar ou pedir ajuste (etapa inteira ou um conteúdo).
// Cliente: decide sobre o que foi liberado para ele. Equipe/admin: também podem registrar.
// O cliente nunca edita o conteúdo: só aprova, pede ajuste ou sugere outra ordem.
import type { APIRoute } from "astro";
import { requireAccess, HttpError, requireModule } from "../../../../server/access";
import { COLLECTIONS, getOne, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson, str, historyLine, STAGE_LABEL, readProof, proofText, ProofError, type Stage } from "../../../../server/util";
import { loadProjectFor, contentVisibleToClient } from "../../../../server/projects";
import { addContentToDemand, markContentDone } from "../../../../server/auto-demands";
import { find } from "../../../../server/db";

const NEXT: Record<string, [string, string] | null> = {
  strategic: ["productionStatus", "Em desenvolvimento"],
  production: ["calendarStatus", "Em desenvolvimento"],
  calendar: ["approvalStatus", "Em desenvolvimento"],
  approval: null,
};

export const POST: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess();
  requireModule(access, "projetos");
  const { project, client } = await loadProjectFor(access, params.id!);
  const b = await readJson(request);
  const decision = str(b.decision, 20);
  const note = str(b.note, 3000);
  if (!["approve", "adjust", "order", "done", "approveAll", "reject"].includes(decision)) throw new HttpError(400, "Ação inválida.");
  // A equipe decidindo em nome do cliente precisa registrar como o cliente decidiu (canal, data, print).
  const staff = access.role !== "client";
  let proof: ReturnType<typeof readProof> = null;
  try { proof = staff && decision !== "done" ? readProof(b, access.name, ["approve", "approveAll", "reject"].includes(decision)) : null; }
  catch (e) { if (e instanceof ProofError) throw new HttpError(400, e.message); throw e; }
  if (decision === "reject" && !note) throw new HttpError(400, "Escreva o motivo da reprovação.");
  if (decision === "done" && access.role === "client") throw new HttpError(403, "Só a equipe marca o ajuste como feito.");
  if ((decision === "adjust" || decision === "order") && !note) throw new HttpError(400, "Escreva o que precisa mudar.");
  const who = access.role === "client" ? `${access.name} (cliente)` : access.name;
  const proofSuffix = proof ? ` [${proofText(proof)}]` : "";

  // Aprovar todos os conteúdos de uma vez (os que estão com ajuste pedido ficam de fora).
  if (decision === "approveAll") {
    if (access.role === "client" && (!project.productionStatus || project.productionStatus === "Bloqueado")) throw new HttpError(403, "Os roteiros ainda não foram liberados.");
    const all = (await find(COLLECTIONS.contents, { projectId: project._id }, { limit: 300 }))
      .filter((c) => !c.trashedAt && (access.role !== "client" || contentVisibleToClient(project, c)));
    // Já aprovados, em produção, agendados, postados ou que não vão ao ar ficam de fora (não geram demanda de novo).
    const DONE = ["Aprovado", "Em produção", "Agendado", "Postado", "Não será postado"];
    const todo = all.filter((c) => c.clientApproval !== "Aprovado" && c.clientApproval !== "Ajustes" && c.status !== "Ajustes" && !DONE.includes(c.status));
    if (!todo.length) throw new HttpError(400, "Não há conteúdos esperando aprovação.");
    const now = new Date().toISOString();
    for (const c of todo) {
      const fresh = { ...c, clientApproval: "Aprovado", clientNote: "", clientActionAt: now, status: ["Agendado", "Postado", "Em produção"].includes(c.status) ? c.status : "Aprovado" };
      await patch(COLLECTIONS.contents, c._id, { clientApproval: fresh.clientApproval, clientNote: "", clientActionAt: now, status: fresh.status, approvalProof: proof ?? null, decidedBy: access.role === "client" ? "client" : "team" });
      try { await markContentDone("ajuste", fresh); await addContentToDemand("producao", fresh, access.email); } catch (e) { console.warn("auto demand", e); }
    }
    const pendingAdjust = all.filter((c) => c.clientApproval === "Ajustes" || c.status === "Ajustes").length;
    const changes: Record<string, any> = {};
    let text = `aprovou ${todo.length} ${todo.length === 1 ? "conteúdo" : "conteúdos"} de uma vez`;
    if (!pendingAdjust && project.productionStatus !== "Aprovado" && project.productionStatus !== "Finalizado") {
      changes.productionStatus = "Aprovado";
      const next = NEXT.production;
      if (next && (!project[next[0]] || project[next[0]] === "Bloqueado")) changes[next[0]] = next[1];
      text += " e o Desenvolvimento ficou aprovado";
    } else if (pendingAdjust) text += ` (${pendingAdjust} com ajuste pedido ficaram de fora)`;
    text += proofSuffix;
    changes.history = [historyLine(who, text), ...(project.history ?? [])].slice(0, 300);
    await patch(COLLECTIONS.projects, project._id, changes);
    await logActivity(access, { action: "project.approveAll", description: `${who} ${text} (${project.period}).`, entityType: "project", entityId: project._id, clientId: client._id, visibleToClient: true });
    return json({ ok: true, approved: todo.length, pendingAdjust, stageApproved: !!changes.productionStatus });
  }

  if (b.contentId) {
    const content = await getOne(COLLECTIONS.contents, str(b.contentId, 100));
    if (!content || content.projectId !== project._id) throw new HttpError(404, "Conteúdo não encontrado.");
    if (access.role === "client" && !contentVisibleToClient(project, content)) throw new HttpError(404, "Conteúdo não encontrado.");
    const label = decision === "approve" ? "Aprovado" : decision === "adjust" ? "Ajustes" : decision === "reject" ? "Reprovado" : "Sugestão de ordem";
    const newStatus = decision === "approve" ? "Aprovado" : decision === "adjust" ? "Ajustes" : decision === "reject" ? "Não será postado" : content.status;
    await patch(COLLECTIONS.contents, content._id, {
      clientApproval: label,
      clientNote: note,
      clientActionAt: new Date().toISOString(),
      status: newStatus,
      approvalProof: proof ?? null,
      decidedBy: access.role === "client" ? "client" : "team",
    });
    const text = `${label === "Aprovado" ? "aprovou" : label === "Ajustes" ? "pediu ajuste em" : label === "Reprovado" ? "reprovou (não será postado)" : "sugeriu outra ordem para"} “${content.title || "conteúdo"}”${note ? `: ${note}` : ""}${proofSuffix}`;
    const fresh = { ...content, clientApproval: label, clientNote: note, status: newStatus };
    try {
      if (decision === "adjust") await addContentToDemand("ajuste", fresh, access.email);
      if (decision === "approve") { await markContentDone("ajuste", fresh); await addContentToDemand("producao", fresh, access.email); }
      if (decision === "reject") { await markContentDone("ajuste", fresh); await markContentDone("producao", fresh); }
    } catch (e) { console.warn("auto demand", e); }
    await patch(COLLECTIONS.projects, project._id, { history: [historyLine(who, text), ...(project.history ?? [])].slice(0, 300) });
    await logActivity(access, {
      action: `content.${decision}`,
      description: `${who} ${text} (${project.period}).`,
      entityType: "content",
      entityId: content._id,
      clientId: client._id,
      visibleToClient: true,
    });
    return json({ ok: true });
  }

  const stage = str(b.stage, 20) as Stage;
  if (!(stage in STAGE_LABEL)) throw new HttpError(400, "Etapa inválida.");
  const key = `${stage}Status`;
  if (access.role === "client" && (!project[key] || project[key] === "Bloqueado")) throw new HttpError(403, "Essa etapa ainda não foi liberada.");
  const changes: Record<string, any> = {};
  let text = "";
  if (decision === "reject") throw new HttpError(400, "Reprovação é feita em cada conteúdo.");
  if (decision === "done") {
    if (project[key] !== "Ajustes solicitados") throw new HttpError(400, "Esta etapa não tem ajuste pendente.");
    changes[key] = "Aguardando aprovação";
    text = `fez os ajustes pedidos em ${STAGE_LABEL[stage]}${note ? `: ${note}` : ""}`;
  } else if (decision === "approve") {
    changes[key] = stage === "approval" ? "Finalizado" : "Aprovado";
    const next = NEXT[stage];
    if (next && (!project[next[0]] || project[next[0]] === "Bloqueado")) changes[next[0]] = next[1];
    text = `aprovou ${STAGE_LABEL[stage]}${note ? `: ${note}` : ""}${proofSuffix}`;
    if (proof) changes.stageProofs = { ...(project.stageProofs ?? {}), [stage]: proof };
  } else {
    changes[key] = "Ajustes solicitados";
    text = `pediu ajustes em ${STAGE_LABEL[stage]}: ${note}${proofSuffix}`;
  }
  changes.history = [historyLine(who, text), ...(project.history ?? [])].slice(0, 300);
  await patch(COLLECTIONS.projects, project._id, changes);
  // Desenvolvimento aprovado de uma vez: os conteúdos vão para as demandas de produção.
  if (decision === "approve" && stage === "production") {
    try {
      const list = (await find(COLLECTIONS.contents, { projectId: project._id }, { limit: 200 })).filter((c) => !c.trashedAt && c.clientApproval !== "Ajustes");
      for (const c of list) await addContentToDemand("producao", c, access.email);
    } catch (e) { console.warn("auto demand", e); }
  }
  await logActivity(access, {
    action: `project.${decision}`,
    description: `${who} ${text} (${project.period}).`,
    entityType: "project",
    entityId: project._id,
    clientId: client._id,
    visibleToClient: true,
  });
  return json({ ok: true });
});
