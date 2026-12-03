// GET /api/google/retorno — o Google volta para cá depois do login; troca o código pelo acesso (admin).
import type { APIRoute } from "astro";
import { secureOrigin } from "../../../server/external";
import { requireAccess } from "../../../server/access";
import { googleExchange } from "../../../server/external";
import { logActivity } from "../../../server/activity";

function readCookie(request: Request, name: string) {
  const m = (request.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : "";
}

export const GET: APIRoute = async ({ request, url }) => {
  const back = readCookie(request, "hz_g_back") || "/painel";
  const go = (status: string) => {
    const [path, hash] = back.split("#");
    const sep = path.includes("?") ? "&" : "?";
    const headers = new Headers({ Location: `${path}${sep}google=${status}${hash ? `#${hash}` : ""}` });
    headers.append("Set-Cookie", "hz_g_state=; Path=/api/google; Max-Age=0");
    return new Response(null, { status: 302, headers });
  };
  try {
    const access = await requireAccess(["admin"]);
    if (url.searchParams.get("error")) return go("cancelado");
    const state = url.searchParams.get("state") ?? "";
    if (!state || state !== readCookie(request, "hz_g_state")) return go("invalido");
    const r = await googleExchange(url.searchParams.get("code") ?? "", `${secureOrigin(url)}/api/google/retorno`, access.email);
    await logActivity(access, { action: "google.connected", description: `${access.name} conectou o Google (${r.email || "conta da agência"}).`, entityType: "settings", entityId: "google", clientId: "" });
    return go("ok");
  } catch (e) {
    console.error("google retorno", e);
    return go("erro");
  }
};
