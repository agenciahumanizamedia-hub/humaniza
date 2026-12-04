import { createContext, useContext, useState, type ReactNode } from "react";
import { api, type Client, type Me } from "./api";

/* O que o cliente vê nos resultados: a equipe esconde ou mostra cada bloco (👁). Fica salvo no
   cliente e vale para a tela do cliente e para o PDF. "Ver como o cliente" mostra a tela como ele vê. */

type Vis = { staff: boolean; preview: boolean; hidden: Set<string>; toggle: (id: string) => void; setPreview: (v: boolean) => void; saving: boolean; error: string };
const Ctx = createContext<Vis | null>(null);

export function VisibilityProvider({ me, client, children }: { me: Me; client: Client; children: ReactNode }) {
  const staff = me.role !== "client";
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(client.resultsHidden ?? []));
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const toggle = async (id: string) => {
    const next = new Set(hidden);
    next.has(id) ? next.delete(id) : next.add(id);
    const before = hidden;
    setHidden(next); setSaving(true); setError("");
    try { await api.saveResultsHidden(client._id, [...next]); }
    catch (e) { setHidden(before); setError(e instanceof Error ? e.message : String(e)); }
    finally { setSaving(false); }
  };
  return <Ctx.Provider value={{ staff, preview, hidden, toggle, setPreview, saving, error }}>{children}</Ctx.Provider>;
}

export function useVis() {
  const v = useContext(Ctx);
  const hidden = v?.hidden ?? new Set<string>();
  /** true quando o bloco não deve aparecer (cliente, “ver como o cliente” ou PDF). */
  const off = (id: string) => hidden.has(id);
  return { ...v, hidden, off, editing: !!v?.staff && !v?.preview };
}

/** Envolve um bloco de resultado. Cliente: some se estiver oculto. Equipe: mostra com o botão 👁. */
export function Show({ id, label, children, className = "", corner = "top" }: { id: string; label: string; children: ReactNode; className?: string; corner?: "top" | "inline" }) {
  const v = useContext(Ctx);
  if (!v) return <>{children}</>;
  const isHidden = v.hidden.has(id);
  if (!v.staff || v.preview) return isHidden ? null : <>{children}</>;
  const btn = (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); v.toggle(id); }}
      title={isHidden ? `“${label}” está oculto para o cliente. Clique para mostrar.` : `“${label}” aparece para o cliente. Clique para ocultar.`}
      className={`no-print z-10 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow ring-1 transition ${isHidden ? "bg-amber-500 text-black ring-amber-300" : "bg-black/70 text-white/80 ring-white/15 hover:bg-black/90"} ${corner === "top" ? "absolute right-2 top-2" : "ml-2 align-middle"}`}
    >
      {isHidden ? "🙈 Oculto" : "👁"}
    </button>
  );
  if (corner === "inline") return <span className={`${isHidden ? "opacity-40" : ""} ${className}`}>{children}{btn}</span>;
  return (
    <div className={`relative ${className}`}>
      <div className={`h-full ${isHidden ? "opacity-35 grayscale" : ""}`}>{children}</div>
      {btn}
    </div>
  );
}

/** Faixa no topo das abas de resultado (só equipe): explica o 👁 e liga o “Ver como o cliente”. */
export function VisibilityBar() {
  const v = useContext(Ctx);
  if (!v?.staff) return null;
  const n = v.hidden.size;
  return (
    <div className={`no-print flex flex-wrap items-center justify-between gap-2 rounded-control border p-2.5 text-xs ${v.preview ? "border-emerald-400/40 bg-emerald-400/5" : "border-border bg-secondary/60"}`}>
      <span className="text-muted-foreground">
        {v.preview
          ? <>👀 <b className="text-foreground">Você está vendo como o cliente vê.</b> Blocos ocultos não aparecem (nem no PDF).</>
          : <>👁 Você escolhe o que o cliente vê: clique no olho de cada bloco para ocultar ou mostrar. {n > 0 && <b className="text-amber-300">{n} {n === 1 ? "item oculto" : "itens ocultos"} para este cliente.</b>}</>}
        {v.saving && " Salvando…"}{v.error && <span className="text-red-300"> {v.error}</span>}
      </span>
      <button type="button" onClick={() => v.setPreview(!v.preview)} className={`rounded-full px-3 py-1 font-semibold ring-1 ${v.preview ? "bg-emerald-400 text-black ring-emerald-300" : "bg-transparent text-foreground ring-border hover:bg-white/5"}`}>
        {v.preview ? "Voltar a editar" : "Ver como o cliente"}
      </button>
    </div>
  );
}
