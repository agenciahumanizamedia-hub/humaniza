// GET  /api/clients/:id/datas — datas importantes e campanhas do cliente + sugestões do calendário
//      comercial para os próximos meses (sugestões só para equipe/admin).
// POST /api/clients/:id/datas — adiciona uma data/campanha (equipe/admin).
import type { APIRoute } from "astro";
import { requireAccess, loadClientFor, HttpError, requireModule } from "../../../../server/access";
import { COLLECTIONS, findAll, create, patch } from "../../../../server/db";
import { logActivity } from "../../../../server/activity";
import { handle, json } from "../../../../server/http";
import { readJson, str } from "../../../../server/util";
import { commercialCalendar, segmentTags, nicheSuggestions, guessNiches, withWhy, NICHES, type ClientDate, type OtherDate } from "../../../../server/commercial-dates";
import { askClaude } from "../../../../server/ai";

export const KINDS = ["Data importante", "Campanha comercial", "Lançamento", "Captação", "Prazo de aprovação", "Próxima ação", "Evento", "Sazonal"];
export const STATUS = ["Ideia", "Planejada", "Em produção", "No ar", "Concluída"];

export function plannerView(r: any, client: boolean) {
  const v: any = {
    _id: r._id, date: r.date ?? "", endDate: r.endDate ?? "", kind: r.kind ?? KINDS[0], title: r.title ?? "", description: r.description ?? "", why: r.why ?? "",
    status: r.status ?? STATUS[0], color: r.color ?? "", visibleToClient: !!r.visibleToClient,
  };
  if (!client) Object.assign(v, { budget: r.budget ?? "", channels: r.channels ?? [], internalNote: r.internalNote ?? "" });
  return v;
}

export const GET: APIRoute = handle(async (_req, { params }) => {
  const access = await requireAccess();
  requireModule(access, "calendario", "pauta");
  const client = await loadClientFor(access, params.id!);
  const isClient = access.role === "client";
  const rows = (await findAll(COLLECTIONS.planner, { clientId: client._id }))
    .filter((r) => !r.trashedAt && (!isClient || r.visibleToClient))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const today = new Date().toISOString().slice(0, 10);
  let suggestions: any[] = [];
  let profile: any = null;
  if (!isClient) {
    const niche: string[] = Array.isArray(client.niche) ? client.niche : [];
    const clientDates: ClientDate[] = Array.isArray(client.clientDates) ? client.clientDates : [];
    const nicheSubs: string[] = Array.isArray(client.nicheSubs) ? client.nicheSubs : [];
    const nicheTags = NICHES.filter((n) => niche.includes(n.id)).flatMap((n) => n.tags);
    const tags = [...segmentTags(`${client.name} ${client.serviceCustom ?? ""} ${client.notes ?? ""} ${client.brand?.notes ?? ""} ${client.nicheDetails ?? ""}`), ...nicheTags];
    const taken = new Set(rows.map((r) => `${r.date}|${String(r.title).toLowerCase()}`));
    const commercial = commercialCalendar(today, 12).filter((s) => s.tags.some((t) => tags.includes(t))).map((s) => ({ ...s, group: "Calendário comercial" }));
    suggestions = [...nicheSuggestions(today, 12, niche, clientDates, nicheSubs, Array.isArray(client.nicheOtherDates) ? client.nicheOtherDates : []), ...commercial]
      .filter((s) => !taken.has(`${s.date}|${s.title.toLowerCase()}`))
      .sort((a, b) => a.date.localeCompare(b.date));
    suggestions = withWhy(suggestions, client.name);
    profile = {
      niche, nicheSubs, nicheOther: client.nicheOther ?? {}, otherCount: Array.isArray(client.nicheOtherDates) ? client.nicheOtherDates.length : 0,
      nicheDetails: client.nicheDetails ?? "", clientDates,
      guess: niche.length ? [] : guessNiches(`${client.name} ${client.serviceCustom ?? ""} ${client.notes ?? ""}`),
      options: NICHES.map((n) => ({ id: n.id, label: n.label, subs: (n.subs ?? []).map((x) => ({ id: `${n.id}:${x.id}`, label: x.label })) })),
    };
  }
  return json({ items: rows.map((r) => plannerView(r, isClient)), suggestions, profile });
});

export const POST: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin", "team"]);
  requireModule(access, "calendario");
  const client = await loadClientFor(access, params.id!);
  const b = await readJson(request);
  const title = str(b.title, 200);
  const date = str(b.date, 10);
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "Informe título e data.");
  const row = await create(COLLECTIONS.planner, {
    clientId: client._id, date, endDate: /^\d{4}-\d{2}-\d{2}$/.test(str(b.endDate, 10)) ? str(b.endDate, 10) : "",
    kind: KINDS.includes(str(b.kind, 40)) ? str(b.kind, 40) : KINDS[0], title, description: str(b.description, 3000), why: str(b.why, 1500),
    status: STATUS.includes(str(b.status, 40)) ? str(b.status, 40) : STATUS[0], visibleToClient: b.visibleToClient !== false,
    budget: str(b.budget, 60), channels: Array.isArray(b.channels) ? b.channels.map((c: any) => str(c, 40)).slice(0, 10) : [],
    internalNote: str(b.internalNote, 2000), color: str(b.color, 7), trashedAt: "", createdBy: access.email,
  });
  await logActivity(access, {
    action: "planner.created",
    description: `${access.name} adicionou “${title}” (${date.split("-").reverse().join("/")}) ao planejamento de ${client.name}.`,
    entityType: "planner", entityId: row._id, clientId: client._id, visibleToClient: b.visibleToClient !== false,
  });
  return json({ _id: row._id }, 201);
});

// PUT /api/clients/:id/datas — nicho do cliente e datas próprias que se repetem todo ano (equipe/admin).
export const PUT: APIRoute = handle(async (request, { params }) => {
  const access = await requireAccess(["admin", "team"]);
  requireModule(access, "calendario");
  const client = await loadClientFor(access, params.id!);
  const b = await readJson(request);
  const ids = new Set(NICHES.map((n) => n.id));
  const niche = Array.isArray(b.niche) ? [...new Set(b.niche.map((x: any) => str(x, 30)).filter((x: string) => ids.has(x)))].slice(0, 5) : [];
  const clientDates = Array.isArray(b.clientDates)
    ? b.clientDates.map((d: any) => ({ md: str(d?.md, 5), title: str(d?.title, 120), note: str(d?.note, 300) })).filter((d: any) => /^\d{2}-\d{2}$/.test(d.md) && d.title).slice(0, 30)
    : [];
  const validSubs = new Set(NICHES.flatMap((n) => (n.subs ?? []).map((x) => `${n.id}:${x.id}`)));
  const nicheSubs = Array.isArray(b.nicheSubs) ? [...new Set(b.nicheSubs.map((x: any) => str(x, 60)).filter((x: string) => validSubs.has(x) && niche.includes(x.split(":")[0])))].slice(0, 15) : [];
  const nicheOther: Record<string, string> = {};
  if (b.nicheOther && typeof b.nicheOther === "object") for (const id of niche) { const t = str(b.nicheOther[id as string], 120); if (t) nicheOther[id as string] = t; }
  const prevOther = JSON.stringify(client.nicheOther ?? {});
  let nicheOtherDates: OtherDate[] = Array.isArray(client.nicheOtherDates) ? client.nicheOtherDates : [];
  let aiNote = "";
  if (JSON.stringify(nicheOther) !== prevOther) {
    nicheOtherDates = [];
    if (Object.keys(nicheOther).length) {
      try { nicheOtherDates = await otherDatesFor(client.name, nicheOther); }
      catch (e) { aiNote = e instanceof Error ? e.message : String(e); }
    }
  }
  await patch(COLLECTIONS.clients, client._id, { niche, nicheSubs, nicheOther, nicheOtherDates, nicheDetails: str(b.nicheDetails, 500), clientDates });
  await logActivity(access, {
    action: "client.niche",
    description: `${access.name} atualizou o nicho e as datas próprias de ${client.name}.`,
    entityType: "client", entityId: client._id, clientId: client._id,
  });
  return json({ ok: true, otherDates: nicheOtherDates.length, aiNote });
});

/** "Outro" escrito pela equipe dentro de um nicho (ex.: moedas): o Claude sugere datas e momentos do ano. */
async function otherDatesFor(clientName: string, other: Record<string, string>): Promise<OtherDate[]> {
  const out: OtherDate[] = [];
  for (const [nicheId, text] of Object.entries(other)) {
    const niche = NICHES.find((n) => n.id === nicheId)?.label ?? nicheId;
    const r = await askClaude(
      "Você é estrategista de conteúdo de uma agência brasileira de redes sociais. Responda só com JSON válido.",
      `Cliente: ${clientName}. Nicho: ${niche}. Também trabalha com: "${text}".
Liste de 4 a 8 datas comemorativas ou momentos do ano no Brasil que importam para quem trabalha com "${text}" e que valem conteúdo ou campanha.
Regras: só inclua datas com dia certo se tiver certeza de que existem; se não tiver, use "momento" com o dia 01 do mês em que o tema começa. Não repita datas comerciais genéricas (Natal, Dia das Mães, Black Friday, Dia dos Namorados).
Formato: {"itens":[{"md":"MM-DD","titulo":"...","dica":"uma frase prática de conteúdo","tipo":"data"|"momento"}]}`,
      1500,
    );
    for (const it of Array.isArray(r?.itens) ? r.itens : []) {
      const md = str(it?.md, 5);
      if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(md)) continue;
      out.push({ md, title: str(it?.titulo, 120), tip: str(it?.dica, 300), kind: it?.tipo === "data" ? "data" : "momento", group: `Outro: ${text}` });
    }
  }
  return out.filter((d) => d.title).slice(0, 20);
}
