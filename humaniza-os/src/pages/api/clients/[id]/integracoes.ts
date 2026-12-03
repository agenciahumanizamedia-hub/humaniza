// PATCH /api/clients/:id/integracoes — vincula o Instagram e a conta de anúncios do cliente (admin).
import type { APIRoute } from "astro";
import { requireAccess, loadClientFor } from "../../../../server/access";
import { COLLECTIONS, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson, str } from "../../../../server/util";

export const PATCH: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin"]);
  const client = await loadClientFor(access, params.id!);
  const b = await readJson(request);
  // Junta com o que já existe: cada janela (Meta, Google, TikTok) salva só os campos dela.
  const integrations: Record<string, unknown> = { ...(client.integrations ?? {}) };
  const set = (k: string, v: unknown) => { if (k in b) integrations[k] = v; };
  set("igUserId", str(b.igUserId, 40).replace(/\D/g, ""));
  set("igUsername", str(b.igUsername, 80));
  set("pageId", str(b.pageId, 40).replace(/\D/g, ""));
  set("adAccountId", str(b.adAccountId, 40).replace(/[^\d_act]/g, ""));
  set("adAccountName", str(b.adAccountName, 120));
  set("adFilter", str(b.adFilter, 120));
  set("googleAdsId", str(b.googleAdsId, 20).replace(/\D/g, ""));
  set("googleAdsName", str(b.googleAdsName, 120));
  set("googleLoginCustomerId", str(b.googleLoginCustomerId, 20).replace(/\D/g, ""));
  set("gaPropertyId", str(b.gaPropertyId, 20).replace(/\D/g, ""));
  set("gaPropertyName", str(b.gaPropertyName, 120));
  set("tiktokAdvertiserId", str(b.tiktokAdvertiserId, 30).replace(/\D/g, ""));
  set("tiktokAdvertiserName", str(b.tiktokAdvertiserName, 120));
  if ("tiktokConnected" in b && !b.tiktokConnected) { integrations.tiktokConnected = false; integrations.tiktokUsername = ""; }
  await patch(COLLECTIONS.clients, client._id, { integrations });
  await logActivity(access, {
    action: "client.integrations",
    description: `${access.name} atualizou as contas vinculadas a ${client.name}.`,
    entityType: "client", entityId: client._id, clientId: client._id,
  });
  return json({ ok: true });
});
