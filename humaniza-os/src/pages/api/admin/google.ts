// GET  /api/admin/google[?contas=1] — situação da conexão com o Google (e contas visíveis). Admin.
// POST /api/admin/google — admin cadastra o cliente OAuth do Google Cloud ({ clientId, clientSecret,
//      developerToken?, loginCustomerId? }). Segredos ficam só no servidor e nunca voltam ao navegador.
import type { APIRoute } from "astro";
import { secureOrigin } from "../../../server/external";
import { requireAccess, HttpError } from "../../../server/access";
import { handle, json } from "../../../server/http";
import { readJson, str } from "../../../server/util";
import { getGoogleApp, getGoogleAuth, saveSetting, googleAssets, GOOGLE_SCOPES } from "../../../server/external";

export const GET: APIRoute = handle(async (_req, { url }) => {
  await requireAccess(["admin"]);
  const [app, auth] = await Promise.all([getGoogleApp(), getGoogleAuth()]);
  const status: Record<string, unknown> = {
    connected: !!auth?.data?.refreshToken,
    email: auth?.data?.email ?? "",
    savedAt: auth?.data?.savedAt ?? "",
    app: { clientId: app?.data?.clientId ?? "", hasSecret: !!app?.data?.clientSecret, hasDeveloperToken: !!app?.data?.developerToken, loginCustomerId: app?.data?.loginCustomerId ?? "" },
    redirectUri: `${secureOrigin(url)}/api/google/retorno`,
    scopes: GOOGLE_SCOPES,
  };
  if (url.searchParams.get("contas") === "1" && status.connected) status.assets = await googleAssets();
  return json(status);
});

export const POST: APIRoute = handle(async (request) => {
  await requireAccess(["admin"]);
  const b = await readJson(request);
  const clientId = str(b.clientId, 200).trim();
  if (!clientId.endsWith(".apps.googleusercontent.com")) throw new HttpError(400, "O ID do cliente OAuth termina com .apps.googleusercontent.com.");
  const prev = (await getGoogleApp())?.data ?? {};
  const data: Record<string, unknown> = { clientId, loginCustomerId: str(b.loginCustomerId, 20).replace(/\D/g, "") };
  if (str(b.clientSecret, 200)) data.clientSecret = str(b.clientSecret, 200).trim();
  else if (!prev.clientSecret) throw new HttpError(400, "Informe a chave secreta do cliente OAuth.");
  if (str(b.developerToken, 100)) data.developerToken = str(b.developerToken, 100).trim();
  await saveSetting("googleApp", data);
  return json({ ok: true });
});
