// Painel único do Humaniza OS. O menu muda conforme o perfil (admin, equipe, cliente), mas o que
// cada um VÊ é decidido no servidor: mesmo que alguém mexa nesta tela, os endpoints só devolvem os
// dados permitidos.
import { useEffect, useState } from "react";
import { useMember } from "../../hooks/members/useMember";
import { api, ApiError, goToLogin, restoreReturnScreen, can, isOwner, TEAM_MODULES, type Me, type Role, type TeamModule, type User } from "./api";
import { Button, Card, Field, Modal, Panel, Pill, Skeleton, useLoad, useRoute } from "./ui";
import { ClientPage, ClientsList, mainColor } from "./Clients";
import { ProjectList, ProjectPage } from "./Projects";
import { CalendarPage } from "./Calendar";
import { DemandsBoard } from "./Demands";
import { QuotesPage, TeamPage, TrashPage } from "./Extras";

type Item = { id: string; label: string; icon: string };
const NAV: Record<Role, Item[]> = {
  admin: [
    { id: "", label: "Visão geral", icon: "📊" },
    { id: "clientes", label: "Clientes", icon: "👥" },
    { id: "projetos", label: "Projetos e roteiros", icon: "🎬" },
    { id: "calendario", label: "Calendário", icon: "🗓️" },
    { id: "demandas", label: "Demandas", icon: "🗂️" },
    { id: "equipe", label: "Equipe", icon: "👨‍💻" },
    { id: "orcamentos", label: "Orçamentos", icon: "💼" },
    { id: "acessos", label: "Acessos", icon: "🔐" },
    { id: "lixeira", label: "Lixeira", icon: "🗑️" },
    { id: "historico", label: "Histórico", icon: "🕒" },
  ],
  team: [
    { id: "", label: "Meu dia", icon: "☀️" },
    { id: "clientes", label: "Meus clientes", icon: "👥" },
    { id: "projetos", label: "Projetos e roteiros", icon: "🎬" },
    { id: "calendario", label: "Calendário", icon: "🗓️" },
    { id: "demandas", label: "Demandas", icon: "🗂️" },
    { id: "lixeira", label: "Lixeira", icon: "🗑️" },
    { id: "historico", label: "Histórico", icon: "🕒" },
  ],
  client: [
    { id: "", label: "Minha página", icon: "🏠" },
    { id: "projetos", label: "Projetos e aprovações", icon: "🎬" },
    { id: "calendario", label: "Calendário", icon: "🗓️" },
    { id: "historico", label: "Atualizações", icon: "🕒" },
  ],
};

const ROLE_LABEL: Record<string, string> = { admin: "Administrador", team: "Equipe", client: "Cliente" };

export default function AppShell() {
  const { loggedIn, loading } = useMember();
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "blocked" | "error">("loading");
  const [message, setMessage] = useState("");
  const [route, go] = useRoute();

  useEffect(() => {
    if (loading) return;
    if (!loggedIn) {
      goToLogin();
      return;
    }
    restoreReturnScreen();
    api
      .me()
      .then((m) => {
        setMe(m);
        setState("ready");
      })
      .catch((e) => {
        setMessage(e instanceof Error ? e.message : String(e));
        if (e instanceof ApiError && e.status === 401) return; // já indo para o login
        setState(e instanceof ApiError && e.status === 403 ? "blocked" : "error");
      });
  }, [loading, loggedIn]);

  if (loading || state === "loading") return <Skeleton rows={3} />;
  if (state === "blocked")
    return (
      <Panel>
        <h1 className="text-xl font-bold">Acesso aguardando liberação</h1>
        <p className="mt-2 text-muted-foreground">
          Seu login foi criado, mas a Humaniza ainda não liberou o acesso a este e-mail. Assim que for liberado, é só
          atualizar a página.
        </p>
      </Panel>
    );
  if (state === "error" || !me)
    return (
      <Panel>
        <p className="text-destructive">{message || "Não foi possível carregar o painel."}</p>
      </Panel>
    );

  const [section, id] = route;
  const active = section === "cliente" ? "clientes" : section === "projeto" ? "projetos" : section ?? "";
  const page = (() => {
    if (section === "cliente" && id) return <ClientPage me={me} id={id} go={go} />;
    if (section === "projeto" && id) return me.role === "team" && !can(me, "projetos") ? null : <ProjectPage me={me} id={id} go={go} />;
    switch (section ?? "") {
      case "clientes": return me.role === "client" ? <ClientPage me={me} id={me.clientId!} go={go} /> : <ClientsList me={me} go={go} />;
      case "projetos": return me.role === "team" && !can(me, "projetos") ? null : <ProjectList me={me} clientId={me.role === "client" ? me.clientId! : undefined} go={go} />;
      case "calendario": return me.role === "team" && !can(me, "calendario") ? null : <CalendarPage me={me} go={go} />;
      case "demandas": return me.role !== "client" && can(me, "demandas") ? <DemandsBoard me={me} /> : null;
      case "equipe": return me.role === "admin" ? <TeamPage go={go} /> : null;
      case "orcamentos": return me.role === "admin" ? <QuotesPage /> : null;
      case "acessos": return me.role === "admin" ? <AccessView me={me} /> : null;
      case "lixeira": return me.role !== "client" && can(me, "lixeira") ? <TrashPage me={me} /> : null;
      case "historico": return <Timeline />;
      default: return me.role === "client" ? <ClientPage me={me} id={me.clientId!} go={go} /> : <Home me={me} go={go} />;
    }
  })();

  // Equipe: o menu mostra só as áreas liberadas em Acessos (o servidor também confere).
  const NEEDS: Record<string, TeamModule> = { projetos: "projetos", calendario: "calendario", demandas: "demandas", lixeira: "lixeira" };
  const items = NAV[me.role].filter((i) => me.role !== "team" || !NEEDS[i.id] || can(me, NEEDS[i.id]));
  const current = items.find((i) => i.id === active) ?? items[0];
  return (
    <>
    {me.preview && <ClientViewBanner name={me.previewName || me.name} />}
    <div className="os-shell grid gap-4 lg:grid-cols-[230px_1fr] lg:gap-6">
      {/* Computador: menu lateral */}
      <aside className="no-print hidden h-fit rounded-lg border border-border bg-card p-4 lg:sticky lg:top-24 lg:block">
        <p className="font-semibold">{me.name}</p>
        <p className="text-xs text-muted-foreground">{ROLE_LABEL[me.role]}</p>
        {!me.preview && <MyPasswordButton />}
        <nav className="mt-4 flex flex-col gap-1">
          {items.map((item) => (
            <button key={item.id} type="button" onClick={() => go(item.id)}
              className={`flex items-center gap-2 rounded-control px-3 py-2 text-left text-sm font-semibold ${active === item.id ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"}`}>
              <span aria-hidden>{item.icon}</span>{item.label}
            </button>
          ))}
        </nav>
      </aside>
      {/* Celular: barra de atalhos no rodapé + menu completo */}
      <MobileNav items={items} active={active} current={current} me={me} go={go} />
      <section className="min-w-0">{page ?? <p className="text-muted-foreground">Seu perfil não tem acesso a esta área.</p>}</section>
    </div>
    </>
  );
}

/** Faixa que aparece quando a agência está vendo o portal como o cliente. */
function ClientViewBanner({ name }: { name: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="hz-preview-banner no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-control border border-emerald-400/40 bg-emerald-400/10 px-3 py-2 text-sm">
      <span>👀 <b>Você está vendo o portal como {name} vê.</b> <span className="text-muted-foreground">Nada é salvo nesta visualização.</span></span>
      <button type="button" disabled={busy} onClick={async () => {
        setBusy(true);
        await api.endClientView().catch(() => null);
        window.location.hash = "";
        window.location.reload();
      }} className="rounded-full bg-emerald-400 px-3 py-1 text-xs font-bold text-black">{busy ? "Saindo…" : "Sair da visualização"}</button>
    </div>
  );
}

function MobileNav({ items, active, current, me, go }: { items: Item[]; active: string; current: Item; me: Me; go: (p: string) => void }) {
  const [open, setOpen] = useState(false);
  const quick = items.slice(0, 4);
  return (
    <>
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-[#1C1C1C]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {quick.map((item) => (
          <button key={item.id} onClick={() => go(item.id)} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold ${active === item.id ? "text-[#c9c7ff]" : "text-muted-foreground"}`}>
            <span className="text-lg leading-none" aria-hidden>{item.icon}</span>
            <span className="max-w-full truncate px-1">{item.label.split(" ")[0]}</span>
          </button>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold text-muted-foreground">
          <span className="text-lg leading-none" aria-hidden>☰</span><span>Menu</span>
        </button>
      </nav>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/70 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-4 pb-8" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div><p className="font-semibold">{me.name}</p><p className="text-xs text-muted-foreground">{ROLE_LABEL[me.role]} · {current.label}</p><MyPasswordButton /></div>
              <button onClick={() => setOpen(false)} className="text-2xl text-muted-foreground" aria-label="Fechar">×</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {items.map((item) => (
                <button key={item.id} onClick={() => { setOpen(false); go(item.id); }}
                  className={`flex items-center gap-2 rounded-control px-3 py-3 text-left text-sm font-semibold ${active === item.id ? "bg-primary text-primary-foreground" : "bg-secondary"}`}>
                  <span aria-hidden>{item.icon}</span>{item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Home({ me, go }: { me: Me; go: (p: string) => void }) {
  const clients = useLoad(api.clients);
  const seesProjects = can(me, "projetos");
  const seesDemands = can(me, "demandas");
  const projects = useLoad(() => (seesProjects ? api.projects() : Promise.resolve([])), []);
  const demands = useLoad(() => (seesDemands ? api.demands() : Promise.resolve([])), []);
  const [allAtt, setAllAtt] = useState(false);
  const attention = useLoad(() => (seesProjects ? api.attentionList(allAtt) : Promise.resolve([])), [allAtt]);
  const courseInbox = useLoad(() => api.coursesInbox().catch(() => []), []);
  // Pendências só de clientes ativos: finalizados/pausados não entram na contagem.
  const inactive = new Set((clients.data ?? []).filter((c) => (c.status || "Ativo") !== "Ativo").map((c) => c._id));
  const activeProjects = (projects.data ?? []).filter((p) => !inactive.has(p.clientId));
  const pending = activeProjects.filter((p) => [p.strategicStatus, p.productionStatus, p.calendarStatus].some((s) => s === "Liberado ao cliente" || s === "Aguardando aprovação"));
  const adjusts = activeProjects.filter((p) => p.adjustments > 0 || [p.strategicStatus, p.productionStatus, p.calendarStatus].includes("Ajustes solicitados"));
  const myDemands = (demands.data ?? []).filter((d) => d.column !== "Concluído" && !(d.clientId && inactive.has(d.clientId)) && (me.role === "admin" || d.assignees.includes(me.email)));
  const today = new Date().toISOString().slice(0, 10);
  const byId = new Map((clients.data ?? []).map((c) => [c._id, c]));
  return (
    <div className="grid gap-6">
      <div className="rounded-lg border border-border bg-card p-6" style={{ background: "radial-gradient(circle at top right, rgba(91,86,255,.35), transparent 45%), #242424" }}>
        <p className="eyebrow">Agência Humaniza</p>
        <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">Olá, {me.name.split(" ")[0]}</h1>
        <p className="mt-2 text-muted-foreground">{me.role === "team" ? "Suas demandas, clientes e roteiros aparecem aqui." : "Visão geral da agência."}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={me.role === "admin" ? "Clientes ativos" : "Meus clientes"} value={clients.data?.filter((c) => (c.status || "Ativo") === "Ativo").length} onClick={() => go("clientes")} />
        {seesProjects && <Stat label="Aguardando o cliente" value={pending.length} onClick={() => go("projetos")} />}
        {seesProjects && <Stat label="Com ajuste pedido" value={adjusts.length} tone="warn" onClick={() => go("projetos")} />}
        {seesDemands && <Stat label={me.role === "admin" ? "Demandas abertas" : "Minhas demandas"} value={myDemands.length} onClick={() => go("demandas")} />}
      </div>
      {(courseInbox.data ?? []).length > 0 && <Card className="border-amber-400/50">
        <h2 className="text-lg font-bold">📚 Turmas de cursos para ver</h2>
        <p className="text-sm text-muted-foreground">Turmas novas que o cliente cadastrou, ou com resposta dele. Abra para comentar e mudar o andamento.</p>
        <ul className="mt-3 grid gap-2">
          {(courseInbox.data ?? []).slice(0, 10).map((k) => (
            <li key={`${k.clientId}-${k.id}`}>
              <button onClick={() => { try { sessionStorage.setItem("hz_client_tab", "cursos"); } catch { /* sem storage */ } go(`cliente/${k.clientId}`); }} className="w-full rounded-control border border-amber-400/30 p-3 text-left text-sm hover:bg-secondary">
                <b>{k.clientName}</b> · {k.name}{k.turma ? ` · ${k.turma}` : ""}
                <span className="block text-muted-foreground">{k.why === "nova" ? "🆕 Turma nova" : "💬 O cliente respondeu"} · {k.city}/{k.state}{k.startDate ? ` · ${k.startDate.split("-").reverse().join("/")}` : k.month ? ` · ${k.month.slice(5, 7)}/${k.month.slice(0, 4)}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>}
      {seesProjects && ((attention.data ?? []).length > 0 || allAtt) && <Card className="border-primary/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">🔔 {allAtt ? "Pedidos de atenção da equipe" : "Pediram sua atenção"}</h2>
          {me.role === "admin" && <Button small variant="ghost" onClick={() => setAllAtt(!allAtt)}>{allAtt ? "Só os meus" : "Ver de toda a equipe"}</Button>}
        </div>
        {(attention.data ?? []).length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nenhum pedido em aberto. 🎉</p>}
        <ul className="mt-3 grid gap-2">
          {(attention.data ?? []).slice(0, 12).map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-control border border-primary/30 p-3 text-sm">
              <button onClick={() => go(`projeto/${a.projectId}`)} className="min-w-0 flex-1 text-left hover:underline">
                <b>{a.clientName}</b> · {a.title}
                <span className="block text-muted-foreground">{allAtt ? `Para ${a.toName}: ` : ""}{a.note}</span>
                <span className="block text-xs text-muted-foreground">Pedido por {a.byName} em {new Date(a.at).toLocaleDateString("pt-BR")}</span>
              </button>
              <Button small variant="green" onClick={async () => { await api.resolveAttention(a.contentId!, a.id); attention.reload(); }}>Resolvido</Button>
            </li>
          ))}
        </ul>
      </Card>}
      <div className="grid gap-6 lg:grid-cols-2">
        {seesProjects && <Card>
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Pedidos de ajuste</h2><Button small variant="ghost" onClick={() => go("projetos")}>Ver projetos</Button></div>
          {adjusts.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nenhum ajuste pendente. 🎉</p>}
          <ul className="mt-3 grid gap-2">
            {adjusts.slice(0, 6).map((p) => (
              <li key={p._id}><button onClick={() => go(`projeto/${p._id}`)} className="flex w-full items-center justify-between gap-2 rounded-control border border-amber-400/30 p-3 text-left text-sm hover:bg-amber-400/5">
                <span><b>{byId.get(p.clientId)?.name ?? ""}</b> · {p.period}</span><Pill>{p.adjustments ? `${p.adjustments} conteúdos` : "Etapa"}</Pill></button></li>
            ))}
          </ul>
        </Card>}
        {seesDemands && <Card>
          <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{me.role === "admin" ? "Demandas da equipe" : "Minhas demandas"}</h2><Button small variant="ghost" onClick={() => go("demandas")}>Abrir quadro</Button></div>
          {myDemands.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Nenhuma demanda aberta.</p>}
          <ul className="mt-3 grid gap-2">
            {myDemands.slice(0, 6).map((d) => (
              <li key={d._id} className="flex min-w-0 items-center justify-between gap-2 rounded-control border border-border p-3 text-sm">
                <span className="min-w-0 flex-1 truncate"><b>{d.title}</b>{d.clientName ? ` · ${d.clientName}` : ""}</span>
                <span className={`text-xs ${d.dueDate && d.dueDate < today ? "font-bold text-red-300" : "text-muted-foreground"}`}>{d.column}</span>
              </li>
            ))}
          </ul>
        </Card>}
      </div>
      {me.role === "admin" && <ImportBox />}
      <Timeline compact />
    </div>
  );
}

function Stat({ label, value, tone, onClick }: { label: string; value: number | undefined; tone?: "warn"; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="rounded-lg border border-border bg-card p-4 text-left sm:p-5 transition hover:border-primary/60">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold sm:text-3xl ${tone === "warn" && value ? "text-amber-300" : ""}`}>{value ?? "—"}</p>
    </button>
  );
}

function ImportBox() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function run() {
    setState("busy");
    setMsg("");
    try {
      const r = await api.importHub();
      setState("done");
      setMsg(
        `Copiados agora: ${r.clientes} clientes, ${r.projetos} projetos/mês, ${r.conteudos} conteúdos e ${r.briefing} itens de briefing. ` +
          `(Lidos no Hub: ${r.lidosDoHub.clientes} clientes e ${r.lidosDoHub.projetos} projetos.)`,
      );
    } catch (e) {
      setState("error");
      setMsg((e as Error).message);
    }
  }
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <p className="eyebrow">Migração</p>
      <h2 className="mt-1 text-lg font-bold">Trazer dados do Hub Humaniza</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Copia clientes, projetos/mês, roteiros, carrosséis, estáticos e briefings do Hub antigo. Nada é apagado lá, e o
        que já foi copiado não é duplicado.
      </p>
      <button
        onClick={run}
        disabled={state === "busy"}
        className="mt-3 rounded bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {state === "busy" ? "Copiando… (pode levar até 1 minuto)" : "Copiar dados do Hub"}
      </button>
      {msg && <p className={`mt-2 text-sm ${state === "error" ? "text-destructive" : "text-green-400"}`}>{msg}</p>}
    </div>
  );
}

/** Mostra uma senha gerada UMA vez, com botão de copiar e o texto pronto para mandar à pessoa. */
function PasswordCard({ name, email, password, phone, onClose }: { name: string; email: string; password: string; phone?: string; onClose: () => void }) {
  const [copied, setCopied] = useState("");
  const site = typeof window !== "undefined" ? window.location.origin : "";
  const message = `Olá, ${name.split(" ")[0]}! Seu acesso ao Portal Humaniza está pronto.\n\nEndereço: ${site}/login\nE-mail: ${email}${phone ? `\nOu entre com o telefone: ${phone}` : ""}\nSenha: ${password}\n\nDepois de entrar, você pode trocar a senha em “Trocar minha senha”.`;
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("");
      window.prompt("Copie:", text);
    }
  };
  return (
    <div className="grid gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4">
      <p className="text-sm font-semibold">Senha de {name} (aparece só agora: copie antes de fechar)</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-control bg-black/40 px-3 py-2 font-mono text-lg tracking-wider">{password}</code>
        <Button small onClick={() => copy(password, "senha")}>{copied === "senha" ? "Senha copiada ✓" : "Copiar senha"}</Button>
        <Button small variant="ghost" onClick={() => copy(message, "mensagem")}>{copied === "mensagem" ? "Mensagem copiada ✓" : "Copiar mensagem para enviar"}</Button>
        <Button small variant="ghost" onClick={onClose}>Fechar</Button>
      </div>
      <p className="text-xs text-muted-foreground">A senha não fica guardada no sistema. Se a pessoa perder, gere outra em “Gerar nova senha”.</p>
    </div>
  );
}

function AccessView({ me }: { me: Me }) {
  const owner = isOwner(me.email);
  const users = useLoad(api.users);
  const clients = useLoad(api.clients);
  const [form, setForm] = useState({ name: "", email: "", phone: "", role: "team", clientId: "", jobTitle: "", permission: "Operacional" });
  const [modules, setModules] = useState<TeamModule[]>(TEAM_MODULES.map((m) => m.id));
  const [teamClients, setTeamClients] = useState<string[]>([]);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [shown, setShown] = useState<{ name: string; email: string; password: string; phone?: string } | null>(null);
  const [busyRow, setBusyRow] = useState("");
  const [rowMsg, setRowMsg] = useState<{ id: string; text: string; error?: boolean } | null>(null);
  const clientName = (id: string | null) => clients.data?.find((c) => c._id === id)?.name ?? "";
  // A conta principal mexe em todos; os outros administradores mexem em equipe e clientes (e nos próprios dados).
  const canEdit = (u: User) => (u.owner ? owner : u.role !== "admin" || owner || u.email === me.email);
  const canRemove = (u: User) => !u.owner && u.email !== me.email && (u.role !== "admin" || owner);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setShown(null);
    try {
      const r = await api.grantAccess(form.role === "team" ? { ...form, modules, clientIds: teamClients } : form);
      if (r.password) {
        setShown({ name: form.name, email: r.email, password: r.password, phone: form.phone });
        setMsg("Acesso liberado.");
      } else {
        setMsg(`Acesso liberado, mas a senha não foi criada (${r.passwordMessage || "erro do Wix"}). Use “Enviar e-mail para criar senha” na lista abaixo.`);
      }
      setForm({ ...form, name: "", email: "", phone: "", jobTitle: "" });
      setTeamClients([]);
      users.reload();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function reset(u: { _id: string; name: string; email: string }) {
    if (!window.confirm(`Gerar uma senha nova para ${u.name}? A senha atual dele(a) deixa de funcionar.`)) return;
    setBusyRow(u._id);
    setRowMsg(null);
    try {
      const r = await api.resetPassword(u._id);
      setShown({ name: u.name, email: r.email, password: r.password, phone: u.phone ?? "" });
      window.scrollTo({ top: 0, behavior: "smooth" });
      users.reload();
    } catch (err) {
      setRowMsg({ id: u._id, text: err instanceof Error ? err.message : String(err), error: true });
    } finally {
      setBusyRow("");
    }
  }

  async function emailLink(u: { _id: string; name: string }) {
    setBusyRow(u._id);
    setRowMsg(null);
    try {
      const r = await api.sendPasswordEmail(u._id);
      setRowMsg({ id: u._id, text: `E-mail enviado para ${r.sentTo}. O link vale 3 horas.` });
    } catch (err) {
      setRowMsg({ id: u._id, text: err instanceof Error ? err.message : String(err), error: true });
    } finally {
      setBusyRow("");
    }
  }

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-bold">Acessos</h1>
        <p className="text-sm text-muted-foreground">
          Ao liberar, o sistema cria a senha da pessoa e mostra aqui para você copiar e enviar. Ela pode trocar depois em “Trocar minha senha”.
        </p>
      </div>
      {shown && <PasswordCard {...shown} onClose={() => setShown(null)} />}
      <form onSubmit={save} className="grid gap-3 rounded-lg border border-border bg-card p-5 sm:grid-cols-2">
        <Field label="Nome" value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
        <Field label="E-mail de login" value={form.email} onChange={(v) => setForm({ ...form, email: v })} type="email" required />
        <Field label="Telefone / WhatsApp (opcional: também serve para entrar)" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
        <label className="text-sm">
          Perfil
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mt-1 w-full rounded-control border border-border bg-secondary p-2">
            <option value="team">Equipe</option>
            <option value="client">Cliente</option>
            {owner && <option value="admin">Administrador</option>}
          </select>
        </label>
        {form.role === "client" ? (
          <label className="text-sm">
            Empresa
            <select required value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} className="mt-1 w-full rounded-control border border-border bg-secondary p-2">
              <option value="">Escolha…</option>
              {clients.data?.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <Field label="Função (ex.: Editor, Designer)" value={form.jobTitle} onChange={(v) => setForm({ ...form, jobTitle: v })} />
        )}
        {form.role === "team" && (
          <div className="sm:col-span-2">
            <TeamAccessPicker modules={modules} onModules={setModules} clientIds={teamClients} onClients={setTeamClients} clients={clients.data ?? []} />
          </div>
        )}
        <div className="flex items-center gap-3 sm:col-span-2">
          <button disabled={saving} className="rounded-control bg-primary px-4 py-2 font-semibold text-primary-foreground">
            {saving ? "Criando acesso e senha…" : "Liberar acesso e gerar senha"}
          </button>
          {msg && <span className="text-sm text-muted-foreground">{msg}</span>}
        </div>
      </form>
      {users.error && <p className="text-destructive">{users.error}</p>}
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="p-3">Nome</th>
              <th className="p-3">E-mail</th>
              <th className="p-3">Perfil</th>
              <th className="p-3">Vínculo</th>
              <th className="p-3">Senha e acesso</th>
            </tr>
          </thead>
          <tbody>
            {users.data?.map((u) => (
              <tr key={u._id} className="border-t border-border align-top">
                <td className="p-3">{u.name}{u.owner && <span className="ml-2 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">⭐ Conta principal</span>}{u.email === me.email && !u.owner && <span className="ml-2 text-[10px] text-muted-foreground">(você)</span>}</td>
                <td className="p-3">{u.email}{u.phone && <span className="block text-xs text-muted-foreground">📱 {u.phone.length === 11 ? `(${u.phone.slice(0, 2)}) ${u.phone.slice(2, 7)}-${u.phone.slice(7)}` : u.phone}</span>}</td>
                <td className="p-3">{ROLE_LABEL[u.role] ?? u.role}</td>
                <td className="p-3">
                  {u.role === "client" ? clientName(u.clientId) : u.jobTitle}
                  {u.role === "team" && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {(u.clientIds ?? []).length} cliente(s) · {(u.modules ?? []).length === TEAM_MODULES.length ? "todas as áreas da equipe" : `${(u.modules ?? []).length} de ${TEAM_MODULES.length} áreas`}
                    </p>
                  )}
                  {!u.active && <p className="mt-1 text-xs font-semibold text-red-300">Acesso bloqueado</p>}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-2">
                    {canEdit(u) && <Button small onClick={() => setEditingUser(u)}>Editar</Button>}
                    {canRemove(u) && (
                      <Button small variant={u.active ? "danger" : "green"} disabled={busyRow === u._id}
                        onClick={async () => {
                          if (u.active && !window.confirm(`Bloquear o acesso de ${u.name}? A pessoa não entra mais no sistema até você liberar de novo.`)) return;
                          setBusyRow(u._id);
                          try { await api.updateUser(u._id, { active: !u.active }); users.reload(); }
                          catch (err) { setRowMsg({ id: u._id, text: err instanceof Error ? err.message : String(err), error: true }); }
                          finally { setBusyRow(""); }
                        }}>
                        {u.active ? "Bloquear" : "Liberar de novo"}
                      </Button>
                    )}
                    {canRemove(u) && (
                      <Button small variant="danger" disabled={busyRow === u._id}
                        onClick={async () => {
                          if (!window.confirm(`Excluir o acesso de ${u.name} (${u.email})?\n\nA pessoa sai da lista e não entra mais no sistema. O que ela fez continua no histórico. Se precisar, dá para liberar de novo depois.`)) return;
                          setBusyRow(u._id);
                          try { await api.deleteUser(u._id); setMsg(`Acesso de ${u.name} excluído.`); users.reload(); }
                          catch (err) { setRowMsg({ id: u._id, text: err instanceof Error ? err.message : String(err), error: true }); }
                          finally { setBusyRow(""); }
                        }}>
                        Excluir
                      </Button>
                    )}
                    {!canEdit(u) && <span className="self-center text-xs text-muted-foreground">{u.owner ? "Só a própria conta principal edita." : "Só a conta principal mexe em administradores."}</span>}
                    {canEdit(u) && <>
                    <Button small variant="ghost" disabled={busyRow === u._id} onClick={() => reset(u)}>
                      {busyRow === u._id ? "Aguarde…" : "Gerar nova senha"}
                    </Button>
                    <Button small variant="ghost" disabled={busyRow === u._id} onClick={() => emailLink(u)}>
                      Enviar e-mail para criar senha
                    </Button>
                    </>}
                  </div>
                  {u.passwordSetAt && (
                    <p className="mt-1 text-xs text-muted-foreground">Última senha gerada: {new Date(u.passwordSetAt).toLocaleString("pt-BR")}</p>
                  )}
                  {rowMsg?.id === u._id && <p className={`mt-1 text-xs ${rowMsg.error ? "text-destructive" : "text-green-400"}`}>{rowMsg.text}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editingUser && (
        <EditAccess me={me} user={editingUser} clients={clients.data ?? []} onClose={() => setEditingUser(null)}
          onSaved={() => { setEditingUser(null); users.reload(); }} />
      )}
    </div>
  );
}

/** Escolha das áreas e dos clientes de uma pessoa da equipe. */
function TeamAccessPicker({ modules, onModules, clientIds, onClients, clients }: {
  modules: TeamModule[]; onModules: (m: TeamModule[]) => void; clientIds: string[]; onClients: (ids: string[]) => void; clients: { _id: string; name: string; status?: string | null }[];
}) {
  const toggle = <T,>(list: T[], v: T, on: boolean) => (on ? [...list, v] : list.filter((x) => x !== v));
  return (
    <div className="grid gap-4 rounded-control border border-border p-4 md:grid-cols-2">
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">O que pode acessar</p>
          <button type="button" className="text-xs text-[#c9c7ff] underline" onClick={() => onModules(modules.length === TEAM_MODULES.length ? [] : TEAM_MODULES.map((m) => m.id))}>
            {modules.length === TEAM_MODULES.length ? "Desmarcar tudo" : "Marcar tudo"}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">Orçamentos, Acessos, Equipe e conexões nunca aparecem para a equipe.</p>
        <div className="mt-2 grid gap-2">
          {TEAM_MODULES.map((m) => (
            <label key={m.id} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={modules.includes(m.id)} onChange={(e) => onModules(toggle(modules, m.id, e.target.checked))} />
              <span><b>{m.label}</b><br /><span className="text-xs text-muted-foreground">{m.hint}</span></span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="font-semibold">Clientes que atende</p>
          <button type="button" className="text-xs text-[#c9c7ff] underline" onClick={() => onClients(clientIds.length === clients.length ? [] : clients.map((c) => c._id))}>
            {clientIds.length === clients.length ? "Desmarcar todos" : "Marcar todos"}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">A pessoa só vê os clientes marcados.</p>
        <div className="mt-2 grid max-h-72 gap-1 overflow-y-auto pr-1">
          {clients.map((c) => (
            <label key={c._id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={clientIds.includes(c._id)} onChange={(e) => onClients(toggle(clientIds, c._id, e.target.checked))} />
              {c.name}
            </label>
          ))}
          {clients.length === 0 && <p className="text-sm text-muted-foreground">Nenhum cliente cadastrado.</p>}
        </div>
      </div>
    </div>
  );
}

function EditAccess({ me, user, clients, onClose, onSaved }: { me: Me; user: User; clients: { _id: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const owner = isOwner(me.email);
  const self = user.email === me.email;
  const [name, setName] = useState(user.name ?? "");
  const [role, setRole] = useState<Role>(user.role);
  const [clientId, setClientId] = useState(user.clientId ?? "");
  const [modules, setModules] = useState<TeamModule[]>(user.modules?.length ? user.modules : TEAM_MODULES.map((m) => m.id));
  const [clientIds, setClientIds] = useState<string[]>(user.clientIds ?? []);
  const [jobTitle, setJobTitle] = useState(user.jobTitle ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const roleLocked = !!user.owner || self;
  async function save() {
    setBusy(true);
    setErr("");
    try {
      await api.updateUser(user._id, {
        name, jobTitle, phone,
        ...(roleLocked ? {} : { role }),
        ...(role === "client" ? { clientId } : {}),
        ...(role === "team" ? { modules, clientIds } : {}),
      });
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal wide title={`Editar acesso de ${user.name}`} onClose={onClose}>
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome" value={name} onChange={setName} />
          <label className="text-sm"><span className="text-muted-foreground">E-mail de login</span>
            <input value={user.email} disabled className="mt-1 w-full rounded-control border border-border bg-secondary/50 p-2 text-muted-foreground" />
            <span className="mt-1 block text-[11px] text-muted-foreground">Para trocar o e-mail: exclua este acesso e libere de novo com o e-mail novo.</span>
          </label>
          <Field label="Telefone / WhatsApp (também serve para entrar)" value={phone} onChange={setPhone} />
          <label className="text-sm">
            Perfil
            <select value={role} disabled={roleLocked} onChange={(e) => setRole(e.target.value as Role)} className="mt-1 w-full rounded-control border border-border bg-secondary p-2 disabled:opacity-60">
              <option value="team">Equipe</option>
              <option value="client">Cliente</option>
              {(owner || user.role === "admin") && <option value="admin">Administrador</option>}
            </select>
            {roleLocked && <span className="mt-1 block text-[11px] text-muted-foreground">{user.owner ? "A conta principal é sempre administrador." : "Você não muda o seu próprio perfil."}</span>}
          </label>
          {role === "client" ? (
            <label className="text-sm">
              Empresa
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="mt-1 w-full rounded-control border border-border bg-secondary p-2">
                <option value="">Escolha…</option>
                {clients.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </label>
          ) : (
            <Field label="Função (ex.: Sócio, Editor, Designer)" value={jobTitle} onChange={setJobTitle} />
          )}
        </div>
        {role === "team" && <TeamAccessPicker modules={modules} onModules={setModules} clientIds={clientIds} onClients={setClientIds} clients={clients} />}
        {role === "admin" && <p className="rounded-control bg-secondary p-3 text-xs text-muted-foreground">Administrador vê e mexe em tudo: todos os clientes, orçamentos, acessos e conexões.</p>}
        {err && <p className="text-sm text-destructive">{err}</p>}
        <div className="flex gap-2">
          <Button onClick={save} disabled={busy || !name.trim() || (role === "client" && !clientId)}>{busy ? "Salvando…" : "Salvar"}</Button>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        </div>
        <p className="text-xs text-muted-foreground">Vale no próximo carregamento da página da pessoa.</p>
      </div>
    </Modal>
  );
}

/** Qualquer perfil troca a própria senha. */
function MyPasswordButton() {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "ok" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return (setState("error"), setMsg("Use pelo menos 8 caracteres."));
    if (pw !== pw2) return (setState("error"), setMsg("As duas senhas não são iguais."));
    setState("busy");
    setMsg("");
    try {
      await api.changeMyPassword(pw);
      setState("ok");
      setMsg("Senha trocada. Use a nova senha no próximo login.");
      setPw("");
      setPw2("");
    } catch (err) {
      setState("error");
      setMsg(err instanceof Error ? err.message : String(err));
    }
  }
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setState("idle"); setMsg(""); }} className="mt-2 text-xs text-[#c9c7ff] underline">
        Trocar minha senha
      </button>
      {open && (
        <Modal title="Trocar minha senha" onClose={() => setOpen(false)}>
          <form onSubmit={save} className="grid gap-3">
            <Field label="Nova senha (mínimo 8 caracteres)" type={showPw ? "text" : "password"} value={pw} onChange={setPw} required />
            <Field label="Repita a nova senha" type={showPw ? "text" : "password"} value={pw2} onChange={setPw2} required />
            <label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} /> Mostrar senha</label>
            {msg && <p className={`text-sm ${state === "error" ? "text-destructive" : "text-green-400"}`}>{msg}</p>}
            <div className="flex gap-2">
              <Button type="submit" disabled={state === "busy"}>{state === "busy" ? "Salvando…" : "Salvar nova senha"}</Button>
              <Button variant="ghost" onClick={() => setOpen(false)}>Fechar</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function Timeline({ compact = false }: { compact?: boolean }) {
  const { data, error } = useLoad(api.activity);
  const list = compact ? data?.slice(0, 8) : data;
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <h2 className="text-lg font-bold">{compact ? "Últimas atualizações" : "Histórico"}</h2>
      {error && <p className="mt-2 text-destructive">{error}</p>}
      {data && data.length === 0 && <p className="mt-2 text-muted-foreground">Nenhuma atualização ainda.</p>}
      <ol className="mt-4 grid gap-3 border-l-2 border-primary pl-4">
        {list?.map((a) => (
          <li key={a._id}>
            <p className="text-sm">{a.description}</p>
            <p className="text-xs text-muted-foreground">
              {a.when ? new Date(a.when).toLocaleString("pt-BR") : ""} · {a.actorName}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

