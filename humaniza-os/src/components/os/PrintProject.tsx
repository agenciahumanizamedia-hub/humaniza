import { useEffect, useState } from "react";
import type { Client, Content, Me, Project } from "./api";
import { Button, Modal, RichView, TYPE_SHORT, brDate } from "./ui";
import { MediaPlanPrint, planHasContent } from "./MediaPlan";

/**
 * Versão de impressão do projeto: folha branca, organizada para mandar ao cliente.
 * Fica escondida na tela e só aparece no PDF (veja .print-doc em global.css).
 */
export type PrintSel = { capa: boolean; planejamento: boolean; midia: boolean; roteiros: boolean; calendario: boolean; aprovacao: boolean; umPorPagina: boolean };

const BLOCKS: [string, string][] = [["macro", "Visão macro"], ["editorial", "Linha editorial"], ["themes", "Temas do mês"], ["creative", "Direção criativa"]];
const WEEKDAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const FORMAT_LONG: Record<string, string> = { roteiro: "Reels / Roteiro", carrossel: "Carrossel", estatico: "Estático" };

function fieldsFor(type: string): [string, string][] {
  if (type === "carrossel") return [["objetivo", "Objetivo"], ["slides", "Slides"], ["legenda", "Legenda"], ["cta", "Chamada (CTA)"]];
  if (type === "estatico") return [["mensagem", "Mensagem principal"], ["legenda", "Legenda"], ["cta", "Chamada (CTA)"]];
  // Na impressão o gancho abre o roteiro: é o que se lê (e grava) primeiro, antes do briefing do objetivo.
  return [["gancho", "Gancho"], ["objetivo", "Objetivo"], ["desenvolvimento", "Desenvolvimento / cenas"], ["legenda", "Legenda"], ["cta", "Chamada (CTA)"]];
}
const hasText = (html?: string) => !!(html ?? "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
const weekday = (d: string) => { const t = new Date(`${d.slice(0, 10)}T12:00:00`); return isNaN(+t) ? "" : WEEKDAY[t.getDay()]; };

/** O que cada pessoa pode ver (o cliente só vê etapas liberadas). */
export function available(me: Me, p: Project) {
  const staff = me.role !== "client";
  const planejamento = !!p.strategic && BLOCKS.some(([k]) => hasText(p.strategic?.[k]));
  const roteiros = staff || !!(p.productionStatus && p.productionStatus !== "Bloqueado");
  const calendario = !!p.calendar;
  const aprovacao = staff ? !!p.approvalNotes?.trim() : !!(p.approvalStatus && p.approvalStatus !== "Bloqueado" && p.approvalNotes?.trim());
  const midia = planHasContent(p.mediaPlan);
  return { planejamento, midia, roteiros, calendario, aprovacao };
}

export function defaultSel(me: Me, p: Project): PrintSel {
  const a = available(me, p);
  // Plano de mídia só vem marcado se já foi enviado ao cliente.
  return { capa: true, planejamento: a.planejamento, midia: a.midia && !!p.mediaPlan?.sendToClient, roteiros: a.roteiros, calendario: a.calendario, aprovacao: a.aprovacao, umPorPagina: false };
}

/** Botão "Imprimir / PDF": escolhe o que entra e abre a impressão do navegador. */
export function PrintButton({ me, p, client, sel, setSel }: { me: Me; p: Project; client: Client; sel: PrintSel; setSel: (s: PrintSel) => void }) {
  const [open, setOpen] = useState(false);
  const a = available(me, p);
  const opts: [keyof PrintSel, string, boolean][] = [
    ["capa", "Capa com resumo do mês", true],
    ["planejamento", "01 Planejamento estratégico (visão macro, linha editorial, temas, direção criativa)", a.planejamento],
    ["midia", `Plano de mídia (tráfego pago)${a.midia && !p.mediaPlan?.sendToClient ? " · 🔒 ainda não foi enviado ao cliente" : ""}`, a.midia],
    ["roteiros", "02 Roteiros e conteúdos", a.roteiros],
    ["calendario", "03 Calendário editorial", a.calendario],
    ["aprovacao", "04 Observações da aprovação", a.aprovacao],
  ];
  const go = () => {
    setOpen(false);
    const old = document.title;
    document.title = `${client.name} - Projeto ${p.period}`; // vira o nome do arquivo PDF
    const back = () => { document.title = old; window.removeEventListener("afterprint", back); };
    window.addEventListener("afterprint", back);
    setTimeout(() => window.print(), 150);
  };
  return (
    <>
      <Button variant="ghost" small onClick={() => setOpen(true)}>Imprimir / PDF</Button>
      {open && (
        <Modal title="O que vai no PDF?" onClose={() => setOpen(false)}>
          <div className="grid gap-3">
            {opts.map(([k, label, ok]) => (
              <label key={k} className={`flex items-start gap-2 text-sm ${ok ? "" : "opacity-40"}`}>
                <input type="checkbox" className="mt-0.5" disabled={!ok} checked={ok && !!sel[k]} onChange={(e) => setSel({ ...sel, [k]: e.target.checked })} />
                <span>{label}{!ok && " — ainda vazio"}</span>
              </label>
            ))}
            {sel.roteiros && a.roteiros && (
              <label className="ml-6 flex items-start gap-2 text-sm text-muted-foreground">
                <input type="checkbox" className="mt-0.5" checked={sel.umPorPagina} onChange={(e) => setSel({ ...sel, umPorPagina: e.target.checked })} />
                <span>Cada roteiro em uma página separada</span>
              </label>
            )}
            <p className="rounded-control bg-secondary p-3 text-xs text-muted-foreground">
              Na tela de impressão, escolha <b className="text-foreground">Salvar como PDF</b>. Se aparecer endereço do site ou data no topo das folhas,
              desmarque <b className="text-foreground">Cabeçalhos e rodapés</b> em "Mais configurações".
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button onClick={go}>Gerar PDF</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

export function PrintProject({ me, p, client, contents, color, sel }: { me: Me; p: Project; client: Client; contents: Content[]; color: string; sel: PrintSel }) {
  const a = available(me, p);
  const show = { planejamento: sel.planejamento && a.planejamento, midia: !!sel.midia && a.midia, roteiros: sel.roteiros && a.roteiros, calendario: sel.calendario && a.calendario, aprovacao: sel.aprovacao && a.aprovacao };
  const ordered = [...contents].sort((x, y) => (x.postDate || "9999").localeCompare(y.postDate || "9999") || (x.order ?? 0) - (y.order ?? 0));
  const dated = ordered.filter((c) => c.postDate);
  const count = (t: string) => contents.filter((c) => c.type === t).length;
  const sections: string[] = [];
  if (show.planejamento) sections.push("Planejamento estratégico");
  if (show.midia) sections.push("Plano de mídia");
  if (show.roteiros) sections.push("Roteiros e conteúdos");
  if (show.calendario) sections.push("Calendário editorial");
  if (show.aprovacao) sections.push("Observações da aprovação");
  const [today, setToday] = useState("");
  useEffect(() => setToday(new Date().toLocaleDateString("pt-BR")), []);
  const num = (n: number) => String(n).padStart(2, "0");
  let s = 0;

  return (
    <div className="print-doc" style={{ ["--brand" as any]: color }}>
      {sel.capa && (
        <section className="pd-cover">
          <div className="pd-band" />
          <div className="pd-cover-body">
            {client.logoUrl ? <img src={client.logoUrl} alt="" className="pd-logo" /> : <div className="pd-logo pd-logo-txt">{client.name.slice(0, 2).toUpperCase()}</div>}
            <p className="pd-eyebrow">Planejamento de conteúdo</p>
            <h1 className="pd-title">{client.name}</h1>
            <p className="pd-period">Projeto {p.period}</p>

            <div className="pd-stats">
              <div><b>{contents.length}</b><span>conteúdos</span></div>
              <div><b>{count("roteiro")}</b><span>Reels</span></div>
              <div><b>{count("carrossel")}</b><span>Carrosséis</span></div>
              <div><b>{count("estatico")}</b><span>Estáticos</span></div>
            </div>
            {dated.length > 0 && <p className="pd-muted">Postagens de {brDate(dated[0].postDate)} a {brDate(dated[dated.length - 1].postDate)}</p>}

            {sections.length > 0 && (
              <div className="pd-index">
                <p className="pd-eyebrow">Neste documento</p>
                <ol>{sections.map((t, i) => <li key={t}><span>{num(i + 1)}</span>{t}</li>)}</ol>
              </div>
            )}
          </div>
          <p className="pd-foot">Agência Humaniza · Humaniza Studio{today ? ` · gerado em ${today}` : ""}</p>
        </section>
      )}

      {show.planejamento && (
        <section className="pd-section">
          <SectionHead n={num(++s)} title="Planejamento estratégico" client={client.name} period={p.period} />
          {BLOCKS.filter(([k]) => hasText(p.strategic?.[k])).map(([k, label]) => (
            <div key={k} className="pd-block">
              <h3>{label}</h3>
              <RichView html={p.strategic?.[k] ?? ""} />
            </div>
          ))}
        </section>
      )}

      {show.midia && p.mediaPlan && (
        <section className="pd-section">
          <SectionHead n={num(++s)} title="Plano de mídia" client={client.name} period={p.period} />
          <MediaPlanPrint plan={p.mediaPlan} />
        </section>
      )}

      {show.roteiros && (
        <section className="pd-section">
          <SectionHead n={num(++s)} title="Roteiros e conteúdos" client={client.name} period={p.period} sub={`${contents.length} conteúdos, em ordem de postagem`} />
          {ordered.map((c, i) => (
            <article key={c._id} className={`pd-item ${sel.umPorPagina && i > 0 ? "pd-newpage" : ""}`}>
              <div className="pd-ihead">
                <span className="pd-num">{i + 1}</span>
                <div>
                  <p className="pd-meta">{FORMAT_LONG[c.type] ?? c.type} · {c.postDate ? `${brDate(c.postDate)} (${weekday(c.postDate)})` : "sem data definida"}{c.week ? ` · ${c.week}` : ""}</p>
                  <h3>{c.title || "Sem tema"}</h3>
                </div>
              </div>
              {fieldsFor(c.type).filter(([k]) => hasText(c.fields?.[k])).map(([k, label]) => (
                <div key={k} className="pd-field">
                  <p className="pd-label">{label}</p>
                  <RichView html={c.fields?.[k] ?? ""} />
                </div>
              ))}
              {dateNote(c) && <p className="pd-field pd-note">{dateNote(c)!.icon} {dateNote(c)!.text}</p>}
              {(c.images ?? []).length > 0 && <div className="pd-imgs">{(c.images ?? []).map((u) => <img key={u} src={u} alt="" />)}</div>}
              {c.referenceLink && <p className="pd-field pd-muted">Referência: {c.referenceLink}</p>}
            </article>
          ))}
          {!contents.length && <p className="pd-muted">Nenhum conteúdo neste projeto ainda.</p>}
        </section>
      )}

      {show.calendario && (
        <section className="pd-section">
          <SectionHead n={num(++s)} title="Calendário editorial" client={client.name} period={p.period} />
          {dated.length ? (
            <table className="pd-table">
              <thead><tr><th>Data</th><th>Dia</th><th>Formato</th><th>Tema</th><th>Observação</th></tr></thead>
              <tbody>
                {dated.map((c) => (
                  <tr key={c._id}><td className="pd-nowrap"><b>{brDate(c.postDate)}</b></td><td>{weekday(c.postDate)}</td><td>{TYPE_SHORT[c.type] ?? c.type}</td><td>{c.title || "—"}</td><td className="pd-muted">{dateNote(c)?.text ?? ""}</td></tr>
                ))}
              </tbody>
            </table>
          ) : <p className="pd-muted">Nenhum conteúdo com data de postagem.</p>}
          {hasText(p.calendar?.content) && (
            <div className="pd-block"><h3>Observações do calendário</h3><RichView html={p.calendar!.content} /></div>
          )}
        </section>
      )}

      {show.aprovacao && (
        <section className="pd-section">
          <SectionHead n={num(++s)} title="Observações da aprovação" client={client.name} period={p.period} />
          <p className="pd-pre">{p.approvalNotes}</p>
        </section>
      )}
    </div>
  );
}

function SectionHead({ n, title, client, period, sub }: { n: string; title: string; client: string; period: string; sub?: string }) {
  return (
    <div className="pd-head">
      <p className="pd-eyebrow">{client} · Projeto {period}</p>
      <h2><span>{n}</span>{title}</h2>
      {sub && <p className="pd-muted">{sub}</p>}
    </div>
  );
}

/** O que aconteceu na data do conteúdo (mostrado ao cliente na tela, no calendário e no PDF). */
export function dateNote(c: Content): { icon: string; text: string; tone: "red" | "amber" | "blue" } | null {
  const fmt = (d: string) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "");
  if (c.clientApproval === "Reprovado" || c.status === "Não será postado")
    return { icon: "✖", tone: "red", text: `Sem post${c.postDate ? ` em ${fmt(c.postDate)}` : ""}: o cliente reprovou este conteúdo${c.clientNote ? ` — “${c.clientNote}”` : ""}.` };
  if (c.occurrence?.kind) return { icon: "📝", tone: "blue", text: `${c.occurrence.kind}${c.occurrence.note ? `: ${c.occurrence.note}` : ""}.` };
  const today = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  if (c.postDate && c.postDate < today && c.clientApproval !== "Aprovado" && !["Postado", "Agendado"].includes(c.status))
    return { icon: "⏳", tone: "amber", text: `A data ${fmt(c.postDate)} passou sem a aprovação do cliente; o conteúdo não subiu no dia previsto.` };
  return null;
}
