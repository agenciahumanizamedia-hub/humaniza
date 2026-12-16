// Plano de mídia (tráfego pago) do projeto do mês.
// Fica no Planejamento. Só vai para o cliente quando a equipe liga "Enviar para o cliente".
// O cliente vê uma página desenhada (investimento, metas, campanhas), não um texto corrido.
import { useState } from "react";
import { api, can, type MediaPlan, type MediaCampaign, type Me, type Project } from "./api";
import { Area, Button, Field, Select, brDate } from "./ui";

export const PLATFORMS: { id: string; label: string; icon: string; color: string }[] = [
  { id: "meta", label: "Meta (Instagram e Facebook)", icon: "📱", color: "#5B56FF" },
  { id: "google", label: "Google", icon: "🔎", color: "#22c55e" },
  { id: "tiktok", label: "TikTok", icon: "🎵", color: "#ec4899" },
  { id: "youtube", label: "YouTube", icon: "▶️", color: "#ef4444" },
];
export const GOALS = [
  "Mensagens no WhatsApp / Direct", "Cadastros (leads)", "Visitas ao site", "Vendas no site", "Visitas à loja",
  "Alcance e reconhecimento da marca", "Seguidores e engajamento", "Visualizações de vídeo",
];
const plat = (id: string) => PLATFORMS.find((p) => p.id === id) ?? PLATFORMS[0];
export const brl = (n: number) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const uid = () => Math.random().toString(36).slice(2, 10);

export const EMPTY_PLAN: MediaPlan = { sendToClient: false, objective: "", strategy: "", budget: 0, de: "", ate: "", goals: [], campaigns: [], note: "" };
export const planHasContent = (m?: MediaPlan | null) => !!m && !!(m.objective?.trim() || m.strategy?.trim() || m.budget || m.campaigns?.length || m.goals?.length);
const totalOf = (m: MediaPlan) => m.budget || m.campaigns.reduce((s, c) => s + (Number(c.budget) || 0), 0);

/** Bloco do Planejamento: equipe edita e vê a prévia; cliente vê só se foi enviado. */
export function MediaPlanSection({ me, p, onChange }: { me: Me; p: Project; onChange: (m?: string) => void }) {
  const staff = me.role !== "client";
  const canEdit = me.role === "admin" || can(me, "trafego");
  const plan = p.mediaPlan ?? null;
  const [editing, setEditing] = useState(false);
  if (!staff && !planHasContent(plan)) return null;
  if (staff && !canEdit && !planHasContent(plan)) return null;

  return (
    <div className="mt-6 rounded-lg border border-border bg-background/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">Tráfego pago</p>
          <h3 className="text-lg font-bold">📈 Plano de mídia</h3>
        </div>
        {staff && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${plan?.sendToClient ? "bg-emerald-400/15 text-emerald-300" : "bg-white/5 text-muted-foreground"}`}>
              {plan?.sendToClient ? "✓ Enviado ao cliente" : "🔒 Só a equipe vê"}
            </span>
            {canEdit && !editing && <Button small variant="ghost" onClick={() => setEditing(true)}>{planHasContent(plan) ? "Editar plano" : "+ Montar plano de mídia"}</Button>}
          </div>
        )}
      </div>
      {editing ? (
        <MediaPlanEditor p={p} initial={plan ?? EMPTY_PLAN} onDone={(msg) => { setEditing(false); if (msg) onChange(msg); }} />
      ) : planHasContent(plan) ? (
        <MediaPlanView plan={plan!} />
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Ainda sem plano de mídia neste mês. Monte quando houver tráfego pago: investimento, metas e campanhas. Ele só vai para o cliente se você ligar “Enviar para o cliente”.</p>
      )}
    </div>
  );
}

/** Página desenhada, igual para equipe (prévia) e cliente. */
export function MediaPlanView({ plan }: { plan: MediaPlan }) {
  const total = totalOf(plan);
  const camps = plan.campaigns ?? [];
  const byPlat = PLATFORMS.map((pl) => ({ ...pl, value: camps.filter((c) => c.platform === pl.id).reduce((s, c) => s + (Number(c.budget) || 0), 0) })).filter((x) => x.value > 0);
  const sumCamps = byPlat.reduce((s, x) => s + x.value, 0);
  return (
    <div className="mt-4 grid gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Tile label="Investimento previsto" value={total ? brl(total) : "—"} />
        <Tile label="Período" value={plan.de && plan.ate ? `${brDate(plan.de)} a ${brDate(plan.ate)}` : "No mês do projeto"} small />
        <Tile label="Campanhas" value={String(camps.length || "—")} />
      </div>

      {sumCamps > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Onde o investimento vai</p>
          <div className="flex h-3 overflow-hidden rounded-full bg-secondary">
            {byPlat.map((x) => <div key={x.id} style={{ width: `${(x.value / sumCamps) * 100}%`, background: x.color }} title={`${x.label}: ${brl(x.value)}`} />)}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {byPlat.map((x) => <span key={x.id} className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />{x.icon} {x.label} · <b>{brl(x.value)}</b> ({Math.round((x.value / sumCamps) * 100)}%)</span>)}
          </div>
        </div>
      )}

      {(plan.objective?.trim() || plan.strategy?.trim()) && (
        <div className="grid gap-3 md:grid-cols-2">
          {plan.objective?.trim() && <TextBox title="🎯 O que queremos alcançar" text={plan.objective} />}
          {plan.strategy?.trim() && <TextBox title="🧭 Como vamos trabalhar" text={plan.strategy} />}
        </div>
      )}

      {plan.goals?.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Metas do mês</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {plan.goals.map((g, i) => (
              <div key={i} className="rounded-control border border-emerald-400/25 bg-emerald-400/5 p-3">
                <p className="text-xl font-extrabold">{g.value || "—"}</p>
                <p className="text-xs text-muted-foreground">{g.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {camps.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Campanhas</p>
          <div className="grid gap-3 md:grid-cols-2">
            {camps.map((c, i) => {
              const pl = plat(c.platform);
              const share = sumCamps ? Math.round(((Number(c.budget) || 0) / sumCamps) * 100) : 0;
              return (
                <div key={c.id || i} className="rounded-control border border-border bg-card p-3" style={{ borderLeft: `4px solid ${pl.color}` }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{pl.icon} {pl.label}</p>
                      <p className="font-bold">{c.name || `Campanha ${i + 1}`}</p>
                    </div>
                    {Number(c.budget) > 0 && <div className="shrink-0 text-right"><p className="font-extrabold">{brl(c.budget)}</p>{share > 0 && <p className="text-[11px] text-muted-foreground">{share}% do total</p>}</div>}
                  </div>
                  <dl className="mt-2 grid gap-1 text-sm">
                    {c.goal && <Row k="Objetivo" v={c.goal} />}
                    {c.audience && <Row k="Para quem" v={c.audience} />}
                    {(c.de || c.ate) && <Row k="Quando" v={`${c.de ? brDate(c.de) : "início do mês"} a ${c.ate ? brDate(c.ate) : "fim do mês"}`} />}
                    {c.creatives && <Row k="Conteúdos usados" v={c.creatives} />}
                  </dl>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {plan.note?.trim() && <TextBox title="📝 Observações" text={plan.note} />}
    </div>
  );
}

function Tile({ label, value, small }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-control border border-border bg-secondary p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`${small ? "text-base" : "text-2xl"} mt-0.5 font-extrabold`}>{value}</p>
    </div>
  );
}
function TextBox({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-control bg-secondary p-3">
      <p className="mb-1 text-sm font-semibold text-[#c9c7ff]">{title}</p>
      <p className="whitespace-pre-line text-sm">{text}</p>
    </div>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="grid grid-cols-[110px_1fr] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="whitespace-pre-line">{v}</dd></div>;
}

function MediaPlanEditor({ p, initial, onDone }: { p: Project; initial: MediaPlan; onDone: (msg?: string) => void }) {
  const [m, setM] = useState<MediaPlan>({ ...EMPTY_PLAN, ...initial, goals: [...(initial.goals ?? [])], campaigns: [...(initial.campaigns ?? [])] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const setC = (i: number, patch: Partial<MediaCampaign>) => setM({ ...m, campaigns: m.campaigns.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const setG = (i: number, patch: Partial<{ label: string; value: string }>) => setM({ ...m, goals: m.goals.map((g, j) => (j === i ? { ...g, ...patch } : g)) });
  const sumCamps = m.campaigns.reduce((s, c) => s + (Number(c.budget) || 0), 0);
  const save = async () => {
    setBusy(true); setErr("");
    try {
      await api.updateProject(p._id, { mediaPlan: m });
      onDone(m.sendToClient ? "Plano de mídia salvo e enviado ao cliente." : "Plano de mídia salvo (só a equipe vê).");
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <div className="mt-4 grid gap-4">
      <label className={`flex cursor-pointer items-start gap-3 rounded-control border p-3 ${m.sendToClient ? "border-emerald-400/40 bg-emerald-400/10" : "border-border bg-secondary"}`}>
        <input type="checkbox" className="mt-1" checked={m.sendToClient} onChange={(e) => setM({ ...m, sendToClient: e.target.checked })} />
        <span className="text-sm">
          <b>Enviar para o cliente</b>
          <span className="block text-xs text-muted-foreground">Desligado: só a equipe vê. Ligado: aparece no Planejamento do cliente (quando a etapa estiver liberada) e pode entrar no PDF.</span>
        </span>
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Investimento total previsto (R$)" type="number" value={m.budget ? String(m.budget) : ""} onChange={(v) => setM({ ...m, budget: Math.max(0, Number(v) || 0) })} placeholder={sumCamps ? `soma das campanhas: ${sumCamps}` : "ex.: 1500"} />
        <Field label="Início" type="date" value={m.de} onChange={(v) => setM({ ...m, de: v })} />
        <Field label="Fim" type="date" value={m.ate} onChange={(v) => setM({ ...m, ate: v })} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Area label="🎯 O que queremos alcançar (em poucas linhas)" rows={3} value={m.objective} onChange={(v) => setM({ ...m, objective: v })} placeholder="Ex.: trazer 80 conversas no WhatsApp de quem quer orçamento de alianças antes do Natal." />
        <Area label="🧭 Como vamos trabalhar" rows={3} value={m.strategy} onChange={(v) => setM({ ...m, strategy: v })} placeholder="Ex.: 1ª quinzena alcance com os Reels; 2ª quinzena mensagens para quem viu os vídeos." />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between"><p className="text-sm font-semibold">Metas do mês</p><Button small variant="ghost" onClick={() => setM({ ...m, goals: [...m.goals, { label: GOALS[0], value: "" }] })}>+ Meta</Button></div>
        {m.goals.length === 0 && <p className="text-xs text-muted-foreground">Ex.: “Mensagens no WhatsApp: 80”, “Custo por mensagem: até R$ 15”.</p>}
        <div className="grid gap-2">
          {m.goals.map((g, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_180px_auto] sm:items-end">
              <Field label="Meta" value={g.label} onChange={(v) => setG(i, { label: v })} placeholder="Mensagens no WhatsApp" />
              <Field label="Número" value={g.value} onChange={(v) => setG(i, { value: v })} placeholder="80" />
              <Button small variant="danger" onClick={() => setM({ ...m, goals: m.goals.filter((_, j) => j !== i) })}>Tirar</Button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <p className="text-sm font-semibold">Campanhas {sumCamps > 0 && <span className="font-normal text-muted-foreground">· soma {brl(sumCamps)}</span>}</p>
          <Button small variant="ghost" onClick={() => setM({ ...m, campaigns: [...m.campaigns, { id: uid(), name: "", platform: "meta", goal: GOALS[0], audience: "", budget: 0, de: "", ate: "", creatives: "" }] })}>+ Campanha</Button>
        </div>
        <div className="grid gap-3">
          {m.campaigns.map((c, i) => (
            <div key={c.id || i} className="grid gap-2 rounded-control border border-border p-3">
              <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
                <Field label="Nome da campanha" value={c.name} onChange={(v) => setC(i, { name: v })} placeholder="Natal · Mensagens" />
                <Select label="Onde" value={c.platform} onChange={(v) => setC(i, { platform: v })} options={PLATFORMS.map((x) => ({ value: x.id, label: `${x.icon} ${x.label}` }))} />
                <Select label="Objetivo" value={GOALS.includes(c.goal) ? c.goal : "__outro"} onChange={(v) => setC(i, { goal: v === "__outro" ? "" : v })} options={[...GOALS, { value: "__outro", label: "Outro (escrever)" }]} />
              </div>
              {!GOALS.includes(c.goal) && <Field label="Objetivo (escreva)" value={c.goal} onChange={(v) => setC(i, { goal: v })} />}
              <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
                <Field label="Para quem (público)" value={c.audience} onChange={(v) => setC(i, { audience: v })} placeholder="Casais 25–40, Londrina e região" />
                <Field label="Verba (R$)" type="number" value={c.budget ? String(c.budget) : ""} onChange={(v) => setC(i, { budget: Math.max(0, Number(v) || 0) })} />
                <Field label="Início" type="date" value={c.de} onChange={(v) => setC(i, { de: v })} />
                <Field label="Fim" type="date" value={c.ate} onChange={(v) => setC(i, { ate: v })} />
              </div>
              <Field label="Conteúdos usados nos anúncios" value={c.creatives} onChange={(v) => setC(i, { creatives: v })} placeholder="Reels de 15/12 e carrossel de 17/12" />
              <div className="flex justify-end"><Button small variant="danger" onClick={() => setM({ ...m, campaigns: m.campaigns.filter((_, j) => j !== i) })}>Tirar campanha</Button></div>
            </div>
          ))}
        </div>
      </div>

      <Area label="📝 Observações (opcional)" rows={2} value={m.note} onChange={(v) => setM({ ...m, note: v })} />

      {planHasContent(m) && (
        <details className="rounded-control border border-border p-3" open>
          <summary className="cursor-pointer text-sm font-semibold">👀 Prévia: assim o cliente vê</summary>
          <MediaPlanView plan={m} />
        </details>
      )}
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => onDone()}>Cancelar</Button>
        <Button disabled={busy} onClick={save}>{busy ? "Salvando…" : "Salvar plano de mídia"}</Button>
      </div>
    </div>
  );
}

/** Versão do PDF (folha branca). */
export function MediaPlanPrint({ plan }: { plan: MediaPlan }) {
  const total = totalOf(plan);
  const camps = plan.campaigns ?? [];
  return (
    <div className="pd-mp">
      <div className="pd-stats pd-mp-stats">
        <div><b>{total ? brl(total) : "—"}</b><span>investimento previsto</span></div>
        <div><b className="pd-mp-small">{plan.de && plan.ate ? `${brDate(plan.de)} a ${brDate(plan.ate)}` : "Mês do projeto"}</b><span>período</span></div>
        <div><b>{camps.length || "—"}</b><span>campanhas</span></div>
      </div>
      {plan.objective?.trim() && <div className="pd-block"><h3>O que queremos alcançar</h3><p className="pd-pre">{plan.objective}</p></div>}
      {plan.strategy?.trim() && <div className="pd-block"><h3>Como vamos trabalhar</h3><p className="pd-pre">{plan.strategy}</p></div>}
      {plan.goals?.length > 0 && (
        <div className="pd-block"><h3>Metas do mês</h3>
          <div className="pd-mp-goals">{plan.goals.map((g, i) => <div key={i}><b>{g.value || "—"}</b><span>{g.label}</span></div>)}</div>
        </div>
      )}
      {camps.length > 0 && (
        <table className="pd-table">
          <thead><tr><th>Campanha</th><th>Onde</th><th>Objetivo e público</th><th>Quando</th><th>Verba</th></tr></thead>
          <tbody>
            {camps.map((c, i) => (
              <tr key={c.id || i}>
                <td><b>{c.name || `Campanha ${i + 1}`}</b>{c.creatives && <div className="pd-muted">Conteúdos: {c.creatives}</div>}</td>
                <td>{plat(c.platform).label}</td>
                <td>{c.goal}{c.audience && <div className="pd-muted">{c.audience}</div>}</td>
                <td>{c.de || c.ate ? `${c.de ? brDate(c.de) : "início"} a ${c.ate ? brDate(c.ate) : "fim"}` : "Mês todo"}</td>
                <td>{Number(c.budget) > 0 ? brl(c.budget) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {plan.note?.trim() && <div className="pd-block"><h3>Observações</h3><p className="pd-pre">{plan.note}</p></div>}
    </div>
  );
}
