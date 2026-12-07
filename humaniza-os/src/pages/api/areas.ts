// GET /api/areas — responsáveis por área (Reels, Tráfego pago, Criativo e página). Admin e equipe.
// PUT /api/areas — admin define { reels, trafego, criativo } (e-mails de quem recebe as demandas da área).
import type { APIRoute } from "astro";
import { requireAccess, HttpError } from "../../server/access";
import { COLLECTIONS, find } from "../../server/db";
import { handle, json } from "../../server/http";
import { readJson, str } from "../../server/util";
import { getAreaOwners, saveAreaOwners, AREAS } from "../../server/auto-demands";

export const GET: APIRoute = handle(async () => {
  await requireAccess(["admin", "team"]);
  return json({ owners: await getAreaOwners(), labels: AREAS });
});

export const PUT: APIRoute = handle(async (request) => {
  await requireAccess(["admin"]);
  const b = await readJson(request);
  const out: Record<string, string> = {};
  for (const k of Object.keys(AREAS)) {
    const e = str(b[k], 200).toLowerCase();
    if (e) {
      const [u] = await find(COLLECTIONS.users, { email: e }, { limit: 1 });
      if (!u || u.role === "client") throw new HttpError(400, `${e} não está na equipe.`);
    }
    out[k] = e;
  }
  await saveAreaOwners(out as any);
  return json({ ok: true });
});
