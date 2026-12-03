// GET /api/google/conectar?voltar=/painel#... — inicia o login oficial do Google (admin).
import type { APIRoute } from "astro";
import { secureOrigin } from "../../../server/external";
import { requireAccess } from "../../../server/access";
import { handle } from "../../../server/http";
import { googleAuthUrl } from "../../../server/external";

export const GET: APIRoute = handle(async (_req, { url }) => {
  await requireAccess(["admin"]);
  const state = crypto.randomUUID();
  const raw = url.searchParams.get("voltar") ?? "/painel";
  const back = raw.startsWith("/") ? raw : "/painel";
  const target = await googleAuthUrl(`${secureOrigin(url)}/api/google/retorno`, state);
  const cookie = (k: string, v: string) => `${k}=${encodeURIComponent(v)}; Path=/api/google; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;
  const headers = new Headers({ Location: target });
  headers.append("Set-Cookie", cookie("hz_g_state", state));
  headers.append("Set-Cookie", cookie("hz_g_back", back));
  return new Response(null, { status: 302, headers });
});
