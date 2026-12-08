// "Abrir o portal como o cliente": a conta da agência vê o portal exatamente como o cliente vê.
//
// Como funciona: um cookie HttpOnly (hz_preview) guarda o cliente escolhido. Cada requisição da API
// roda dentro de um contexto que carrega esse cookie, e o getAccess() troca o perfil de admin para
// "client" daquele cliente. Assim os MESMOS filtros do servidor que valem para o cliente valem na
// visualização: nada interno aparece. Só administrador ativa, e a visualização é só de leitura.
type Store = { previewClientId: string | null };

let als: { run<T>(s: Store, fn: () => T): T; getStore(): Store | undefined } | null = null;
try {
  const g = globalThis as any;
  const Ctor = g.AsyncLocalStorage ?? (await import("node:async_hooks")).AsyncLocalStorage;
  als = new Ctor();
} catch {
  als = null; // sem suporte: a visualização simplesmente não liga
}

export const PREVIEW_COOKIE = "hz_preview";

export function previewCookieValue(request: Request): string | null {
  const m = (request.headers.get("cookie") ?? "").match(/(?:^|;\s*)hz_preview=([A-Za-z0-9_-]{6,64})/);
  return m ? m[1] : null;
}

export function runWithRequest<T>(request: Request, fn: () => Promise<T>): Promise<T> {
  if (!als) return fn();
  return als.run({ previewClientId: previewCookieValue(request) }, fn);
}

export const currentPreviewClientId = (): string | null => als?.getStore()?.previewClientId ?? null;
export const previewSupported = () => !!als;
