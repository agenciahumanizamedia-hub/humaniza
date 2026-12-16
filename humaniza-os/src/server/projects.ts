// Regras de projetos/mês e conteúdos: quem vê o quê.
import { COLLECTIONS, getOne, type Row } from "./db";
import { loadClientFor, HttpError, channelGroups, type Access } from "./access";

export async function loadProjectFor(access: Access, id: string): Promise<{ project: Row; client: Row }> {
  const project = await getOne(COLLECTIONS.projects, id);
  if (!project || project.trashedAt) throw new HttpError(404, "Projeto não encontrado.");
  const client = await loadClientFor(access, project.clientId);
  return { project, client };
}

export async function loadContentFor(access: Access, id: string): Promise<{ content: Row; client: Row }> {
  const content = await getOne(COLLECTIONS.contents, id);
  if (!content) throw new HttpError(404, "Conteúdo não encontrado.");
  const client = await loadClientFor(access, content.clientId);
  return { content, client };
}

const hidden = (status: unknown) => !status || status === "Bloqueado";

/** O cliente só vê etapas que não estão bloqueadas. Equipe e admin veem tudo. */
export function projectView(access: Access, p: Row) {
  const base = {
    _id: p._id,
    clientId: p.clientId,
    period: p.period,
    periodSort: p.periodSort ?? "",
    strategicStatus: p.strategicStatus,
    productionStatus: p.productionStatus,
    calendarStatus: p.calendarStatus,
    approvalStatus: p.approvalStatus,
    history: (p.history ?? []).slice(0, access.role === "client" ? 30 : 200),
    stageProofs: p.stageProofs ?? {},
  };
  if (access.role !== "client")
    return {
      ...base, strategic: p.strategic ?? {}, calendar: p.calendar ?? {}, productionNote: p.productionNote ?? "", approvalNotes: p.approvalNotes ?? "",
      // Plano de mídia: admin e equipe com "Tráfego pago" liberado.
      mediaPlan: channelGroups(access).paid ? p.mediaPlan ?? null : null,
    };
  return {
    ...base,
    strategic: hidden(p.strategicStatus) ? null : p.strategic ?? {},
    // Cliente só vê o plano de mídia quando a equipe ligou "Enviar para o cliente" e o Planejamento está liberado.
    mediaPlan: !hidden(p.strategicStatus) && p.mediaPlan?.sendToClient ? p.mediaPlan : null,
    calendar: hidden(p.calendarStatus) ? null : { content: p.calendar?.content ?? "", note: p.calendar?.note ?? "" },
    productionNote: hidden(p.productionStatus) ? "" : p.productionNote ?? "",
    approvalNotes: hidden(p.approvalStatus) ? "" : p.approvalNotes ?? "",
  };
}

export function contentVisibleToClient(project: Row | null, c: Row): boolean {
  if (c.trashedAt) return false;
  if (!project) return false;
  return !hidden(project.productionStatus);
}

export function contentView(access: Access, c: Row) {
  const v: Record<string, unknown> = {
    _id: c._id,
    clientId: c.clientId,
    projectId: c.projectId,
    type: c.type,
    order: c.order ?? 0,
    title: c.title ?? "",
    fields: c.fields ?? {},
    postDate: c.postDate ?? "",
    week: c.week ?? "",
    status: c.status ?? "",
    driveLink: c.driveLink ?? "",
    referenceLink: c.referenceLink ?? "",
    clientApproval: c.clientApproval ?? "",
    clientNote: c.clientNote ?? "",
    clientActionAt: c.clientActionAt ?? "",
    adjustLog: Array.isArray(c.adjustLog) ? c.adjustLog.slice(0, 20) : [],
    images: Array.isArray(c.images) ? c.images.slice(0, 12) : [],
    approvalProof: c.approvalProof ?? null,
    decidedBy: c.decidedBy ?? "",
    occurrence: c.occurrence ?? null,
  };
  if (access.role !== "client") {
    Object.assign(v, { responsible: c.responsible ?? "", checklist: c.checklist ?? [], note: c.note ?? "", source: c.source ?? "", trashedAt: c.trashedAt ?? "",
      attention: Array.isArray(c.attention) ? c.attention.filter((a: any) => !a.done) : [] });
  }
  return v;
}

const PLATFORM_IDS = ["meta", "google", "tiktok", "youtube"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const txt = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").slice(0, n);
const date = (v: unknown) => (ISO.test(String(v ?? "")) ? String(v) : "");
const money = (v: unknown) => Math.min(100_000_000, Math.max(0, Math.round((Number(v) || 0) * 100) / 100));

/** Limpa o plano de mídia que vem do painel (só texto, números e datas). */
export function cleanMediaPlan(v: any) {
  const m = v && typeof v === "object" ? v : {};
  return {
    sendToClient: !!m.sendToClient,
    objective: txt(m.objective, 2000),
    strategy: txt(m.strategy, 3000),
    budget: money(m.budget),
    de: date(m.de),
    ate: date(m.ate),
    goals: (Array.isArray(m.goals) ? m.goals : []).slice(0, 12).map((g: any) => ({ label: txt(g?.label, 120), value: txt(g?.value, 60) })).filter((g: any) => g.label || g.value),
    campaigns: (Array.isArray(m.campaigns) ? m.campaigns : []).slice(0, 20).map((c: any) => ({
      id: txt(c?.id, 20) || Math.random().toString(36).slice(2, 10),
      name: txt(c?.name, 160),
      platform: PLATFORM_IDS.includes(c?.platform) ? c.platform : "meta",
      goal: txt(c?.goal, 160),
      audience: txt(c?.audience, 400),
      budget: money(c?.budget),
      de: date(c?.de),
      ate: date(c?.ate),
      creatives: txt(c?.creatives, 400),
    })),
    note: txt(m.note, 2000),
  };
}
