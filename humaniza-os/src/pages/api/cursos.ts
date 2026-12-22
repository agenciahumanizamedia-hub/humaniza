// GET /api/cursos → turmas que pedem atenção da equipe: novas (o cliente acabou de cadastrar)
// ou com resposta do cliente ainda não vista. Aparece na página inicial do painel.
import type { APIRoute } from "astro";
import { requireAccess, canSeeClient } from "../../server/access";
import { COLLECTIONS, findAll } from "../../server/db";
import { handle, json } from "../../server/http";

export const GET: APIRoute = handle(async () => {
  const access = await requireAccess(["admin", "team"]);
  const clients = (await findAll(COLLECTIONS.clients)).filter((c) => canSeeClient(access, c) && Array.isArray(c.courses) && c.courses.length);
  const out: any[] = [];
  for (const c of clients)
    for (const k of c.courses as any[]) {
      const reply = k.clientReplyAt && (!k.teamSeenAt || k.clientReplyAt > k.teamSeenAt);
      if (k.status === "Novo" || reply)
        out.push({ clientId: c._id, clientName: c.name, id: k.id, name: k.name, turma: k.turma, city: k.city, state: k.state, startDate: k.startDate, month: k.month, why: k.status === "Novo" ? "nova" : "resposta", at: reply ? k.clientReplyAt : k.createdAt });
    }
  out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return json(out.slice(0, 30));
});
