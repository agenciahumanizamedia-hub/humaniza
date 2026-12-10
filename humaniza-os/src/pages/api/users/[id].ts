// PATCH  /api/users/ID — o administrador ajusta o acesso de uma pessoa:
//   { name }             nome
//   { jobTitle }         função
//   { role, clientId }   perfil (equipe, cliente ou administrador) e empresa do cliente
//   { modules: [...] }   áreas liberadas (só equipe)
//   { clientIds: [...] } clientes que a pessoa atende (só equipe)
//   { active: false }    bloqueia o acesso (true libera de novo)
// DELETE /api/users/ID — exclui o acesso (a pessoa não entra mais; pode ser liberada de novo depois).
//
// Regras: a conta principal (agência) não pode ser bloqueada, rebaixada nem excluída, e só ela mesma
// edita os próprios dados. Administradores só são criados, editados, bloqueados ou excluídos pela
// conta principal. Ninguém bloqueia ou exclui o próprio acesso.
import type { APIRoute } from "astro";
import { requireAccess, HttpError, cleanModules, TEAM_MODULES, isOwnerEmail, type Access } from "../../../server/access";
import { find, getOne, patch, removeOne, COLLECTIONS, type Row } from "../../../server/db";
import { logActivity } from "../../../server/activity";
import { handle, json } from "../../../server/http";
import { readJson, str } from "../../../server/util";
import { phoneDigits, phoneKey } from "../../../server/phone";
import { setTeamClients } from "../../../server/team-access";

const LABEL: Record<string, string> = {
  projetos: "Projetos e roteiros", calendario: "Calendário e datas", demandas: "Demandas", resultados: "Resultados e tráfego",
  pauta: "Próximos conteúdos", identidade: "Editar identidade visual", lixeira: "Lixeira",
};
const ROLE_PT: Record<string, string> = { admin: "administrador", team: "equipe", client: "cliente" };

function guard(access: Access, user: Row) {
  const owner = isOwnerEmail(access.email);
  if (isOwnerEmail(user.email) && !owner) throw new HttpError(403, "A conta principal da agência só pode ser alterada por ela mesma.");
  if (user.role === "admin" && !owner && user.email !== access.email) throw new HttpError(403, "Só a conta principal da agência mexe em outros administradores.");
}

export const PATCH: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin"]);
  const user = await getOne(COLLECTIONS.users, params.id ?? "");
  if (!user) throw new HttpError(404, "Pessoa não encontrada.");
  guard(access, user);
  const owner = isOwnerEmail(access.email);
  const self = user.email === access.email;
  const b = await readJson(request);
  const changes: Record<string, unknown> = {};
  const notes: string[] = [];

  if ("name" in b) {
    const name = str(b.name, 160).trim();
    if (!name) throw new HttpError(400, "Informe o nome.");
    if (name !== user.name) { changes.name = name; notes.push(`nome: ${name}`); }
  }
  if ("jobTitle" in b) changes.jobTitle = str(b.jobTitle, 120);
  if ("phone" in b) {
    const phone = phoneDigits(b.phone);
    if (phone && !phoneKey(phone)) throw new HttpError(400, "Telefone inválido: use DDD + número.");
    if (phone) {
      const all = await find(COLLECTIONS.users, {}, { limit: 1000 });
      if (all.some((u) => u._id !== user._id && u.phone && phoneKey(u.phone) === phoneKey(phone))) throw new HttpError(409, "Este telefone já está em outro acesso.");
    }
    if (phone !== (user.phone ?? "")) { changes.phone = phone; notes.push(phone ? "telefone de login atualizado" : "telefone removido"); }
  }

  let role = user.role as string;
  if ("role" in b && b.role !== user.role) {
    const next = str(b.role, 20);
    if (!["team", "client", "admin"].includes(next)) throw new HttpError(400, "Perfil inválido.");
    if (isOwnerEmail(user.email)) throw new HttpError(400, "A conta principal continua sempre como administrador.");
    if (self) throw new HttpError(400, "Você não pode mudar o seu próprio perfil.");
    if (next === "admin" && !owner) throw new HttpError(403, "Só a conta principal da agência transforma alguém em administrador.");
    role = next;
    changes.role = next;
    changes.permission = next === "team" ? user.permission && user.permission !== "Gestor" ? user.permission : "Operacional" : next === "admin" ? "Gestor" : "";
    if (next !== "team") changes.modules = [];
    notes.push(`perfil: ${ROLE_PT[next]}`);
  }
  if (role === "client") {
    const cid = "clientId" in b ? str(b.clientId, 100) : user.clientId;
    if (!cid || !(await getOne(COLLECTIONS.clients, cid))) throw new HttpError(400, "Escolha a empresa do cliente.");
    if (cid !== user.clientId) changes.clientId = cid;
  } else if (user.clientId) changes.clientId = "";

  if ("active" in b) {
    if (self && b.active === false) throw new HttpError(400, "Você não pode bloquear o seu próprio acesso.");
    if (isOwnerEmail(user.email) && b.active === false) throw new HttpError(400, "A conta principal da agência não pode ser bloqueada.");
    changes.active = b.active !== false;
    notes.push(changes.active ? "liberou de novo o acesso" : "bloqueou o acesso");
  }
  if (role === "team" && "modules" in b) {
    const mods = cleanModules(b.modules);
    changes.modules = mods;
    notes.push(`áreas: ${mods.length === TEAM_MODULES.length ? "todas da equipe" : mods.map((m) => LABEL[m]).join(", ") || "nenhuma"}`);
  }
  if (Object.keys(changes).length) await patch(COLLECTIONS.users, user._id, changes);
  if (role === "team" && Array.isArray(b.clientIds)) {
    const ids = b.clientIds.map((x: unknown) => str(x, 100)).filter(Boolean);
    await setTeamClients(user.email, ids);
    notes.push(`${ids.length} cliente(s)`);
  } else if (user.role === "team" && role !== "team") await setTeamClients(user.email, []);
  if (!notes.length && !Object.keys(changes).length) throw new HttpError(400, "Nada para salvar.");
  await logActivity(access, {
    action: "user.updated",
    description: `${access.name} ajustou o acesso de ${String(changes.name ?? user.name)}${notes.length ? ` (${notes.join("; ")})` : ""}.`,
    entityType: "user",
    entityId: user._id,
  });
  return json({ ok: true });
});

export const DELETE: APIRoute = handle(async (_req, { params }) => {
  const access = await requireAccess(["admin"]);
  const user = await getOne(COLLECTIONS.users, params.id ?? "");
  if (!user) throw new HttpError(404, "Pessoa não encontrada.");
  if (isOwnerEmail(user.email)) throw new HttpError(400, "A conta principal da agência não pode ser excluída.");
  if (user.email === access.email) throw new HttpError(400, "Você não pode excluir o seu próprio acesso.");
  guard(access, user);
  if (user.role === "team") await setTeamClients(user.email, []);
  await removeOne(COLLECTIONS.users, user._id);
  await logActivity(access, {
    action: "user.deleted",
    description: `${access.name} excluiu o acesso de ${user.name} (${ROLE_PT[user.role] ?? user.role}, ${user.email}).`,
    entityType: "user",
    entityId: user._id,
  });
  return json({ ok: true });
});
