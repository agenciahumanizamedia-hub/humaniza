// Chamadas do navegador para os endpoints do servidor (/api/*). O navegador nunca acessa o banco
// direto: tudo passa pelo servidor, que confere o perfil de quem chamou.
export type Role = "admin" | "team" | "client";

export type TeamModule = "projetos" | "calendario" | "demandas" | "gerenciamento" | "trafego" | "pauta" | "identidade" | "lixeira";
export const TEAM_MODULES: { id: TeamModule; label: string; hint: string }[] = [
  { id: "projetos", label: "Projetos e roteiros", hint: "Ver e editar projetos/mês, roteiros, carrosséis e estáticos" },
  { id: "calendario", label: "Calendário e datas", hint: "Calendário de conteúdo, captações e datas/campanhas" },
  { id: "demandas", label: "Demandas", hint: "Quadro de tarefas da equipe" },
  { id: "gerenciamento", label: "Gerenciamento de redes (social media)", hint: "Números do Instagram, TikTok, YouTube, site e Google; análise do período" },
  { id: "trafego", label: "Tráfego pago", hint: "Anúncios do Meta, Google e TikTok: investimento, campanhas e contatos" },
  { id: "pauta", label: "Próximos conteúdos (IA)", hint: "Tendências e ideias de pauta com o Claude" },
  { id: "identidade", label: "Editar identidade visual", hint: "Alterar cores, fontes, logo e capa do cliente" },
  { id: "lixeira", label: "Lixeira", hint: "Ver e restaurar itens apagados" },
];
/** Conta principal da agência (a primeira): só ela mexe em outros administradores. */
export const OWNER_EMAIL = "agenciahumanizamedia@gmail.com";
export const isOwner = (email?: string | null) => String(email ?? "").trim().toLowerCase() === OWNER_EMAIL;
export interface Me { name: string; email: string; role: Role; clientId: string | null; permission: string; modules?: TeamModule[]; preview?: boolean; previewName?: string }
/** A pessoa pode usar esta área? Admin sempre; equipe conforme liberado; cliente não usa áreas da equipe. */
export const can = (me: Me, m: TeamModule) => me.role === "admin" || (me.role === "team" && (me.modules ?? []).includes(m));
export interface BrandColor { hex: string; name: string; role: string }
export interface Brand { colors: BrandColor[]; fonts: string; tone: string; notes: string; useHumanizaPalette: boolean }
export interface Client {
  _id: string; name: string; status: string | null; serviceType: string | null; serviceCustom?: string | null; instagram: string | null;
  brandColor?: string | null; logoUrl?: string | null; coverUrl?: string | null; brand?: Brand | null; email?: string | null;
  whatsapp?: string | null; driveUrl?: string | null; teamEmails?: string[] | null; access?: string | null; notes?: string | null;
  responsibleName?: string | null; responsiblePhone?: string | null; services?: string[] | null; resultsHidden?: string[] | null;
  integrations?: { igUserId?: string; igUsername?: string; pageId?: string; adAccountId?: string; adAccountName?: string; adFilter?: string;
    googleAdsId?: string; googleAdsName?: string; googleLoginCustomerId?: string; gaPropertyId?: string; gaPropertyName?: string;
    tiktokConnected?: boolean; tiktokUsername?: string; tiktokAdvertiserId?: string; tiktokAdvertiserName?: string } | null;
}
export interface User { _id: string; name: string; email: string; role: Role; clientId: string | null; jobTitle: string; phone?: string; permission: string; active: boolean; owner?: boolean; passwordSetAt?: string; modules?: TeamModule[]; clientIds?: string[] }
export interface TeamMember { _id: string; name: string; email: string; role: Role; jobTitle: string; permission: string }
export interface Activity { _id: string; when: string | null; description: string; actorName: string; actorRole: string; action: string; clientId: string | null }
export interface ProjectSummary {
  _id: string; clientId: string; period: string; periodSort: string; strategicStatus: string; productionStatus: string; calendarStatus: string;
  approvalStatus: string; total: number; approved: number; adjustments: number; created: string;
}
export interface Content {
  _id: string; clientId: string; projectId: string; type: "roteiro" | "carrossel" | "estatico"; order: number; title: string;
  fields: Record<string, string>; postDate: string; week: string; status: string; driveLink: string; referenceLink: string;
  clientApproval: string; clientNote: string; clientActionAt: string; responsible?: string; checklist?: { label: string; done: boolean }[];
  note?: string; source?: string; trashedAt?: string; clientName?: string;
  images?: string[]; approvalProof?: Proof | null; decidedBy?: string; occurrence?: { kind: string; note: string; by: string; at: string } | null; attention?: Attention[]; adjustLog?: { request: string; requestedAt: string; doneBy: string; doneAt: string; reply: string }[];
}
export interface Proof { channel: string; date: string; note: string; imageUrl: string; by: string; at: string }
export const PROOF_CHANNELS = ["WhatsApp", "Ligação", "Reunião", "E-mail", "Presencial", "Outro"];
export const OCCURRENCES = ["Cliente atrasou a aprovação", "Cliente reprovou o conteúdo", "Cliente pediu para não postar", "Cliente pediu para mudar a data", "Outro"];
export interface Attention { id: string; to: string; toName: string; by: string; byName: string; note: string; at: string; done?: boolean; demandId?: string; dueDate?: string; editedAt?: string; editedBy?: string;
  contentId?: string; projectId?: string; title?: string; type?: string; clientId?: string; clientName?: string }
export interface Project {
  _id: string; clientId: string; period: string; periodSort: string; strategicStatus: string; productionStatus: string; calendarStatus: string;
  approvalStatus: string; history: string[]; strategic: Record<string, string> | null; calendar: { content: string; note: string } | null;
  productionNote: string; approvalNotes: string;
  stageProofs?: Record<string, Proof>;
  mediaPlan?: MediaPlan | null;
}
export interface Course {
  id: string; name: string; turma: string; venue: string; city: string; state: string; dateMode: "data" | "mes";
  startDate: string; endDate: string; month: string; days: string; time: string; specialCondition: string; mustInclude: string; signupUrl: string;
  status: string; createdBy: string; createdRole: string; createdAt: string; clientReplyAt?: string; teamSeenAt?: string;
  comments: { id: string; by: string; role: string; at: string; text: string }[];
}
export interface CourseInbox { clientId: string; clientName: string; id: string; name: string; turma: string; city: string; state: string; startDate: string; month: string; why: "nova" | "resposta"; at: string }
export interface MediaCampaign { id: string; name: string; platform: string; goal: string; audience: string; budget: number; de: string; ate: string; creatives: string }
export interface MediaPlan {
  sendToClient: boolean; objective: string; strategy: string; budget: number; de: string; ate: string;
  goals: { label: string; value: string }[]; campaigns: MediaCampaign[]; note: string;
}
export interface ProjectDetail { project: Project; client: Pick<Client, "_id" | "name" | "logoUrl" | "coverUrl" | "brand" | "instagram">; contents: Content[] }
export interface CalEvent {
  _id: string; clientId: string; clientName: string; date: string; startTime: string; endTime: string; title: string; format: string; status: string;
  location: string; visibleToClient: boolean; responsibleName: string; teamNote?: string; clientNote?: string;
}
export interface Demand {
  _id: string; title: string; description: string; clientId: string; clientName?: string; column: string; priority: string; dueDate: string;
  assignees: string[]; links: string[]; imageUrl: string; order: number; createdBy: string; checklist: { label: string; done: boolean }[];
  comments: { by: string; at: string; text: string }[]; trashedAt: string;
  kind?: string; area?: string; projectId?: string; contentId?: string; auto?: boolean; doneAt?: string;
}
export const AREA_LABEL: Record<string, string> = { reels: "Reels", trafego: "Tráfego pago", criativo: "Criativo e página" };
export interface Post { id: string; caption: string; type: string; permalink: string; thumb: string; timestamp: string; date: string; likes: number | null; comments: number | null; saves: number | null; shares: number | null; reach: number | null; views: number | null; interactions: number | null; engagementRate: number | null; syncedAt: string }
export interface ConnState { linked: boolean; label: string; state: "ok" | "pendente" | "erro" | "aguardando"; lastSuccess: string; lastAttempt?: string; message?: string }
export interface IgAgg { coverage: { days: number; withData: number }; totals: Record<string, number | null>; followers: number | null; profile: { username: string; followers: number; picture: string } | null; series: Record<string, any>[]; posts: Post[] }
export interface Campaign { id: string; name: string; objective: string; currency: string; resultIndicator: string; resultLabel: string; spend: number; results: number | null; costPerResult: number | null; conversations: number | null; costPerConversation: number | null; impressions: number | null; clicks: number | null; ctr: number | null; cpc: number | null }
export interface AdsAgg { coverage: { days: number; withData: number }; totals: { spend: number | null; conversations: number | null; costPerConversation: number | null; impressions: number | null; clicks: number | null }; campaigns: Campaign[]; series: { date: string; spend: number | null }[] }
export interface Evidence { label: string; value: string; source: string }
export interface Suggestion2 { id: string; kind: "funcionou" | "repetir" | "melhorar" | "teste"; text: string; evidence: Evidence[]; approved?: boolean; ai?: boolean }
export interface Performance {
  de: string; ate: string; previous?: { de: string; ate: string }; published: boolean; message?: string; sources?: Record<string, string>;
  connections?: { metaConnected?: boolean; instagram: ConnState; ads: ConnState; googleAds?: ConnState; site?: ConnState; tiktok?: ConnState; tiktokAds?: ConnState };
  external?: Record<string, Record<string, any>>;
  instagram?: IgAgg | null; previousInstagram?: { totals: Record<string, number | null>; followers: number | null; coverage: { days: number; withData: number }; series: Record<string, any>[] } | null;
  ads?: AdsAgg | null; previousAds?: { totals: AdsAgg["totals"]; coverage: { days: number; withData: number }; series: { date: string; spend: number | null }[] } | null;
  delivery?: { total: number; byType: { type: string; count: number }[]; byStatus: { status: string; count: number }[]; postedInternal: number; confirmedByInstagram: number;
    items: { _id: string; projectId: string; title: string; type: string; postDate: string; status: string; clientApproval: string; instagramId: string }[] };
  upcoming?: { _id: string; date: string; endDate: string; title: string; kind: string; status: string; visibleToClient: boolean }[];
  suggestions?: Suggestion2[];
  report?: { analysis: string; suggestions: Suggestion2[]; nextSteps: { text: string; done: boolean }[]; manual: Record<string, Record<string, number>>; publishedAt: string; updatedBy?: string };
}
export interface AiAnalysis {
  model: string; summary: string; suggestions: Suggestion2[]; nextSteps: string[];
  hooks: { theme: string; current: string; suggested: string; why: string }[]; themes: { theme: string; why: string; idea: string }[];
}
export interface PlannerItem { _id: string; date: string; endDate: string; kind: string; title: string; description: string; why?: string; status: string; color: string; visibleToClient: boolean; budget?: string; channels?: string[]; internalNote?: string }
export interface Suggestion { date: string; title: string; kind: "data" | "campanha" | "momento" | "cliente"; tags: string[]; tip: string; group?: string; why?: string }
export interface ClientDate { md: string; title: string; note?: string }
export interface NicheProfile { niche: string[]; nicheSubs: string[]; nicheOther: Record<string, string>; otherCount: number; nicheDetails: string; clientDates: ClientDate[]; guess: string[]; options: { id: string; label: string; subs: { id: string; label: string }[] }[] }
export interface GoogleStatus {
  connected: boolean; email: string; savedAt: string; redirectUri: string; scopes: string[];
  app: { clientId: string; hasSecret: boolean; hasDeveloperToken: boolean; loginCustomerId: string };
  assets?: { adsAccounts: { id: string; name: string; manager: boolean }[]; properties: { id: string; name: string; account: string }[]; errors: string[] };
}
export interface TiktokStatus {
  app: { appId: string; hasSecret: boolean; accountAuthUrl: string }; adsConnected: boolean; adsSavedAt: string; redirectUri: string;
  account: { connected: boolean; username?: string; savedAt?: string }; advertisers?: { id: string; name: string }[]; errors?: string[];
}
export interface MetaStatus {
  connected: boolean; method?: string; accountName?: string; expiresAt?: string; savedAt?: string; scopes?: string[]; missingScopes?: string[];
  app?: { appId: string; hasSecret: boolean; configId: string }; redirectUri?: string; scopesNeeded?: string[];
  assets?: { instagram: { igUserId: string; username: string; pageId: string; pageName: string }[]; pagesWithoutIg?: { pageId: string; pageName: string }[]; adAccounts: { id: string; name: string; currency: string; active: boolean }[]; errors: string[] };
}
export interface QuoteItem { description: string; quantity: number; unitPrice: number }
export interface Quote {
  _id: string; _createdDate?: string; prospectName: string; clientId: string; email: string; whatsapp: string; service: string; segment: string;
  macro: string; objective: string; deliverables: string; notes: string; items: QuoteItem[];
  discountType: "valor" | "percentual"; discountValue: number; discountExplanation: string; manualFinalEnabled: boolean; manualFinal: number;
  captureDate: string; captureTime: string; validity: string; paymentMethods: string[]; paymentTerms: string;
  status: "rascunho" | "enviado" | "aprovado" | "recusado"; publicToken: string; subtotal: number; discountAmount: number; total: number;
  decisionName?: string; decisionNote?: string; decidedAt?: string; history?: string[];
}
export interface LegacyRow { _id: string; sourceCollection: string; legacyId: string; clientId: string; data: Record<string, any> }

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}


export interface PautaTrend { id: string; title: string; description: string; apply: string; kind: string; sources: { url: string; title: string }[] }
export interface PautaIdea {
  id: string; type: "roteiro" | "carrossel" | "estatico"; title: string; tema: string; objetivo: string; gancho: string; desenvolvimento: string;
  legenda: string; cta: string; captacao: string; postDate: string; trendId: string; why: string; status: "sugerida" | "aprovada" | "descartada";
  contentId?: string; projectId?: string; createdAt: string; by: string; editedBy?: string;
}
export interface Pauta {
  mes: string;
  trends: { summary: string; items: PautaTrend[]; sources: { url: string; title: string }[]; at: string; by: string; searches: number } | null;
  ideas: PautaIdea[]; capture: { date: string; title: string }[]; dates: { date: string; endDate: string; title: string; kind: string }[];
  occupied: { date: string; type: string; title: string }[]; history: number; aiReady: boolean;
}

const RETURN_KEY = "hz_return";
let leaving = false;

/** Sessão expirou: guarda a tela atual e abre o login; depois do login volta para ela. */
export function goToLogin() {
  if (leaving || typeof window === "undefined") return;
  // Só dentro do painel. Fora dele (tela de login, site) o cabeçalho também consulta a sessão:
  // redirecionar ali criava um ciclo login → login (a tela piscando).
  if (!window.location.pathname.startsWith("/painel")) return;
  leaving = true;
  const here = window.location.pathname + window.location.hash;
  try { localStorage.setItem(RETURN_KEY, JSON.stringify({ path: here, at: Date.now() })); } catch { /* sem storage: vale o returnTo */ }
  window.location.href = `/login?returnTo=${encodeURIComponent(here)}`;
}

/** Na volta do login, se o endereço perdeu a tela (#/...), restaura a que estava aberta. */
export function restoreReturnScreen() {
  try {
    const raw = localStorage.getItem(RETURN_KEY);
    if (!raw) return;
    localStorage.removeItem(RETURN_KEY);
    const { path, at } = JSON.parse(raw) as { path: string; at: number };
    if (Date.now() - at > 6 * 60 * 60 * 1000) return; // guardada há mais de 6 h: ignora
    const i = path.indexOf("#");
    if (i < 0 || path.slice(0, i) !== window.location.pathname) return;
    if (!window.location.hash || window.location.hash === "#" || window.location.hash === "#/") window.location.hash = path.slice(i);
  } catch { /* nada a restaurar */ }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) }, credentials: "same-origin" });
  if (res.status === 401) {
    goToLogin();
    throw new ApiError(401, "Sua sessão expirou. Abrindo o login…");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (body as any).error ?? "Falha ao carregar.");
  return body as T;
}
const send = (method: string, data?: unknown): RequestInit => ({ method, body: data === undefined ? undefined : JSON.stringify(data) });
const q = (params: Record<string, string | undefined>) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return s ? `?${s}` : "";
};

export const api = {
  importHub: () => call<{ clientes: number; projetos: number; conteudos: number; briefing: number; lidosDoHub: Record<string, number> }>("/api/admin/importar-hub", send("POST", {})),
  me: () => call<Me>("/api/me"),
  startClientView: (clientId: string) => call<{ ok: true; clientName: string }>("/api/me/visao", send("POST", { clientId })),
  endClientView: () => call<{ ok: true }>("/api/me/visao", send("DELETE")),
  clients: () => call<Client[]>("/api/clients"),
  client: (id: string) => call<Client>(`/api/clients/${id}`),
  createClient: (data: Record<string, string>) => call<{ _id: string }>("/api/clients", send("POST", data)),
  updateClient: (id: string, data: Partial<Client>) => call<{ ok: true }>(`/api/clients/${id}`, send("PATCH", data)),
  users: () => call<User[]>("/api/users"),
  team: () => call<TeamMember[]>("/api/team"),
  updateUser: (id: string, data: { name?: string; phone?: string; role?: Role; clientId?: string; modules?: TeamModule[]; clientIds?: string[]; jobTitle?: string; active?: boolean }) =>
    call<{ ok: true }>(`/api/users/${id}`, send("PATCH", data)),
  deleteUser: (id: string) => call<{ ok: true }>(`/api/users/${id}`, send("DELETE")),
  grantAccess: (data: Record<string, unknown>) =>
    call<{ _id: string; email: string; password: string | null; passwordMessage: string }>("/api/users", send("POST", data)),
  resetPassword: (userId: string) => call<{ ok: true; email: string; password: string }>("/api/users/senha", send("POST", { userId, modo: "gerar" })),
  sendPasswordEmail: (userId: string) => call<{ ok: true; sentTo: string }>("/api/users/senha", send("POST", { userId, modo: "email" })),
  changeMyPassword: (password: string) => call<{ ok: true }>("/api/me/senha", send("POST", { password })),
  activity: () => call<Activity[]>("/api/activity"),
  projects: (clientId?: string) => call<ProjectSummary[]>(`/api/projects${q({ clientId })}`),
  project: (id: string) => call<ProjectDetail>(`/api/projects/${id}`),
  createProject: (data: { clientId: string; period: string; periodSort?: string; copyFrom?: string }) => call<{ _id: string }>("/api/projects", send("POST", data)),
  updateProject: (id: string, data: Record<string, unknown>) => call<{ ok: true }>(`/api/projects/${id}`, send("PATCH", data)),
  moveProject: (id: string, clientId: string) => call<{ ok: true; contents: number; clientId: string }>(`/api/projects/${id}/mover`, send("POST", { clientId })),
  trashProject: (id: string) => call<{ ok: true }>(`/api/projects/${id}`, send("DELETE")),
  askAttention: (contentId: string, to: string, note: string, demand = false, dueDate = "") => call<{ ok: true }>(`/api/contents/${contentId}/atencao`, send("POST", { to, note, demand, dueDate })),
  editAttention: (contentId: string, id: string, data: { note: string; to: string; demand: boolean; dueDate: string }) => call<{ ok: true }>(`/api/contents/${contentId}/atencao`, send("POST", { edit: id, ...data })),
  areas: () => call<{ owners: Record<string, string>; labels: Record<string, string> }>("/api/areas"),
  saveAreas: (owners: Record<string, string>) => call<{ ok: true }>("/api/areas", send("PUT", owners)),
  resolveAttention: (contentId: string, id: string) => call<{ ok: true }>(`/api/contents/${contentId}/atencao`, send("POST", { resolve: id })),
  attentionList: (all = false) => call<Attention[]>(`/api/atencao${all ? "?todos=1" : ""}`),
  courses: (clientId: string) => call<Course[]>(`/api/clients/${clientId}/cursos`),
  courseAction: (clientId: string, body: Record<string, unknown>) => call<{ ok: true; courses: Course[] }>(`/api/clients/${clientId}/cursos`, send("POST", body)),
  coursesInbox: () => call<CourseInbox[]>("/api/cursos"),
  adjustDone: (contentId: string, reply: string) => call<{ ok: true; closed: number }>(`/api/contents/${contentId}/ajuste-feito`, send("POST", { reply })),
  approveAll: (projectId: string, proof?: Partial<Proof>) => call<{ ok: true; approved: number; pendingAdjust: number; stageApproved: boolean }>(`/api/projects/${projectId}/acao`, send("POST", { decision: "approveAll", proof })),
  decide: (id: string, data: { decision: "approve" | "adjust" | "order" | "done" | "reject"; note?: string; stage?: string; contentId?: string; proof?: Partial<Proof> }) =>
    call<{ ok: true }>(`/api/projects/${id}/acao`, send("POST", data)),
  contents: (params: { month?: string; clientId?: string; trash?: boolean }) =>
    call<Content[]>(`/api/contents${q({ month: params.month, clientId: params.clientId, trash: params.trash ? "1" : undefined })}`),
  createContent: (data: { projectId: string; type: string; postDate?: string }) => call<{ _id: string }>("/api/contents", send("POST", data)),
  updateContent: (id: string, data: Record<string, unknown>) => call<{ ok: true; closed?: number; posted?: boolean }>(`/api/contents/${id}`, send("PATCH", data)),
  trashContent: (id: string, mode: "trash" | "restore" | "forever" = "trash") =>
    call<{ ok: true }>(`/api/contents/${id}${mode === "restore" ? "?restaurar=1" : mode === "forever" ? "?definitivo=1" : ""}`, send("DELETE")),
  events: (month?: string) => call<CalEvent[]>(`/api/events${q({ month })}`),
  createEvent: (data: Record<string, unknown>) => call<{ _id: string }>("/api/events", send("POST", data)),
  deleteEvent: (id: string) => call<{ ok: true }>(`/api/events/${id}`, send("DELETE")),
  demands: (trash = false) => call<Demand[]>(`/api/demands${trash ? "?trash=1" : ""}`),
  createDemand: (data: Record<string, unknown>) => call<{ _id: string }>("/api/demands", send("POST", data)),
  updateDemand: (id: string, data: Record<string, unknown>) => call<{ ok: true }>(`/api/demands/${id}`, send("PATCH", data)),
  trashDemand: (id: string, mode: "trash" | "restore" | "forever" = "trash") =>
    call<{ ok: true }>(`/api/demands/${id}${mode === "restore" ? "?restaurar=1" : mode === "forever" ? "?definitivo=1" : ""}`, send("DELETE")),
  performance: (clientId: string, de: string, ate: string) => call<Performance>(`/api/clients/${clientId}/resultados${q({ de, ate })}`),
  reports: (clientId: string) => call<{ periodKey: string; published: boolean; publishedAt: string }[]>(`/api/clients/${clientId}/resultados?relatorios=1`),
  saveReport: (clientId: string, data: Record<string, unknown>) => call<{ ok: true }>(`/api/clients/${clientId}/resultados`, send("PATCH", data)),
  aiAnalysis: (clientId: string, de: string, ate: string) => call<AiAnalysis>(`/api/clients/${clientId}/analise-ia`, send("POST", { de, ate })),
  pauta: (clientId: string, mes: string) => call<Pauta>(`/api/clients/${clientId}/pauta?mes=${mes}`),
  pautaTrends: (clientId: string, mes: string, foco: string) => call<{ trends: Pauta["trends"] }>(`/api/clients/${clientId}/pauta`, send("POST", { etapa: "tendencias", mes, foco })),
  pautaIdeas: (clientId: string, data: { mes: string; quantidade?: number; mix?: string; foco?: string; substituir?: string }) =>
    call<{ created: string[]; rejected: { title: string; reason: string }[]; checkedAgainst: number }>(`/api/clients/${clientId}/pauta`, send("POST", { etapa: "ideias", ...data })),
  pautaAction: (clientId: string, data: { mes: string; id: string; acao: "salvar" | "aprovar" | "descartar" | "reabrir"; ideia?: Partial<PautaIdea> }) =>
    call<{ ok: true; contentId?: string; projectId?: string; projectCreated?: boolean }>(`/api/clients/${clientId}/pauta`, send("PATCH", data)),
  aiHooks: (contentId: string, pedido?: string) => call<{ hooks: { text: string; why: string }[]; caption: string; cta: string; note: string }>("/api/contents/ia", send("POST", { contentId, pedido })),
  aiStatus: () => call<{ connected: boolean; savedAt: string; model: string }>("/api/admin/ia"),
  saveAiKey: (apiKey: string) => call<{ ok: true }>("/api/admin/ia", send("POST", { apiKey })),
  syncNow: (clientId: string, full = false) => call<Record<string, unknown>>(`/api/sync?cliente=${clientId}${full ? "&completo=1" : ""}`, send("POST", {})),
  saveMetaApp: (data: { appId: string; appSecret?: string; configId?: string }) => call<{ ok: true }>("/api/admin/meta", send("POST", data)),
  saveResultsHidden: (clientId: string, hidden: string[]) => call<{ ok: true }>(`/api/clients/${clientId}/visibilidade`, send("PATCH", { hidden })),
  googleStatus: (withAssets = false) => call<GoogleStatus>(`/api/admin/google${withAssets ? "?contas=1" : ""}`),
  saveGoogleApp: (data: { clientId: string; clientSecret?: string; developerToken?: string; loginCustomerId?: string }) => call<{ ok: true }>("/api/admin/google", send("POST", data)),
  tiktokStatus: (clientId: string, withAssets = false) => call<TiktokStatus>(`/api/admin/tiktok?cliente=${clientId}${withAssets ? "&contas=1" : ""}`),
  saveTiktokApp: (data: { appId: string; secret?: string; accountAuthUrl?: string }) => call<{ ok: true }>("/api/admin/tiktok", send("POST", data)),
  saveIntegrations: (clientId: string, data: Record<string, string | boolean>) => call<{ ok: true }>(`/api/clients/${clientId}/integracoes`, send("PATCH", data)),
  metaStatus: (withAssets = false) => call<MetaStatus>(`/api/admin/meta${withAssets ? "?contas=1" : ""}`),
  saveMetaToken: (token: string) => call<{ ok: true; name: string; expiresAt: string }>("/api/admin/meta", send("POST", { token })),
  planner: (clientId: string) => call<{ items: PlannerItem[]; suggestions: Suggestion[]; profile: NicheProfile | null }>(`/api/clients/${clientId}/datas`),
  saveNiche: (clientId: string, data: { niche: string[]; nicheSubs: string[]; nicheOther: Record<string, string>; nicheDetails: string; clientDates: ClientDate[] }) => call<{ ok: true; otherDates: number; aiNote: string }>(`/api/clients/${clientId}/datas`, send("PUT", data)),
  addPlanner: (clientId: string, data: Record<string, unknown>) => call<{ _id: string }>(`/api/clients/${clientId}/datas`, send("POST", data)),
  updatePlanner: (id: string, data: Record<string, unknown>) => call<{ ok: true }>(`/api/planner/${id}`, send("PATCH", data)),
  deletePlanner: (id: string) => call<{ ok: true }>(`/api/planner/${id}`, send("DELETE")),
  quotes: () => call<Quote[]>("/api/quotes"),
  createQuote: (data: Partial<Quote> | { copyFrom: string } | { copyFromLegacy: string }) => call<{ _id: string }>("/api/quotes", send("POST", data)),
  updateQuote: (id: string, data: Partial<Quote>) => call<{ ok: true }>(`/api/quotes/${id}`, send("PATCH", data)),
  deleteQuote: (id: string) => call<{ ok: true }>(`/api/quotes/${id}`, send("DELETE")),
  archive: (tipo?: string) => call<LegacyRow[]>(`/api/arquivo${q({ tipo })}`),
  /** Envia uma imagem para a Mídia do Wix e devolve o link público dela. */
  async upload(file: File): Promise<string> {
    const { uploadUrl } = await call<{ uploadUrl: string }>("/api/upload", send("POST", { mimeType: file.type, fileName: file.name }));
    const res = await fetch(`${uploadUrl}?filename=${encodeURIComponent(file.name)}`, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
    if (!res.ok) throw new Error("Não foi possível enviar a imagem.");
    const body: any = await res.json().catch(() => ({}));
    const url = body?.file?.url || body?.url;
    if (!url) throw new Error("A imagem foi enviada, mas o link não voltou. Tente de novo.");
    return String(url).startsWith("http") ? url : `https://static.wixstatic.com/media/${url}`;
  },
};
