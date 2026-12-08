// POST /api/me/visao {clientId} — administrador abre o portal como aquele cliente (só leitura).
// DELETE /api/me/visao — sai da visualização.
import type { APIRoute } from "astro";
import { requireAccess, HttpError } from "../../../server/access";
import { getOne, COLLECTIONS } from "../../../server/db";
import { handle, json } from "../../../server/http";
import { PREVIEW_COOKIE, previewSupported } from "../../../server/preview";

const cookie = (value: string, maxAge: number) =>
  `${PREVIEW_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

export const POST: APIRoute = handle(async (request) => {
  const a = await requireAccess(["admin"]);
  if (a.preview) throw new HttpError(400, "Saia da visualização atual antes de abrir outra.");
  if (!previewSupported()) throw new HttpError(501, "A visualização como cliente não está disponível neste servidor.");
  let clientId = "";
  try {
    clientId = String(((await request.json()) as any)?.clientId ?? "");
  } catch {
    throw new HttpError(400, "Dados inválidos.");
  }
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(clientId)) throw new HttpError(400, "Cliente inválido.");
  const client = await getOne(COLLECTIONS.clients, clientId);
  if (!client) throw new HttpError(404, "Cliente não encontrado.");
  const res = json({ ok: true, clientName: (client as any).name ?? "" });
  res.headers.append("Set-Cookie", cookie(clientId, 60 * 60 * 3));
  return res;
});

export const DELETE: APIRoute = handle(async () => {
  const res = json({ ok: true });
  res.headers.append("Set-Cookie", cookie("", 0));
  return res;
});
