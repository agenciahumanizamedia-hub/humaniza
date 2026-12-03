import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, type Client, type Me, type Performance } from "./api";
import { Button, Card, ErrorText, Field, Modal, brDate } from "./ui";

/* Canais do período: Instagram e Anúncios Meta vêm automáticos; Google, site e TikTok
   são lançados pela equipe até a conexão automática existir (mesmo cartão, mesma tela). */

const nf = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? null : v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: d }));
const brl = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? null : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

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

type Stat = { label: string; value: string | null };
type ChannelCard = { key: string; icon: string; label: string; source: string; auto: boolean; empty: string; stats: Stat[] };

function num(m: Record<string, any> | undefined, k: string): number | null {
  const v = m?.[k];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Monta os cartões e o resumo a partir dos dados do período (usado na tela e no PDF). */
export function buildChannels(perf: Performance, staff: boolean) {
  const manual = (perf.report?.manual ?? {}) as Record<string, Record<string, number>>;
  const ig = perf.instagram, ads = perf.ads;
  const filled = (k: string) => !!manual[k] && Object.keys(manual[k]).length > 0;
  const cards: ChannelCard[] = [
    { key: "instagram", icon: "📱", label: "Instagram", source: "Automático · Instagram (Meta)", auto: true, empty: "Conta aguardando conexão",
      stats: ig ? [
        { label: "Seguidores", value: nf(ig.followers) }, { label: "Alcance médio por dia", value: nf(ig.totals.reachDailyAvg) },
        { label: "Visualizações", value: nf(ig.totals.views) }, { label: "Interações", value: nf(ig.totals.total_interactions) },
      ] : [] },
    { key: "metaAds", icon: "📣", label: "Anúncios Meta", source: "Automático · Gerenciador de Anúncios", auto: true, empty: perf.connections?.ads.linked ? "Sem dados no período" : "Conta de anúncios aguardando conexão",
      stats: ads ? [
        { label: "Investimento", value: brl(ads.totals.spend) }, { label: "Conversas", value: nf(ads.totals.conversations) },
        { label: "Custo por conversa", value: brl(ads.totals.costPerConversation) }, { label: "Cliques", value: nf(ads.totals.clicks) },
      ] : [] },
  ];
  for (const p of MANUAL) {
    if (!filled(p.key) && !(staff && p.always)) continue;
    cards.push({
      key: p.key, icon: p.icon, label: p.label, source: "Lançado pela equipe", auto: false, empty: staff ? "Clique em “Lançar números” para preencher" : "Sem números neste período",
      stats: filled(p.key) ? p.fields.filter(([f]) => num(manual[p.key], f) !== null).map(([f, l, money]) => ({ label: l.replace(" (R$)", ""), value: money ? brl(num(manual[p.key], f)) : nf(num(manual[p.key], f)) })) : [],
    });
  }

  // Resumo: soma só o que é da mesma natureza, e diz de onde veio cada parte.
  const spendParts: [string, number | null][] = [["Meta", ads?.totals.spend ?? null], ["Google", num(manual.googleAds, "spend")], ["TikTok", num(manual.tiktokAds, "spend")]];
  const leadParts: [string, number | null][] = [["Meta", ads?.totals.conversations ?? null], ["Google", num(manual.googleAds, "leads")], ["TikTok", num(manual.tiktokAds, "leads")]];
  const viewParts: [string, number | null][] = [["Instagram", ig?.totals.views ?? null], ["TikTok", num(manual.tiktok, "views")], ["YouTube", num(manual.youtube, "views")]];
  const sum = (parts: [string, number | null][]) => { const ok = parts.filter(([, v]) => v !== null) as [string, number][]; return ok.length ? { total: ok.reduce((a, [, v]) => a + v, 0), from: ok.map(([n]) => n).join(" + ") } : null; };
  const spend = sum(spendParts), leads = sum(leadParts), views = sum(viewParts);
  const site = num(manual.site, "views");
  const summary = [
    { label: "Investimento em anúncios", value: spend ? brl(spend.total) : null, from: spend?.from ?? "" },
    { label: "Contatos pelos anúncios", value: leads ? nf(leads.total) : null, from: leads?.from ?? "" },
    { label: "Visualizações dos conteúdos", value: views ? nf(views.total) : null, from: views?.from ?? "" },
    { label: "Visitas no site", value: nf(site), from: site !== null ? "Site" : "" },
  ];
  return { cards, summary };
}

export function ChannelsBlock({ me, client, perf, onSaved }: { me: Me; client: Client; perf: Performance; onSaved: () => void }) {
  const staff = me.role !== "client";
  const [editing, setEditing] = useState(false);
  const { cards, summary } = buildChannels(perf, staff);
  return (
    <Card className="hz-rise">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="eyebrow">Canais do período</p><p className="text-xs text-muted-foreground">Tudo o que a Humaniza cuida, num lugar só</p></div>
        {staff && <Button small variant="ghost" onClick={() => setEditing(true)}>Lançar números</Button>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map((s) => (
          <div key={s.label} className="rounded-control bg-secondary p-3">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">{s.value ?? "—"}</p>
            <p className="text-[11px] text-muted-foreground">{s.value ? s.from : "Sem dados no período"}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.key} className={`rounded-control border p-3 ${c.stats.length ? "border-border" : "border-dashed border-border"}`}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold">{c.icon} {c.label}</p>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${c.auto ? "bg-emerald-400/10 text-emerald-300" : "bg-primary/15 text-[#c9c7ff]"}`}>{c.auto ? "Automático" : "Manual"}</span>
            </div>
            {c.stats.length ? (
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                {c.stats.map((s) => <div key={s.label}><p className="text-[11px] text-muted-foreground">{s.label}</p><p className="font-bold tabular-nums">{s.value ?? "—"}</p></div>)}
              </div>
            ) : <p className="mt-2 text-sm text-muted-foreground">{c.empty}</p>}
            <p className="mt-2 text-[10px] text-muted-foreground">{c.source}</p>
          </div>
        ))}
      </div>
      {editing && <ManualEditor client={client} perf={perf} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved(); }} />}
    </Card>
  );
}

function ManualEditor({ client, perf, onClose, onSaved }: { client: Client; perf: Performance; onClose: () => void; onSaved: () => void }) {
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
        {MANUAL.map((p) => (
          <div key={p.key} className="rounded-control border border-border p-3">
            <p className="font-bold">{p.icon} {p.label}</p>
            <p className="text-xs text-muted-foreground">Onde achar: {p.hint}</p>
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              {p.fields.map(([f, l]) => <Field key={f} label={l} type="number" value={m[p.key]?.[f] ?? ""} onChange={set(p.key, f)} />)}
            </div>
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
  const { cards, summary } = buildChannels(perf, false);
  const color = client.brand?.colors?.[0]?.hex || client.brandColor || "#5B56FF";
  const ig = perf.instagram, ads = perf.ads, del = perf.delivery;
  const best = ig ? [...ig.posts].filter((x) => x.interactions !== null && x.type !== "Story").sort((a, b) => (b.interactions ?? 0) - (a.interactions ?? 0)).slice(0, 3) : [];
  const approved = del ? del.items.filter((d) => d.clientApproval === "Aprovado" || ["Aprovado", "Agendado", "Postado"].includes(d.status)).length : 0;
  const report = perf.report;
  const suggestions = (report?.suggestions ?? []).filter((s) => s.approved);
  const steps = (report?.nextSteps ?? []).filter((s) => !s.done);
  const upcoming = (perf.upcoming ?? []).filter((u) => staff ? u.visibleToClient !== false : true).slice(0, 6);
  const campaigns = ads ? [...ads.campaigns].sort((a, b) => b.spend - a.spend) : [];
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

      <section className="pd-section">
        <H title="Resumo do período" />
        <div className="pr-sum">
          {summary.map((s) => <div key={s.label}><span>{s.label}</span><b>{s.value ?? "—"}</b><small>{s.value ? s.from : "sem dados"}</small></div>)}
        </div>
      </section>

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

      <p className="pd-foot" style={{ marginTop: "8mm" }}>Agência Humaniza · Humaniza Studio · Instagram e anúncios Meta vêm direto das plataformas; os demais canais são lançados pela equipe.</p>
    </div>
  );
}
