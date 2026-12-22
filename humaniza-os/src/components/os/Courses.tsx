// Aba "Cursos e turmas": o cliente de cursos cadastra cada turma nova e a equipe vê, comenta e acompanha.
import { useEffect, useMemo, useState } from "react";
import { api, type Course, type Me } from "./api";
import { Area, Button, Card, ErrorText, Field, Modal, Select, brDate } from "./ui";

const UF = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
export const COURSE_STATUS = ["Novo", "Recebido", "Material em produção", "Divulgação no ar", "Encerrado"];
const STATUS_STYLE: Record<string, string> = {
  Novo: "bg-amber-400/15 text-amber-300 border-amber-400/30",
  Recebido: "bg-sky-400/15 text-sky-300 border-sky-400/30",
  "Material em produção": "bg-primary/15 text-[#c9c7ff] border-primary/40",
  "Divulgação no ar": "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Encerrado: "bg-white/5 text-muted-foreground border-border",
};
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const monthLabel = (m: string) => (m ? `${MONTHS[Number(m.slice(5, 7)) - 1] ?? ""} de ${m.slice(0, 4)}` : "");
export function courseWhen(c: Pick<Course, "dateMode" | "startDate" | "endDate" | "month" | "days">) {
  if (c.dateMode === "mes") return `${monthLabel(c.month)}${c.days ? ` · ${c.days}` : ""} (data a confirmar)`;
  const a = brDate(c.startDate);
  return c.endDate && c.endDate !== c.startDate ? `${a} a ${brDate(c.endDate)}` : a;
}
const endOf = (c: Course) => c.endDate || c.startDate || (c.month ? `${c.month}-31` : "9999-12-31");
const EMPTY = { name: "", turma: "", venue: "", city: "", state: "", dateMode: "data" as "data" | "mes", startDate: "", endDate: "", month: "", days: "", time: "", specialCondition: "", mustInclude: "", signupUrl: "" };

export function CoursesTab({ me, clientId, clientName }: { me: Me; clientId: string; clientName: string }) {
  const staff = me.role !== "client";
  const [list, setList] = useState<Course[] | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<Course | "new" | null>(null);
  const [showPast, setShowPast] = useState(false);
  const load = () => api.courses(clientId).then(setList).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [clientId]);
  const today = new Date().toISOString().slice(0, 10);
  const { next, past } = useMemo(() => {
    const all = list ?? [];
    return { next: all.filter((c) => endOf(c) >= today && c.status !== "Encerrado"), past: all.filter((c) => endOf(c) < today || c.status === "Encerrado").reverse() };
  }, [list, today]);

  return (
    <div className="grid gap-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Agenda</p>
            <h2 className="text-xl font-bold">📚 Cursos e turmas</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {staff
                ? `Turmas que ${clientName} cadastrou (ou a equipe). Comente para combinar o material e mude o andamento conforme a divulgação avança.`
                : "Cadastre aqui cada curso ou turma nova: local, datas, condição especial e o que não pode faltar na divulgação. A Humaniza vê na hora e prepara o material. Use os comentários para conversar com a equipe sobre a turma."}
            </p>
          </div>
          <Button onClick={() => setEditing("new")}>+ Nova turma</Button>
        </div>
      </Card>
      <ErrorText>{err}</ErrorText>
      {list === null ? <Card><p className="text-sm text-muted-foreground">Carregando…</p></Card> : next.length === 0 ? (
        <Card><p className="text-sm text-muted-foreground">Nenhuma turma por vir. {staff ? "Quando o cliente cadastrar, aparece aqui e na página inicial." : "Clique em “+ Nova turma” para avisar a Humaniza."}</p></Card>
      ) : next.map((c) => <CourseCard key={c.id} me={me} clientId={clientId} c={c} onEdit={() => setEditing(c)} onChange={(l) => setList(l)} />)}
      {past.length > 0 && (
        <div>
          <button className="text-sm text-muted-foreground underline" onClick={() => setShowPast(!showPast)}>{showPast ? "Esconder" : "Ver"} turmas encerradas ({past.length})</button>
          {showPast && <div className="mt-3 grid gap-4">{past.map((c) => <CourseCard key={c.id} me={me} clientId={clientId} c={c} onEdit={() => setEditing(c)} onChange={(l) => setList(l)} />)}</div>}
        </div>
      )}
      {editing && <CourseForm clientId={clientId} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={(l) => { setList(l); setEditing(null); }} />}
    </div>
  );
}

function CourseCard({ me, clientId, c, onEdit, onChange }: { me: Me; clientId: string; c: Course; onEdit: () => void; onChange: (l: Course[]) => void }) {
  const staff = me.role !== "client";
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (body: Record<string, unknown>) => {
    setBusy(true); setErr("");
    try { const r = await api.courseAction(clientId, body); onChange(r.courses); return true; }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); return false; } finally { setBusy(false); }
  };
  const unread = staff && (c.status === "Novo" || (c.clientReplyAt && (!c.teamSeenAt || c.clientReplyAt > c.teamSeenAt)));
  const canDelete = staff || (c.status === "Novo" && c.createdRole === "client");
  return (
    <Card className={unread ? "border-amber-400/50" : ""}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[c.status] ?? STATUS_STYLE.Recebido}`}>{c.status === "Novo" ? (staff ? "🆕 Nova turma" : "Enviado à Humaniza") : c.status}</span>
          <h3 className="mt-1.5 text-lg font-bold">{c.name}{c.turma && <span className="font-normal text-muted-foreground"> · {c.turma}</span>}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {staff && (
            <select value={c.status} disabled={busy} onChange={(e) => run({ action: "status", id: c.id, status: e.target.value })} className="rounded-control border border-border bg-secondary p-1.5 text-xs">
              {COURSE_STATUS.map((s) => <option key={s}>{s}</option>)}
            </select>
          )}
          {staff && unread && <Button small variant="ghost" disabled={busy} onClick={() => run({ action: "seen", id: c.id })}>✓ Visto</Button>}
          {(staff || c.status !== "Encerrado") && <Button small variant="ghost" onClick={onEdit}>Editar</Button>}
        </div>
      </div>

      <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <Info k="📅 Quando" v={`${courseWhen(c)}${c.time ? ` · ${c.time}` : ""}`} />
        <Info k="📍 Onde" v={[c.venue, `${c.city}/${c.state}`].filter(Boolean).join(" · ")} />
        {c.specialCondition && <Info k="💰 Condição especial" v={c.specialCondition} />}
        {c.signupUrl && <div><dt className="text-xs text-muted-foreground">🔗 Inscrição</dt><dd><a href={c.signupUrl} target="_blank" rel="noreferrer" className="break-all text-[#c9c7ff] underline">{c.signupUrl}</a></dd></div>}
      </dl>
      {c.mustInclude && (
        <div className="mt-3 rounded-control border border-amber-400/30 bg-amber-400/5 p-3 text-sm">
          <p className="text-xs font-semibold text-amber-300">⚠️ Não pode faltar no criativo</p>
          <p className="mt-0.5 whitespace-pre-line">{c.mustInclude}</p>
        </div>
      )}

      <div className="mt-4 border-t border-border pt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Conversa sobre a turma</p>
        {(c.comments ?? []).length === 0 && <p className="mt-1 text-xs text-muted-foreground">Nenhum comentário ainda.</p>}
        <ul className="mt-2 grid gap-2">
          {(c.comments ?? []).map((m) => (
            <li key={m.id} className={`rounded-control p-2.5 text-sm ${m.role === "client" ? "bg-secondary" : "border border-primary/30 bg-primary/10"}`}>
              <p className="text-xs text-muted-foreground"><b className="text-foreground">{m.role === "client" ? m.by : `${m.by} · Humaniza`}</b> · {new Date(m.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>
              <p className="mt-0.5 whitespace-pre-line">{m.text}</p>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={staff ? "Ex.: Verificado, vamos preparar o material." : "Escreva para a equipe…"} className="min-w-0 flex-1 rounded-control border border-border bg-secondary p-2 text-sm" />
          <Button small disabled={busy || !text.trim()} onClick={async () => { if (await run({ action: "comment", id: c.id, text })) setText(""); }}>Enviar</Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Cadastrado por {c.createdBy} em {new Date(c.createdAt).toLocaleDateString("pt-BR")}</span>
        {canDelete && <button className="text-red-300 underline" disabled={busy} onClick={() => { if (window.confirm?.("Apagar esta turma?") ?? true) run({ action: "delete", id: c.id }); }}>Apagar turma</button>}
      </div>
      <ErrorText>{err}</ErrorText>
    </Card>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-xs text-muted-foreground">{k}</dt><dd className="whitespace-pre-line">{v || "—"}</dd></div>;
}

function CourseForm({ clientId, initial, onClose, onSaved }: { clientId: string; initial: Course | null; onClose: () => void; onSaved: (l: Course[]) => void }) {
  const [f, setF] = useState({ ...EMPTY, ...(initial ?? {}) });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof typeof EMPTY) => (v: string) => setF({ ...f, [k]: v });
  return (
    <Modal title={initial ? `Editar turma: ${initial.name}` : "Nova turma"} onClose={onClose} wide>
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
          <Field label="Curso *" value={f.name} onChange={set("name")} placeholder="Ex.: Curso de Design de Sobrancelhas" />
          <Field label="Turma (opcional)" value={f.turma} onChange={set("turma")} placeholder="Ex.: Turma 12" />
        </div>
        <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr_110px]">
          <Field label="Local (espaço / endereço)" value={f.venue} onChange={set("venue")} placeholder="Ex.: Hotel Bourbon, Av. Higienópolis, 1000" />
          <Field label="Cidade *" value={f.city} onChange={set("city")} />
          <Select label="Estado *" value={f.state} onChange={set("state")} options={[{ value: "", label: "UF" }, ...UF]} />
        </div>
        <div className="rounded-control border border-border p-3">
          <p className="text-sm text-muted-foreground">Quando *</p>
          <div className="mt-1 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={f.dateMode === "data"} onChange={() => setF({ ...f, dateMode: "data" })} /> Datas definidas</label>
            <label className="flex items-center gap-2"><input type="radio" checked={f.dateMode === "mes"} onChange={() => setF({ ...f, dateMode: "mes" })} /> Só o mês por enquanto</label>
          </div>
          {f.dateMode === "data" ? (
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <Field label="Início" type="date" value={f.startDate} onChange={set("startDate")} />
              <Field label="Fim (se tiver mais de um dia)" type="date" value={f.endDate} onChange={set("endDate")} />
              <Field label="Horário" value={f.time} onChange={set("time")} placeholder="Ex.: 8h às 17h" />
            </div>
          ) : (
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <Field label="Mês previsto" type="month" value={f.month} onChange={set("month")} />
              <Field label="Dias previstos" value={f.days} onChange={set("days")} placeholder="Ex.: dois sábados seguidos" />
              <Field label="Horário" value={f.time} onChange={set("time")} />
            </div>
          )}
        </div>
        <Area label="💰 Condição especial desta turma (opcional)" rows={2} value={f.specialCondition} onChange={set("specialCondition")} placeholder="Ex.: 20% de desconto até 10/03; parcelamento em 10x; 2 vagas com bolsa." />
        <Area label="⚠️ O que não pode faltar no criativo (opcional)" rows={3} value={f.mustInclude} onChange={set("mustInclude")} placeholder="Ex.: certificado incluso, vagas limitadas a 15, kit de material, nome da professora." />
        <Field label="🔗 Link de inscrição (opcional)" value={f.signupUrl} onChange={set("signupUrl")} placeholder="https://…" />
        <ErrorText>{err}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button disabled={busy} onClick={async () => {
            setBusy(true); setErr("");
            try {
              const r = await api.courseAction(clientId, initial ? { action: "update", id: initial.id, course: f } : { action: "create", course: f });
              onSaved(r.courses);
            } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
          }}>{busy ? "Salvando…" : initial ? "Salvar alterações" : "Enviar para a Humaniza"}</Button>
        </div>
      </div>
    </Modal>
  );
}
