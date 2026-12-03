// Conexões automáticas com o Google (Google Ads + Google Analytics 4) e com o TikTok
// (conta do TikTok + TikTok Ads). Só leitura. Segredos e tokens ficam só no servidor (osSettings).
//
// Google: um login da agência (OAuth) enxerga todas as contas de anúncio e propriedades do Analytics
//   em que o e-mail da agência foi adicionado pelo cliente. Guarda o refresh_token.
// TikTok Ads: um login da agência no TikTok for Business enxerga as contas de anúncio autorizadas.
// TikTok (perfil): cada conta do TikTok do cliente autoriza o app (token por cliente; renovado a cada
//   sincronização pelo refresh_token, que dura 1 ano).
//
// Os números entram no mesmo banco compacto (osMetrics, pacote "ext" por cliente por mês) com as
// fontes gads_day, ga_day, tt_day e ttads_day. As telas só leem o banco.
import { COLLECTIONS, find, create, replace, type Row } from "./db";
import { HttpError } from "./access";

export const GOOGLE_ADS_VERSION = "v26";
export const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/adwords", "https://www.googleapis.com/auth/analytics.readonly"];
const TT = "https://business-api.tiktok.com/open_api/v1.3";

export class ExtError extends Error {
  constructor(public kind: "token" | "permission" | "rate" | "api" | "setup", message: string) { super(message); }
}

/* ---------------- configurações guardadas ---------------- */
async function setting(key: string): Promise<Row | null> {
  return (await find(COLLECTIONS.settings, { key }, { limit: 1 }))[0] ?? null;
}
export async function saveSetting(key: string, data: Record<string, unknown>, replaceAll = false) {
  const row = await setting(key);
  if (row) await replace(COLLECTIONS.settings, { ...row, data: replaceAll ? data : { ...(row.data ?? {}), ...data } });
  else await create(COLLECTIONS.settings, { key, data });
}
export const getGoogleApp = () => setting("googleApp");
export const getGoogleAuth = () => setting("google");
export const getTiktokApp = () => setting("tiktokApp");
export const getTiktokAds = () => setting("tiktokAds");
export const getTiktokAccount = (clientId: string) => setting(`tiktokAcct:${clientId}`);

/* ---------------- Google ---------------- */
export async function googleAuthUrl(redirectUri: string, state: string) {
  const app = (await getGoogleApp())?.data;
  if (!app?.clientId || !app?.clientSecret) throw new HttpError(409, "Cadastre primeiro o ID e a chave secreta do cliente OAuth do Google.");
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", app.clientId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", GOOGLE_SCOPES.join(" "));
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", state);
  return u.toString();
}

async function googleToken(params: Record<string, string>) {
  const app = (await getGoogleApp())?.data;
  if (!app?.clientId || !app?.clientSecret) throw new ExtError("setup", "Google: app não cadastrado.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, ...params }).toString(),
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (body.error === "invalid_grant") throw new ExtError("token", "A conexão com o Google expirou ou foi removida. Conecte o Google de novo.");
    throw new ExtError("api", `Google: ${body.error_description || body.error || res.status}`);
  }
  return body as { access_token: string; refresh_token?: string; id_token?: string; scope?: string; expires_in: number };
}

export async function googleExchange(code: string, redirectUri: string, by: string) {
  const t = await googleToken({ code, grant_type: "authorization_code", redirect_uri: redirectUri });
  if (!t.refresh_token) throw new ExtError("token", "O Google não devolveu a autorização permanente. Remova o acesso do app em myaccount.google.com → Segurança → Apps de terceiros e conecte de novo.");
  let email = "";
  try { email = JSON.parse(atob((t.id_token ?? "").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email ?? ""; } catch { /* sem e-mail */ }
  await saveSetting("google", { refreshToken: t.refresh_token, email, scopes: (t.scope ?? "").split(" "), savedAt: new Date().toISOString(), by }, true);
  return { email };
}

let gCache: { token: string; until: number } | null = null;
async function googleAccess(): Promise<string> {
  if (gCache && gCache.until > Date.now() + 60e3) return gCache.token;
  const auth = (await getGoogleAuth())?.data;
  if (!auth?.refreshToken) throw new ExtError("setup", "O Google ainda não foi conectado.");
  const t = await googleToken({ refresh_token: auth.refreshToken, grant_type: "refresh_token" });
  gCache = { token: t.access_token, until: Date.now() + t.expires_in * 1000 };
  return t.access_token;
}

async function gfetch(url: string, init: RequestInit = {}, extra: Record<string, string> = {}) {
  const tok = await googleAccess();
  const res = await fetch(url, { ...init, headers: { authorization: `Bearer ${tok}`, "content-type": "application/json", ...extra, ...(init.headers as any) } });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = Array.isArray(body) ? body[0]?.error : body.error;
    const msg = err?.details?.[0]?.errors?.[0]?.message || err?.message || `Google respondeu ${res.status}`;
    if (res.status === 401) throw new ExtError("token", "A conexão com o Google expirou. Conecte o Google de novo.");
    if (res.status === 403) throw new ExtError("permission", `Google sem permissão: ${msg}`);
    if (res.status === 429) throw new ExtError("rate", "Limite de consultas do Google atingido; nova tentativa na próxima sincronização.");
    throw new ExtError("api", `Google: ${msg}`);
  }
  return body;
}

async function adsHeaders(loginCustomerId?: string) {
  const app = (await getGoogleApp())?.data ?? {};
  const h: Record<string, string> = {};
  if (app.developerToken) h["developer-token"] = app.developerToken;
  const login = (loginCustomerId || app.loginCustomerId || "").replace(/\D/g, "");
  if (login) h["login-customer-id"] = login;
  return h;
}

async function gaql(customerId: string, query: string, loginCustomerId?: string): Promise<any[]> {
  const id = customerId.replace(/\D/g, "");
  const out: any[] = [];
  let pageToken = "";
  const headers = await adsHeaders(loginCustomerId);
  for (let i = 0; i < 20; i++) {
    const body = await gfetch(`https://googleads.googleapis.com/${GOOGLE_ADS_VERSION}/customers/${id}/googleAds:search`, {
      method: "POST", body: JSON.stringify({ query, ...(pageToken ? { pageToken } : {}) }),
    }, headers);
    out.push(...(body.results ?? []));
    pageToken = body.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return out;
}

/** Contas de anúncio do Google e propriedades do Analytics que o login da agência enxerga. */
export async function googleAssets() {
  const errors: string[] = [];
  const adsAccounts: { id: string; name: string; manager: boolean }[] = [];
  const properties: { id: string; name: string; account: string }[] = [];
  try {
    const list = await gfetch(`https://googleads.googleapis.com/${GOOGLE_ADS_VERSION}/customers:listAccessibleCustomers`, {}, await adsHeaders());
    for (const rn of (list.resourceNames ?? []).slice(0, 60)) {
      const id = String(rn).split("/")[1];
      try {
        const r = await gaql(id, "SELECT customer.id, customer.descriptive_name, customer.manager FROM customer LIMIT 1");
        const c = r[0]?.customer ?? {};
        adsAccounts.push({ id, name: c.descriptiveName || id, manager: !!c.manager });
      } catch (e) {
        adsAccounts.push({ id, name: `${id} (sem acesso direto)`, manager: false });
      }
    }
  } catch (e) { errors.push(`Google Ads: ${(e as Error).message}`); }
  try {
    let pageToken = "";
    for (let i = 0; i < 10; i++) {
      const body = await gfetch(`https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${pageToken}` : ""}`);
      for (const a of body.accountSummaries ?? []) for (const p of a.propertySummaries ?? [])
        properties.push({ id: String(p.property).replace("properties/", ""), name: p.displayName, account: a.displayName });
      pageToken = body.nextPageToken ?? "";
      if (!pageToken) break;
    }
  } catch (e) { errors.push(`Google Analytics: ${(e as Error).message}`); }
  return { adsAccounts: adsAccounts.sort((a, b) => a.name.localeCompare(b.name)), properties: properties.sort((a, b) => a.name.localeCompare(b.name)), errors };
}

export type GadsDay = { date: string; campaignId: string; campaign: string; spend: number; impressions: number; clicks: number; conversions: number };
export async function googleAdsDaily(customerId: string, since: string, until: string, loginCustomerId?: string): Promise<GadsDay[]> {
  const q = `SELECT campaign.id, campaign.name, segments.date, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions FROM campaign WHERE segments.date BETWEEN '${since}' AND '${until}' AND metrics.impressions > 0`;
  const rows = await gaql(customerId, q, loginCustomerId);
  return rows.map((r) => ({
    date: r.segments?.date, campaignId: String(r.campaign?.id ?? ""), campaign: r.campaign?.name ?? "",
    spend: Number(r.metrics?.costMicros ?? 0) / 1e6, impressions: Number(r.metrics?.impressions ?? 0),
    clicks: Number(r.metrics?.clicks ?? 0), conversions: Number(r.metrics?.conversions ?? 0),
  })).filter((r) => r.date);
}

export type GaDay = { date: string; sessions: number; users: number; keyEvents: number; purchases: number };
export async function ga4Daily(propertyId: string, since: string, until: string): Promise<GaDay[]> {
  const id = propertyId.replace(/\D/g, "");
  const run = (metrics: string[]) => gfetch(`https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`, {
    method: "POST",
    body: JSON.stringify({ dateRanges: [{ startDate: since, endDate: until }], dimensions: [{ name: "date" }], metrics: metrics.map((name) => ({ name })), limit: 1000 }),
  });
  let body: any;
  let withPurchases = true;
  try { body = await run(["sessions", "totalUsers", "keyEvents", "ecommercePurchases"]); }
  catch (e) { if ((e as ExtError).kind !== "api") throw e; withPurchases = false; body = await run(["sessions", "totalUsers", "keyEvents"]); }
  return (body.rows ?? []).map((r: any) => {
    const d = String(r.dimensionValues?.[0]?.value ?? "");
    const m = (r.metricValues ?? []).map((x: any) => Number(x.value ?? 0));
    return { date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, sessions: m[0] ?? 0, users: m[1] ?? 0, keyEvents: m[2] ?? 0, purchases: withPurchases ? m[3] ?? 0 : 0 };
  }).filter((r: GaDay) => r.date.length === 10);
}

/* ---------------- TikTok ---------------- */
async function tt(path: string, init: RequestInit & { token?: string } = {}) {
  const res = await fetch(`${TT}${path}`, { ...init, headers: { "content-type": "application/json", ...(init.token ? { "Access-Token": init.token } : {}), ...(init.headers as any) } });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok || (body.code !== undefined && body.code !== 0)) {
    const msg = body.message || `TikTok respondeu ${res.status}`;
    const code = Number(body.code);
    if ([40100, 40101, 40102, 40104, 40105].includes(code)) throw new ExtError("token", "A conexão com o TikTok expirou. Conecte o TikTok de novo.");
    if (code === 40001 || code === 40002) throw new ExtError("permission", `TikTok sem permissão: ${msg}`);
    if (code === 40100 || code === 51021 || res.status === 429) throw new ExtError("rate", "Limite de consultas do TikTok atingido; nova tentativa na próxima sincronização.");
    throw new ExtError("api", `TikTok: ${msg}`);
  }
  return body.data ?? {};
}

export async function tiktokAdsAuthUrl(redirectUri: string, state: string) {
  const app = (await getTiktokApp())?.data;
  if (!app?.appId || !app?.secret) throw new HttpError(409, "Cadastre primeiro o App ID e a chave secreta do app do TikTok.");
  return `https://business-api.tiktok.com/portal/auth?app_id=${encodeURIComponent(app.appId)}&state=${encodeURIComponent(state)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
}

/** URL de autorização da conta do TikTok: a gerada no portal do app (TikTok account holder), com o nosso state. */
export async function tiktokAccountAuthUrl(state: string) {
  const app = (await getTiktokApp())?.data;
  if (!app?.accountAuthUrl) throw new HttpError(409, "Cole primeiro a URL de autorização de contas do TikTok (gerada no portal do app).");
  const u = new URL(app.accountAuthUrl);
  u.searchParams.set("state", state);
  return { url: u.toString(), redirectUri: u.searchParams.get("redirect_uri") ?? "" };
}

export async function tiktokAdsExchange(authCode: string, by: string) {
  const app = (await getTiktokApp())?.data;
  if (!app?.appId || !app?.secret) throw new ExtError("setup", "App do TikTok não cadastrado.");
  const d = await tt("/oauth2/access_token/", { method: "POST", body: JSON.stringify({ app_id: app.appId, secret: app.secret, auth_code: authCode }) });
  if (!d.access_token) throw new ExtError("api", "O TikTok não devolveu o token.");
  await saveSetting("tiktokAds", { accessToken: d.access_token, advertiserIds: d.advertiser_ids ?? [], savedAt: new Date().toISOString(), by }, true);
  return { advertisers: (d.advertiser_ids ?? []).length };
}

export async function tiktokAccountExchange(clientId: string, authCode: string, by: string) {
  const app = (await getTiktokApp())?.data;
  if (!app?.appId || !app?.secret) throw new ExtError("setup", "App do TikTok não cadastrado.");
  const redirectUri = app.accountAuthUrl ? new URL(app.accountAuthUrl).searchParams.get("redirect_uri") ?? "" : "";
  const d = await tt("/tt_user/oauth2/token/", { method: "POST", body: JSON.stringify({ client_id: app.appId, client_secret: app.secret, grant_type: "authorization_code", auth_code: authCode, redirect_uri: redirectUri }) });
  if (!d.access_token || !d.open_id) throw new ExtError("api", "O TikTok não devolveu o token da conta.");
  let username = "";
  try { const p = await tt(`/business/get/?business_id=${encodeURIComponent(d.open_id)}&fields=${encodeURIComponent(JSON.stringify(["username", "display_name"]))}`, { token: d.access_token }); username = p.username ? `@${p.username}` : p.display_name ?? ""; } catch { /* segue sem nome */ }
  await saveSetting(`tiktokAcct:${clientId}`, {
    accessToken: d.access_token, refreshToken: d.refresh_token, openId: d.open_id,
    expiresAt: new Date(Date.now() + Number(d.expires_in ?? 86400) * 1000).toISOString(), username, savedAt: new Date().toISOString(), by,
  }, true);
  return { username };
}

async function tiktokAccountToken(clientId: string) {
  const row = await getTiktokAccount(clientId);
  const s = row?.data;
  if (!s?.refreshToken) throw new ExtError("setup", "A conta do TikTok deste cliente ainda não foi conectada.");
  if (s.accessToken && Date.parse(s.expiresAt ?? "") > Date.now() + 10 * 60e3) return { token: s.accessToken as string, openId: s.openId as string };
  const app = (await getTiktokApp())?.data;
  const d = await tt("/tt_user/oauth2/refresh_token/", { method: "POST", body: JSON.stringify({ client_id: app?.appId, client_secret: app?.secret, grant_type: "refresh_token", refresh_token: s.refreshToken }) });
  await saveSetting(`tiktokAcct:${clientId}`, {
    accessToken: d.access_token, refreshToken: d.refresh_token ?? s.refreshToken,
    expiresAt: new Date(Date.now() + Number(d.expires_in ?? 86400) * 1000).toISOString(),
  });
  return { token: d.access_token as string, openId: s.openId as string };
}

export async function tiktokAdvertisers() {
  const app = (await getTiktokApp())?.data;
  const tok = (await getTiktokAds())?.data?.accessToken;
  if (!app?.appId || !tok) return [];
  const d = await tt(`/oauth2/advertiser/get/?app_id=${encodeURIComponent(app.appId)}&secret=${encodeURIComponent(app.secret)}`, { token: tok });
  return (d.list ?? []).map((a: any) => ({ id: String(a.advertiser_id), name: a.advertiser_name || String(a.advertiser_id) }));
}

export type TtAdsDay = { date: string; campaignId: string; campaign: string; spend: number; impressions: number; clicks: number; conversions: number };
export async function tiktokAdsDaily(advertiserId: string, since: string, until: string): Promise<TtAdsDay[]> {
  const tok = (await getTiktokAds())?.data?.accessToken;
  if (!tok) throw new ExtError("setup", "O TikTok Ads ainda não foi conectado.");
  const out: TtAdsDay[] = [];
  // O relatório diário aceita janelas de até 30 dias.
  for (let from = since; from <= until; from = addDaysISO(from, 30)) {
    const to = addDaysISO(from, 29) < until ? addDaysISO(from, 29) : until;
    for (let page = 1; page <= 20; page++) {
      const q = new URLSearchParams({
        advertiser_id: advertiserId, report_type: "BASIC", data_level: "AUCTION_CAMPAIGN",
        dimensions: JSON.stringify(["campaign_id", "stat_time_day"]),
        metrics: JSON.stringify(["campaign_name", "spend", "impressions", "clicks", "conversion"]),
        start_date: from, end_date: to, page: String(page), page_size: "1000",
      });
      const d = await tt(`/report/integrated/get/?${q}`, { token: tok });
      for (const r of d.list ?? []) {
        const m = r.metrics ?? {}, dim = r.dimensions ?? {};
        out.push({ date: String(dim.stat_time_day ?? "").slice(0, 10), campaignId: String(dim.campaign_id ?? ""), campaign: m.campaign_name ?? "",
          spend: Number(m.spend ?? 0), impressions: Number(m.impressions ?? 0), clicks: Number(m.clicks ?? 0), conversions: Number(m.conversion ?? 0) });
      }
      if (page >= Number(d.page_info?.total_page ?? 1)) break;
    }
  }
  return out.filter((r) => r.date && (r.spend || r.impressions));
}

export type TtDay = { date: string; followers: number | null; views: number; likes: number; comments: number; shares: number; profileViews: number };
export async function tiktokAccountDaily(clientId: string, since: string, until: string): Promise<{ days: TtDay[]; username: string }> {
  const { token, openId } = await tiktokAccountToken(clientId);
  const fields = ["username", "followers_count", "video_views", "likes", "comments", "shares", "profile_views"];
  const q = new URLSearchParams({ business_id: openId, start_date: since, end_date: until, fields: JSON.stringify(fields) });
  const d = await tt(`/business/get/?${q}`, { token });
  const days: TtDay[] = (d.metrics ?? []).map((m: any) => ({
    date: String(m.date ?? "").slice(0, 10), followers: m.followers_count ?? null, views: Number(m.video_views ?? 0), likes: Number(m.likes ?? 0),
    comments: Number(m.comments ?? 0), shares: Number(m.shares ?? 0), profileViews: Number(m.profile_views ?? 0),
  })).filter((x: TtDay) => x.date.length === 10);
  return { days, username: d.username ? `@${d.username}` : "" };
}

export const addDaysISO = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400e3).toISOString().slice(0, 10);

/* ---------------- soma do período (para as telas) ---------------- */
type Row2 = { source: string; date: string; data: any };
const inRange = (r: Row2, de: string, ate: string) => r.date >= de && r.date <= ate;
const sumOf = (rows: Row2[], k: string) => rows.reduce((a, r) => a + (Number(r.data?.[k]) || 0), 0);

/** Totais automáticos do período, com as mesmas chaves dos números lançados à mão. */
export function aggregateExternal(metrics: Row2[], de: string, ate: string) {
  const pick = (s: string) => metrics.filter((m) => m.source === s && inRange(m, de, ate));
  const out: Record<string, any> = {};
  const g = pick("gads_day");
  if (g.length) {
    const camps = new Map<string, any>();
    for (const r of g) {
      const c = camps.get(r.data.campaignId) ?? { name: r.data.campaign, spend: 0, impressions: 0, clicks: 0, leads: 0 };
      c.spend += r.data.spend; c.impressions += r.data.impressions; c.clicks += r.data.clicks; c.leads += r.data.conversions;
      camps.set(r.data.campaignId, c);
    }
    out.googleAds = { spend: sumOf(g, "spend"), impressions: sumOf(g, "impressions"), clicks: sumOf(g, "clicks"), leads: Math.round(sumOf(g, "conversions") * 10) / 10,
      campaigns: [...camps.values()].sort((a, b) => b.spend - a.spend), days: new Set(g.map((r) => r.date)).size };
  }
  const ga = pick("ga_day");
  if (ga.length) out.site = { views: sumOf(ga, "sessions"), users: sumOf(ga, "users"), leads: Math.round(sumOf(ga, "keyEvents")), sales: Math.round(sumOf(ga, "purchases")), days: ga.length };
  const t = pick("tt_day").sort((a, b) => a.date.localeCompare(b.date));
  if (t.length) {
    const lastF = [...t].reverse().find((r) => typeof r.data.followers === "number");
    out.tiktok = { followers: lastF ? lastF.data.followers : undefined, views: sumOf(t, "views"), interactions: sumOf(t, "likes") + sumOf(t, "comments") + sumOf(t, "shares"), profileViews: sumOf(t, "profileViews"), days: t.length };
  }
  const ta = pick("ttads_day");
  if (ta.length) {
    const camps = new Map<string, any>();
    for (const r of ta) {
      const c = camps.get(r.data.campaignId) ?? { name: r.data.campaign, spend: 0, impressions: 0, clicks: 0, leads: 0 };
      c.spend += r.data.spend; c.impressions += r.data.impressions; c.clicks += r.data.clicks; c.leads += r.data.conversions;
      camps.set(r.data.campaignId, c);
    }
    out.tiktokAds = { spend: sumOf(ta, "spend"), impressions: sumOf(ta, "impressions"), clicks: sumOf(ta, "clicks"), leads: sumOf(ta, "conversions"), campaigns: [...camps.values()].sort((a, b) => b.spend - a.spend), days: new Set(ta.map((r) => r.date)).size };
  }
  return out;
}

/** Endereço público do site sempre em https (atrás do proxy do Wix a requisição chega como http). */
export function secureOrigin(url: URL) {
  return /^(localhost|127\.0\.0\.1)/.test(url.host) ? url.origin : `https://${url.host}`;
}
