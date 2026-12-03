// Armazenamento compacto dos números do Meta (coleção osMetrics).
//
// Antes: 1 item por cliente por dia/publicação/campanha. Isso estourava o limite de itens do
// plano do Wix. Agora: 1 item ("pacote") por cliente por mês com os números do Instagram, e outro
// por cliente por mês com os anúncios. Cada pacote guarda as linhas em `entries`, com a chave
// `${source}|${key}`.
//
// As telas continuam recebendo as mesmas linhas de antes ({ clientId, source, key, date, month,
// data, fetchedAt }); readMetrics também entende itens no formato antigo, para nada sumir durante
// a troca. compactClient converte os itens antigos de um cliente em pacotes.
import { COLLECTIONS, findAll, getOne, saveMany, removeMany, type Row } from "./db";

export type MetricRow = { _id?: string; clientId: string; source: string; key: string; date: string; month: string; data: any; fetchedAt: string };

const short = (clientId: string) => clientId.replace(/-/g, "").slice(0, 12);
const partOf = (source: string) => (source === "ads_day" ? "ads" : source.startsWith("ig_") ? "ig" : "ext");
const bucketId = (clientId: string, month: string, part: string) => `mb_${short(clientId)}_${month}_${part}`;
const entryKey = (r: { source: string; key: string }) => `${r.source}|${r.key}`;
const isBucket = (r: Row) => r.entries && typeof r.entries === "object";

function strip(r: Record<string, any>): MetricRow {
  return { clientId: r.clientId, source: r.source, key: String(r.key), date: r.date ?? "", month: r.month ?? String(r.date ?? "").slice(0, 7), data: r.data ?? {}, fetchedAt: r.fetchedAt ?? "" };
}

function flatten(rows: Row[]): MetricRow[] {
  const out = new Map<string, MetricRow>();
  const put = (m: MetricRow) => {
    const k = entryKey(m);
    const old = out.get(k);
    if (!old || (m.fetchedAt || "") >= (old.fetchedAt || "")) out.set(k, m);
  };
  for (const r of rows) {
    if (isBucket(r)) for (const e of Object.values(r.entries as Record<string, any>)) put({ ...strip(e), clientId: r.clientId });
    else if (r.source) put({ ...strip(r), _id: r._id });
  }
  return [...out.values()];
}

/** Todas as linhas de números de um cliente (opcionalmente de uma fonte), no formato de sempre. */
export async function readMetrics(clientId: string, source?: string): Promise<MetricRow[]> {
  const rows = await findAll(COLLECTIONS.metrics, { clientId });
  const list = flatten(rows);
  return source ? list.filter((r) => r.source === source) : list;
}

function groupIntoBuckets(clientId: string, rows: MetricRow[], existing: Map<string, Row>) {
  const buckets = new Map<string, Row>();
  for (const r of rows) {
    const month = r.month || r.date.slice(0, 7);
    if (!month) continue;
    const part = partOf(r.source);
    const id = bucketId(clientId, month, part);
    let b = buckets.get(id);
    if (!b) {
      const prev = existing.get(id);
      b = { _id: id, clientId, month, part, entries: { ...(prev?.entries ?? {}) } } as Row;
      buckets.set(id, b);
    }
    const e = strip(r);
    b.entries[entryKey(e)] = { source: e.source, key: e.key, date: e.date, month, data: e.data, fetchedAt: e.fetchedAt };
  }
  for (const b of buckets.values()) b.updatedAt = new Date().toISOString();
  return [...buckets.values()];
}

/** Grava linhas novas/atualizadas, juntando-as aos pacotes mensais do cliente. */
export async function writeMetrics(clientId: string, rows: MetricRow[]): Promise<number> {
  if (!rows.length) return 0;
  const ids = new Set(rows.map((r) => bucketId(clientId, r.month || r.date.slice(0, 7), partOf(r.source))));
  const existing = new Map<string, Row>();
  for (const id of ids) {
    const b = await getOne(COLLECTIONS.metrics, id);
    if (b) existing.set(id, b);
  }
  const buckets = groupIntoBuckets(clientId, rows, existing);
  await saveMany(COLLECTIONS.metrics, buckets);
  return rows.length;
}

/** Converte os itens no formato antigo (1 por dia/publicação) de um cliente em pacotes mensais. */
export async function compactClient(clientId: string): Promise<{ legacy: number; buckets: number }> {
  const rows = await findAll(COLLECTIONS.metrics, { clientId });
  const legacy = rows.filter((r) => !isBucket(r) && r.source);
  if (!legacy.length) return { legacy: 0, buckets: 0 };
  const existing = new Map(rows.filter(isBucket).map((r) => [r._id, r]));
  // Linhas antigas entram por baixo; o que já estiver no pacote e for mais novo prevalece.
  const merged = flatten([...legacy, ...existing.values()]);
  const buckets = groupIntoBuckets(clientId, merged, new Map());
  // Libera espaço antes de gravar: o limite de itens do Wix bloqueia inserções quando está cheio.
  await removeMany(COLLECTIONS.metrics, legacy.map((r) => r._id));
  try {
    await saveMany(COLLECTIONS.metrics, buckets);
  } catch (e) {
    // Se não gravou, devolve os itens antigos (o espaço acabou de ser liberado) e avisa.
    const restore = legacy.map(({ _createdDate, _updatedDate, _owner, ...r }) => r);
    await saveMany(COLLECTIONS.metrics, restore);
    throw e;
  }
  return { legacy: legacy.length, buckets: buckets.length };
}

/** Apaga os números de anúncios guardados de um cliente (ao trocar a conta ou o filtro de conjuntos). */
export async function clearAds(clientId: string): Promise<void> {
  const rows = await findAll(COLLECTIONS.metrics, { clientId });
  const ids = rows.filter((r) => (isBucket(r) && r.part === "ads") || (!isBucket(r) && r.source === "ads_day")).map((r) => r._id);
  if (ids.length) await removeMany(COLLECTIONS.metrics, ids);
}

/** Apaga as linhas de uma fonte externa (Google/TikTok) de um cliente, ao trocar a conta vinculada. */
export async function clearSource(clientId: string, source: string): Promise<void> {
  const rows = await findAll(COLLECTIONS.metrics, { clientId });
  const touched: Row[] = [];
  for (const r of rows) {
    if (!isBucket(r) || r.part !== "ext") continue;
    const entries = Object.fromEntries(Object.entries(r.entries as Record<string, any>).filter(([, e]) => e.source !== source));
    if (Object.keys(entries).length !== Object.keys(r.entries).length) touched.push({ ...r, entries, updatedAt: new Date().toISOString() });
  }
  if (touched.length) await saveMany(COLLECTIONS.metrics, touched.map(({ _createdDate, _updatedDate, _owner, ...x }) => x as Row));
}
