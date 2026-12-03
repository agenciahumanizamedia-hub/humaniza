// GET /api/tiktok/conectar?tipo=ads|conta&cliente=ID&voltar=/painel#... — inicia a autorização no TikTok (admin).
//   tipo=ads: login da agência no TikTok for Business (contas de anúncio).
//   tipo=conta: a conta do TikTok do cliente autoriza o app (perfil e números orgânicos).
import type { APIRoute } from "astro";
import { secureOrigin } from "../../../server/external";
import { requireAccess, HttpError, loadClientFor } from "../../../server/access";
import { handle } from "../../../server/http";
import { tiktokAdsAuthUrl, tiktokAccountAuthUrl } from "../../../server/external";

export const GET: APIRoute = handle(async (_req, { url }) => {
  const access = await requireAccess(["admin"]);
  const tipo = url.searchParams.get("tipo") === "conta" ? "conta" : "ads";
  const cliente = url.searchParams.get("cliente") ?? "";
  if (tipo === "conta") { if (!cliente) throw new HttpError(400, "Informe o cliente."); await loadClientFor(access, cliente); }
  const state = crypto.randomUUID();
  const raw = url.searchParams.get("voltar") ?? "/painel";
  const back = raw.startsWith("/") ? raw : "/painel";
  const target = tipo === "ads" ? await tiktokAdsAuthUrl(`${secureOrigin(url)}/api/tiktok/retorno`, state) : (await tiktokAccountAuthUrl(state)).url;
  const cookie = (k: string, v: string) => `${k}=${encodeURIComponent(v)}; Path=/api/tiktok; HttpOnly; Secure; SameSite=Lax; Max-Age=900`;
  const headers = new Headers({ Location: target });
  headers.append("Set-Cookie", cookie("hz_tt_state", state));
  headers.append("Set-Cookie", cookie("hz_tt_back", back));
  headers.append("Set-Cookie", cookie("hz_tt_tipo", tipo));
  headers.append("Set-Cookie", cookie("hz_tt_cliente", cliente));
  return new Response(null, { status: 302, headers });
});
