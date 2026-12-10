// Shipped custom login form — the member signs in on THIS site's page, never on a Wix login page.
// On managed Astro a SUCCESS navigates through Wix's authorization step and returns to `returnTo`
// (the store does that); elsewhere the tokens land in place and this form navigates itself.
import { type FormEvent, useState } from "react";
import { useMember } from "../../hooks/members/useMember";
import { PROFILE_ON_SIGNUP } from "../../wix/members/auth";

export interface LoginFormProps {
  onSuccess?: () => void;
}

export default function LoginForm({ onSuccess }: LoginFormProps) {
  const { login, register, verifyEmail, error } = useMember();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [code, setCode] = useState("");
  const [verification, setVerification] = useState(false);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [phoneError, setPhoneError] = useState("");

  /** Aceita e-mail ou telefone. Telefone (só números, com DDD) vira o e-mail do acesso. */
  async function loginEmail(): Promise<string | null> {
    const v = email.trim();
    if (v.includes("@")) return v;
    const digits = v.replace(/\D/g, "");
    if (digits.length < 10) {
      setPhoneError("Digite o e-mail ou o telefone com DDD.");
      return null;
    }
    const res = await fetch("/api/entrar/telefone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: v }) }).catch(() => null);
    const body = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok || !(body as any).email) {
      setPhoneError((body as any).error || "Não foi possível conferir o telefone. Tente com o e-mail.");
      return null;
    }
    return (body as any).email as string;
  }

  // Where a SUCCESS lands: ?returnTo when it is a same-site path, else /account. With onSuccess the
  // form stays put on manual auth; on managed Astro the round trip returns to this very page.
  function returnTo(): string {
    const wanted = new URLSearchParams(window.location.search).get("returnTo");
    if (wanted?.startsWith("/") && !wanted.startsWith("//")) return wanted;
    return onSuccess ? window.location.pathname + window.location.search : "/painel";
  }

  function done() {
    if (onSuccess) return onSuccess();
    window.location.assign(returnTo());
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPhoneError("");
    try {
      const options = { returnTo: returnTo() };
      const who = mode === "login" ? await loginEmail() : email;
      if (!who) return;
      let result =
        mode === "login"
          ? await login(who, password, options)
          : await register(email, password, PROFILE_ON_SIGNUP ? { firstName, lastName } : undefined, options);
      // Sessão antiga presa no navegador ("You are already signed in."): encerra a sessão e entra de novo.
      if (mode === "login" && result.state === "FAILURE" && /already signed in|sessão aberta/i.test(result.error ?? "")) {
        await fetch(`/api/auth/logout?returnToUrl=${encodeURIComponent("/login")}`, { method: "POST", redirect: "manual", credentials: "include" }).catch(() => null);
        result = await login(who, password, options);
      }
      if (result.state === "SUCCESS" && result.redirectUrl) return; // navigating to Wix and back
      if (result.state === "SUCCESS") done();
      if (result.state === "EMAIL_VERIFICATION_REQUIRED") setVerification(true);
      if (result.state === "OWNER_APPROVAL_REQUIRED") setPending(true);
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await verifyEmail(code);
      if (result.state === "SUCCESS" && result.redirectUrl) return; // navigating to Wix and back
      if (result.state === "SUCCESS") done();
      if (result.state === "OWNER_APPROVAL_REQUIRED") setPending(true);
    } finally {
      setBusy(false);
    }
  }

  if (pending)
    return (
      <p className="rounded-lg border border-border p-4 text-sm">
        Seu acesso está aguardando liberação da Humaniza.
      </p>
    );
  if (verification) {
    return (
      <form onSubmit={submitCode} className="space-y-4">
        <label className="block text-sm">
          Código de verificação
          <input
            required
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="mt-1 w-full rounded border border-border bg-background p-2"
          />
        </label>
        {error && <p className="text-sm text-destructive">{traduzErro(error)}</p>}
        <button
          disabled={busy}
          className="rounded bg-primary px-4 py-2 text-primary-foreground"
        >
          {busy ? "Verificando…" : "Verificar"}
        </button>
      </form>
    );
  }
  const resetFailed =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("senha") === "erro";
  return (
    <form onSubmit={submit} className="space-y-4">
      {resetFailed && (
        <p className="text-sm text-destructive">
          Não foi possível abrir a troca de senha. Confira o e-mail ou fale com a Humaniza.
        </p>
      )}
      <label className="block text-sm">
        {mode === "login" ? "E-mail ou telefone" : "E-mail"}
        <input
          required
          type={mode === "login" ? "text" : "email"}
          autoComplete={mode === "login" ? "username" : "email"}
          placeholder={mode === "login" ? "seu@email.com ou (43) 99999-9999" : undefined}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-1 w-full rounded border border-border bg-background p-2"
        />
      </label>
      <label className="block text-sm">
        Senha
        <span className="relative mt-1 block">
          <input
            required
            type={showPass ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded border border-border bg-background p-2 pr-20"
          />
          <button
            type="button"
            onClick={() => setShowPass(!showPass)}
            className="absolute inset-y-0 right-2 my-auto h-fit rounded px-2 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
            aria-label={showPass ? "Esconder senha" : "Mostrar senha"}
          >
            {showPass ? "🙈 Esconder" : "👁 Mostrar"}
          </button>
        </span>
      </label>
      {phoneError && <p className="text-sm text-destructive">{phoneError}</p>}
      {error && !phoneError && <p className="text-sm text-destructive">{traduzErro(error)}</p>}
      <div className="flex items-center gap-4">
        <button
          disabled={busy}
          className="rounded bg-primary px-4 py-2 text-primary-foreground"
        >
          {busy ? "Aguarde…" : "Entrar"}
        </button>
        {/* Página de login do próprio Wix: tem CAPTCHA e "Esqueceu a senha?" embutidos. */}
        <a href="/api/auth/login" className="text-sm underline">
          Primeiro acesso ou esqueceu a senha?
        </a>
      </div>
    </form>
  );
}

function traduzErro(message: string): string {
  if (/wrong email or password|invalid.*(email|password|credential)/i.test(message)) return "E-mail (ou telefone) ou senha incorretos.";
  if (/wrong password|incorrect password/i.test(message)) return "Senha incorreta.";
  if (/too many|rate limit|try again later/i.test(message)) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
  if (/blocked|suspended|not approved|pending/i.test(message)) return "Esse acesso está bloqueado ou aguardando liberação. Fale com a Humaniza.";
  if (/network|failed to fetch|timeout/i.test(message)) return "Sem conexão com o servidor. Confira a internet e tente de novo.";
  if (/already signed in|sessão aberta/i.test(message)) return "Já havia uma sessão aberta neste navegador. Clique em Entrar de novo; se continuar, saia em /painel (botão Sair) e entre outra vez.";
  if (/reset your password/i.test(message)) return "Você precisa criar uma nova senha. Use “Primeiro acesso ou esqueceu a senha?”.";
  // Qualquer outro aviso que venha em inglês: mostra em português.
  if (/^[\x00-\x7F]*$/.test(message) && /\b(the|you|your|could|not|is|was|please|error|sign)\b/i.test(message))
    return "Não foi possível entrar. Confira o e-mail e a senha e tente de novo; se continuar, fale com a Humaniza.";
  return message;
}
