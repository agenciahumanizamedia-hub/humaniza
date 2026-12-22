import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, type Client, type Me, type Performance } from "./api";
import { Button, Card, ErrorText, Field, Modal, brDate } from "./ui";
import { Show, useVis } from "./Visibility";

/* Canais do período: Instagram e Anúncios Meta vêm automáticos; Google, site e TikTok
   são lançados pela equipe até a conexão automática existir (mesmo cartão, mesma tela). */

const nf = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? null : v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: d }));
const brl = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? null : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

/** Serviços que a Humaniza pode prestar: decidem abas, cartões da visão geral e PDF. */
export const SERVICES: { key: string; label: string; group: string }[] = [
  { key: "instagram", label: "Instagram (gerenciamento)", group: "Redes sociais" },
  { key: "tiktok", label: "TikTok", group: "Redes sociais" },
  { key: "youtube", label: "YouTube", group: "Redes sociais" },
  { key: "metaAds", label: "Anúncios Meta (Facebook / Instagram)", group: "Tráfego pago" },
  { key: "googleAds", label: "Anúncios Google (Google Ads)", group: "Tráfego pago" },
  { key: "tiktokAds", label: "Anúncios TikTok", group: "Tráfego pago" },
  { key: "site", label: "Site", group: "Site e Google" },
  { key: "google", label: "Perfil da empresa no Google", group: "Site e Google" },
  { key: "cursos", label: "Agenda de cursos e turmas (cliente de cursos)", group: "Outros" },
];
export const DEFAULT_SERVICES = ["instagram", "metaAds"];
export function clientServices(client: Pick<Client, "services">): Set<string> {
  const list = Array.isArray(client.services) && client.services.length ? client.services : DEFAULT_SERVICES;
  return new Set(list);
}

type FieldDef = [key: string, label: string, money?: boolean];
export const MANUAL: { key: string; label: string; icon: string; hint: string; fields: FieldDef[]; always: boolean }[] = [
  { key: "googleAds", label: "Anúncios Google", icon: "🔎", hint: "Google Ads → Campanhas, período do mês", always: true,
    fields: [["spend", "Investimento (R$)", true], ["impressions", "Impressões"], ["clicks", "Cliques"], ["leads", "Conversões (contatos)"]] },
  { key: "site", label: "Site", icon: "🌐", hint: "Google Analytics → Relatórios, período do mês", always: true,
    fields: [["views", "Visitas (sessões)"], ["users", "Visitantes"], ["leads", "Contatos (WhatsApp / formulário)"], ["sales", "Vendas"]] },
  { key: "tiktok", label: "TikTok", icon: "🎵", hint: "TikTok → Ferramentas para empresas → Análises", always: true,
    fields: [["followers", "Seguidores"], ["posts", "Vídeos postados"], ["views", "Visualizações"], ["interactions", "Interações"]] },
  { key: "tiktokAds", label: "Anúncios TikTok", icon: "📣", hint: "TikTok Ads Manager, período do mês", always: false,
    fields: [["spend", "Investimento (R$)", true], ["impressions", "Impressões"], ["clicks", "Cliques"], ["leads", "Contatos / conversões"]] },
  { key: "google", label: "Perfil da empresa no Google", icon: "📍", hint: "Perfil da empresa → Desempenho", always: false,
    fields: [["views", "Visualizações do perfil"], ["clicks", "Ligações, rotas e cliques no site"]] },
  { key: "youtube", label: "YouTube", icon: "▶️", hint: "YouTube Studio → Análises", always: false,
    fields: [["followers", "Inscritos"], ["posts", "Vídeos"], ["views", "Visualizações"]] },
];

/** O cliente vê só a fonte do número (a rede ou a Humaniza), nunca detalhes internos de conexão. */
const clientSource = (src: string) => (src.startsWith("Automático · ") ? src.replace("Automático · ", "Fonte: ") : "Fonte: Agência Humaniza");

type Stat = { id: string; label: string; value: string | null };
type ChannelCard = { key: string; icon: string; label: string; source: string; auto: boolean; empty: string; stats: Stat[] };

function num(m: Record<string, any> | undefined, k: string): number | null {
  const v = m?.[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

const AUTO_LABEL: Record<string, string> = {
  googleAds: "Automático · Google Ads", site: "Automático · Google Analytics", tiktok: "Automático · TikTok", tiktokAds: "Automático · TikTok Ads",
};
/** Números de um canal no período: automáticos quando conectado (a não ser que a equipe tenha
 *  marcado “usar os números lançados à mão”), senão os lançados à mão. */
export function channelData(perf: Performance, key: string): { data: Record<string, any> | null; auto: boolean; linked: boolean; source: string } {
  const manual = (perf.report?.manual ?? {})[key] as Record<string, number> | undefined;
  const hasManual = !!manual && Object.keys(manual).some((k) => k !== "useManual");
  const ext = perf.external?.[key];
  const linked = !!(perf.connections as any)?.[key]?.linked;
  if (ext && linked && !(hasManual && manual!.useManual === 1)) return { data: ext, auto: true, linked, source: AUTO_LABEL[key] ?? "Automático" };
  if (hasManual) return { data: manual!, auto: false, linked, source: "Lançado pela equipe" };
  return { data: null, auto: false, linked, source: linked ? "Conectado · aguardando dados" : "Lançado pela equipe" };
}

/** Monta os cartões e o resumo a partir dos dados do período (usado na tela e no PDF). */
export function buildChannels(perf: Performance, staff: boolean, svc: Set<string>) {
  const D = (k: string) => channelData(perf, k).data ?? undefined;
  const ig = svc.has("instagram") ? perf.instagram : null, ads = svc.has("metaAds") ? perf.ads : null;
  const cards: ChannelCard[] = ([
    { key: "instagram", icon: "📱", label: "Instagram", source: "Automático · Instagram (Meta)", auto: true, empty: "Conta aguardando conexão",
      stats: ig ? [
        { id: "ig.seguidores", label: "Seguidores", value: nf(ig.followers) }, { id: "ig.alcance", label: "Alcance médio por dia", value: nf(ig.totals.reachDailyAvg) },
        { id: "ig.visualizacoes", label: "Visualizações", value: nf(ig.totals.views) }, { id: "ig.interacoes", label: "Interações", value: nf(ig.totals.total_interactions) },
      ] : [] },
    { key: "metaAds", icon: "📣", label: "Anúncios Meta", source: "Automático · Gerenciador de Anúncios", auto: true, empty: perf.connections?.ads.linked ? "Sem dados no período" : "Conta de anúncios aguardando conexão",
      stats: ads ? [
        { id: "meta.investimento", label: "Investimento", value: brl(ads.totals.spend) }, { id: "meta.conversas", label: "Conversas", value: nf(ads.totals.conversations) },
        { id: "meta.custoConversa", label: "Custo por conversa", value: brl(ads.totals.costPerConversation) }, { id: "meta.cliques", label: "Cliques", value: nf(ads.totals.clicks) },
      ] : [] },
  ] as ChannelCard[]).filter((c) => svc.has(c.key));
  for (const p of MANUAL) {
    if (!svc.has(p.key)) continue;
    const cd = channelData(perf, p.key);
    if (!cd.data && !staff) continue;
    cards.push({
      key: p.key, icon: p.icon, label: p.label, source: cd.source, auto: cd.auto,
      empty: staff ? (cd.linked ? "Conectado · aguardando a primeira sincronização" : "Lance os números ou conecte em “Conexões Google e TikTok”") : "Sem números neste período",
      stats: cd.data ? p.fields.filter(([f]) => num(cd.data!, f) !== null).map(([f, l, money]) => ({ id: `${p.key}.${f}`, label: l.replace(" (R$)", ""), value: money ? brl(num(cd.data!, f)) : nf(num(cd.data!, f)) })) : [],
    });
  }

  // Resumo: soma só o que é da mesma natureza, e diz de onde veio cada parte.
  const spendParts: [string, number | null][] = [["Meta", ads?.totals.spend ?? null], ["Google", num(D("googleAds"), "spend")], ["TikTok", num(D("tiktokAds"), "spend")]];
  const leadParts: [string, number | null][] = [["Meta", ads?.totals.conversations ?? null], ["Google", num(D("googleAds"), "leads")], ["TikTok", num(D("tiktokAds"), "leads")]];
  const viewParts: [string, number | null][] = [["Instagram", ig?.totals.views ?? null], ["TikTok", num(D("tiktok"), "views")], ["YouTube", num(D("youtube"), "views")]];
  const sum = (parts: [string, number | null][]) => { const ok = parts.filter(([, v]) => v !== null) as [string, number][]; return ok.length ? { total: ok.reduce((a, [, v]) => a + v, 0), from: ok.map(([n]) => n).join(" + ") } : null; };
  for (const parts of [spendParts, leadParts, viewParts]) for (let i = parts.length - 1; i >= 0; i--) {
    const k = { Meta: "metaAds", Google: "googleAds", TikTok: parts === viewParts ? "tiktok" : "tiktokAds", Instagram: "instagram", YouTube: "youtube" }[parts[i][0]]!;
    if (!svc.has(k)) parts.splice(i, 1);
  }
  const site = svc.has("site") ? num(D("site"), "views") : null;
  const spend = sum(spendParts), leads = sum(leadParts), views = sum(viewParts);
  const hasAds = ["metaAds", "googleAds", "tiktokAds"].some((k) => svc.has(k));
  const hasSocial = ["instagram", "tiktok", "youtube"].some((k) => svc.has(k));
  const summary = [
    ...(hasAds ? [{ id: "sum.investimento", label: "Investimento em anúncios", value: spend ? brl(spend.total) : null, from: spend?.from ?? "" },
      { id: "sum.contatos", label: "Contatos pelos anúncios", value: leads ? nf(leads.total) : null, from: leads?.from ?? "" }] : []),
    ...(hasSocial ? [{ id: "sum.visualizacoes", label: "Visualizações dos conteúdos", value: views ? nf(views.total) : null, from: views?.from ?? "" }] : []),
    ...(svc.has("site") ? [{ id: "sum.visitas", label: "Visitas no site", value: nf(site), from: site !== null ? "Site" : "" }] : []),
  ];
  return { cards, summary };
}

export function ChannelsBlock({ me, client, perf, onSaved }: { me: Me; client: Client; perf: Performance; onSaved: () => void }) {
  const staff = me.role !== "client";
  const [editing, setEditing] = useState(false);
  const svc = clientServices(client);
  const { cards, summary } = buildChannels(perf, staff, svc);
  if (!cards.length) return null;
  return (
    <Card className="hz-rise">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="eyebrow">Canais do período</p><p className="text-xs text-muted-foreground">Tudo o que a Humaniza cuida, num lugar só</p></div>
        {staff && <Button small variant="ghost" onClick={() => setEditing(true)}>Lançar números</Button>}
      </div>
      <div className={`mt-4 grid grid-cols-2 gap-3 ${summary.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {summary.map((s) => (
          <Show key={s.id} id={s.id} label={s.label} className="h-full"><div className="h-full rounded-control bg-secondary p-3">
            <p className="pr-8 text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{s.value ?? "—"}</p>
            <p className="text-[11px] text-muted-foreground">{s.value ? s.from : "Sem dados no período"}</p>
          </div></Show>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Show key={c.key} id={`canal.${c.key}`} label={`Cartão ${c.label}`} className="h-full"><div className={`h-full rounded-control border p-3 ${c.stats.length ? "border-border" : "border-dashed border-border"}`}>
            <div className="flex items-center justify-between gap-2 pr-10">
              <p className="font-bold">{c.icon} {c.label}</p>
              {staff && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${c.auto ? "bg-emerald-400/10 text-emerald-300" : "bg-primary/15 text-[#c9c7ff]"}`}>{c.auto ? "Automático" : "Manual"}</span>}
            </div>
            {c.stats.length ? (
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                {c.stats.map((s) => <Show key={s.id} id={s.id} label={s.label} corner="inline"><span className="inline-block"><span className="block text-[11px] text-muted-foreground">{s.label}</span><span className="font-bold tabular-nums">{s.value ?? "—"}</span></span></Show>)}
              </div>
            ) : <p className="mt-2 text-sm text-muted-foreground">{staff ? c.empty : "Sem números neste período"}</p>}
            <p className="mt-2 text-[10px] text-muted-foreground">{staff ? c.source : clientSource(c.source)}</p>
          </div></Show>
        ))}
      </div>
      {editing && <ManualEditor client={client} perf={perf} only={MANUAL.filter((m) => svc.has(m.key)).map((m) => m.key)} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved(); }} />}
    </Card>
  );
}

export function ManualEditor({ client, perf, only, onClose, onSaved }: { client: Client; perf: Performance; only: string[]; onClose: () => void; onSaved: () => void }) {
  const saved = (perf.report?.manual ?? {}) as Record<string, Record<string, number>>;
  const [m, setM] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([f, x]) => [f, String(x)]))])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (p: string, f: string) => (v: string) => setM((cur) => ({ ...cur, [p]: { ...(cur[p] ?? {}), [f]: v.replace(",", ".") } }));
  return (
    <Modal wide title={`Lançar números · ${brDate(perf.de)} a ${brDate(perf.ate)}`} onClose={onClose}>
      <div className="grid gap-5">
        <p className="text-sm text-muted-foreground">Preencha só o que esse cliente tem. Os números ficam guardados neste período e aparecem nos cartões da visão geral e no PDF. Campo vazio não aparece para o cliente.</p>
        {!only.length && <p className="text-sm">Nenhum canal manual contratado. Marque os serviços em <b>Dados e equipe → Serviços contratados</b>.</p>}
        {MANUAL.filter((p) => only.includes(p.key)).map((p) => (
          <div key={p.key} className="rounded-control border border-border p-3">
            <p className="font-bold">{p.icon} {p.label}</p>
            <p className="text-xs text-muted-foreground">Onde achar: {p.hint}</p>
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              {p.fields.map(([f, l]) => <Field key={f} label={l} type="number" value={m[p.key]?.[f] ?? ""} onChange={set(p.key, f)} />)}
            </div>
            {perf.external?.[p.key] && (perf.connections as any)?.[p.key]?.linked && (
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={m[p.key]?.useManual === "1"} onChange={(e) => setM((cur) => ({ ...cur, [p.key]: { ...(cur[p.key] ?? {}), useManual: e.target.checked ? "1" : "" } }))} />
                Este canal já puxa sozinho. Usar estes números lançados à mão no lugar dos automáticos neste período
              </label>
            )}
          </div>
        ))}
        <ErrorText>{err}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button disabled={busy} onClick={async () => {
            setBusy(true); setErr("");
            try { await api.saveReport(client._id, { de: perf.de, ate: perf.ate, manual: m }); onSaved(); }
            catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
          }}>{busy ? "Salvando…" : "Salvar números"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- PDF dos resultados do período ---------------- */

export function PrintResultsButton({ me, client, perf }: { me: Me; client: Client; perf: Performance }) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return;
    const host = document.getElementById("hz-print-portal");
    const old = document.title;
    document.title = `${client.name} - Resultados ${brDate(perf.de)} a ${brDate(perf.ate)}`.replace(/\//g, "-");
    document.body.classList.add("hz-portal-print");
    const done = () => { document.body.classList.remove("hz-portal-print"); document.title = old; setPrinting(false); };
    window.addEventListener("afterprint", done, { once: true });
    // espera as capas dos posts carregarem (no máximo 4 s) antes de abrir a impressão
    const imgs = [...(host?.querySelectorAll("img") ?? [])].filter((i) => !i.complete);
    const wait = Promise.race([Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 4000))]);
    wait.then(() => setTimeout(() => window.print(), 100));
    return () => window.removeEventListener("afterprint", done);
  }, [printing]);
  const host = typeof document !== "undefined" ? ensureHost() : null;
  return (
    <>
      <Button small variant="ghost" onClick={() => setPrinting(true)} disabled={printing}>{printing ? "Preparando…" : "Imprimir / PDF"}</Button>
      {printing && host && createPortal(<PrintResults me={me} client={client} perf={perf} />, host)}
    </>
  );
}

function ensureHost() {
  let el = document.getElementById("hz-print-portal");
  if (!el) { el = document.createElement("div"); el.id = "hz-print-portal"; document.body.appendChild(el); }
  return el;
}

const KIND_PT: Record<string, string> = { funcionou: "O que funcionou", repetir: "Vale repetir", melhorar: "Pode melhorar", teste: "Teste para o próximo período" };
const TYPE_PT: Record<string, string> = { roteiro: "Reels", carrossel: "Carrossel", estatico: "Estático" };

function PrintResults({ me, client, perf }: { me: Me; client: Client; perf: Performance }) {
  const staff = me.role !== "client";
  const svc = clientServices(client);
  const vis = useVis();
  const off = vis.off; // o PDF é para o cliente: o que está oculto não entra
  const built = buildChannels(perf, false, svc);
  const summary = built.summary.filter((x) => !off(x.id));
  const cards = built.cards.filter((c) => !off(`canal.${c.key}`)).map((c) => ({ ...c, stats: c.stats.filter((x) => !off(x.id)) }));
  const color = client.brand?.colors?.[0]?.hex || client.brandColor || "#5B56FF";
  const ig = svc.has("instagram") ? perf.instagram : null, ads = svc.has("metaAds") ? perf.ads : null, del = off("ov.entregou") ? undefined : perf.delivery;
  const best = ig && !off("ov.resultado") ? [...ig.posts].filter((x) => x.interactions !== null && x.type !== "Story").sort((a, b) => (b.interactions ?? 0) - (a.interactions ?? 0)).slice(0, 3) : [];
  const approved = del ? del.items.filter((d) => d.clientApproval === "Aprovado" || ["Aprovado", "Agendado", "Postado"].includes(d.status)).length : 0;
  const report = perf.report;
  const suggestions = (report?.suggestions ?? []).filter((s) => s.approved);
  const steps = (report?.nextSteps ?? []).filter((s) => !s.done);
  const upcoming = off("ov.datas") ? [] : (perf.upcoming ?? []).filter((u) => staff ? u.visibleToClient !== false : true).slice(0, 6);
  const campaigns = ads && !off("meta.campanhas") ? [...ads.campaigns].filter((c) => !off(`meta.camp.${c.id}`)).sort((a, b) => b.spend - a.spend) : [];
  let n = 0;
  const H = ({ title }: { title: string }) => <div className="pd-head"><h2><span>{String(++n).padStart(2, "0")}</span>{title}</h2></div>;
  return (
    <div className="print-doc" style={{ ["--brand" as any]: color }}>
      <div className="pr-top">
        <div className="pd-band" />
        <div className="pr-id">
          {client.logoUrl ? <img src={client.logoUrl} alt="" className="pr-logo" /> : <div className="pr-logo pd-logo-txt">{client.name.slice(0, 2).toUpperCase()}</div>}
          <div>
            <p className="pd-eyebrow">Relatório de resultados</p>
            <h1 className="pr-title">{client.name}</h1>
            <p className="pd-period">{brDate(perf.de)} a {brDate(perf.ate)}</p>
          </div>
        </div>
      </div>

      {summary.length > 0 && <section className="pd-section">
        <H title="Resumo do período" />
        <div className="pr-sum">
          {summary.map((s) => <div key={s.label}><span>{s.label}</span><b>{s.value ?? "—"}</b><small>{s.value ? s.from : "sem dados"}</small></div>)}
        </div>
      </section>}

      <section className="pd-section">
        <H title="Canais" />
        <div className="pr-cards">
          {cards.filter((c) => c.stats.length).map((c) => (
            <div key={c.key} className="pr-card">
              <p className="pr-card-t">{c.label}</p>
              <div className="pr-stats">{c.stats.map((s) => <div key={s.label}><small>{s.label}</small><b>{s.value ?? "—"}</b></div>)}</div>
              <p className="pr-src">{c.source}</p>
            </div>
          ))}
        </div>
        {!cards.some((c) => c.stats.length) && <p className="pd-muted">Nenhum canal com dados neste período.</p>}
      </section>

      {del && del.total > 0 && (
        <section className="pd-section">
          <H title="O que a Humaniza entregou" />
          <div className="pr-sum pr-sum3">
            <div><span>Conteúdos no período</span><b>{del.total}</b></div>
            <div><span>Aprovados</span><b>{approved}</b></div>
            <div><span>Postados</span><b>{del.postedInternal}</b></div>
          </div>
          <p className="pd-muted" style={{ marginTop: "2mm" }}>Formatos: {del.byType.filter((t) => t.count).map((t) => `${t.count} ${TYPE_PT[t.type] ?? t.type}`).join(" · ")}</p>
        </section>
      )}

      {best.length > 0 && (
        <section className="pd-section">
          <H title="Conteúdos que mais deram resultado" />
          <div className="pr-best">
            {best.map((x, i) => (
              <div key={x.id}>
                {x.thumb ? <img src={x.thumb} alt="" /> : <div className="pr-noimg" />}
                <p><b>#{i + 1} {x.type}</b> · {brDate(x.date)}</p>
                <p className="pd-muted">{nf(x.interactions)} interações · {nf(x.reach) ?? "—"} de alcance</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {campaigns.length > 0 && (
        <section className="pd-section">
          <H title="Campanhas de anúncios (Meta)" />
          <table className="pd-table">
            <thead><tr><th>Campanha</th><th>O que mede</th><th className="pr-r">Investido</th><th className="pr-r">Resultados</th><th className="pr-r">Custo por resultado</th></tr></thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id}><td>{c.name}</td><td>{c.resultLabel}</td><td className="pr-r">{brl(c.spend)}</td><td className="pr-r">{nf(c.results) ?? "—"}</td><td className="pr-r">{brl(c.costPerResult) ?? "—"}</td></tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {(["googleAds", "tiktokAds"] as const).filter((k) => svc.has(k)).map((k) => {
        const cd = channelData(perf, k);
        const list: any[] = cd.auto && Array.isArray(cd.data?.campaigns) && !off(`${k}.campanhas`) ? cd.data!.campaigns.filter((c: any) => !off(`${k}.camp.${slug(c.name)}`)) : [];
        if (!list.length) return null;
        return (
          <section key={k} className="pd-section">
            <H title={k === "googleAds" ? "Campanhas de anúncios (Google)" : "Campanhas de anúncios (TikTok)"} />
            <table className="pd-table">
              <thead><tr><th>Campanha</th><th className="pr-r">Investido</th><th className="pr-r">Cliques</th><th className="pr-r">Conversões</th><th className="pr-r">Custo por conversão</th></tr></thead>
              <tbody>{list.map((c, i) => <tr key={i}><td>{c.name}</td><td className="pr-r">{brl(c.spend)}</td><td className="pr-r">{nf(c.clicks)}</td><td className="pr-r">{nf(c.leads, c.leads % 1 ? 1 : 0)}</td><td className="pr-r">{c.leads ? brl(c.spend / c.leads) : "—"}</td></tr>)}</tbody>
            </table>
          </section>
        );
      })}

      {(report?.analysis?.trim() || suggestions.length > 0 || steps.length > 0) && (
        <section className="pd-section">
          <H title="Análise da Humaniza" />
          {report?.analysis?.trim() && <p className="pd-pre" style={{ marginBottom: "4mm" }}>{report.analysis}</p>}
          {suggestions.map((s) => <div key={s.id} className="pd-block"><h3>{KIND_PT[s.kind] ?? s.kind}</h3><p>{s.text}</p></div>)}
          {steps.length > 0 && (<div className="pd-block"><h3>Próximos passos</h3><ul className="pr-list">{steps.map((s, i) => <li key={i}>{s.text}</li>)}</ul></div>)}
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="pd-section">
          <H title="Próximas datas" />
          <table className="pd-table">
            <tbody>{upcoming.map((u) => <tr key={u._id}><td className="pd-nowrap"><b>{brDate(u.date)}</b></td><td>{u.title}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      <p className="pd-foot" style={{ marginTop: "8mm" }}>Agência Humaniza · Humaniza Studio · Instagram e anúncios Meta vêm direto das plataformas; os demais vêm das plataformas conectadas ou são lançados pela equipe, como indicado em cada canal.</p>
    </div>
  );
}


/** Bloco de um canal lançado à mão, usado nas abas TikTok, Site e Tráfego pago. */
const slug = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").slice(0, 50);

export function ManualChannelPanel({ me, client, perf, channel, onSaved, note }: { me: Me; client: Client; perf: Performance; channel: string; onSaved: () => void; note?: string }) {
  const vis = useVis();
  const staff = me.role !== "client";
  const [editing, setEditing] = useState(false);
  const def = MANUAL.find((m) => m.key === channel)!;
  const cd = channelData(perf, channel);
  const data = cd.data ?? undefined;
  const has = !!cd.data;
  const conn = (perf.connections as any)?.[channel];
  if (!has && !staff) return (
    <Card><p className="font-bold">{def.icon} {def.label}</p><p className="mt-2 text-sm text-muted-foreground">Os números deste período ainda não estão disponíveis.</p></Card>
  );
  const campaigns: any[] = (cd.auto && Array.isArray(data?.campaigns) ? data!.campaigns : []).filter((c: any) => vis.editing || !vis.off(`${channel}.camp.${slug(c.name)}`));
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-lg font-bold">{def.icon} {def.label}</p>
          <p className="text-xs text-muted-foreground">{brDate(perf.de)} a {brDate(perf.ate)} · {staff ? cd.source : clientSource(cd.source)}{cd.auto && conn?.label ? ` (${conn.label})` : ""}</p>
        </div>
        <div className="flex items-center gap-2">
          {staff && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cd.auto ? "bg-emerald-400/10 text-emerald-300" : "bg-primary/15 text-[#c9c7ff]"}`}>{cd.auto ? "Automático" : "Manual"}</span>}
          {staff && <Button small variant="ghost" onClick={() => setEditing(true)}>{cd.auto ? "Lançar à mão" : has ? "Editar números" : "Lançar números"}</Button>}
        </div>
      </div>
      {staff && conn?.linked && conn?.state && conn.state !== "ok" && conn.message && <p className="mt-2 rounded-control border border-amber-400/30 bg-amber-400/5 p-2 text-xs text-amber-200">{conn.message}</p>}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {def.fields.filter(([f]) => !(cd.auto && channel === "tiktok" && f === "posts")).map(([f, l, money]) => {
          const v = num(data, f);
          return (
            <Show key={f} id={`${channel}.${f}`} label={l.replace(" (R$)", "")} className="h-full"><div className="h-full rounded-control bg-secondary p-3">
              <p className="pr-8 text-xs text-muted-foreground">{l.replace(" (R$)", "")}</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums">{v === null ? "—" : money ? brl(v) : nf(v, f === "leads" && v % 1 ? 1 : 0)}</p>
            </div></Show>
          );
        })}
      </div>
      {channel === "googleAds" || channel === "tiktokAds" ? (() => {
        const sp = num(data, "spend"), ld = num(data, "leads"), ck = num(data, "clicks"), im = num(data, "impressions");
        const extra = [
          sp !== null && ld ? ["Custo por contato", brl(sp / ld)] : null,
          sp !== null && ck ? ["Custo por clique", brl(sp / ck)] : null,
          im && ck !== null ? ["Taxa de cliques (CTR)", `${((ck / im) * 100).toFixed(2).replace(".", ",")}%`] : null,
        ].filter(Boolean) as [string, string][];
        return extra.length ? <Show id={`${channel}.calculos`} label="Custos e taxas"><p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 pr-10 text-sm">{extra.map(([l, v]) => <span key={l}><span className="text-muted-foreground">{l}:</span> <b>{v}</b></span>)}</p></Show> : null;
      })() : null}
      {channel === "site" && (() => {
        const v = num(data, "views"), ld = num(data, "leads");
        return v && ld !== null ? <Show id={`${channel}.calculos`} label="Taxa de contato"><p className="mt-3 pr-10 text-sm"><span className="text-muted-foreground">Taxa de contato:</span> <b>{((ld / v) * 100).toFixed(1).replace(".", ",")}%</b> das visitas viraram contato</p></Show> : null;
      })()}
      {campaigns.length > 0 && (
        <Show id={`${channel}.campanhas`} label="Campanhas no período"><div className="mt-4 overflow-x-auto">
          <p className="eyebrow">Campanhas no período</p>
          <table className="mt-2 w-full min-w-[560px] text-left text-sm">
            <thead className="text-muted-foreground"><tr><th className="p-2">Campanha</th><th className="p-2 text-right">Investido</th><th className="p-2 text-right">Cliques</th><th className="p-2 text-right">Conversões</th><th className="p-2 text-right">Custo/conversão</th></tr></thead>
            <tbody>{campaigns.map((c, i) => (
              <tr key={i} className={`border-t border-border ${vis.off(`${channel}.camp.${slug(c.name)}`) ? "opacity-40" : ""}`}><td className="p-2 font-semibold"><Show id={`${channel}.camp.${slug(c.name)}`} label={`Campanha ${c.name}`} corner="inline">{c.name}</Show></td><td className="p-2 text-right tabular-nums">{brl(c.spend)}</td><td className="p-2 text-right tabular-nums">{nf(c.clicks)}</td><td className="p-2 text-right tabular-nums">{nf(c.leads, c.leads % 1 ? 1 : 0)}</td><td className="p-2 text-right tabular-nums">{c.leads ? brl(c.spend / c.leads) : "—"}</td></tr>
            ))}</tbody>
          </table>
        </div></Show>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">
        {cd.auto ? (channel === "site" ? "Contatos = eventos principais marcados no Google Analytics (ex.: clique no WhatsApp, formulário)." : "Números direto da plataforma, atualizados a cada sincronização.")
          : (note ?? (!staff ? "" : cd.linked ? "Conectado: os números aparecem aqui depois da primeira sincronização." : "Números lançados pela equipe enquanto a conexão automática não está ativa."))}
        {staff && !cd.auto ? ` Onde achar: ${def.hint}.` : ""}
      </p>
      {editing && <ManualEditor client={client} perf={perf} only={[channel]} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved(); }} />}
    </Card>
  );
}

/** Seleção dos serviços contratados (aba Dados e equipe). */
export function ServicesPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const groups = [...new Set(SERVICES.map((s) => s.group))];
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
          <div className="grid gap-1.5">
            {SERVICES.filter((s) => s.group === g).map((s) => (
              <label key={s.key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={value.includes(s.key)} onChange={(e) => onChange(e.target.checked ? [...value, s.key] : value.filter((x) => x !== s.key))} />{s.label}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
