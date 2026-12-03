import { useEffect, useState } from "react";
import { api, type Client, type GoogleStatus, type TiktokStatus } from "./api";
import { Button, ErrorText, Modal, Select, brDate } from "./ui";

/** Campo de texto sem preenchimento automático do navegador (evita colar e-mail/senha salvos). */
function Plain({ label, value, onChange, placeholder, className = "", name }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; className?: string; name: string }) {
  return (
    <label className={`text-sm ${className}`}><span className="text-muted-foreground">{label}</span>
      <input name={name} autoComplete="off" data-lpignore="true" data-1p-ignore spellCheck={false} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-control border border-border bg-secondary p-2" />
    </label>
  );
}

/** Conexões automáticas com o Google (Ads + Analytics) e o TikTok (conta + Ads). Admin. */
export function ExternalConnections({ client, onClose, onDone }: { client: Client; onClose: () => void; onDone: () => void }) {
  const integ = client.integrations ?? {};
  const [g, setG] = useState<GoogleStatus | null>(null);
  const [t, setT] = useState<TiktokStatus | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [gApp, setGApp] = useState({ clientId: "", clientSecret: "", developerToken: "", loginCustomerId: "" });
  const [tApp, setTApp] = useState({ appId: "", secret: "", accountAuthUrl: "" });
  const [sel, setSel] = useState({
    googleAdsId: integ.googleAdsId ?? "", gaPropertyId: integ.gaPropertyId ?? "", googleLoginCustomerId: integ.googleLoginCustomerId ?? "",
    tiktokAdvertiserId: integ.tiktokAdvertiserId ?? "",
  });
  const load = async () => {
    try {
      const [gs, ts] = await Promise.all([api.googleStatus(true), api.tiktokStatus(client._id, true)]);
      setG(gs); setT(ts);
      setGApp((a) => ({ ...a, clientId: gs.app.clientId, loginCustomerId: gs.app.loginCustomerId }));
      setTApp((a) => ({ ...a, appId: ts.app.appId, accountAuthUrl: ts.app.accountAuthUrl }));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  useEffect(() => { load(); }, []);
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setErr(""); try { await fn(); } catch (x) { setErr(x instanceof Error ? x.message : String(x)); } finally { setBusy(false); } };
  const back = `/painel#/cliente/${client._id}`;
  const adsOpt = g?.assets?.adsAccounts ?? [];
  const gaOpt = g?.assets?.properties ?? [];
  const ttOpt = t?.advertisers ?? [];
  const step = "rounded-control border border-border p-4";
  const ok = (on: boolean, yes: string, no: string) => <p className={`mt-1 text-sm ${on ? "text-emerald-300" : "text-amber-300"}`}>{on ? `✓ ${yes}` : no}</p>;

  return (
    <Modal wide title={`Conexões Google e TikTok — ${client.name}`} onClose={onClose}>
      <div className="grid gap-5">
        <p className="text-sm text-muted-foreground">Com a conexão ativa, os números do Google Ads, do site (Google Analytics), do TikTok e do TikTok Ads entram sozinhos todo dia. Sem conexão, a equipe lança à mão nas abas do cliente. As duas formas convivem.</p>

        {/* ---------------- GOOGLE ---------------- */}
        <h3 className="text-lg font-bold">🔎 Google (Google Ads e site)</h3>
        <section className={step}>
          <p className="font-semibold">1. Cadastro do sistema no Google <span className="text-xs font-normal text-muted-foreground">(uma vez só, vale para todos os clientes)</span></p>
          <ol className="mt-2 grid list-decimal gap-1 pl-5 text-xs text-muted-foreground">
            <li>Em <b className="text-foreground">console.cloud.google.com</b>, com o e-mail da agência, crie o projeto <i>Humaniza Studio</i>.</li>
            <li>Em <i>APIs e serviços → Biblioteca</i>, ative: <b className="text-foreground">Google Ads API</b>, <b className="text-foreground">Google Analytics Data API</b> e <b className="text-foreground">Google Analytics Admin API</b>.</li>
            <li>Em <i>Tela de consentimento OAuth</i>: tipo <i>Externo</i>, nome Humaniza Studio, seu e-mail. Depois clique em <i>Publicar aplicativo</i> (senão a conexão cai a cada 7 dias).</li>
            <li>Em <i>Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web</i>, em <i>URIs de redirecionamento autorizados</i> cole:</li>
          </ol>
          <code className="mt-1 block break-all rounded bg-secondary p-2 text-xs">{g?.redirectUri ?? "…"}</code>
          <p className="mt-2 text-xs text-muted-foreground">O Google mostra o <b>ID do cliente</b> e a <b>Chave secreta</b>. Cole abaixo (a chave fica só no servidor). Na página da Google Ads API, peça o acesso à API se o Google pedir.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Plain name="hz-google-oauth-id" label="ID do cliente OAuth" value={gApp.clientId} onChange={(v) => setGApp({ ...gApp, clientId: v })} placeholder="…apps.googleusercontent.com" />
            <label className="text-sm"><span className="text-muted-foreground">Chave secreta {g?.app.hasSecret && "(já salva)"}</span>
              <input name="hz-secret" data-lpignore="true" data-1p-ignore type="password" autoComplete="new-password" value={gApp.clientSecret} onChange={(e) => setGApp({ ...gApp, clientSecret: e.target.value })} placeholder={g?.app.hasSecret ? "•••••• (manter)" : ""} className="mt-1 w-full rounded-control border border-border bg-secondary p-2" /></label>
          </div>
          <details className="mt-2 text-xs text-muted-foreground">
            <summary className="cursor-pointer">Opcional: token de desenvolvedor e conta de administrador (MCC)</summary>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className="text-sm"><span className="text-muted-foreground">Token de desenvolvedor {g?.app.hasDeveloperToken && "(já salvo)"}</span>
                <input name="hz-secret" data-lpignore="true" data-1p-ignore type="password" autoComplete="new-password" value={gApp.developerToken} onChange={(e) => setGApp({ ...gApp, developerToken: e.target.value })} placeholder="Só se o Google pedir" className="mt-1 w-full rounded-control border border-border bg-secondary p-2" /></label>
              <Plain name="hz-google-mcc" label="ID da conta de administrador (MCC)" value={gApp.loginCustomerId} onChange={(v) => setGApp({ ...gApp, loginCustomerId: v })} placeholder="Só se usar MCC: 123-456-7890" />
            </div>
          </details>
          <div className="mt-2 flex justify-end"><Button small disabled={busy || !gApp.clientId} onClick={() => run(async () => { await api.saveGoogleApp(gApp); setGApp({ ...gApp, clientSecret: "", developerToken: "" }); setMsg("Cadastro do Google salvo."); await load(); })}>Salvar cadastro do Google</Button></div>
        </section>

        <section className={step}>
          <p className="font-semibold">2. Conectar o e-mail da agência <span className="text-xs font-normal text-muted-foreground">(uma vez só)</span></p>
          {ok(!!g?.connected, `Conectado como ${g?.email || "conta da agência"}${g?.savedAt ? ` em ${brDate(g.savedAt)}` : ""}`, "Ainda não conectado.")}
          <p className="mt-1 text-xs text-muted-foreground">Entre com o e-mail que os clientes liberaram. Se aparecer “app não verificado”, clique em <i>Avançado → Acessar Humaniza Studio</i> (o app é só da agência). Só leitura.</p>
          <div className="mt-2"><a href={`/api/google/conectar?voltar=${encodeURIComponent(back)}`} className={`inline-block rounded-control bg-white px-4 py-2 text-sm font-semibold text-[#1f1f1f] ${!g?.app.hasSecret ? "pointer-events-none opacity-50" : ""}`}>Conectar com Google</a></div>
        </section>

        <section className={step}>
          <p className="font-semibold">3. Contas Google da {client.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">O cliente precisa ter adicionado o e-mail da agência: no Google Ads (<i>Administrador → Acesso e segurança</i>, “Somente leitura”) e no Analytics (<i>Administrador → Gerenciamento de acesso à propriedade</i>, “Leitor”). Depois disso a conta aparece aqui.</p>
          {!g?.connected ? <p className="mt-2 text-sm text-muted-foreground">Conecte primeiro (passo 2).</p> : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Select label="Conta do Google Ads" value={sel.googleAdsId} onChange={(v) => setSel({ ...sel, googleAdsId: v })}
                options={[{ value: "", label: "Nenhuma (lançar à mão)" }, ...adsOpt.filter((o) => !o.manager).map((o) => ({ value: o.id, label: `${o.name} · ${o.id.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3")}` }))]} />
              <Select label="Site: propriedade do Google Analytics" value={sel.gaPropertyId} onChange={(v) => setSel({ ...sel, gaPropertyId: v })}
                options={[{ value: "", label: "Nenhuma (lançar à mão)" }, ...gaOpt.map((o) => ({ value: o.id, label: `${o.name} (${o.account})` }))]} />
              {(g.assets?.errors ?? []).map((e, i) => <p key={i} className="text-xs text-amber-300 sm:col-span-2">{e}</p>)}
              {!adsOpt.length && !gaOpt.length && <p className="text-xs text-muted-foreground sm:col-span-2">Nenhuma conta visível ainda. Confira se o cliente adicionou o e-mail {g.email} no Google Ads e no Analytics.</p>}
            </div>
          )}
        </section>

        {/* ---------------- TIKTOK ---------------- */}
        <h3 className="mt-2 text-lg font-bold">🎵 TikTok (perfil e anúncios)</h3>
        <section className={step}>
          <p className="font-semibold">1. App da agência no TikTok for Business <span className="text-xs font-normal text-muted-foreground">(uma vez só)</span></p>
          <ol className="mt-2 grid list-decimal gap-1 pl-5 text-xs text-muted-foreground">
            <li>Em <b className="text-foreground">business-api.tiktok.com</b> (TikTok API for Business), entre com a conta da agência e crie um app <i>Humaniza Studio</i>.</li>
            <li>Peça as permissões de leitura: <i>Ads Management → Reporting</i> (anúncios) e <i>TikTok Accounts</i> (perfil: insights da conta). O TikTok analisa e aprova (alguns dias).</li>
            <li>Em <i>Advertiser redirect URL</i> e em <i>TikTok account holder redirect URL</i>, cole:</li>
          </ol>
          <code className="mt-1 block break-all rounded bg-secondary p-2 text-xs">{t?.redirectUri ?? "…"}</code>
          <p className="mt-2 text-xs text-muted-foreground">Depois de aprovado, copie o <b>App ID</b>, o <b>Secret</b> e a <b>URL de autorização de contas do TikTok</b> (TikTok account holder authorization URL) da página do app.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Plain name="hz-tiktok-app-id" label="App ID" value={tApp.appId} onChange={(v) => setTApp({ ...tApp, appId: v })} />
            <label className="text-sm"><span className="text-muted-foreground">Secret {t?.app.hasSecret && "(já salvo)"}</span>
              <input name="hz-secret" data-lpignore="true" data-1p-ignore type="password" autoComplete="new-password" value={tApp.secret} onChange={(e) => setTApp({ ...tApp, secret: e.target.value })} placeholder={t?.app.hasSecret ? "•••••• (manter)" : ""} className="mt-1 w-full rounded-control border border-border bg-secondary p-2" /></label>
            <Plain name="hz-tiktok-auth-url" className="sm:col-span-2" label="URL de autorização de contas do TikTok" value={tApp.accountAuthUrl} onChange={(v) => setTApp({ ...tApp, accountAuthUrl: v })} placeholder="https://www.tiktok.com/v2/auth/authorize?client_key=…" />
          </div>
          <div className="mt-2 flex justify-end"><Button small disabled={busy || !tApp.appId} onClick={() => run(async () => { await api.saveTiktokApp(tApp); setTApp({ ...tApp, secret: "" }); setMsg("App do TikTok salvo."); await load(); })}>Salvar app do TikTok</Button></div>
        </section>

        <section className={step}>
          <p className="font-semibold">2. TikTok Ads da agência <span className="text-xs font-normal text-muted-foreground">(uma vez só)</span></p>
          {ok(!!t?.adsConnected, `Conectado${t?.adsSavedAt ? ` em ${brDate(t.adsSavedAt)}` : ""}`, "Ainda não conectado.")}
          <p className="mt-1 text-xs text-muted-foreground">Entre com a conta do TikTok for Business que acessa as contas de anúncio dos clientes e autorize.</p>
          <div className="mt-2"><a href={`/api/tiktok/conectar?tipo=ads&voltar=${encodeURIComponent(back)}`} className={`inline-block rounded-control bg-black px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/20 ${!t?.app.hasSecret ? "pointer-events-none opacity-50" : ""}`}>Conectar TikTok Ads</a></div>
          {t?.adsConnected && (
            <div className="mt-3 max-w-md">
              <Select label={`Conta de anúncios TikTok da ${client.name}`} value={sel.tiktokAdvertiserId} onChange={(v) => setSel({ ...sel, tiktokAdvertiserId: v })}
                options={[{ value: "", label: "Nenhuma (lançar à mão)" }, ...ttOpt.map((o) => ({ value: o.id, label: `${o.name} · ${o.id}` }))]} />
              {(t.errors ?? []).map((e, i) => <p key={i} className="mt-1 text-xs text-amber-300">{e}</p>)}
            </div>
          )}
        </section>

        <section className={step}>
          <p className="font-semibold">3. Perfil do TikTok da {client.name}</p>
          {ok(!!t?.account.connected, `Conectado ${t?.account.username ?? ""}${t?.account.savedAt ? ` em ${brDate(t.account.savedAt)}` : ""}`, "Ainda não conectado.")}
          <p className="mt-1 text-xs text-muted-foreground">Abra no navegador onde o TikTok <b>do cliente</b> está logado (ou entre com o login dele na tela do TikTok) e autorize. A conta precisa ser <i>Conta comercial</i> ou <i>Criador</i>. Cada cliente faz uma vez; o sistema renova sozinho.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a href={`/api/tiktok/conectar?tipo=conta&cliente=${client._id}&voltar=${encodeURIComponent(back)}`} className={`inline-block rounded-control bg-black px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/20 ${!t?.app.accountAuthUrl ? "pointer-events-none opacity-50" : ""}`}>Conectar TikTok do cliente</a>
            {t?.account.connected && <Button small variant="ghost" disabled={busy} onClick={() => run(async () => { await api.saveIntegrations(client._id, { tiktokConnected: false }); setMsg("TikTok do cliente desligado do sistema."); await load(); })}>Desligar</Button>}
          </div>
        </section>

        {msg && <p className="text-sm text-emerald-300">{msg}</p>}
        <ErrorText>{err}</ErrorText>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Fechar</Button>
          <Button disabled={busy} onClick={() => run(async () => {
            const a = adsOpt.find((o) => o.id === sel.googleAdsId), p = gaOpt.find((o) => o.id === sel.gaPropertyId), tt = ttOpt.find((o) => o.id === sel.tiktokAdvertiserId);
            await api.saveIntegrations(client._id, {
              ...(g?.connected ? { googleAdsId: sel.googleAdsId, googleAdsName: a?.name ?? "", gaPropertyId: sel.gaPropertyId, gaPropertyName: p?.name ?? "" } : {}),
              ...(t?.adsConnected ? { tiktokAdvertiserId: sel.tiktokAdvertiserId, tiktokAdvertiserName: tt?.name ?? "" } : {}),
            });
            setMsg("Contas salvas. Buscando os números (pode levar até 1 minuto)…");
            await api.syncNow(client._id, true);
            setMsg("Primeira sincronização concluída.");
            onDone();
          })}>{busy ? "Sincronizando…" : "Salvar e sincronizar agora"}</Button>
        </div>
      </div>
    </Modal>
  );
}
