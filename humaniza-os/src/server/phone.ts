// Telefone de login: guarda só os dígitos e compara pelo DDD + 8 últimos dígitos,
// assim "+55 (43) 99999-1234", "43 99999-1234" e "4399991234" (sem o 9) são o mesmo número.
export function phoneDigits(v: unknown): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2); // +55
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1); // 0 + DDD
  return d.slice(0, 11);
}

/** Chave de comparação: DDD + 8 últimos dígitos. Vazia se não parece um telefone brasileiro. */
export function phoneKey(v: unknown): string {
  const d = phoneDigits(v);
  if (d.length < 10) return "";
  return d.slice(0, 2) + d.slice(-8);
}

export function phoneLabel(v: unknown): string {
  const d = phoneDigits(v);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}
