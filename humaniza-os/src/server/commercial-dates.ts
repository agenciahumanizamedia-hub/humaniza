// Calendário comercial brasileiro: datas fixas, móveis (Carnaval, Páscoa, Dia das Mães/Pais,
// Black Friday…) e datas de profissões, para sugerir campanhas a cada cliente.
export type Suggestion = { date: string; title: string; kind: "data" | "campanha" | "momento" | "cliente"; tags: string[]; tip: string; group?: string; why?: string };

function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const add = (d: Date, n: number) => new Date(d.getTime() + n * 86400e3);
function nthWeekday(y: number, m: number, weekday: number, n: number) {
  const first = new Date(Date.UTC(y, m - 1, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(y, m - 1, 1 + offset + (n - 1) * 7));
}

const FIXED: [string, string, string[], string][] = [
  ["01-01", "Ano Novo", ["geral"], "Retrospectiva do ano e metas: conteúdo de agradecimento aos clientes."],
  ["03-08", "Dia Internacional da Mulher", ["geral"], "Homenagem com histórias reais de clientes/equipe; evitar só flores e clichês."],
  ["03-15", "Dia do Consumidor", ["varejo", "geral"], "Condição especial por 24–72 h; bom gancho para tráfego pago."],
  ["04-07", "Dia Mundial da Saúde", ["saude"], "Conteúdo educativo de prevenção, com especialista falando."],
  ["06-12", "Dia dos Namorados", ["varejo", "beleza", "joias", "gastronomia", "geral"], "Comece a divulgar 15 dias antes; kits e presentes."],
  ["08-31", "Dia do Nutricionista", ["nutricao"], "Bastidores da rotina e mitos x verdades da nutrição."],
  ["09-15", "Dia do Cliente", ["geral", "varejo"], "Agradecimento, depoimentos e um mimo para quem já é cliente."],
  ["10-12", "Dia das Crianças", ["varejo", "odontologia", "geral"], "Conteúdo leve e família; promoções infantis."],
  ["10-18", "Dia do Médico", ["saude"], "Homenagem e bastidores da equipe médica."],
  ["10-25", "Dia do Dentista", ["odontologia"], "Bastidores da clínica, antes e depois (com autorização)."],
  ["10-31", "Halloween", ["varejo", "gastronomia"], "Ação temática rápida nos stories."],
  ["11-20", "Dia da Consciência Negra", ["geral"], "Conteúdo respeitoso e informativo; evitar uso promocional."],
  ["12-25", "Natal", ["geral", "varejo", "joias", "gastronomia"], "Campanha começa no fim de novembro; kits e horário especial."],
  ["12-31", "Réveillon", ["geral"], "Retrospectiva e planos para o próximo ano."],
];

export function commercialCalendar(fromIso: string, months = 4): Suggestion[] {
  const from = new Date(fromIso + "T00:00:00Z");
  const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  const out: Suggestion[] = [];
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
    for (const [md, title, tags, tip] of FIXED) out.push({ date: `${y}-${md}`, title, kind: "data", tags, tip });
    const e = easter(y);
    out.push({ date: iso(add(e, -47)), title: "Carnaval", kind: "data", tags: ["geral", "varejo", "beleza"], tip: "Horários de funcionamento, cuidados e conteúdo divertido." });
    out.push({ date: iso(add(e, -2)), title: "Sexta-feira Santa", kind: "data", tags: ["geral"], tip: "Avisar horário de funcionamento." });
    out.push({ date: iso(e), title: "Páscoa", kind: "campanha", tags: ["varejo", "gastronomia", "geral"], tip: "Divulgar 3 semanas antes; encomendas e kits." });
    out.push({ date: iso(nthWeekday(y, 5, 0, 2)), title: "Dia das Mães", kind: "campanha", tags: ["geral", "varejo", "beleza", "joias", "saude"], tip: "Segunda maior data do varejo: começar 3 semanas antes, com tráfego pago." });
    out.push({ date: iso(nthWeekday(y, 8, 0, 2)), title: "Dia dos Pais", kind: "campanha", tags: ["geral", "varejo", "joias", "automotivo"], tip: "Começar 2 a 3 semanas antes; presentes e experiências." });
    const bf = add(nthWeekday(y, 11, 4, 4), 1);
    out.push({ date: iso(bf), title: "Black Friday", kind: "campanha", tags: ["geral", "varejo", "joias", "beleza"], tip: "Aquecimento 2 semanas antes, lista VIP e verba extra em anúncios." });
    out.push({ date: iso(add(bf, 3)), title: "Cyber Monday", kind: "campanha", tags: ["varejo"], tip: "Última chamada das ofertas online." });
  }
  return out.filter((s) => s.date >= fromIso && new Date(s.date + "T00:00:00Z") < to).sort((a, b) => a.date.localeCompare(b.date));
}

/** Palavras do segmento do cliente → etiquetas usadas para filtrar sugestões. */
export function segmentTags(text: string): string[] {
  const t = (text || "").toLowerCase();
  const tags = ["geral"];
  if (/nutri/.test(t)) tags.push("nutricao", "saude");
  if (/odonto|dent|sorriso/.test(t)) tags.push("odontologia", "saude");
  if (/m[eé]dic|cl[ií]nica|sa[uú]de|farm/.test(t)) tags.push("saude");
  if (/joia|j[oó]ia|prata|ouro|semijoia/.test(t)) tags.push("joias", "varejo");
  if (/loja|moda|varejo|store|motors|esquadria|venda/.test(t)) tags.push("varejo");
  if (/beleza|est[eé]tica|sal[aã]o|cabelo|make/.test(t)) tags.push("beleza");
  if (/restaurante|caf[eé]|doce|bolo|gastr|aliment/.test(t)) tags.push("gastronomia");
  return tags;
}

// ---------------------------------------------------------------------------------------------
// Nichos: datas e "momentos" que importam para cada tipo de negócio (além das datas comerciais).
// Um momento é um tema da temporada (ex.: casamentos, formaturas) e vira uma sugestão no início
// do período. O nicho de cada cliente é escolhido pela equipe na aba Datas e campanhas.
type NicheDate = [string, string, string]; // MM-DD, título, dica
type NicheMoment = [string, string, string]; // MM-DD de início, título, dica
export type Sub = { id: string; label: string; dates?: NicheDate[]; moments?: NicheMoment[] };
export type Niche = { id: string; label: string; tags: string[]; dates: NicheDate[]; moments: NicheMoment[]; subs?: Sub[] };

// Subnichos: "do quê?" dentro de cada nicho. Cada um pode trazer datas e momentos próprios.
const SUBS: Record<string, Sub[]> = {
  joias: [
    { id: "ouro", label: "Venda de joias em ouro", moments: [["11-01", "Ouro como presente de valor", "Peças que duram gerações; certificado e garantia como argumento."]] },
    { id: "prata", label: "Venda de joias em prata", moments: [["11-01", "Prata para presentear no fim de ano", "Presentes acessíveis; kits e combinações."]] },
    { id: "semijoias", label: "Semijoias e bijuterias", moments: [["03-01", "Tendências da estação", "Lançamentos e combinações de peças."]] },
    { id: "aliancas", label: "Alianças (namoro, noivado, casamento)", moments: [["02-01", "Pedidos de casamento do ano", "Planejamento do casamento: escolher e gravar as alianças."]] },
    { id: "manutencao", label: "Manutenção e conserto de joias", moments: [
      ["11-15", "Limpeza e polimento antes das festas", "Deixar as joias prontas para Natal e Réveillon; prazo de entrega."],
      ["04-15", "Ajuste de alianças antes do casamento", "Redimensionar, polir e regravar antes da temporada de noivas."],
    ] },
    { id: "moedas", label: "Moedas e ouro para investimento", moments: [
      ["01-15", "Ouro como reserva de valor no ano novo", "Conteúdo educativo sobre ouro e moedas como investimento, sem prometer rentabilidade."],
      ["11-20", "Moedas e barras como presente de fim de ano", "Presente que vale para sempre; certificado de autenticidade."],
    ] },
    { id: "sob-medida", label: "Joias sob medida (ourivesaria)", moments: [["09-15", "Encomendas para o fim de ano", "Prazo de produção: encomendar até o meio de novembro."]] },
  ],
  automotivo: [
    { id: "vendas", label: "Venda de carros e motos (concessionária, loja)", moments: [
      ["10-01", "Modelos do ano que vem", "Lançamentos e condições de troca."],
      ["11-25", "13º salário: hora de trocar de carro", "Entrada facilitada e avaliação do usado."],
      ["12-10", "Feirão de fim de ano", "Estoque e condições especiais até o Réveillon."],
    ] },
    { id: "mecanica", label: "Mecânica, revisão e conserto", moments: [
      ["10-01", "Época de chuvas: freios, pneus e palhetas", "Checklist de segurança para a chuva."],
    ] },
    { id: "eletrica", label: "Elétrica e baterias", moments: [
      ["06-01", "Inverno: bateria e partida", "Frio derruba bateria fraca: teste gratuito."],
      ["12-01", "Verão: ar-condicionado", "Revisão do ar antes das férias."],
    ] },
    { id: "estetica", label: "Estética automotiva (lavagem, polimento, película)", moments: [["12-01", "Carro brilhando para as festas", "Polimento e higienização antes de viajar."]] },
    { id: "pecas", label: "Peças e acessórios", moments: [["11-20", "Black Friday de peças", "Kits de revisão e acessórios."]] },
    { id: "funilaria", label: "Funilaria e pintura", moments: [["01-15", "Depois das férias: reparos", "Arranhões e amassados da viagem."]] },
  ],
  odontologia: [
    { id: "geral", label: "Clínica geral" },
    { id: "ortodontia", label: "Ortodontia (aparelhos, alinhadores)", moments: [["01-15", "Começar o tratamento no início do ano", "Alinhadores e aparelhos: planejamento do ano."]] },
    { id: "implantes", label: "Implantes e prótese" },
    { id: "estetica", label: "Estética e harmonização (lentes, clareamento)" },
    { id: "infantil", label: "Odontopediatria", dates: [["10-12", "Dia das Crianças no consultório", "Ação lúdica com os pequenos pacientes."]] },
  ],
  saude: [
    { id: "clinica", label: "Clínica médica" },
    { id: "estetica", label: "Estética e harmonização" },
    { id: "fisio", label: "Fisioterapia e reabilitação", dates: [["10-13", "Dia do Fisioterapeuta", "Bastidores e cuidados com o corpo."]] },
    { id: "psico", label: "Psicologia e terapia", dates: [["08-27", "Dia do Psicólogo", "Desmistificar a terapia, com cuidado."]] },
  ],
  beleza: [
    { id: "cabelo", label: "Cabelo" },
    { id: "unhas", label: "Unhas" },
    { id: "maquiagem", label: "Maquiagem" },
    { id: "sobrancelha", label: "Sobrancelha e cílios" },
    { id: "barbearia", label: "Barbearia", moments: [["08-01", "Mês dos Pais na barbearia", "Combo pai e filho e vale-presente."]] },
  ],
  gastronomia: [
    { id: "restaurante", label: "Restaurante" },
    { id: "lanchonete", label: "Hamburgueria e lanchonete" },
    { id: "doces", label: "Doces, bolos e confeitaria", moments: [["03-15", "Encomendas de Páscoa", "Ovos e kits: abrir encomendas cedo."]] },
    { id: "cafeteria", label: "Cafeteria", dates: [["05-24", "Dia Nacional do Café", "Bastidores do preparo e degustação."]] },
    { id: "delivery", label: "Delivery e congelados" },
  ],
  moda: [
    { id: "feminina", label: "Moda feminina" },
    { id: "masculina", label: "Moda masculina" },
    { id: "infantil", label: "Moda infantil" },
    { id: "praia", label: "Moda praia", moments: [["09-01", "Lançamento verão", "Coleção praia antes do calor."]] },
    { id: "calcados", label: "Calçados e bolsas" },
  ],
  imobiliario: [
    { id: "vendas", label: "Venda e locação de imóveis" },
    { id: "construcao", label: "Construção e reforma" },
    { id: "esquadrias", label: "Esquadrias, vidros e acabamento" },
    { id: "moveis", label: "Móveis planejados e decoração" },
  ],
};


export const NICHES: Niche[] = [
  { id: "joias", label: "Joias, alianças e semijoias", tags: ["joias", "varejo"],
    dates: [
      ["04-13", "Dia do Beijo", "Casais e alianças: conteúdo leve, ótimo para Reels."],
      ["07-20", "Dia do Amigo", "Peças para presentear amigas; pulseiras e colares combinando."],
      ["07-26", "Dia dos Avós", "Joias com significado entre gerações; histórias de família."],
    ],
    moments: [
      ["01-10", "Pedidos de noivado de fim de ano", "Mostrar quem ficou noivo nas festas: depoimentos e anéis de noivado."],
      ["05-01", "Maio, mês das noivas", "Alianças, joias da noiva e da madrinha; bastidores de prova e gravação."],
      ["05-20", "Esquenta do Dia dos Namorados", "Começar 3 semanas antes: alianças de namoro, presentes e pedidos."],
      ["09-01", "Temporada de casamentos", "Setembro a dezembro: alianças, joias para noivas, madrinhas e convidadas."],
      ["10-15", "Formaturas", "Anéis de formatura e presentes de conclusão; parcerias com comissões."],
      ["11-10", "Presentes de Natal", "Guia de presentes por faixa de preço e embalagem especial."],
    ] },
  { id: "odontologia", label: "Odontologia", tags: ["odontologia", "saude"],
    dates: [
      ["03-20", "Dia Mundial da Saúde Bucal", "Conteúdo educativo: escovação, fio dental e check-up."],
      ["10-25", "Dia do Dentista", "Bastidores da equipe e homenagem aos dentistas."],
    ],
    moments: [
      ["01-20", "Volta às aulas: check-up das crianças", "Avaliação antes do ano letivo; conteúdo para pais."],
      ["09-15", "Sorriso para as festas de fim de ano", "Clareamento e estética com prazo para ficar pronto até dezembro."],
      ["10-01", "Mês do sorriso", "Antes e depois (com autorização) e histórias de pacientes."],
    ] },
  { id: "automotivo", label: "Automotivo (carros, motos, oficinas)", tags: ["automotivo", "varejo"],
    dates: [
      ["07-25", "Dia do Motorista", "Homenagem a quem vive na estrada; dicas de direção segura."],
      ["12-20", "Dia do Mecânico", "Bastidores da oficina e do time técnico."],
    ],
    moments: [
      ["01-05", "IPVA e licenciamento", "Lembrar prazos e condições para quitar e trocar de carro."],
      ["05-01", "Maio Amarelo", "Segurança no trânsito: conteúdo educativo, sem tom promocional."],
      ["06-20", "Revisão antes das férias de julho", "Checklist de viagem: pneus, freios e óleo."],
      ["11-20", "Revisão para viajar no fim de ano", "Checklist de estrada e condições de fim de ano."],
    ] },
  { id: "nutricao", label: "Nutrição", tags: ["nutricao", "saude"],
    dates: [
      ["08-31", "Dia do Nutricionista", "Rotina do consultório e mitos x verdades."],
      ["10-16", "Dia Mundial da Alimentação", "Comida de verdade e acesso a uma boa alimentação."],
    ],
    moments: [
      ["01-05", "Recomeço de ano", "Metas realistas e reeducação alimentar, sem promessas milagrosas."],
      ["09-01", "Preparação para o verão", "Hábitos sustentáveis; evitar o discurso de dieta radical."],
    ] },
  { id: "saude", label: "Saúde, clínica e estética", tags: ["saude", "beleza"],
    dates: [["04-07", "Dia Mundial da Saúde", "Prevenção e cuidado contínuo."]],
    moments: [
      ["01-02", "Janeiro Branco", "Saúde mental: conteúdo acolhedor, com indicação de ajuda profissional."],
      ["10-01", "Outubro Rosa", "Prevenção do câncer de mama; tom informativo e respeitoso."],
      ["11-01", "Novembro Azul", "Saúde do homem e prevenção."],
    ] },
  { id: "farmacia", label: "Farmácia e manipulação", tags: ["saude", "varejo"],
    dates: [["01-20", "Dia do Farmacêutico", "Orientação farmacêutica e bastidores."]],
    moments: [["04-01", "Campanha de vacinação contra a gripe", "Calendário e orientação (conferir datas oficiais do ano)."]] },
  { id: "beleza", label: "Beleza (salão, maquiagem, cabelo)", tags: ["beleza", "varejo"],
    dates: [["09-09", "Dia da Beleza", "Transformações e autoestima, com autorização das clientes."]],
    moments: [
      ["05-01", "Noivas e madrinhas", "Dia da noiva, testes de maquiagem e penteado."],
      ["10-15", "Formaturas", "Pacotes de beleza para formandas e convidadas."],
      ["11-20", "Agenda de fim de ano", "Abrir horários para festas e Réveillon com antecedência."],
    ] },
  { id: "gastronomia", label: "Gastronomia e alimentação", tags: ["gastronomia"],
    dates: [
      ["05-28", "Dia do Hambúrguer", "Ação do dia e combos."],
      ["07-07", "Dia do Chocolate", "Sobremesas e edição especial."],
      ["07-10", "Dia da Pizza", "Promoção do dia e bastidores do forno."],
    ],
    moments: [
      ["06-01", "Festa Junina", "Cardápio e decoração temáticos."],
      ["11-15", "Encomendas de Natal e Réveillon", "Abrir encomendas cedo, com data limite."],
    ] },
  { id: "moda", label: "Moda e acessórios", tags: ["varejo"],
    dates: [],
    moments: [
      ["03-15", "Coleção outono-inverno", "Lançamento e looks da estação."],
      ["09-15", "Coleção primavera-verão", "Lançamento e looks da estação."],
      ["12-01", "Looks de fim de ano", "Natal e Réveillon; cores e combinações."],
    ] },
  { id: "imobiliario", label: "Imobiliário e construção", tags: ["varejo"],
    dates: [["08-27", "Dia do Corretor de Imóveis", "Bastidores e histórias de clientes que realizaram o sonho."]],
    moments: [["01-10", "Planejar a casa nova no ano novo", "Financiamento, reforma e planejamento."]] },
  { id: "educacao", label: "Educação e cursos", tags: ["geral"],
    dates: [["10-15", "Dia do Professor", "Homenagem ao time de professores."]],
    moments: [
      ["01-10", "Matrículas e volta às aulas", "Captação de alunos e calendário."],
      ["10-20", "ENEM e vestibulares", "Dicas de estudo e reta final."],
    ] },
  { id: "pet", label: "Pet e veterinária", tags: ["saude", "varejo"],
    dates: [
      ["09-09", "Dia do Veterinário", "Bastidores da clínica e cuidados."],
      ["10-04", "Dia dos Animais", "Fotos de clientes com seus pets (com autorização)."],
    ],
    moments: [["12-15", "Pets e fogos de fim de ano", "Como proteger os animais dos fogos."]] },
  { id: "fitness", label: "Academia e esporte", tags: ["saude"],
    dates: [["09-01", "Dia do Profissional de Educação Física", "Homenagem e bastidores do time."]],
    moments: [
      ["01-05", "Metas de ano novo", "Planos e desafios para começar o ano."],
      ["09-01", "Preparação para o verão", "Desafios em grupo e resultados reais."],
    ] },
];

for (const n of NICHES) n.subs = SUBS[n.id] ?? [];

export type ClientDate = { md: string; title: string; note?: string };

/** Sugestões do nicho e das datas próprias do cliente que caem entre fromIso e os próximos meses. */
export type OtherDate = { md: string; title: string; tip: string; kind: "data" | "momento"; group: string };

export function nicheSuggestions(fromIso: string, months: number, nicheIds: string[], clientDates: ClientDate[] = [], subIds: string[] = [], otherDates: OtherDate[] = []): Suggestion[] {
  const from = new Date(fromIso + "T00:00:00Z");
  const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
  const out: Suggestion[] = [];
  const chosen = NICHES.filter((n) => nicheIds.includes(n.id));
  for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
    for (const n of chosen) {
      for (const [md, title, tip] of n.dates) out.push({ date: `${y}-${md}`, title, kind: "data", tags: n.tags, tip, group: n.label });
      for (const [md, title, tip] of n.moments) out.push({ date: `${y}-${md}`, title, kind: "momento", tags: n.tags, tip, group: n.label });
      for (const sub of (n.subs ?? []).filter((x) => subIds.includes(`${n.id}:${x.id}`))) {
        for (const [md, title, tip] of sub.dates ?? []) out.push({ date: `${y}-${md}`, title, kind: "data", tags: n.tags, tip, group: sub.label });
        for (const [md, title, tip] of sub.moments ?? []) out.push({ date: `${y}-${md}`, title, kind: "momento", tags: n.tags, tip, group: sub.label });
      }
    }
    for (const d of otherDates) if (/^\d{2}-\d{2}$/.test(d.md)) out.push({ date: `${y}-${d.md}`, title: d.title, kind: d.kind === "data" ? "data" : "momento", tags: ["geral"], tip: d.tip, group: d.group });
    for (const d of clientDates) if (/^\d{2}-\d{2}$/.test(d.md)) out.push({ date: `${y}-${d.md}`, title: d.title, kind: "cliente", tags: ["geral"], tip: d.note || "Data do cliente: não deixar passar.", group: "Datas do cliente" });
  }
  return out.filter((s) => s.date >= fromIso && new Date(s.date + "T00:00:00Z") < to).sort((a, b) => a.date.localeCompare(b.date));
}

/** Nichos prováveis pelo nome/anotações do cliente (só para pré-selecionar na pergunta). */
export function guessNiches(text: string): string[] {
  const t = (text || "").toLowerCase();
  const out: string[] = [];
  if (/joia|j[oó]ia|alian[cç]|prata|ouro|semijoia|blessed/.test(t)) out.push("joias");
  if (/odonto|dent|sorriso/.test(t)) out.push("odontologia");
  if (/motor|auto|carro|ve[ií]culo|oficina/.test(t)) out.push("automotivo");
  if (/nutri/.test(t)) out.push("nutricao");
  if (/farm/.test(t)) out.push("farmacia");
  if (/est[eé]tica|cl[ií]nica|m[eé]dic/.test(t)) out.push("saude");
  if (/beleza|sal[aã]o|cabelo|make/.test(t)) out.push("beleza");
  if (/restaurante|caf[eé]|doce|bolo|gastr|aliment|gourmet/.test(t)) out.push("gastronomia");
  if (/moda|roupa|boutique/.test(t)) out.push("moda");
  if (/esquadria|im[oó]v|constru/.test(t)) out.push("imobiliario");
  if (/curso|escola|instituto|educa/.test(t)) out.push("educacao");
  return out;
}

/** Rótulo legível do nicho + subnichos (ex.: "Automotivo — Mecânica, Elétrica"). */
export function nicheLabel(nicheIds: string[], subIds: string[] = [], other: Record<string, string> = {}): string[] {
  return NICHES.filter((n) => nicheIds.includes(n.id)).map((n) => {
    const subs = (n.subs ?? []).filter((x) => subIds.includes(`${n.id}:${x.id}`)).map((x) => x.label);
    if (other[n.id]) subs.push(other[n.id]);
    return subs.length ? `${n.label} — ${subs.join(", ")}` : n.label;
  });
}

// Por que cada data importa para o cliente (texto que a equipe e o cliente leem).
const WHY: Record<string, string> = {
  "Ano Novo": "Começo de ano é quando as pessoas fazem planos e escolhem com quem vão se relacionar; aparecer agradecendo e mostrando o que vem por aí deixa a marca lembrada.",
  "Dia Internacional da Mulher": "É uma das datas com mais conversa nas redes; homenagear com histórias reais aproxima a marca do público feminino sem parecer só venda.",
  "Dia do Consumidor": "As pessoas esperam condições especiais nesse dia; é uma chance de vender fora das grandes datas e testar anúncios com custo menor.",
  "Dia Mundial da Saúde": "O tema saúde está em alta nesse dia; conteúdo educativo posiciona o cliente como referência e gera confiança para agendar.",
  "Dia dos Namorados": "Uma das três maiores datas de presente do ano: casais procuram o que dar com até 3 semanas de antecedência.",
  "Dia do Cliente": "Valoriza quem já compra: cliente antigo que se sente lembrado volta e indica.",
  "Dia das Crianças": "Pais e avós estão procurando presentes e programas; conteúdo de família aproxima e vende.",
  "Halloween": "Tema leve que gera engajamento rápido nos stories, sem custo alto.",
  "Dia da Consciência Negra": "Data de reflexão: posicionar a marca com respeito fortalece a imagem; não é para vender.",
  "Natal": "A maior data de vendas do ano: quem começa a comunicar no fim de novembro pega o público que compra antes.",
  "Réveillon": "Fecha o ano lembrando os clientes e abre espaço para os planos do ano seguinte.",
  "Carnaval": "Muda a rotina das pessoas; avisar horários e entrar no clima mantém a marca presente.",
  "Sexta-feira Santa": "Feriado: avisar o funcionamento evita cliente perdido e reclamação.",
  "Páscoa": "Data de presentes e encontros em família; quem se planeja 3 semanas antes vende mais.",
  "Dia das Mães": "A segunda maior data do varejo: muita gente compra presente e está aberta a ofertas.",
  "Dia dos Pais": "Data de presente com público que costuma decidir em cima da hora: campanha 2 a 3 semanas antes.",
  "Black Friday": "O público espera desconto e compara preços; ficar de fora significa perder a venda para o concorrente.",
  "Cyber Monday": "Última chance para quem não comprou na Black Friday.",
  "Campanha de vacinação contra a gripe": "Na época da campanha as pessoas procuram onde vacinar e o que fazer; a farmácia que informa primeiro vira a referência do bairro e recebe a visita.",
};

function genericWhy(s: Suggestion, client: string): string {
  if (s.kind === "cliente") return `É uma data da própria ${client}: comemorar humaniza a marca, gera proximidade e vira motivo para uma condição especial.`;
  if (s.kind === "momento") return `É o período do ano em que o público de ${s.group || "esse segmento"} está decidindo a compra: aparecer com o conteúdo certo nessa hora transforma interesse em cliente para a ${client}.`;
  if (s.group && s.group !== "Calendário comercial") return `Data ligada ao ramo da ${client} (${s.group}): o público espera que a marca fale dela, e é uma forma natural de mostrar autoridade no assunto.`;
  if (s.kind === "campanha") return `Data de alto consumo: as pessoas já estão procurando o que comprar, e quem aparece antes vende mais.`;
  return `Data em que o público está falando do tema; entrar na conversa mantém a ${client} lembrada.`;
}

/** Acrescenta o "por quê" em cada sugestão, citando o cliente. */
export function withWhy(list: Suggestion[], client: string): Suggestion[] {
  return list.map((s) => ({ ...s, why: WHY[s.title] ? `Para a ${client}: ${WHY[s.title].charAt(0).toLowerCase()}${WHY[s.title].slice(1)}` : genericWhy(s, client) }));
}
