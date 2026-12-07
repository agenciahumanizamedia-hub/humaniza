// Demandas automáticas: o sistema cria, agrupa e fecha demandas sozinho a partir do que acontece
// nos projetos, e manda cada uma para o responsável da área.
//
//   ajuste    — o cliente pediu ajuste num conteúdo → "Ajustes pedidos · Cliente (período)"
//   producao  — o conteúdo foi aprovado → "Produzir N Reels · Cliente · Semana X"
//   atencao   — um pedido de atenção que alguém transformou em demanda
//
// Agrupa por projeto + área (+ semana, na produção): vários conteúdos viram uma demanda com checklist.
// Fecha sozinha quando todos os itens terminam (ajuste feito / agendado ou postado).
// Depois de ARCHIVE_DAYS no "Concluído", a demanda sai do quadro (é apagada, para não pesar o banco)
// e fica registrada no histórico do projeto.
import { COLLECTIONS, find, findAll, create, patch, getOne, removeOne, type Row } from "./db";
import { historyLine } from "./util";

export const AREAS = { reels: "Reels", trafego: "Tráfego pago", criativo: "Criativo e página" } as const;
export type Area = keyof typeof AREAS;
export const ARCHIVE_DAYS = 7;
const DONE = "Concluído";

export async function getAreaOwners(): Promise<Record<Area, string>> {
  const [row] = await find(COLLECTIONS.settings, { key: "areaOwners" }, { limit: 1 });
  const d = row?.data ?? {};
  return { reels: d.reels ?? "", trafego: d.trafego ?? "", criativo: d.criativo ?? "" };
}
export async function saveAreaOwners(data: Record<Area, string>) {
  const [row] = await find(COLLECTIONS.settings, { key: "areaOwners" }, { limit: 1 });
  if (row) await patch(COLLECTIONS.settings, row._id, { data });
  else await create(COLLECTIONS.settings, { key: "areaOwners", data });
}

export const areaOfContent = (type: string): Area => (type === "roteiro" ? "reels" : "criativo");
const TYPE_PLURAL: Record<string, [string, string]> = { roteiro: ["Reels", "Reels"], carrossel: ["carrossel", "carrosséis"], estatico: ["estático", "estáticos"] };
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
const today = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

function titleFor(kind: string, client: Row, project: Row, area: Area, items: { type?: string }[], week: string) {
  const n = items.length;
  if (kind === "ajuste") return `Ajustes pedidos (${n}) · ${client.name} · ${project.period}`;
  const types = new Set(items.map((i) => i.type));
  const t = types.size === 1 ? TYPE_PLURAL[[...types][0] ?? ""] : null;
  const what = t ? `${n} ${n === 1 ? t[0] : t[1]}` : `${n} conteúdos`;
  return `${area === "reels" ? "Gravar e editar" : "Produzir"} ${what} · ${client.name}${week ? ` · ${week}` : ` · ${project.period}`}`;
}

/** Coloca um conteúdo na demanda automática do grupo (cria a demanda se não existir). */
export async function addContentToDemand(kind: "ajuste" | "producao", content: Row, by: string): Promise<void> {
  if (content.trashedAt) return;
  if (kind === "producao" && ["Agendado", "Postado"].includes(content.status)) return;
  const [project, client] = await Promise.all([getOne(COLLECTIONS.projects, content.projectId), getOne(COLLECTIONS.clients, content.clientId)]);
  if (!project || !client) return;
  const area = areaOfContent(content.type);
  const week = kind === "producao" ? content.week || "" : "";
  const groupKey = `${kind}:${project._id}:${area}${week ? `:${week}` : ""}`;
  const open = (await find(COLLECTIONS.demands, { groupKey }, { limit: 20 })).filter((d) => d.column !== DONE && !d.trashedAt);
  // já está numa demanda aberta deste tipo? então só reabre o item
  for (const d of open) {
    const items: any[] = d.checklist ?? [];
    const i = items.findIndex((x) => x.contentId === content._id);
    if (i >= 0) {
      if (items[i].done) { items[i] = { ...items[i], done: false }; await patch(COLLECTIONS.demands, d._id, { checklist: items }); }
      return;
    }
  }
  const label = `${content.title || "Sem tema"}${content.postDate ? ` (${content.postDate.slice(8, 10)}/${content.postDate.slice(5, 7)})` : ""}${kind === "ajuste" && content.clientNote ? ` — cliente: ${String(content.clientNote).slice(0, 120)}` : ""}`;
  const item = { label, done: false, contentId: content._id, type: content.type };
  const owners = await getAreaOwners();
  const due = kind === "ajuste" ? addDays(today(), 2) : content.postDate ? addDays(content.postDate, -2) : "";
  if (open[0]) {
    const d = open[0];
    const items = [...(d.checklist ?? []), item];
    const dates = [d.dueDate, due].filter(Boolean).sort();
    await patch(COLLECTIONS.demands, d._id, { checklist: items, title: titleFor(kind, client, project, area, items, week), dueDate: dates[0] ?? "" });
    return;
  }
  const items = [item];
  await create(COLLECTIONS.demands, {
    title: titleFor(kind, client, project, area, items, week),
    description: kind === "ajuste"
      ? "Criada sozinha: o cliente pediu ajuste. Marque “Ajuste feito” em cada roteiro do projeto; a demanda fecha sozinha quando todos estiverem feitos."
      : "Criada sozinha: conteúdos aprovados pelo cliente. Ela fecha sozinha quando todos estiverem “Agendado” ou “Postado”.",
    clientId: client._id, projectId: project._id, column: "A fazer", priority: kind === "ajuste" ? "Alta" : "Média", dueDate: due,
    assignees: owners[area] ? [owners[area]] : [], links: [], imageUrl: "", order: Date.now(), createdBy: by, trashedAt: "",
    comments: [], checklist: items, kind, area, groupKey, auto: true,
  });
}

/** Marca o conteúdo como feito nas demandas automáticas do tipo; fecha a demanda se tudo terminou.
 *  Devolve quantas demandas foram concluídas agora (para a animação). */
export async function markContentDone(kind: "ajuste" | "producao", content: Row): Promise<number> {
  const rows = (await find(COLLECTIONS.demands, { kind, projectId: content.projectId }, { limit: 50 })).filter((d) => d.column !== DONE && !d.trashedAt);
  let closed = 0;
  for (const d of rows) {
    const items: any[] = d.checklist ?? [];
    const i = items.findIndex((x) => x.contentId === content._id && !x.done);
    if (i < 0) continue;
    items[i] = { ...items[i], done: true };
    const all = items.every((x) => x.done);
    await patch(COLLECTIONS.demands, d._id, { checklist: items, ...(all ? { column: DONE, doneAt: new Date().toISOString(), closedBy: "auto" } : {}) });
    if (all) closed++;
  }
  return closed;
}

/** Demanda vinda de um pedido de atenção. */
export async function demandFromAttention(content: Row, att: { id: string; to: string; toName: string; note: string; byName: string }, due: string, by: string): Promise<string> {
  const client = await getOne(COLLECTIONS.clients, content.clientId);
  const row = await create(COLLECTIONS.demands, {
    title: `${att.note.slice(0, 90)} · ${content.title || "conteúdo"}`,
    description: `Pedido de atenção de ${att.byName}: ${att.note}\nConteúdo: ${content.title || "Sem tema"}. Quando concluir aqui, o pedido no roteiro fecha junto.`,
    clientId: client?._id ?? "", projectId: content.projectId, column: "A fazer", priority: "Média",
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : "", assignees: [att.to], links: [], imageUrl: "", order: Date.now(), createdBy: by, trashedAt: "",
    comments: [], checklist: [{ label: content.title || "Sem tema", done: false, contentId: content._id, type: content.type }],
    kind: "atencao", area: areaOfContent(content.type), attentionId: att.id, contentId: content._id, auto: true,
  });
  return row._id;
}

/** Fecha a demanda ligada a um pedido de atenção resolvido. */
export async function closeAttentionDemand(demandId: string) {
  const d = demandId ? await getOne(COLLECTIONS.demands, demandId) : null;
  if (d && d.column !== DONE) await patch(COLLECTIONS.demands, d._id, { column: DONE, doneAt: new Date().toISOString(), closedBy: "auto" });
}

/** Resolve o pedido de atenção quando a demanda ligada vai para "Concluído". */
export async function resolveAttentionFromDemand(d: Row, byName: string) {
  if (d.kind !== "atencao" || !d.contentId || !d.attentionId) return;
  const c = await getOne(COLLECTIONS.contents, d.contentId);
  if (!c) return;
  const list: any[] = (c.attention ?? []).map((a: any) => (a.id === d.attentionId && !a.done ? { ...a, done: true, doneBy: byName, doneAt: new Date().toISOString() } : a));
  await patch(COLLECTIONS.contents, c._id, { attention: list, attentionOpen: list.some((a) => !a.done) });
}

/** Tira do quadro as demandas concluídas há mais de ARCHIVE_DAYS dias; registra no histórico do projeto. */
export async function archiveOldDemands(): Promise<number> {
  const limit = Date.now() - ARCHIVE_DAYS * 86400e3;
  const done = (await findAll(COLLECTIONS.demands, { column: DONE })).filter((d) => {
    const at = Date.parse(d.doneAt || d._updatedDate || "");
    return Number.isFinite(at) && at < limit;
  }).slice(0, 25);
  const users = done.length ? await findAll(COLLECTIONS.users) : [];
  const nameOf = (e: string) => users.find((u) => u.email === e)?.name ?? e.split("@")[0];
  for (const d of done) {
    if (d.projectId) {
      const p = await getOne(COLLECTIONS.projects, d.projectId);
      if (p) {
        const who = (d.assignees ?? []).map(nameOf).join(", ") || "equipe";
        const when = new Date(d.doneAt || d._updatedDate).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
        await patch(COLLECTIONS.projects, p._id, { history: [historyLine("Demandas", `✅ concluída em ${when} por ${who}: “${d.title}”`), ...(p.history ?? [])].slice(0, 300) });
      }
    }
    await removeOne(COLLECTIONS.demands, d._id);
  }
  return done.length;
}
