// ANTICEG Wrapped: monta o que cada story mostra usando SÓ os dados da própria joiner (itens da masterlist dela, pagamentos dela, badges dela).
// Nada aqui olha outras joiners: ranking, comunidade e "gêmea de CEG" ficam para uma 2ª etapa (precisam de função SQL e de decisão de privacidade).
// Funções puras, sem rede: a tela (Wrapped.jsx) busca os dados e entrega para montarWrapped().

export const ANO_WRAPPED = 2026;

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const num = v => Number(v) || 0;
const txt = v => String(v ?? "").trim();
const ehData = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || ""));
const RANK_TIER = { ouro: 3, prata: 2, bronze: 1 };

// mesma regra do painel (App.jsx isPendente): vazio = pendente; true / "Pago" / "N/A" = resolvido
const resolvido = v => v === true || v === "Pago" || v === "N/A";

export const brl = n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** Linha "Disponivel" da masterlist não é item de joiner. */
const ehDisponivel = i => /^\s*dispon[ií]vel\s*$/i.test(String(i.nome ?? ""));

/** Datas (AAAA-MM-DD) dos vencimentos da linha, da mais antiga para a mais nova. */
export const datasDaLinha = i => [i.venc_item, i.venc_frete, i.venc_rf].filter(ehData).map(d => String(d).slice(0, 10)).sort();

export const totalDaLinha = i => num(i.valor_item) + num(i.frete_inter) + num(i.taxa_rf);

/** A linha pertence ao ano quando o vencimento mais antigo dela cai nesse ano. Linha sem nenhuma data não entra (não dá para saber o ano). */
export function linhasDoAno(itens, ano = ANO_WRAPPED) {
  const lista = (itens || []).filter(i => !ehDisponivel(i) && txt(i.ceg));
  const doAno = [], semData = [];
  for (const i of lista) {
    const d = datasDaLinha(i)[0];
    if (!d) semData.push(i);
    else if (Number(d.slice(0, 4)) === ano) doAno.push(i);
  }
  return { doAno, semData: semData.length };
}

const normNome = s => txt(s).toLowerCase().replace(/\s+/g, " ");

/** Um grupo por CEG: nome, mês (do vencimento mais antigo), quantidade de itens e total em R$. Em ordem de data. */
export function cegsDoAno(linhas) {
  const por = new Map();
  for (const i of linhas) {
    const nome = txt(i.ceg);
    const g = por.get(nome) || { nome, qtd: 0, total: 0, data: "9999-99-99" };
    g.qtd += 1;
    g.total += totalDaLinha(i);
    const d = datasDaLinha(i)[0];
    if (d && d < g.data) g.data = d;
    por.set(nome, g);
  }
  return [...por.values()]
    .map(g => ({ ...g, mes: g.data.startsWith("9999") ? "" : MESES[Number(g.data.slice(5, 7)) - 1] }))
    .sort((a, b) => (a.data === b.data ? a.nome.localeCompare(b.nome) : a.data.localeCompare(b.data)));
}

/** Itens mais pedidos (mesmo nome = mesmo item), do maior para o menor; empate: maior valor, depois nome. */
export function itensMaisPedidos(linhas, limite = 3) {
  const por = new Map();
  for (const i of linhas) {
    const k = normNome(i.nome_do_item);
    if (!k) continue;
    const g = por.get(k) || { nome: txt(i.nome_do_item), qtd: 0, total: 0 };
    g.qtd += 1;
    g.total += totalDaLinha(i);
    por.set(k, g);
  }
  return [...por.values()].sort((a, b) => b.qtd - a.qtd || b.total - a.total || a.nome.localeCompare(b.nome)).slice(0, limite);
}

/** Linhas do ano com algum valor ainda em aberto (item, frete ou taxa com valor e sem baixa). */
export function emAberto(linhas) {
  return linhas.filter(i =>
    (num(i.valor_item) > 0 && !resolvido(i.pago_item)) ||
    (num(i.frete_inter) > 0 && !resolvido(i.pago_frete)) ||
    (num(i.taxa_rf) > 0 && !resolvido(i.pago_rf))).length;
}

/** Pagamentos confirmados (status "pago") no ano: quantidade e soma. A data é a da análise (ou a do envio, se não houver). */
export function pagamentosDoAno(pagamentos, ano = ANO_WRAPPED) {
  const ok = (pagamentos || []).filter(p => p && p.status === "pago" && Number(String(p.analisado_em || p.created_at || "").slice(0, 4)) === ano);
  return { qtd: ok.length, total: ok.reduce((a, p) => a + num(p.valor_total), 0) };
}

/** O badge mais alto entre os conquistados (ouro > prata > bronze; empate: o primeiro da lista). */
export function melhorBadge(badges) {
  const lista = (badges || []).filter(b => b && (b.tier || b.earned));
  if (!lista.length) return null;
  return lista.reduce((m, b) => ((RANK_TIER[b.tier] || 0) > (RANK_TIER[m.tier] || 0) ? b : m), lista[0]);
}

/** Status de colecionadora: só com o que é da própria joiner. */
export function status({ cegs, itens, abertos }) {
  if (cegs >= 5) return { titulo: "Joiner de Todas", texto: "Se abriu CEG, seu nome estava lá." };
  if (cegs >= 1 && abertos === 0) return { titulo: "Em dia com a ANTICEG", texto: "Nada pendente. A admin agradece." };
  if (itens >= 20) return { titulo: "Colecionadora de Peso", texto: "A estante já pediu reforço." };
  return { titulo: "Colecionadora Estratégica", texto: "Pouco, certeiro e sempre no prazo." };
}

const primeiroNome = j => txt(j.nome_site) || txt(j.nome).split(" ")[0] || txt(j.cog);
const arroba = j => txt(j.twitter || j.arroba || j.cog).replace(/^@+/, "");

/**
 * Tudo o que as stories precisam. `vazio` = a joiner não tem nenhuma linha com data no ano (a tela mostra um aviso em vez das stories).
 * `semData` = linhas dela que ficaram de fora por não terem data de vencimento.
 */
export function montarWrapped({ joiner = {}, itens = [], pagamentos = [], badges = [], ano = ANO_WRAPPED } = {}) {
  const { doAno, semData } = linhasDoAno(itens, ano);
  const cegs = cegsDoAno(doAno);
  const total = cegs.reduce((a, c) => a + c.total, 0);
  const abertos = emAberto(doAno);
  const peso = c => (total > 0 ? c.total : c.qtd);
  const somaPeso = cegs.reduce((a, c) => a + peso(c), 0) || 1;
  const relevo = [...cegs].sort((a, b) => peso(b) - peso(a)).map(c => ({ nome: c.nome, total: c.total, qtd: c.qtd, pct: Math.round(peso(c) / somaPeso * 100) }));
  const pag = pagamentosDoAno(pagamentos, ano);
  return {
    ano, nome: primeiroNome(joiner), handle: arroba(joiner),
    vazio: doAno.length === 0, semData,
    cegs, itens: doAno.length, total, abertos,
    cartas: itensMaisPedidos(doAno, 3),
    relevo,
    pagamentos: pag.qtd > 0 ? pag : null,
    badge: melhorBadge(badges),
    status: status({ cegs: cegs.length, itens: doAno.length, abertos }),
  };
}

/** Texto do botão "Copiar resumo". */
export function resumoParaCopiar(d) {
  return [
    `Meu ANTICEG Wrapped ${d.ano}`,
    `Status: ${d.status.titulo}`,
    `${d.cegs.length} ${d.cegs.length === 1 ? "CEG" : "CEGs"} · ${d.itens} ${d.itens === 1 ? "item" : "itens"}`,
    d.badge ? `SKZOO: ${d.badge.label}` : null,
    d.cartas[0] ? `Carta nº 1: ${d.cartas[0].nome}` : null,
  ].filter(Boolean).join("\n");
}
