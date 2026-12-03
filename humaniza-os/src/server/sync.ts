// Sincronização automática Meta → banco do Humaniza OS.
// Roda no servidor por agendamento (a cada hora, disparado pelo GitHub Actions) e também pelo botão
// "Sincronizar agora". Grava dados por dia/publicação/campanha; as telas só leem o banco. Se o Meta
// falhar, os dados anteriores continuam valendo e o estado da conexão mostra a pendência.
import { COLLECTIONS, find, findAll, create, replace, getOne, type Row } from "./db";
import { readMetrics, writeMetrics, clearAds, clearSource, type MetricRow } from "./metrics-store";
import { ExtError, googleAdsDaily, ga4Daily, tiktokAdsDaily, tiktokAccountDaily, getGoogleAuth, getTiktokAds, getTiktokAccount } from "./external";
import { MetaError, igDay, igProfile, igMediaList, igMediaInsights, adsDaily, getMetaSettings } from "./meta";

export const todayBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400e3).toISOString().slice(0, 10);

export type ConnState = { state: "ok" | "pendente" | "erro" | "aguardando"; lastSuccess: string; lastAttempt: string; message: string; backfilledTo?: string; sig?: string };
export async function getSyncState(clientId: string): Promise<{ row: Row | null; ig: ConnState; ads: ConnState }> {
  const row = (await find(COLLECTIONS.settings, { key: `sync:${clientId}` }, { limit: 1 }))[0] ?? null;
  const blank: ConnState = { state: "aguardando", lastSuccess: "", lastAttempt: "", message: "" };
  return { row, ig: { ...blank, ...(row?.data?.ig ?? {}) }, ads: { ...blank, ...(row?.data?.ads ?? {}) } };
}
async function setSyncState(clientId: string, row: Row | null, data: Record<string, unknown>) {
  if (row) await replace(COLLECTIONS.settings, { ...row, data: { ...(row.data ?? {}), ...data } });
  else await create(COLLECTIONS.settings, { key: `sync:${clientId}`, data });
}

const failState = (prev: ConnState, e: unknown): ConnState => ({
  ...prev,
  state: prev.lastSuccess ? "pendente" : "erro",
  lastAttempt: new Date().toISOString(),
  message: e instanceof Error ? e.message : String(e),
});

export async function syncClient(clientId: string, opts: { full?: boolean } = {}) {
  const client = await getOne(COLLECTIONS.clients, clientId);
  if (!client) throw new Error("Cliente não encontrado.");
  const integ = client.integrations ?? {};
  const meta = await getMetaSettings();
  const st = await getSyncState(clientId);
  const report: Record<string, unknown> = { client: client.name };
  const today = todayBR();
  let ig = st.ig;
  let ads = st.ads;

  const metaOk = !!meta?.data?.token;
  if (!metaOk) {
    const msg = "Conta aguardando conexão com o Meta.";
    if (integ.igUserId) ig = { ...ig, state: ig.lastSuccess ? "pendente" : "aguardando", message: msg, lastAttempt: new Date().toISOString() };
    if (integ.adAccountId) ads = { ...ads, state: ads.lastSuccess ? "pendente" : "aguardando", message: msg, lastAttempt: new Date().toISOString() };
  }

  // ---------- Instagram ----------
  if (metaOk && integ.igUserId) {
    try {
      const rows: MetricRow[] = [];
      const profile = await igProfile(integ.igUserId);
      rows.push({ clientId, source: "ig_profile", key: today, date: today, month: today.slice(0, 7), data: profile, fetchedAt: new Date().toISOString() });

      // Dias: os 3 mais recentes sempre; o histórico (até 90 dias) é completado aos poucos.
      const days = [today, addDays(today, -1), addDays(today, -2)];
      const backTo = ig.backfilledTo || addDays(today, -2);
      const limit = addDays(today, -90);
      let cursor = backTo;
      const extra = opts.full ? 30 : 12;
      for (let i = 0; i < extra && cursor > limit; i++) {
        cursor = addDays(cursor, -1);
        days.push(cursor);
      }
      for (const d of days) {
        const data = await igDay(integ.igUserId, d);
        rows.push({ clientId, source: "ig_day", key: d, date: d, month: d.slice(0, 7), data, fetchedAt: new Date().toISOString() });
      }

      // Publicações dos últimos 90 dias. Recentes (7 dias) atualizam a cada rodada; as outras, 1x/dia.
      const sinceIso = new Date(Date.parse(limit + "T03:00:00Z")).toISOString();
      const media = await igMediaList(integ.igUserId, sinceIso);
      const stored = new Map((await readMetrics(clientId, "ig_media")).map((r) => [r.key, r]));
      let budget = opts.full ? 120 : 50;
      for (const m of media) {
        const old = stored.get(m.id);
        const recent = Date.now() - Date.parse(m.timestamp) < 7 * 86400e3;
        const stale = !old || Date.now() - Date.parse(old.fetchedAt) > 24 * 3600e3;
        if (!(recent || stale) || budget <= 0) continue;
        budget--;
        const data = await igMediaInsights(m);
        const date = new Date(Date.parse(m.timestamp) - 3 * 3600e3).toISOString().slice(0, 10);
        rows.push({ clientId, source: "ig_media", key: m.id, date, month: date.slice(0, 7), data, fetchedAt: new Date().toISOString() });
      }
      await writeMetrics(clientId, rows);
      ig = { state: "ok", lastSuccess: new Date().toISOString(), lastAttempt: new Date().toISOString(), message: "", backfilledTo: cursor };
      report.igRows = rows.length;
    } catch (e) {
      ig = failState(ig, e);
      if (!(e instanceof MetaError)) console.error("sync ig", e);
    }
  }

  // ---------- Anúncios ----------
  if (metaOk && integ.adAccountId) {
    try {
      // Se mudou a conta ou o filtro de conjuntos, refaz do zero (senão misturaria números antigos).
      const sig = `${integ.adAccountId}|${(integ.adFilter ?? "").trim().toUpperCase()}`;
      const changed = (ads.sig ?? `${integ.adAccountId}|`) !== sig;
      if (changed) await clearAds(clientId);
      const since = ads.lastSuccess && !opts.full && !changed ? addDays(today, -7) : addDays(today, -90);
      const daily = await adsDaily(integ.adAccountId, since, today, integ.adFilter ?? "");
      const rows: MetricRow[] = daily.map((r) => ({
        clientId, source: "ads_day", key: `${r.date}:${r.campaignId}`, date: r.date, month: r.date.slice(0, 7), data: r, fetchedAt: new Date().toISOString(),
      }));
      await writeMetrics(clientId, rows);
      ads = { state: "ok", lastSuccess: new Date().toISOString(), lastAttempt: new Date().toISOString(), message: "", sig };
      report.adsRows = rows.length;
    } catch (e) {
      ads = failState(ads, e);
      if (!(e instanceof MetaError)) console.error("sync ads", e);
    }
  }
  const ext = await syncExternal(clientId, integ, st.row?.data ?? {}, opts, report);
  await setSyncState(clientId, st.row, { ig, ads, ...ext });
  return { ...report, ig, ads, ...ext };
}

/* ---------- Google Ads, Google Analytics, TikTok e TikTok Ads ---------- */
const EXT: { key: string; source: string; linked: (i: any) => string; maxBack: number }[] = [
  { key: "gads", source: "gads_day", linked: (i) => i.googleAdsId ?? "", maxBack: 90 },
  { key: "ga", source: "ga_day", linked: (i) => i.gaPropertyId ?? "", maxBack: 90 },
  { key: "tt", source: "tt_day", linked: (i) => (i.tiktokConnected ? "conta" : ""), maxBack: 59 },
  { key: "ttads", source: "ttads_day", linked: (i) => i.tiktokAdvertiserId ?? "", maxBack: 90 },
];
async function syncExternal(clientId: string, integ: any, prevData: Record<string, any>, opts: { full?: boolean }, report: Record<string, unknown>) {
  const out: Record<string, ConnState> = {};
  const today = todayBR();
  const blank: ConnState = { state: "aguardando", lastSuccess: "", lastAttempt: "", message: "" };
  const [gAuth, ttAds, ttAcct] = await Promise.all([getGoogleAuth(), getTiktokAds(), integ.tiktokConnected ? getTiktokAccount(clientId) : Promise.resolve(null)]);
  for (const x of EXT) {
    const id = x.linked(integ);
    if (!id) continue;
    let s: ConnState = { ...blank, ...(prevData[x.key] ?? {}) };
    const ready = x.key === "gads" || x.key === "ga" ? !!gAuth?.data?.refreshToken : x.key === "ttads" ? !!ttAds?.data?.accessToken : !!ttAcct?.data?.refreshToken;
    if (!ready) { out[x.key] = { ...s, state: s.lastSuccess ? "pendente" : "aguardando", message: x.key.startsWith("g") ? "Conta aguardando conexão com o Google." : "Conta aguardando conexão com o TikTok.", lastAttempt: new Date().toISOString() }; continue; }
    try {
      const sig = `${x.key}:${id}`;
      const changed = !!s.sig && s.sig !== sig;
      if (changed) await clearSource(clientId, x.source);
      const since = s.lastSuccess && !opts.full && !changed ? addDays(today, -7) : addDays(today, -x.maxBack);
      const now = new Date().toISOString();
      let rows: MetricRow[] = [];
      if (x.key === "gads") rows = (await googleAdsDaily(id, since, today, integ.googleLoginCustomerId)).map((r) => ({ clientId, source: x.source, key: `${r.date}:${r.campaignId}`, date: r.date, month: r.date.slice(0, 7), data: r, fetchedAt: now }));
      if (x.key === "ga") rows = (await ga4Daily(id, since, today)).map((r) => ({ clientId, source: x.source, key: r.date, date: r.date, month: r.date.slice(0, 7), data: r, fetchedAt: now }));
      if (x.key === "ttads") rows = (await tiktokAdsDaily(id, since, today)).map((r) => ({ clientId, source: x.source, key: `${r.date}:${r.campaignId}`, date: r.date, month: r.date.slice(0, 7), data: r, fetchedAt: now }));
      if (x.key === "tt") rows = (await tiktokAccountDaily(clientId, since, today)).days.map((r) => ({ clientId, source: x.source, key: r.date, date: r.date, month: r.date.slice(0, 7), data: r, fetchedAt: now }));
      await writeMetrics(clientId, rows);
      s = { state: "ok", lastSuccess: now, lastAttempt: now, message: "", sig };
      report[`${x.key}Rows`] = rows.length;
    } catch (e) {
      s = failState(s, e);
      if (!(e instanceof ExtError)) console.error(`sync ${x.key}`, e);
    }
    out[x.key] = s;
  }
  return out;
}

export async function clientsToSync() {
  const all = await findAll(COLLECTIONS.clients);
  return all.filter((c) => { const i = c.integrations ?? {}; return i.igUserId || i.adAccountId || i.googleAdsId || i.gaPropertyId || i.tiktokAdvertiserId || i.tiktokConnected; }).map((c) => ({ _id: c._id, name: c.name }));
}
