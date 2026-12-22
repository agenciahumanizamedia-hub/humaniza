// Cursos e turmas do cliente (para clientes de curso).
// GET  /api/clients/:id/cursos            → lista
// POST /api/clients/:id/cursos {action}   → create | update | comment | status | delete
// O cliente cadastra cada turma (local, cidade, datas, condição especial, o que não pode faltar no criativo);
// a equipe vê, comenta e acompanha pelo status. Fica guardado no próprio cliente (campo courses).
import type { APIRoute } from "astro";
import { requireAccess, loadClientFor, HttpError } from "../../../../server/access";
import { COLLECTIONS, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson } from "../../../../server/util";

const COURSE_STATUS = ["Novo", "Recebido", "Material em produção", "Divulgação no ar", "Encerrado"];
const UF = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const t = (v: unknown, n: number) => String(v ?? "").replace(/<[^>]*>/g, "").trim().slice(0, n);
const uid = () => Math.random().toString(36).slice(2, 10);
const link = (v: unknown) => { const s = t(v, 500); return /^https?:\/\//i.test(s) ? s : s ? `https://${s}` : ""; };

function clean(b: any) {
  const dateMode = b?.dateMode === "mes" ? "mes" : "data";
  const c = {
    name: t(b?.name, 160),
    turma: t(b?.turma, 120),
    venue: t(b?.venue, 300),
    city: t(b?.city, 120),
    state: UF.includes(String(b?.state ?? "").toUpperCase()) ? String(b.state).toUpperCase() : "",
    dateMode,
    startDate: dateMode === "data" && ISO.test(String(b?.startDate ?? "")) ? String(b.startDate) : "",
    endDate: dateMode === "data" && ISO.test(String(b?.endDate ?? "")) ? String(b.endDate) : "",
    month: dateMode === "mes" && MONTH.test(String(b?.month ?? "")) ? String(b.month) : "",
    days: t(b?.days, 200),
    time: t(b?.time, 120),
    specialCondition: t(b?.specialCondition, 1500),
    mustInclude: t(b?.mustInclude, 1500),
    signupUrl: link(b?.signupUrl),
  };
  if (!c.name) throw new HttpError(400, "Escreva o nome do curso.");
  if (!c.city || !c.state) throw new HttpError(400, "Informe a cidade e o estado.");
  if (c.dateMode === "data" && !c.startDate) throw new HttpError(400, "Informe a data de início (ou escolha “Só o mês por enquanto”).");
  if (c.dateMode === "mes" && !c.month) throw new HttpError(400, "Informe o mês previsto.");
  if (c.endDate && c.startDate && c.endDate < c.startDate) throw new HttpError(400, "A data final é antes da inicial.");
  return c;
}

const sortKey = (c: any) => c.startDate || (c.month ? `${c.month}-01` : "9999");

export const GET: APIRoute = handle(async (_req, { params }) => {
  const access = await requireAccess();
  const client = await loadClientFor(access, params.id!);
  const list = [...(client.courses ?? [])].sort((a: any, b: any) => sortKey(a).localeCompare(sortKey(b)));
  return json(list);
});

export const POST: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess();
  const client = await loadClientFor(access, params.id!);
  const b = await readJson(request);
  const staff = access.role !== "client";
  const list: any[] = [...(client.courses ?? [])];
  const now = new Date().toISOString();
  const find = () => {
    const i = list.findIndex((c) => c.id === String(b.id ?? ""));
    if (i < 0) throw new HttpError(404, "Turma não encontrada.");
    return i;
  };
  let msg = "";

  if (b.action === "create") {
    if (list.length >= 200) throw new HttpError(400, "Limite de turmas atingido. Apague as antigas.");
    const c = { id: uid(), ...clean(b.course), status: staff ? "Recebido" : "Novo", createdBy: access.name, createdRole: access.role, createdAt: now, comments: [] as any[] };
    list.push(c);
    msg = `${access.name} cadastrou a turma “${c.name}${c.turma ? ` · ${c.turma}` : ""}” (${c.city}/${c.state}) de ${client.name}.`;
  } else if (b.action === "update") {
    const i = find();
    if (!staff && list[i].status === "Encerrado") throw new HttpError(403, "Esta turma já foi encerrada.");
    list[i] = { ...list[i], ...clean(b.course), updatedAt: now, updatedBy: access.name };
    msg = `${access.name} atualizou a turma “${list[i].name}” de ${client.name}.`;
  } else if (b.action === "comment") {
    const i = find();
    const text = t(b.text, 2000);
    if (!text) throw new HttpError(400, "Escreva o comentário.");
    list[i] = { ...list[i], comments: [...(list[i].comments ?? []), { id: uid(), by: access.name, role: access.role, at: now, text }].slice(-100) };
    // Cliente comentou: a equipe precisa ver (o painel destaca).
    if (!staff) list[i].clientReplyAt = now;
    else list[i].teamSeenAt = now;
    msg = `${access.name} comentou na turma “${list[i].name}” de ${client.name}.`;
  } else if (b.action === "status") {
    if (!staff) throw new HttpError(403, "Só a equipe muda o andamento.");
    const i = find();
    const st = String(b.status ?? "");
    if (!COURSE_STATUS.includes(st)) throw new HttpError(400, "Andamento inválido.");
    list[i] = { ...list[i], status: st, teamSeenAt: now };
    msg = `${access.name} marcou a turma “${list[i].name}” de ${client.name} como ${st}.`;
  } else if (b.action === "seen") {
    if (!staff) return json({ ok: true });
    const i = find();
    list[i] = { ...list[i], teamSeenAt: now, status: list[i].status === "Novo" ? "Recebido" : list[i].status };
  } else if (b.action === "delete") {
    const i = find();
    if (!staff && (list[i].status !== "Novo" || list[i].createdRole !== "client")) throw new HttpError(403, "Para apagar uma turma que a Humaniza já recebeu, fale com a equipe.");
    msg = `${access.name} apagou a turma “${list[i].name}” de ${client.name}.`;
    list.splice(i, 1);
  } else throw new HttpError(400, "Ação inválida.");

  await patch(COLLECTIONS.clients, client._id, { courses: list });
  if (msg) await logActivity(access, { action: `course.${b.action}`, description: msg, entityType: "client", entityId: client._id, clientId: client._id, visibleToClient: true });
  return json({ ok: true, courses: list });
});
