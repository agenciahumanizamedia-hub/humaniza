// Projetos/mês e roteiros (Hub Humaniza dentro do Humaniza OS).
// Fluxo: 01 Planejamento → 02 Desenvolvimento (Reels, carrossel, estático) → 03 Calendário → 04 Aprovação.
// Equipe/admin editam; o cliente vê o que foi liberado e aprova, pede ajuste ou sugere outra ordem.
import { useMemo, useState, type ReactNode } from "react";
import { api, OCCURRENCES, PROOF_CHANNELS, type Attention, type Content, type Me, type Project, type ProjectDetail, type Proof } from "./api";
import { MediaPlanSection } from "./MediaPlan";
import {
  Area, Button, Card, ErrorText, Field, Logo, Modal, Pill, RichEditor, RichView, Select, Skeleton, TYPE_LABEL, TYPE_SHORT, brDate, celebrate, compressImage, drivePreview, useLoad, useToast,
} from "./ui";
import { StageBar, mainColor } from "./Clients";
import { PrintButton, PrintProject, dateNote, defaultSel, type PrintSel } from "./PrintProject";

const STATUS = ["Bloqueado", "Em desenvolvimento", "Liberado ao cliente", "Aguardando aprovação", "Ajustes solicitados", "Aprovado", "Finalizado"];
const CONTENT_STATUS = ["Em criação", "Aguardando aprovação", "Aprovado", "Ajustes", "Em produção", "Agendado", "Postado", "Não será postado"];
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function ProjectList({ me, clientId, go }: { me: Me; clientId?: string; go: (p: string) => void }) {
  const { data, error, reload } = useLoad(() => api.projects(clientId), [clientId]);
  const clients = useLoad(api.clients);
  const [creating, setCreating] = useState(false);
  const names = new Map((clients.data ?? []).map((c) => [c._id, c]));
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{clientId ? "Projetos/mês" : "Todos os projetos"}</h2>
        {me.role !== "client" && <Button onClick={() => setCreating(true)}>+ Novo projeto/mês</Button>}
      </div>
      <ErrorText>{error}</ErrorText>
      {!data && !error && <Skeleton />}
      {data?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum projeto ainda.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data?.map((p) => {
          const c = names.get(p.clientId);
          return (
            <button key={p._id} onClick={() => go(`projeto/${p._id}`)} className="rounded-lg border border-border bg-card p-4 text-left transition hover:border-primary/60">
              {!clientId && c && <div className="mb-2 flex items-center gap-2 text-sm"><Logo name={c.name} url={c.logoUrl} color={mainColor(c)} size={22} /><span className="truncate text-muted-foreground">{c.name}</span></div>}
              <h3 className="text-lg font-bold">{p.period}</h3>
              <StageBar p={p} />
              <p className="mt-2 text-xs text-muted-foreground">{p.total} conteúdos · {p.approved} aprovados{p.adjustments ? ` · ${p.adjustments} ajustes` : ""}</p>
            </button>
          );
        })}
      </div>
      {creating && (
        <NewProject clientId={clientId} existing={data ?? []} clients={clients.data ?? []} onClose={() => setCreating(false)}
          onDone={(id) => { setCreating(false); reload(); go(`projeto/${id}`); }} />
      )}
    </div>
  );
}

function NewProject({ clientId, existing, clients, onClose, onDone }: {
  clientId?: string; existing: { _id: string; period: string; clientId: string }[]; clients: { _id: string; name: string }[]; onClose: () => void; onDone: (id: string) => void;
}) {
  const now = new Date();
  const [cid, setCid] = useState(clientId ?? "");
  const [month, setMonth] = useState(String(now.getMonth() + 2 > 12 ? 1 : now.getMonth() + 2));
  const [year, setYear] = useState(String(now.getMonth() + 2 > 12 ? now.getFullYear() + 1 : now.getFullYear()));
  const [extra, setExtra] = useState("");
  const [copyFrom, setCopy] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const period = `${MONTHS[Number(month) - 1]} ${year}${extra ? ` ${extra}` : ""}`;
  return (
    <Modal title="Novo projeto/mês" onClose={onClose}>
      <div className="grid gap-3">
        {!clientId && <Select label="Cliente" value={cid} onChange={setCid} options={[{ value: "", label: "Escolha…" }, ...clients.map((c) => ({ value: c._id, label: c.name }))]} />}
        <div className="grid grid-cols-3 gap-2">
          <Select label="Mês" value={month} onChange={setMonth} options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} />
          <Field label="Ano" value={year} onChange={setYear} />
          <Field label="Complemento" value={extra} onChange={setExtra} placeholder="Ex.: Cap#2" />
        </div>
        <Select label="Começar" value={copyFrom} onChange={setCopy}
          options={[{ value: "", label: "Em branco" }, ...existing.filter((p) => p.clientId === cid).map((p) => ({ value: p._id, label: `Duplicar ${p.period}` }))]} />
        <p className="text-sm text-muted-foreground">Nome do projeto: <b className="text-foreground">{period}</b></p>
        <ErrorText>{err}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button disabled={busy || !cid} onClick={async () => {
            setBusy(true);
            try {
              onDone((await api.createProject({ clientId: cid, period, periodSort: `${year}-${month.padStart(2, "0")}`, copyFrom: copyFrom || undefined }))._id);
            } catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
          }}>{busy ? "Criando…" : "Criar projeto"}</Button>
        </div>
      </div>
    </Modal>
  );
}

export function ProjectPage({ me, id, go }: { me: Me; id: string; go: (p: string) => void }) {
  const { data, error, reload, setData } = useLoad(() => api.project(id), [id]);
  const [toast, say] = useToast();
  const [sel, setSel] = useState<PrintSel | null>(null);
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!data) return <Skeleton rows={3} />;
  const { project: p, client: c, contents } = data;
  const staff = me.role !== "client";
  const color = mainColor(c as any);
  const refresh = (msg?: string) => { reload(); if (msg) say(msg); };
  const printSel = sel ?? defaultSel(me, p);
  return (
    <>
    <PrintProject me={me} p={p} client={c as any} contents={contents} color={color} sel={printSel} />
    <div className="print-hide grid gap-6">
      <button onClick={() => go(staff ? `cliente/${c._id}` : "")} className="no-print w-fit text-sm text-muted-foreground hover:text-foreground">← {staff ? c.name : "Início"}</button>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center gap-3 p-4 sm:gap-4 sm:p-5" style={{ background: `linear-gradient(110deg, ${color}40, transparent 60%)` }}>
          <Logo name={c.name} url={c.logoUrl} color={color} size={56} />
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{c.name}</p>
            <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">Projeto {p.period}</h1>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <PrintButton me={me} p={p} client={c as any} sel={printSel} setSel={setSel} />
            {staff && <MoveProject project={p} fromName={c.name} onMoved={(clientId, n) => { say(`Projeto movido com ${n} conteúdos.`); go(`cliente/${clientId}`); }} />}
            {me.role === "admin" && <Button variant="danger" small onClick={async () => {
              if (!confirmText(`Mandar o projeto ${p.period} para a lixeira?`)) return;
              await api.trashProject(p._id); go(`cliente/${c._id}`);
            }}>Lixeira</Button>}
          </div>
        </div>
        <Flow p={p} />
      </div>

      <Strategic me={me} p={p} onChange={refresh} />
      <Production me={me} p={p} contents={contents} brandColor={color} onChange={refresh}
        onLocal={(list) => setData({ ...(data as ProjectDetail), contents: list })} />
      <CalendarStage me={me} p={p} contents={contents} onChange={refresh} />
      <ApprovalStage me={me} p={p} onChange={refresh} />
      <Card>
        <h2 className="text-lg font-bold">Histórico do projeto</h2>
        <ol className="mt-3 grid max-h-80 gap-2 overflow-y-auto border-l-2 border-primary pl-4 text-sm">
          {p.history.map((h, i) => <li key={i} className="text-muted-foreground">{h}</li>)}
        </ol>
      </Card>
      {toast}
    </div>
    </>
  );
}

const confirmText = (msg: string) => window.confirm(msg);

function Flow({ p }: { p: Project }) {
  const steps: [string, string][] = [["01 Planejamento", p.strategicStatus], ["02 Desenvolvimento", p.productionStatus], ["03 Calendário", p.calendarStatus], ["04 Aprovação", p.approvalStatus]];
  return (
    <div className="grid grid-cols-2 gap-px border-t border-border bg-border md:grid-cols-4">
      {steps.map(([label, s]) => (
        <div key={label} className="bg-card p-4">
          <p className="text-sm font-bold">{label}</p>
          <div className="mt-1"><Pill>{s || "Bloqueado"}</Pill></div>
        </div>
      ))}
    </div>
  );
}

/** Controles da etapa: equipe muda o status; cliente aprova ou pede ajuste. */
function StageControls({ me, p, stage, onChange }: { me: Me; p: Project; stage: "strategic" | "production" | "calendar" | "approval"; onChange: (m?: string) => void }) {
  const key = `${stage}Status` as keyof Project;
  const status = (p[key] as string) || "Bloqueado";
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [proving, setProving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const stageProof = p.stageProofs?.[stage];
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true); setErr("");
    try { await fn(); onChange(msg); setAsking(false); setFixing(false); setProving(false); setNote(""); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); } finally { setBusy(false); }
  };
  const canDecide = status !== "Bloqueado" && status !== "Aprovado" && status !== "Finalizado";
  return (
    <div className="no-print mt-4 grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {me.role !== "client" && (
          <select value={status} disabled={busy} onChange={(e) => run(() => api.updateProject(p._id, { [key]: e.target.value }), "Etapa atualizada.")}
            className="rounded-control border border-border bg-secondary p-2 text-sm">
            {STATUS.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
        {me.role !== "client" && status === "Ajustes solicitados" && (
          <Button small variant="green" disabled={busy} onClick={() => setFixing(!fixing)}>✔ Ajustes feitos</Button>
        )}
        {me.role !== "client" && status !== "Liberado ao cliente" && status !== "Aprovado" && status !== "Finalizado" && status !== "Ajustes solicitados" && (
          <Button small variant="ghost" disabled={busy} onClick={() => run(() => api.updateProject(p._id, { [key]: "Liberado ao cliente" }), "Liberado para o cliente aprovar.")}>Liberar ao cliente</Button>
        )}
        {canDecide && (me.role === "client" || status === "Liberado ao cliente" || status === "Aguardando aprovação") && (
          <>
            <Button small variant="green" disabled={busy} onClick={() => me.role === "client" ? run(() => api.decide(p._id, { decision: "approve", stage }), "Etapa aprovada.") : setProving(true)}>{me.role === "client" ? "Aprovar etapa" : "Registrar aprovação do cliente"}</Button>
            <Button small variant="yellow" disabled={busy} onClick={() => setAsking(!asking)}>Solicitar ajuste</Button>
          </>
        )}
      </div>
      {stageProof && <ProofBadge proof={stageProof} label="Etapa aprovada pela equipe em nome do cliente" />}
      {proving && <ProofModal title="Registrar aprovação da etapa" intro="Você está aprovando esta etapa em nome do cliente. Registre como ele aprovou: fica salvo no histórico e o cliente vê." busy={busy}
        onClose={() => setProving(false)} onConfirm={(proof) => run(() => api.decide(p._id, { decision: "approve", stage, proof }), "Aprovação do cliente registrada.")} />}
      {fixing && (
        <div className="grid gap-2 rounded-control border border-emerald-400/30 bg-emerald-400/5 p-3">
          <Area label="Recado para o cliente (opcional)" value={note} onChange={setNote} rows={2} placeholder="Ex.: Ajustamos os temas da semana 2 como pedido." />
          <div className="flex gap-2"><Button small variant="green" disabled={busy} onClick={() => run(() => api.decide(p._id, { decision: "done", stage, note }), "Ajustes marcados como feitos. A etapa volta para o cliente aprovar.")}>Confirmar ajustes feitos</Button>
            <Button small variant="ghost" onClick={() => setFixing(false)}>Cancelar</Button></div>
        </div>
      )}
      {asking && (
        <div className="grid gap-2 rounded-control border border-amber-400/30 bg-amber-400/5 p-3">
          <Area label="O que precisa mudar?" value={note} onChange={setNote} rows={3} />
          <div className="flex gap-2"><Button small variant="yellow" disabled={busy || !note.trim()} onClick={() => run(() => api.decide(p._id, { decision: "adjust", stage, note }), "Ajuste enviado para a equipe.")}>Enviar ajuste</Button>
            <Button small variant="ghost" onClick={() => setAsking(false)}>Cancelar</Button></div>
        </div>
      )}
      <ErrorText>{err}</ErrorText>
    </div>
  );
}

function Locked({ text }: { text: string }) {
  return <p className="mt-3 rounded-control border border-dashed border-border p-4 text-sm text-muted-foreground">🔒 {text}</p>;
}

function Strategic({ me, p, onChange }: { me: Me; p: Project; onChange: (m?: string) => void }) {
  const staff = me.role !== "client";
  const [s, setS] = useState<Record<string, string>>(p.strategic ?? {});
  const [busy, setBusy] = useState(false);
  const blocks: [string, string][] = [["macro", "Visão macro"], ["editorial", "Linha editorial"], ["themes", "Temas do mês"], ["creative", "Direção criativa"]];
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">01 Planejamento estratégico</h2><Pill>{p.strategicStatus || "Bloqueado"}</Pill></div>
      <StageNotice stage="strategic" />
      {!p.strategic ? <Locked text="O planejamento aparece aqui quando a Humaniza liberar." /> : (
        <>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {blocks.map(([k, label]) => (
              <div key={k}>
                <p className="mb-1 text-sm font-semibold text-[#c9c7ff]">{label}</p>
                {staff ? <RichEditor value={s[k] ?? ""} onChange={(v) => setS({ ...s, [k]: v })} /> : <div className="rounded-control bg-secondary p-3"><RichView html={p.strategic?.[k] ?? ""} /></div>}
              </div>
            ))}
          </div>
          {staff && <div className="no-print mt-3 flex justify-end"><Button disabled={busy} onClick={async () => { setBusy(true); try { await api.updateProject(p._id, { strategic: s }); onChange("Planejamento salvo."); } finally { setBusy(false); } }}>{busy ? "Salvando…" : "Salvar planejamento"}</Button></div>}
          <MediaPlanSection me={me} p={p} onChange={onChange} />
        </>
      )}
      <StageControls me={me} p={p} stage="strategic" onChange={onChange} />
    </Card>
  );
}

function Production({ me, p, contents, brandColor, onChange, onLocal }: {
  me: Me; p: Project; contents: Content[]; brandColor: string; onChange: (m?: string) => void; onLocal: (list: Content[]) => void;
}) {
  const staff = me.role !== "client";
  const [type, setType] = useState("Todos");
  const [status, setStatus] = useState("Todos");
  const [search, setSearch] = useState("");
  const [att, setAtt] = useState("Todos");
  const [view, setView] = useState<"cards" | "grade">(staff ? "cards" : "grade");
  const [open, setOpen] = useState<Content | null>(null);
  const [adding, setAdding] = useState(false);
  const locked = !staff && (!p.productionStatus || p.productionStatus === "Bloqueado");
  const list = useMemo(
    () => contents.filter((c) => (type === "Todos" || c.type === type) && (status === "Todos" || c.status === status || c.clientApproval === status) &&
      (att === "Todos" || (att === "mim" ? (c.attention ?? []).some((a) => a.to === me.email) : (c.attention ?? []).length > 0)) &&
      (!search || (c.title + " " + Object.values(c.fields ?? {}).join(" ")).toLowerCase().includes(search.toLowerCase()))),
    [contents, type, status, search, att],
  );
  const add = async (t: string) => {
    setAdding(true);
    try { await api.createContent({ projectId: p._id, type: t }); onChange("Conteúdo adicionado."); } finally { setAdding(false); }
  };
  const move = async (c: Content, dir: -1 | 1) => {
    const i = contents.findIndex((x) => x._id === c._id);
    const j = i + dir;
    if (j < 0 || j >= contents.length) return;
    const next = [...contents];
    [next[i], next[j]] = [next[j], next[i]];
    onLocal(next.map((x, k) => ({ ...x, order: k })));
    await Promise.all([api.updateContent(next[i]._id, { order: i }), api.updateContent(next[j]._id, { order: j })]);
  };
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">02 Desenvolvimento criativo</h2>
        <Pill>{p.productionStatus || "Bloqueado"}</Pill>
      </div>
      <StageNotice stage="production" />
      {locked ? <Locked text="Os roteiros aparecem aqui depois que o planejamento for aprovado e a Humaniza liberar." /> : (
        <>
          <div className="no-print mt-4 grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
            <Select label="Formato" value={type} onChange={setType} options={[{ value: "Todos", label: "Todos" }, { value: "roteiro", label: "Reels / Roteiro" }, { value: "carrossel", label: "Carrossel" }, { value: "estatico", label: "Estático" }]} />
            <Select label="Status" value={status} onChange={setStatus} options={["Todos", ...CONTENT_STATUS, "Ajuste feito"]} />
            {staff && <Select label="🔔 Atenção" value={att} onChange={setAtt} options={[{ value: "Todos", label: "Todos" }, { value: "mim", label: `Pedidos para mim (${contents.filter((c) => (c.attention ?? []).some((a) => a.to === me.email)).length})` }, { value: "algum", label: `Com pedido de atenção (${contents.filter((c) => (c.attention ?? []).length).length})` }]} />}
            <Field label="Buscar" value={search} onChange={setSearch} placeholder="Tema, legenda…" />
            <div className="flex gap-1 rounded-control border border-border p-1 sm:ml-auto">
              <button onClick={() => setView("cards")} className={`rounded px-3 py-1.5 text-sm ${view === "cards" ? "bg-primary text-white" : ""}`}>Roteiros</button>
              <button onClick={() => setView("grade")} className={`rounded px-3 py-1.5 text-sm ${view === "grade" ? "bg-primary text-white" : ""}`}>Feed</button>
            </div>
          </div>
          {staff && (
            <div className="no-print mt-3 flex flex-wrap gap-2">
              <Button small disabled={adding} onClick={() => add("roteiro")}>+ Reels / Roteiro</Button>
              <Button small disabled={adding} onClick={() => add("carrossel")}>+ Carrossel</Button>
              <Button small disabled={adding} onClick={() => add("estatico")}>+ Estático</Button>
            </div>
          )}
          <ApproveAll me={me} p={p} contents={contents} onChange={onChange} />
          <p className="mt-3 text-xs text-muted-foreground">{list.length} de {contents.length} conteúdos</p>
          {view === "grade" ? (
            <div className="mx-auto mt-3 grid max-w-xl grid-cols-3 gap-1">
              {list.map((c) => (
                <button key={c._id} onClick={() => setOpen(c)} className="relative aspect-[4/5] overflow-hidden p-2 text-left text-[11px] leading-tight transition hover:opacity-90"
                  style={{ background: c.type === "roteiro" ? `linear-gradient(160deg, ${brandColor}, #1C1C1C)` : c.type === "carrossel" ? "linear-gradient(160deg, #5B56FF, #2A2A2A)" : "#2E2E2E", color: "#fff" }}>
                  <span className="absolute right-1.5 top-1.5 text-xs">{c.type === "roteiro" ? "▶" : c.type === "carrossel" ? "❐" : ""}</span>
                  <span className="line-clamp-5 font-bold">{c.title || "Sem tema"}</span>
                  <span className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between opacity-80"><span>{c.postDate ? brDate(c.postDate).slice(0, 5) : ""}</span>
                    {c.clientApproval === "Aprovado" && <span>✓</span>}{c.clientApproval === "Ajustes" && <span>⚠</span>}{c.clientApproval === "Ajuste feito" && <span>✎</span>}{staff && (c.attention ?? []).length > 0 && <span>🔔</span>}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-3 grid gap-3">
              {list.map((c) => (
                <ContentCard key={c._id} me={me} p={p} c={c} onOpen={() => setOpen(c)} onMove={staff ? (d) => move(c, d) : undefined} onChange={onChange} />
              ))}
            </div>
          )}
          {list.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nenhum conteúdo com esses filtros.</p>}
        </>
      )}
      <StageControls me={me} p={p} stage="production" onChange={onChange} />
      {open && <ContentModal me={me} p={p} c={open} onClose={() => setOpen(null)} onChange={(m) => { setOpen(null); onChange(m); }} />}
    </Card>
  );
}

function fieldsFor(type: string): [string, string][] {
  if (type === "carrossel") return [["tema", "Tema"], ["objetivo", "Objetivo"], ["slides", "Slides"], ["legenda", "Legenda"], ["cta", "CTA"]];
  if (type === "estatico") return [["tema", "Tema"], ["mensagem", "Mensagem principal"], ["legenda", "Legenda"], ["cta", "CTA"]];
  return [["tema", "Tema"], ["objetivo", "Objetivo"], ["gancho", "Gancho"], ["desenvolvimento", "Desenvolvimento / cenas"], ["legenda", "Legenda"], ["cta", "CTA"]];
}

function ContentCard({ me, p, c, onOpen, onMove, onChange }: { me: Me; p: Project; c: Content; onOpen: () => void; onMove?: (d: -1 | 1) => void; onChange: (m?: string) => void }) {
  const done = (c.checklist ?? []).filter((x) => x.done).length;
  const total = (c.checklist ?? []).length;
  const staff = me.role !== "client";
  const attention = staff ? c.attention ?? [] : [];
  const forMe = attention.some((a) => a.to === me.email);
  const pendingAdjust = c.clientApproval === "Ajustes" || c.status === "Ajustes";
  const lastFix = c.clientApproval === "Ajuste feito" ? c.adjustLog?.[0] : undefined;
  const [asking, setAsking] = useState(false);
  const [editingAtt, setEditingAtt] = useState<Attention | null>(null);
  const [recording, setRecording] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true); setErr("");
    try { await fn(); setFixing(false); setReply(""); onChange(msg); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); } finally { setBusy(false); }
  };
  return (
    <div className={`rounded-lg border bg-secondary/40 p-4 ${forMe ? "ring-2 ring-primary" : ""} ${pendingAdjust ? "border-amber-400/50" : c.clientApproval === "Ajuste feito" ? "border-sky-400/40" : c.clientApproval === "Aprovado" ? "border-emerald-400/40" : "border-border"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <button onClick={onOpen} className="min-w-0 flex-1 text-left">
          <p className="text-xs font-semibold text-[#c9c7ff]">{TYPE_LABEL[c.type] ?? c.type} · {brDate(c.postDate)}{c.week ? ` · ${c.week}` : ""}</p>
          <h3 className="mt-0.5 break-words text-base font-bold hover:underline sm:text-lg">{c.title || "Sem tema"}</h3>
        </button>
        <div className="flex items-center gap-2">
          <Pill>{c.status || "Em criação"}</Pill>
          {c.clientApproval && <Pill>{c.clientApproval === "Ajustes" ? "Cliente pediu ajuste" : c.clientApproval === "Aprovado" ? "Cliente aprovou" : c.clientApproval === "Ajuste feito" ? "Ajuste feito · aguardando o cliente" : c.clientApproval}</Pill>}
          {onMove && <span className="no-print flex"><button className="px-1.5 text-muted-foreground hover:text-foreground" title="Subir" onClick={() => onMove(-1)}>↑</button><button className="px-1.5 text-muted-foreground hover:text-foreground" title="Descer" onClick={() => onMove(1)}>↓</button></span>}
        </div>
      </div>
      {c.clientNote && <p className="mt-2 rounded-control border border-amber-400/30 bg-amber-400/5 p-2 text-sm">💬 <b>Cliente:</b> {c.clientNote}</p>}
      {lastFix && (
        <p className="mt-2 rounded-control border border-sky-400/30 bg-sky-400/5 p-2 text-sm">
          ✔ <b>Ajuste feito</b> por {lastFix.doneBy} em {brDate(lastFix.doneAt)}{lastFix.reply ? <>: {lastFix.reply}</> : "."}
          {lastFix.request && <span className="mt-1 block text-xs text-muted-foreground">Pedido do cliente: {lastFix.request}</span>}
        </p>
      )}
      {attention.map((a) => (
        <div key={a.id} className={`mt-2 flex flex-wrap items-start gap-2 rounded-control border p-2 text-sm ${a.to === me.email ? "border-primary/60 bg-primary/10" : "border-border bg-secondary/60"}`}>
          <span className="flex-1">🔔 <b>{a.to === me.email ? "Para você" : `Para ${a.toName}`}</b>: {a.note}
            {a.demandId && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold text-[#c9c7ff]">📋 demanda{a.dueDate ? ` até ${brDate(a.dueDate)}` : ""}</span>}
            <span className="block text-xs text-muted-foreground">Pedido por {a.byName} em {brDate(a.at)}{a.editedAt ? ` · editado por ${a.editedBy}` : ""}</span></span>
          {(a.by === me.email || me.role === "admin") && <Button small variant="ghost" disabled={busy} onClick={() => setEditingAtt(a)}>Editar</Button>}
          <Button small variant="green" disabled={busy} onClick={() => run(() => api.resolveAttention(c._id, a.id), "Pedido de atenção resolvido.")}>Resolvido</Button>
        </div>
      ))}
      <DecisionInfo c={c} />
      <Media c={c} />
      {staff && pendingAdjust && (fixing ? (
        <div className="no-print mt-2 grid gap-2 rounded-control border border-amber-400/30 bg-amber-400/5 p-3">
          <Area label="Recado para o cliente (opcional)" value={reply} onChange={setReply} rows={2} placeholder="Ex.: Trocamos a música e encurtamos o gancho." />
          <div className="flex gap-2">
            <Button small variant="green" disabled={busy} onClick={() => run(async () => { const r = await api.adjustDone(c._id, reply); celebrate(r.closed ? "Ajustes concluídos! 🎉" : "Ajuste feito! ✔"); }, "Ajuste marcado como feito. O cliente já vê para aprovar de novo.")}>Confirmar ajuste feito</Button>
            <Button small variant="ghost" onClick={() => setFixing(false)}>Cancelar</Button>
          </div>
        </div>
      ) : null)}
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {fieldsFor(c.type).filter(([k]) => k !== "tema").slice(0, 4).map(([k, label]) => (
          <div key={k}><p className="text-xs font-semibold text-muted-foreground">{label}</p><div className="line-clamp-6"><RichView html={c.fields?.[k] ?? ""} /></div></div>
        ))}
      </div>
      <div className="no-print mt-3 flex flex-wrap items-center gap-2">
        <Button small variant="ghost" onClick={onOpen}>{me.role === "client" ? "Ver completo" : "Abrir e editar"}</Button>
        {c.driveLink && <a href={c.driveLink} target="_blank" rel="noreferrer" className="text-xs text-[#c9c7ff] underline">Drive</a>}
        {c.referenceLink && <a href={c.referenceLink} target="_blank" rel="noreferrer" className="text-xs text-[#c9c7ff] underline">Referência</a>}
        {staff && pendingAdjust && !fixing && <Button small variant="green" onClick={() => setFixing(true)}>✔ Ajuste feito</Button>}
        {staff && <Button small variant="ghost" onClick={() => setRecording(true)}>📝 Registrar decisão do cliente</Button>}
        {staff && <Button small variant="ghost" onClick={() => setAsking(true)}>🔔 Pedir atenção</Button>}
        {total > 0 && me.role !== "client" && <span className="ml-auto text-xs text-muted-foreground">{done}/{total} etapas{c.responsible ? ` · ${c.responsible}` : ""}</span>}
        {me.role === "client" && <ClientDecision p={p} c={c} onChange={onChange} />}
      </div>
      {asking && <AskAttention me={me} c={c} onClose={() => setAsking(false)} onDone={() => { setAsking(false); onChange("Pedido de atenção enviado."); }} />}
      {recording && <RecordDecision p={p} c={c} onClose={() => setRecording(false)} onDone={(m) => { setRecording(false); onChange(m); }} />}
      {editingAtt && <AskAttention me={me} c={c} edit={editingAtt} onClose={() => setEditingAtt(null)} onDone={() => { setEditingAtt(null); onChange("Pedido de atenção atualizado."); }} />}
    </div>
  );
}

/** Pedir a atenção de alguém da equipe num conteúdo (interno: o cliente não vê). */
function AskAttention({ me, c, edit, onClose, onDone }: { me: Me; c: Content; edit?: Attention; onClose: () => void; onDone: () => void }) {
  const team = useLoad(api.team);
  const [to, setTo] = useState(edit?.to ?? "");
  const [note, setNote] = useState(edit?.note ?? "");
  const [asDemand, setAsDemand] = useState(!!edit?.demandId);
  const [due, setDue] = useState(edit?.dueDate ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <Modal title={`${edit ? "Editar pedido" : "Pedir atenção"}: ${c.title || "conteúdo"}`} onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">A pessoa vê o pedido destacado no roteiro e na página inicial dela. É só interno: o cliente não vê.</p>
        <Select label="Quem precisa ver" value={to} onChange={(v) => { setTo(v); if (v === me.email && !edit) setAsDemand(true); }} options={[{ value: "", label: team.data ? "Escolha…" : "Carregando…" }, { value: me.email, label: "Eu mesmo (lembrete para mim)" }, ...(team.data ?? []).filter((t) => t.email !== me.email).map((t) => ({ value: t.email, label: `${t.name}${t.jobTitle ? ` · ${t.jobTitle}` : ""}` }))]} />
        {to === me.email && <p className="text-xs text-muted-foreground">Lembrete para você: aparece no roteiro, na sua página inicial e, com a demanda marcada, no seu quadro de Demandas para não esquecer.</p>}
        <Area label="O que precisa olhar ou fazer" value={note} onChange={setNote} rows={3} placeholder="Ex.: Revisar a legenda antes de liberar ao cliente; trocar a referência." />
        <label className="flex items-start gap-2 rounded-control border border-border p-3 text-sm">
          <input type="checkbox" className="mt-1" checked={asDemand} onChange={(e) => setAsDemand(e.target.checked)} />
          <span><b>Transformar em demanda</b><br /><span className="text-xs text-muted-foreground">Para trabalho de verdade (refazer, gravar, editar). Entra no quadro de Demandas da pessoa e fecha junto com o pedido. Para algo rápido, deixe desmarcado.</span></span>
        </label>
        {asDemand && <Field label="Prazo da demanda" type="date" value={due} onChange={setDue} />}
        {edit?.demandId && !asDemand && <p className="text-xs text-amber-300">Ao salvar, a demanda ligada a este pedido vai para a lixeira (dá para restaurar).</p>}
        <ErrorText>{err || team.error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button disabled={busy || !to || !note.trim()} onClick={async () => {
            setBusy(true); setErr("");
            try { if (edit) await api.editAttention(c._id, edit.id, { note, to, demand: asDemand, dueDate: due }); else await api.askAttention(c._id, to, note, asDemand, due); onDone(); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
          }}>{busy ? "Salvando…" : edit ? "Salvar alterações" : "Enviar pedido"}</Button>
        </div>
      </div>
    </Modal>
  );
}

function ClientDecision({ p, c, onChange }: { p: Project; c: Content; onChange: (m?: string) => void }) {
  const [mode, setMode] = useState<"" | "adjust" | "order" | "reject">("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (decision: "approve" | "adjust" | "order" | "reject") => {
    if (decision === "reject" && !window.confirm("Reprovar este conteúdo? Ele não será postado nesta data.")) return;
    setBusy(true);
    try { await api.decide(p._id, { decision, contentId: c._id, note }); onChange(decision === "approve" ? "Conteúdo aprovado." : decision === "reject" ? "Conteúdo reprovado. A equipe foi avisada." : "Recebemos seu pedido. A equipe vai ajustar."); } finally { setBusy(false); }
  };
  return (
    <div className="ml-auto grid w-full gap-2 sm:w-auto">
      <div className="flex flex-wrap justify-end gap-2">
        <Button small variant="green" disabled={busy} onClick={() => send("approve")}>Aprovar</Button>
        <Button small variant="yellow" disabled={busy} onClick={() => setMode(mode === "adjust" ? "" : "adjust")}>Solicitar ajuste</Button>
        <Button small variant="ghost" disabled={busy} onClick={() => setMode(mode === "order" ? "" : "order")}>Sugerir outra ordem</Button>
        <Button small variant="ghost" disabled={busy} onClick={() => setMode(mode === "reject" ? "" : "reject")}>Não quero este conteúdo</Button>
      </div>
      {mode && (
        <div className="grid gap-2">
          <Area label={mode === "adjust" ? "O que você quer mudar?" : mode === "reject" ? "Por que não quer este conteúdo? (ele não será postado nesta data)" : "Em que posição/data você prefere este conteúdo?"} value={note} onChange={setNote} rows={2} />
          <div className="flex justify-end"><Button small disabled={busy || !note.trim()} onClick={() => send(mode)}>Enviar</Button></div>
        </div>
      )}
    </div>
  );
}

function ContentModal({ me, p, c, onClose, onChange }: { me: Me; p: Project; c: Content; onClose: () => void; onChange: (m?: string) => void }) {
  const staff = me.role !== "client";
  const [f, setF] = useState<Record<string, string>>({ ...(c.fields ?? {}) });
  const [meta, setMeta] = useState({ type: c.type as string, postDate: c.postDate || "", week: c.week || "", status: c.status || "Em criação", responsible: c.responsible ?? "", driveLink: c.driveLink, referenceLink: c.referenceLink, note: c.note ?? "" });
  const [check, setCheck] = useState(c.checklist ?? []);
  const [images, setImages] = useState<string[]>(c.images ?? []);
  const [occ, setOcc] = useState({ kind: c.occurrence?.kind ?? "", note: c.occurrence?.note ?? "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof meta) => (v: string) => setMeta({ ...meta, [k]: v });
  return (
    <Modal wide title={`${TYPE_LABEL[meta.type] ?? ""} — ${c.title || "Sem tema"}`} onClose={onClose}>
      {staff ? (
        <div className="grid gap-4">
          <div className="grid gap-3 md:grid-cols-4">
            <Select label="Formato" value={meta.type} onChange={set("type")} options={[{ value: "roteiro", label: "Reels / Roteiro" }, { value: "carrossel", label: "Carrossel" }, { value: "estatico", label: "Estático" }]} />
            <Field label="Data de postagem" type="date" value={meta.postDate} onChange={set("postDate")} />
            <Select label="Semana" value={meta.week} onChange={set("week")} options={["", "Semana 1", "Semana 2", "Semana 3", "Semana 4", "Semana 5"]} />
            <Select label="Status" value={meta.status} onChange={set("status")} options={CONTENT_STATUS} />
          </div>
          {c.clientNote && <p className="rounded-control border border-amber-400/30 bg-amber-400/5 p-3 text-sm">💬 <b>Cliente ({c.clientApproval}):</b> {c.clientNote}</p>}
          <HookHelper contentId={c._id} onUse={(k, v) => setF((cur) => ({ ...cur, [k]: v }))} />
          {fieldsFor(meta.type).map(([k, label]) => (
            <div key={k}><p className="mb-1 text-sm font-semibold text-[#c9c7ff]">{label}</p><RichEditor value={f[k] ?? ""} onChange={(v) => setF({ ...f, [k]: v })} /></div>
          ))}
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Responsável" value={meta.responsible} onChange={set("responsible")} placeholder="Ex.: Diego, Luana" />
            <Field label="Link do Drive" value={meta.driveLink} onChange={set("driveLink")} />
            <Field label="Link de referência" value={meta.referenceLink} onChange={set("referenceLink")} />
          </div>
          <ImagesEditor images={images} onChange={setImages} type={meta.type} />
          {drivePreview(meta.driveLink) && <DrivePlayer url={meta.driveLink} vertical={meta.type === "roteiro"} />}
          <div>
            <p className="mb-1 text-sm font-semibold">Checklist de produção</p>
            <div className="flex flex-wrap gap-2">
              {check.map((x, i) => (
                <label key={i} className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${x.done ? "border-emerald-400/40 bg-emerald-400/10" : "border-border"}`}>
                  <input type="checkbox" checked={x.done} onChange={(e) => setCheck(check.map((y, j) => (j === i ? { ...y, done: e.target.checked } : y)))} />{x.label}
                </label>
              ))}
            </div>
          </div>
          <div className="rounded-control border border-border p-3">
            <p className="text-sm font-semibold">📝 Observação sobre a data (o cliente vê)</p>
            <p className="text-xs text-muted-foreground">Registre por que o conteúdo não subiu na data ou o que aconteceu. Aparece no roteiro, no calendário e no PDF.</p>
            <div className="mt-2 grid gap-2 md:grid-cols-[1fr_2fr]">
              <Select label="O que aconteceu" value={occ.kind} onChange={(v) => setOcc({ ...occ, kind: v })} options={[{ value: "", label: "Nada a registrar" }, ...OCCURRENCES.map((o) => ({ value: o, label: o }))]} />
              <Field label="Detalhes" value={occ.note} onChange={(v) => setOcc({ ...occ, note: v })} placeholder="Ex.: aprovação chegou dia 12, postado dia 14." />
            </div>
          </div>
          <Area label="Observação interna" value={meta.note} onChange={set("note")} rows={2} />
          <ErrorText>{err}</ErrorText>
          <div className="flex flex-wrap justify-between gap-2">
            <Button variant="danger" onClick={async () => { if (!confirmText("Mandar este conteúdo para a lixeira?")) return; await api.trashContent(c._id); onChange("Conteúdo na lixeira."); }}>Mandar para a lixeira</Button>
            <div className="flex gap-2"><Button variant="ghost" onClick={onClose}>Fechar</Button>
              <Button disabled={busy} onClick={async () => {
                setBusy(true); setErr("");
                try {
                  const r = await api.updateContent(c._id, { ...meta, fields: f, checklist: check, images, occurrence: occ.kind ? occ : null });
                  if (r.posted) celebrate("Postado! 🎉"); else if (r.closed) celebrate("Demanda concluída! 🎉");
                  onChange("Conteúdo salvo.");
                } catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
              }}>{busy ? "Salvando…" : "Salvar"}</Button></div>
          </div>
        </div>
      ) : (
        <div className="grid gap-4">
          <p className="text-sm text-muted-foreground">{TYPE_SHORT[c.type]} · {brDate(c.postDate)}{c.week ? ` · ${c.week}` : ""}</p>
          {fieldsFor(c.type).map(([k, label]) => (
            <div key={k}><p className="mb-1 text-sm font-semibold text-[#c9c7ff]">{label}</p><div className="rounded-control bg-secondary p-3"><RichView html={c.fields?.[k] ?? ""} /></div></div>
          ))}
          <DecisionInfo c={c} />
          <Media c={c} big />
          {c.referenceLink && <a href={c.referenceLink} target="_blank" rel="noreferrer" className="text-sm text-[#c9c7ff] underline">Ver referência</a>}
          <ClientDecision p={p} c={c} onChange={onChange} />
        </div>
      )}
    </Modal>
  );
}

function CalendarStage({ me, p, contents, onChange }: { me: Me; p: Project; contents: Content[]; onChange: (m?: string) => void }) {
  const staff = me.role !== "client";
  const [cal, setCal] = useState({ content: p.calendar?.content ?? "", note: p.calendar?.note ?? "" });
  const [busy, setBusy] = useState(false);
  const dated = [...contents].filter((c) => c.postDate).sort((a, b) => a.postDate.localeCompare(b.postDate));
  const undated = contents.filter((c) => !c.postDate);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">03 Calendário editorial</h2><Pill>{p.calendarStatus || "Bloqueado"}</Pill></div>
      <StageNotice stage="calendar" />
      {!p.calendar ? <Locked text="O calendário aparece aqui quando a Humaniza liberar." /> : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-muted-foreground"><tr><th className="p-2">Data</th><th className="p-2">Formato</th><th className="p-2">Tema</th><th className="p-2">Status</th><th className="p-2">Observação</th></tr></thead>
              <tbody>
                {dated.map((c) => (
                  <tr key={c._id} className="border-t border-border"><td className="p-2 font-semibold">{brDate(c.postDate)}</td><td className="p-2">{TYPE_SHORT[c.type]}</td><td className="p-2">{c.title || "—"}</td><td className="p-2"><Pill>{c.clientApproval || c.status || "Em criação"}</Pill></td><td className={`p-2 text-xs ${dateNote(c)?.tone === "red" ? "text-red-300" : dateNote(c)?.tone === "amber" ? "text-amber-300" : "text-sky-300"}`}>{dateNote(c) ? `${dateNote(c)!.icon} ${dateNote(c)!.text}` : ""}</td></tr>
                ))}
              </tbody>
            </table>
            {dated.length === 0 && <p className="p-2 text-sm text-muted-foreground">Nenhum conteúdo com data de postagem.</p>}
            {staff && undated.length > 0 && <p className="mt-2 text-xs text-amber-300">{undated.length} conteúdo(s) ainda sem data de postagem.</p>}
          </div>
          <div className="mt-4">
            <p className="mb-1 text-sm font-semibold text-[#c9c7ff]">Observações do calendário</p>
            {staff ? <RichEditor value={cal.content} onChange={(v) => setCal({ ...cal, content: v })} /> : <div className="rounded-control bg-secondary p-3"><RichView html={p.calendar.content} /></div>}
          </div>
          {staff && <div className="no-print mt-3 flex justify-end"><Button disabled={busy} onClick={async () => { setBusy(true); try { await api.updateProject(p._id, { calendar: cal }); onChange("Calendário salvo."); } finally { setBusy(false); } }}>{busy ? "Salvando…" : "Salvar calendário"}</Button></div>}
        </>
      )}
      <StageControls me={me} p={p} stage="calendar" onChange={onChange} />
    </Card>
  );
}

function ApprovalStage({ me, p, onChange }: { me: Me; p: Project; onChange: (m?: string) => void }) {
  const staff = me.role !== "client";
  const [notes, setNotes] = useState(p.approvalNotes ?? "");
  const [busy, setBusy] = useState(false);
  const locked = !staff && (!p.approvalStatus || p.approvalStatus === "Bloqueado");
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold">04 Aprovação de artes e vídeos</h2><Pill>{p.approvalStatus || "Bloqueado"}</Pill></div>
      <StageNotice stage="approval" />
      {locked ? <Locked text="Disponível depois do calendário aprovado." /> : staff ? (
        <div className="mt-3 grid gap-2">
          <Area label="Observações da aprovação final (links das artes, vídeos…)" value={notes} onChange={setNotes} rows={3} />
          <div className="no-print flex justify-end"><Button disabled={busy} onClick={async () => { setBusy(true); try { await api.updateProject(p._id, { approvalNotes: notes }); onChange("Salvo."); } finally { setBusy(false); } }}>Salvar</Button></div>
        </div>
      ) : (
        <p className="mt-3 whitespace-pre-wrap text-sm">{p.approvalNotes || "A equipe vai enviar as artes e vídeos por aqui."}</p>
      )}
      <StageControls me={me} p={p} stage="approval" onChange={onChange} />
    </Card>
  );
}



/** Claude sugere ganchos, primeira linha da legenda e CTA para o roteiro aberto. */
function HookHelper({ contentId, onUse }: { contentId: string; onUse: (field: string, value: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState("");
  const [res, setRes] = useState<{ hooks: { text: string; why: string }[]; caption: string; cta: string; note: string } | null>(null);
  const [used, setUsed] = useState("");
  return (
    <div className="rounded-control border border-[#D97757]/40 p-3" style={{ background: "linear-gradient(120deg, rgba(217,119,87,.10), transparent 60%)" }}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold">✨ Claude</p>
        <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Pedido opcional (ex.: gancho mais emocional)" className="min-w-0 flex-1 rounded-control border border-border bg-secondary p-1.5 text-sm" />
        <Button small disabled={busy} onClick={async () => { setBusy(true); setErr(""); try { setRes(await api.aiHooks(contentId, ask)); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); } finally { setBusy(false); } }}>
          {busy ? "Pensando…" : "Sugerir ganchos"}
        </Button>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Salve o roteiro antes, se mudou algo: o Claude lê a versão salva.</p>
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      {res && (
        <div className="mt-3 grid gap-2">
          {res.hooks.map((h) => (
            <div key={h.text} className="flex flex-wrap items-start justify-between gap-2 rounded-control bg-secondary p-2 text-sm">
              <span className="min-w-0 flex-1"><b>“{h.text}”</b><br /><span className="text-xs text-muted-foreground">{h.why}</span></span>
              <Button small variant="ghost" onClick={() => { onUse("gancho", h.text); setUsed(h.text); }}>{used === h.text ? "Usado ✓" : "Usar no gancho"}</Button>
            </div>
          ))}
          {res.caption && <div className="flex flex-wrap items-start justify-between gap-2 rounded-control bg-secondary p-2 text-sm"><span className="min-w-0 flex-1"><span className="text-xs text-muted-foreground">Abertura da legenda</span><br />{res.caption}</span><Button small variant="ghost" onClick={() => onUse("legenda", res.caption)}>Usar na legenda</Button></div>}
          {res.cta && <div className="flex flex-wrap items-start justify-between gap-2 rounded-control bg-secondary p-2 text-sm"><span className="min-w-0 flex-1"><span className="text-xs text-muted-foreground">CTA</span><br />{res.cta}</span><Button small variant="ghost" onClick={() => onUse("cta", res.cta)}>Usar no CTA</Button></div>}
          {res.note && <p className="text-xs text-muted-foreground">💡 {res.note}</p>}
          <p className="text-[11px] text-muted-foreground">Ao usar, o texto entra no campo abaixo. Revise e clique em Salvar.</p>
        </div>
      )}
    </div>
  );
}

function MoveProject({ project, fromName, onMoved }: { project: Project; fromName: string; onMoved: (clientId: string, n: number) => void }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const clients = useLoad(() => (open ? api.clients() : Promise.resolve([] as any[])), [open]);
  const list = ((clients.data ?? []) as any[]).filter((x) => x._id !== project.clientId).sort((a, b) => a.name.localeCompare(b.name));
  const target = list.find((x) => x._id === to);
  return (
    <>
      <Button variant="ghost" small onClick={() => setOpen(true)}>Mover para outro cliente</Button>
      {open && (
        <Modal title={`Mover o projeto ${project.period}`} onClose={() => setOpen(false)}>
          <p className="text-sm text-muted-foreground">O projeto sai de <b className="text-foreground">{fromName}</b> e vai inteiro para o cliente escolhido: planejamento, roteiros, artes, calendário, aprovações e histórico. Nada é copiado nem apagado.</p>
          <label className="mt-4 grid gap-1 text-sm">
            <span className="font-semibold">Para qual cliente?</span>
            <select value={to} onChange={(e) => setTo(e.target.value)} className="rounded-control border border-border bg-background px-3 py-2">
              <option value="">Escolha o cliente…</option>
              {list.map((x) => <option key={x._id} value={x._id}>{x.name}{x.status && x.status !== "Ativo" ? ` (${x.status})` : ""}</option>)}
            </select>
          </label>
          {target && <p className="mt-3 rounded-control bg-amber-500/10 p-2 text-xs text-amber-200">Atenção: se o projeto já foi liberado, {fromName} deixa de ver e {target.name} passa a ver as etapas liberadas.</p>}
          <ErrorText>{err}</ErrorText>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button disabled={!to || busy} onClick={async () => {
              setBusy(true); setErr("");
              try { const r = await api.moveProject(project._id, to); setOpen(false); onMoved(r.clientId, r.contents); }
              catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
            }}>{busy ? "Movendo…" : target ? `Mover para ${target.name}` : "Mover"}</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Imagens do criativo e vídeo do Drive, para a equipe e o cliente verem e aprovarem. */
function Media({ c, big }: { c: Content; big?: boolean }) {
  const [play, setPlay] = useState(false);
  const imgs = c.images ?? [];
  const video = drivePreview(c.driveLink);
  if (!imgs.length && !video) return null;
  return (
    <div className="no-print mt-3 grid gap-2">
      {imgs.length > 0 && (
        <div className="flex snap-x gap-2 overflow-x-auto pb-1">
          {imgs.map((u, i) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" className="relative shrink-0 snap-start" title="Abrir em tamanho grande">
              <img src={u} alt={`Imagem ${i + 1}`} loading="lazy" className={`${big ? "h-72" : "h-36"} w-auto rounded-control border border-border object-cover`} />
              {imgs.length > 1 && <span className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-1.5 text-[10px] font-bold text-white">{i + 1}/{imgs.length}</span>}
            </a>
          ))}
        </div>
      )}
      {video && (play ? <DrivePlayer url={c.driveLink} vertical={c.type === "roteiro"} /> : (
        <button onClick={() => setPlay(true)} className="w-fit rounded-control border border-border bg-secondary px-3 py-2 text-sm font-semibold hover:border-primary/60">▶ Assistir o vídeo aqui</button>
      ))}
    </div>
  );
}

function DrivePlayer({ url, vertical }: { url: string; vertical?: boolean }) {
  const src = drivePreview(url);
  if (!src) return null;
  return (
    <div className="grid gap-1">
      <div className={`overflow-hidden rounded-control border border-border bg-black ${vertical ? "aspect-[9/16] w-full max-w-[300px]" : "aspect-video w-full max-w-xl"}`}>
        <iframe src={src} title="Vídeo do Drive" allow="autoplay; fullscreen" allowFullScreen className="h-full w-full" loading="lazy" />
      </div>
      <p className="text-[11px] text-muted-foreground">Vídeo do Drive. Se não abrir, o arquivo precisa estar compartilhado como “Qualquer pessoa com o link”.</p>
    </div>
  );
}

/** Equipe sobe as artes (diminuídas antes de subir), muda a ordem e remove. */
function ImagesEditor({ images, onChange, type }: { images: string[]; onChange: (v: string[]) => void; type: string }) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= images.length) return; const n = [...images]; [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  return (
    <div className="rounded-control border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-sm font-semibold">Imagens do criativo {images.length > 0 && <span className="text-muted-foreground">({images.length}/12)</span>}</p>
          <p className="text-xs text-muted-foreground">{type === "carrossel" ? "Suba os cards na ordem. O cliente passa um por um e aprova aqui." : type === "estatico" ? "Suba a arte para o cliente ver e aprovar aqui." : "Opcional: capa ou frames do Reels. O vídeo fica no Drive (cole o link abaixo)."} As fotos são diminuídas antes de subir.</p></div>
        <label className={`cursor-pointer rounded-control border border-dashed border-primary/60 bg-primary/10 px-3 py-2 text-sm font-semibold text-[#c9c7ff] hover:bg-primary/20 ${images.length >= 12 ? "pointer-events-none opacity-50" : ""}`}>
          {busy || "+ Adicionar imagens"}
          <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="hidden" disabled={!!busy}
            onChange={async (e) => {
              const files = [...(e.target.files ?? [])].slice(0, 12 - images.length);
              e.target.value = "";
              if (!files.length) return;
              setErr("");
              const added: string[] = [];
              try {
                for (let i = 0; i < files.length; i++) {
                  setBusy(`Enviando ${i + 1} de ${files.length}…`);
                  const small = await compressImage(files[i]);
                  if (small.size > 8 * 1024 * 1024) throw new Error(`${files[i].name}: imagem muito grande.`);
                  added.push(await api.upload(small));
                }
              } catch (x) { setErr(x instanceof Error ? x.message : String(x)); }
              finally { if (added.length) onChange([...images, ...added]); setBusy(""); }
            }} />
        </label>
      </div>
      {images.length > 0 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((u, i) => (
            <div key={u} className="relative shrink-0">
              <img src={u} alt="" className="h-32 w-auto rounded-control border border-border object-cover" />
              <span className="absolute left-1 top-1 rounded-full bg-black/70 px-1.5 text-[10px] font-bold text-white">{i + 1}</span>
              <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
                <button type="button" className="rounded bg-black/70 px-1.5 text-xs text-white" onClick={() => move(i, -1)} title="Antes">←</button>
                <button type="button" className="rounded bg-red-500/80 px-1.5 text-xs text-white" onClick={() => onChange(images.filter((_, j) => j !== i))} title="Remover">✕</button>
                <button type="button" className="rounded bg-black/70 px-1.5 text-xs text-white" onClick={() => move(i, 1)} title="Depois">→</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      <p className="mt-2 text-[11px] text-muted-foreground">As imagens entram no roteiro quando você clicar em “Salvar”.</p>
    </div>
  );
}

/** Aprovar todos os conteúdos de uma vez (cliente ou equipe). Os com ajuste pedido ficam de fora. */
function ApproveAll({ me, p, contents, onChange }: { me: Me; p: Project; contents: Content[]; onChange: (m?: string) => void }) {
  const [proving, setProving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const DONE = ["Aprovado", "Em produção", "Agendado", "Postado", "Não será postado"];
  const pending = contents.filter((c) => c.clientApproval !== "Aprovado" && c.clientApproval !== "Ajustes" && c.status !== "Ajustes" && !DONE.includes(c.status));
  const adjusts = contents.filter((c) => c.clientApproval === "Ajustes" || c.status === "Ajustes").length;
  if (!pending.length) return null;
  const client = me.role === "client";
  return (
    <div className="no-print mt-4 rounded-control border border-emerald-400/40 bg-emerald-400/5 p-4">
      <p className="font-bold">✓ Aprovar todas as ideias e roteiros de uma vez</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {client
          ? "Aqui você aprova a ideia e o roteiro de cada conteúdo, não o vídeo ou a arte pronta. Leia os roteiros abaixo: se estiver de acordo, clique em “Aprovar todos” e a Humaniza começa a produção (captação, edição e artes) do jeito que foi desenhado. Se quiser mudar algum, abra só aquele e clique em “Solicitar ajuste” antes; os que pedirem ajuste não entram na aprovação. As peças prontas você confere e aprova depois, na etapa 04."
          : "Registra a aprovação de todos os conteúdos que ainda estão esperando (por exemplo, quando o cliente aprovou tudo pelo WhatsApp). Os com ajuste pedido ficam de fora."}
        {adjusts > 0 && <> <b className="text-amber-300">{adjusts} com ajuste pedido</b> {adjusts === 1 ? "fica" : "ficam"} de fora.</>}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="green" disabled={busy} onClick={async () => {
          if (!client) return setProving(true);
          if (!window.confirm(`Aprovar a ideia e o roteiro de ${pending.length} ${pending.length === 1 ? "conteúdo" : "conteúdos"}?\n\nCom isso, a Humaniza começa a produção (captação, edição e artes). As peças prontas você aprova depois, na etapa 04.`)) return;
          setBusy(true); setErr("");
          try {
            const r = await api.approveAll(p._id);
            celebrate(r.stageApproved ? "Tudo aprovado! 🎉" : `${r.approved} aprovados! 🎉`);
            onChange(r.stageApproved ? "Todos os conteúdos aprovados. O Desenvolvimento ficou aprovado." : `${r.approved} conteúdos aprovados.${r.pendingAdjust ? ` ${r.pendingAdjust} com ajuste continuam pendentes.` : ""}`);
          } catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
        }}>{busy ? "Aprovando…" : `✓ Aprovar todos os roteiros (${pending.length})`}</Button>
        {err && <span className="text-sm text-destructive">{err}</span>}
      </div>
      {proving && <ProofModal title={`Registrar aprovação de ${pending.length} roteiros`} intro="Você está aprovando em nome do cliente. Registre como ele aprovou (canal, data e, se tiver, o print): fica no histórico e aparece para o cliente." busy={busy}
        onClose={() => setProving(false)} onConfirm={async (proof) => {
          setBusy(true); setErr("");
          try {
            const r = await api.approveAll(p._id, proof);
            setProving(false);
            celebrate(r.stageApproved ? "Tudo aprovado! 🎉" : `${r.approved} aprovados! 🎉`);
            onChange(`${r.approved} roteiros aprovados (registrado: ${proof.channel}).`);
          } catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
        }} />}
    </div>
  );
}

/** Explica, em cada etapa, o que o cliente está aprovando. */
const STAGE_NOTICE: Record<string, { icon: string; text: string }> = {
  strategic: { icon: "🧭", text: "Aqui você aprova a direção do mês: objetivos, linha editorial, temas e estilo. Ainda não são os conteúdos. Com a aprovação, a Humaniza escreve as ideias e os roteiros." },
  production: { icon: "✍️", text: "Aqui você aprova as ideias e os roteiros de cada conteúdo, não o vídeo ou a arte pronta. Com a aprovação, a Humaniza parte para a produção: captação, edição e artes, do jeito que foi desenhado aqui." },
  calendar: { icon: "📅", text: "Aqui você aprova as datas: em que dia cada conteúdo vai ao ar. Se quiser trocar algum de dia, peça o ajuste por aqui." },
  approval: { icon: "🎬", text: "Aqui você confere as peças prontas: os vídeos editados e as artes finais. Com a sua aprovação, a Humaniza agenda e publica." },
};
function StageNotice({ stage }: { stage: keyof typeof STAGE_NOTICE }) {
  const n = STAGE_NOTICE[stage];
  return <p className="mt-3 rounded-control border border-primary/30 bg-primary/5 p-3 text-sm text-muted-foreground"><span className="mr-1">{n.icon}</span><b className="text-foreground">O que você aprova nesta etapa:</b> {n.text}</p>;
}

/* ---------- registro da decisão do cliente (segurança da agência) ---------- */
function ProofBadge({ proof, label }: { proof: Proof; label: string }) {
  return (
    <p className="mt-2 rounded-control border border-emerald-400/30 bg-emerald-400/5 p-2 text-sm">
      ✅ <b>{label}</b>: por {proof.channel} em {brDate(proof.date)} · registrado por {proof.by}{proof.note ? <> — {proof.note}</> : null}
      {proof.imageUrl && <> · <a href={proof.imageUrl} target="_blank" rel="noreferrer" className="text-[#c9c7ff] underline">ver print</a></>}
    </p>
  );
}

/** Mostra a decisão do cliente e o que aconteceu na data. */
function DecisionInfo({ c }: { c: Content }) {
  const n = dateNote(c);
  const proof = c.approvalProof;
  const label = c.clientApproval === "Reprovado" ? "Reprovado pela equipe em nome do cliente" : c.clientApproval === "Ajustes" ? "Ajuste registrado pela equipe em nome do cliente" : "Aprovado pela equipe em nome do cliente";
  if (!n && !proof) return null;
  return (
    <>
      {proof && <ProofBadge proof={proof} label={label} />}
      {n && <p className={`mt-2 rounded-control border p-2 text-sm ${n.tone === "red" ? "border-red-400/40 bg-red-400/5" : n.tone === "amber" ? "border-amber-400/40 bg-amber-400/5" : "border-sky-400/40 bg-sky-400/5"}`}>{n.icon} {n.text}</p>}
    </>
  );
}

/** Campos do comprovante: canal, data, observação e print. */
function ProofModal({ title, intro, busy, onClose, onConfirm, extra, canConfirm = true }: { title: string; intro: string; busy: boolean; onClose: () => void; onConfirm: (p: Proof) => void; extra?: ReactNode; canConfirm?: boolean }) {
  const today = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const [pf, setPf] = useState<Proof>({ channel: "WhatsApp", date: today, note: "", imageUrl: "", by: "", at: "" });
  const [up, setUp] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">{intro}</p>
        {extra}
        <div className="grid gap-2 sm:grid-cols-2">
          <Select label="Como o cliente decidiu" value={pf.channel} onChange={(v) => setPf({ ...pf, channel: v })} options={PROOF_CHANNELS} />
          <Field label="Data" type="date" value={pf.date} onChange={(v) => setPf({ ...pf, date: v })} />
        </div>
        <Area label="Observação (opcional)" value={pf.note} onChange={(v) => setPf({ ...pf, note: v })} rows={2} placeholder="Ex.: cliente respondeu “pode seguir com todos” no grupo às 15h." />
        <div className="flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-control border border-dashed border-primary/60 bg-primary/10 px-3 py-2 text-sm font-semibold text-[#c9c7ff] hover:bg-primary/20">
            {up || (pf.imageUrl ? "Trocar print" : "📎 Anexar print (opcional)")}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (!f) return;
              setUp("Enviando…");
              try { setPf({ ...pf, imageUrl: await api.upload(await compressImage(f)) }); } catch { /* segue sem print */ } finally { setUp(""); }
            }} />
          </label>
          {pf.imageUrl && <img src={pf.imageUrl} alt="Print" className="h-20 rounded-control border border-border" />}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button variant="green" disabled={busy || !!up || !pf.date || !canConfirm} onClick={() => onConfirm(pf)}>{busy ? "Salvando…" : "Confirmar e registrar"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/** A equipe registra a decisão do cliente num conteúdo (aprovou, pediu ajuste ou reprovou), com comprovante. */
function RecordDecision({ p, c, onClose, onDone }: { p: Project; c: Content; onClose: () => void; onDone: (m: string) => void }) {
  const [decision, setDecision] = useState<"approve" | "adjust" | "reject">("approve");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const needsNote = decision !== "approve";
  return (
    <ProofModal title={`Decisão do cliente: ${c.title || "conteúdo"}`} busy={busy} canConfirm={!needsNote || !!note.trim()}
      intro="Use quando o cliente decidiu fora do sistema (WhatsApp, ligação, reunião). Fica registrado com canal, data e print, e o cliente vê."
      onClose={onClose}
      extra={<>
        <div className="flex flex-wrap gap-2">
          {([["approve", "✓ Aprovou"], ["adjust", "✎ Pediu ajuste"], ["reject", "✖ Reprovou (não postar)"]] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => setDecision(v)} className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${decision === v ? "bg-primary text-white ring-primary" : "ring-border"}`}>{l}</button>
          ))}
        </div>
        {needsNote && <Area label={decision === "adjust" ? "O que o cliente pediu para mudar" : "Motivo da reprovação"} value={note} onChange={setNote} rows={2} />}
        <ErrorText>{err}</ErrorText>
      </>}
      onConfirm={async (proof) => {
        setBusy(true); setErr("");
        try {
          await api.decide(p._id, { decision, contentId: c._id, note, proof });
          onDone(decision === "approve" ? "Aprovação do cliente registrada." : decision === "adjust" ? "Pedido de ajuste do cliente registrado." : "Reprovação do cliente registrada.");
        } catch (x) { setErr(x instanceof Error ? x.message : String(x)); setBusy(false); }
      }} />
  );
}
