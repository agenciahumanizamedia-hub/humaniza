// GET /api/tiktok/retorno — o TikTok volta para cá depois da autorização; troca o código pelo acesso (admin).
import type { APIRoute } from "astro";
import { requireAccess } from "../../../server/access";
import { COLLECTIONS, getOne, patch } from "../../../server/db";
import { tiktokAdsExchange, tiktokAccountExchange } from "../../../server/external";
import { logActivity } from "../../../server/activity";

function readCookie(request: Request, name: string) {
  const m = (request.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : "";
}

export const GET: APIRoute = async ({ request, url }) => {
  const back = readCookie(request, "hz_tt_back") || "/painel";
  const go = (status: string) => {
    const [path, hash] = back.split("#");
    const sep = path.includes("?") ? "&" : "?";
    const headers = new Headers({ Location: `${path}${sep}tiktok=${status}${hash ? `#${hash}` : ""}` });
    headers.append("Set-Cookie", "hz_tt_state=; Path=/api/tiktok; Max-Age=0");
    return new Response(null, { status: 302, headers });
  };
  try {
    const access = await requireAccess(["admin"]);
    if (url.searchParams.get("error")) return go("cancelado");
    const state = url.searchParams.get("state") ?? "";
    if (!state || state !== readCookie(request, "hz_tt_state")) return go("invalido");
    const code = url.searchParams.get("auth_code") || url.searchParams.get("code") || "";
    if (!code) return go("cancelado");
    if (readCookie(request, "hz_tt_tipo") === "conta") {
      const clientId = readCookie(request, "hz_tt_cliente");
      const client = await getOne(COLLECTIONS.clients, clientId);
      if (!client) return go("erro");
      const r = await tiktokAccountExchange(clientId, code, access.email);
      await patch(COLLECTIONS.clients, clientId, { integrations: { ...(client.integrations ?? {}), tiktokConnected: true, tiktokUsername: r.username } });
      await logActivity(access, { action: "tiktok.account", description: `${access.name} conectou o TikTok ${r.username || ""} de ${client.name}.`, entityType: "client", entityId: clientId, clientId });
    } else {
      const r = await tiktokAdsExchange(code, access.email);
      await logActivity(access, { action: "tiktok.ads", description: `${access.name} conectou o TikTok Ads da agência (${r.advertisers} contas).`, entityType: "settings", entityId: "tiktokAds", clientId: "" });
    }
    return go("ok");
  } catch (e) {
    console.error("tiktok retorno", e);
    return go("erro");
  }
};
