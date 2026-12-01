// POST /api/projects/:id/mover { clientId } — move o projeto (com todos os conteúdos) para outro cliente.
// Para corrigir um projeto criado no cliente errado. Admin, ou equipe com acesso aos dois clientes.
import type { APIRoute } from "astro";
import { requireAccess, HttpError, requireModule, loadClientFor } from "../../../../server/access";
import { COLLECTIONS, findAll, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson, str, historyLine } from "../../../../server/util";
import { loadProjectFor } from "../../../../server/projects";

export const POST: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin", "team"]);
  requireModule(access, "projetos");
  const { project, client: from } = await loadProjectFor(access, params.id!);
  const b = await readJson(request);
  const to = await loadClientFor(access, str(b.clientId, 100));
  if (to._id === from._id) throw new HttpError(400, "O projeto já está nesse cliente.");

  const contents = await findAll(COLLECTIONS.contents, { projectId: project._id });
  for (const c of contents) await patch(COLLECTIONS.contents, c._id, { clientId: to._id });
  const line = historyLine(access.name, `moveu o projeto de ${from.name} para ${to.name}`);
  await patch(COLLECTIONS.projects, project._id, { clientId: to._id, history: [line, ...(project.history ?? [])].slice(0, 300) });

  for (const c of [from, to]) {
    await logActivity(access, {
      action: "project.moved",
      description: `${access.name} moveu o projeto ${project.period} (${contents.length} conteúdos) de ${from.name} para ${to.name}.`,
      entityType: "project", entityId: project._id, clientId: c._id,
    });
  }
  return json({ ok: true, contents: contents.length, clientId: to._id });
});
