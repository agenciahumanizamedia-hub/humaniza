// POST /api/entrar/telefone {phone} → {email}
// Entrar com telefone: o login do Wix é por e-mail, então a tela de login troca o telefone
// pelo e-mail do acesso antes de entrar. Só responde se o número bate com UM acesso ativo.
import type { APIRoute } from "astro";
import { find, COLLECTIONS } from "../../../server/db";
import { HttpError } from "../../../server/access";
import { handle, json } from "../../../server/http";
import { readJson } from "../../../server/util";
import { phoneKey } from "../../../server/phone";

const NOT_FOUND = "Telefone não encontrado. Entre com o e-mail ou fale com a Humaniza.";

export const POST: APIRoute = handle(async (request) => {
  const b = await readJson(request);
  const key = phoneKey(b.phone);
  // pausa fixa: desestimula testar números em sequência
  await new Promise((r) => setTimeout(r, 400));
  if (!key) throw new HttpError(400, "Digite o telefone com DDD.");
  const rows = await find(COLLECTIONS.users, {}, { limit: 1000 });
  const hits = rows.filter((u) => u.active !== false && u.phone && phoneKey(u.phone) === key);
  if (hits.length !== 1) throw new HttpError(404, NOT_FOUND);
  return json({ email: String(hits[0].email) });
});
