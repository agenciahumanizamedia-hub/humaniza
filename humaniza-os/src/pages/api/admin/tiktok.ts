// GET  /api/admin/tiktok[?contas=1][&cliente=ID] — situação da conexão com o TikTok. Admin.
// POST /api/admin/tiktok — admin cadastra o app do TikTok for Business ({ appId, secret?, accountAuthUrl? }).
import type { APIRoute } from "astro";
import { secureOrigin } from "../../../server/external";
import { requireAccess, HttpError } from "../../../server/access";
import { handle, json } from "../../../server/http";
import { readJson, str } from "../../../server/util";
import { getTiktokApp, getTiktokAds, getTiktokAccount, saveSetting, tiktokAdvertisers } from "../../../server/external";

export const GET: APIRoute = handle(async (_req, { url }) => {
  await requireAccess(["admin"]);
  const [app, ads] = await Promise.all([getTiktokApp(), getTiktokAds()]);
  const cliente = url.searchParams.get("cliente") ?? "";
  const acct = cliente ? await getTiktokAccount(cliente) : null;
  const status: Record<string, unknown> = {
    app: { appId: app?.data?.appId ?? "", hasSecret: !!app?.data?.secret, accountAuthUrl: app?.data?.accountAuthUrl ?? "" },
    adsConnected: !!ads?.data?.accessToken,
    adsSavedAt: ads?.data?.savedAt ?? "",
    account: acct?.data?.refreshToken ? { connected: true, username: acct.data.username ?? "", savedAt: acct.data.savedAt ?? "" } : { connected: false },
    redirectUri: `${secureOrigin(url)}/api/tiktok/retorno`,
  };
  if (url.searchParams.get("contas") === "1" && status.adsConnected) {
    try { status.advertisers = await tiktokAdvertisers(); } catch (e) { status.errors = [(e as Error).message]; }
  }
  return json(status);
});

export const POST: APIRoute = handle(async (request) => {
  await requireAccess(["admin"]);
  const b = await readJson(request);
  const appId = str(b.appId, 40).replace(/\D/g, "");
  if (!appId) throw new HttpError(400, "Informe o App ID do TikTok.");
  const prev = (await getTiktokApp())?.data ?? {};
  const data: Record<string, unknown> = { appId };
  if (str(b.secret, 200)) data.secret = str(b.secret, 200).trim();
  else if (!prev.secret) throw new HttpError(400, "Informe a chave secreta (Secret) do app do TikTok.");
  const authUrl = str(b.accountAuthUrl, 2000).trim();
  if (authUrl) {
    let u: URL;
    try { u = new URL(authUrl); } catch { throw new HttpError(400, "A URL de autorização de contas não é válida."); }
    if (!/tiktok\.com$/.test(u.hostname)) throw new HttpError(400, "A URL de autorização de contas precisa ser do tiktok.com.");
    data.accountAuthUrl = u.toString();
  }
  await saveSetting("tiktokApp", data);
  return json({ ok: true });
});
