// ANTICEG Wrapped: monta o que cada story mostra usando SÓ os dados da própria joiner (itens da masterlist dela e badges dela).
// Nada aqui olha outras joiners: ranking, comunidade e "gêmea de CEG" ficam para uma 2ª etapa (precisam de função SQL e de decisão de privacidade).
// Funções puras, sem rede: a tela (Wrapped.jsx) busca os dados e entrega para montarWrapped().

import { tipoDoItem, membrosDoItem, skzooDoItem, ehProduto } from "./wrappedCategorias.js";
import { shipDaDupla } from "./wrappedShips.js";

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

/**
 * Um grupo por CEG: nome, mês (do vencimento mais antigo), quantidade de itens, total em R$ e o `destaque` (o item mais caro da CEG, só o nome).
 * Em ordem de data. O total existe só para o relevo: o recibo mostra o destaque e NÃO mostra valores.
 */
export function cegsDoAno(linhas) {
  const por = new Map();
  const melhor = new Map();   // CEG -> valor e total do item que hoje é o destaque (só para comparar)
  for (const i of linhas) {
    const nome = txt(i.ceg);
    const g = por.get(nome) || { nome, qtd: 0, total: 0, data: "9999-99-99", destaque: "" };
    g.qtd += 1;
    g.total += totalDaLinha(i);
    const d = datasDaLinha(i)[0];
    if (d && d < g.data) g.data = d;
    const item = txt(i.nome_do_item), v = num(i.valor_item), t = totalDaLinha(i), m = melhor.get(nome) || { v: -1, t: -1 };
    if (ehProduto(item) && (v > m.v || (v === m.v && (t > m.t || (t === m.t && item.localeCompare(g.destaque) < 0))))) { g.destaque = item; melhor.set(nome, { v, t }); }
    por.set(nome, g);
  }
  return [...por.values()]
    // vDestaque = valor do item de destaque, SÓ para escolher o destaque do mês (reciboPorMes); nenhuma tela mostra isso
    .map(g => ({ ...g, mes: g.data.startsWith("9999") ? "" : MESES[Number(g.data.slice(5, 7)) - 1], vDestaque: g.destaque ? melhor.get(g.nome).v : -1 }))
    .sort((a, b) => (a.data === b.data ? a.nome.localeCompare(b.nome) : a.data.localeCompare(b.data)));
}

/**
 * O recibo, mês a mês: SEMPRE 12 linhas (jan a dez). Em cada mês vai o destaque do mês, que é o item mais caro entre as CEGs daquele mês
 * (empate: a CEG de maior total, depois o nome), mostrado só pelo nome, nunca pelo valor. Mês sem CEG vem com `ceg` e `item` vazios.
 * O mês de uma CEG é o do vencimento mais antigo dela (o mesmo de cegsDoAno).
 */
export function reciboPorMes(cegs) {
  return MESES.map(mes => {
    const doMes = (cegs || []).filter(c => c.mes === mes)
      .sort((a, b) => (b.vDestaque - a.vDestaque) || (b.total - a.total) || a.nome.localeCompare(b.nome));
    const c = doMes[0];
    return { mes, ceg: c ? c.nome : "", item: c ? c.destaque : "" };
  });
}

/** A frase de baixo do "Este ano você entrou em N CEGs": com 12 CEGs ou mais vira "Tipo N CEGs por mês"; com menos, "Uma a cada X meses". */
export function ritmoDeCegs(n) {
  if (n <= 1) return "Uma só, mas entrou com tudo.";
  if (n < 12) return `Uma a cada ${(Math.round(12 / n * 10) / 10).toLocaleString("pt-BR")} meses, mais ou menos.`;
  const porMes = Math.round(n / 12);
  return `Tipo ${porMes} ${porMes === 1 ? "CEG" : "CEGs"} por mês, mais ou menos.`;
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

const TIPOS = ["photocard", "pelucia", "roupa", "chaveiro"];

/**
 * Top 3 por tipo de produto, só dos tipos em que a joiner tem itens:
 *   photocard → por membro (o card de unit conta para os dois membros; card sem membro no nome não entra)
 *   pelúcia   → por SKZOO (sem SKZOO no nome, pelo nome do item)
 *   roupa e chaveiro → pelo nome do item
 * Cada linha da masterlist é 1 unidade. Ordem: mais unidades; empate: maior valor (só para desempatar, nunca aparece), depois nome.
 * Devolve [{ tipo, qtdTotal, top: [{ nome, qtd }] }] na ordem photocard, pelúcia, roupa, chaveiro.
 */
export function topPorTipo(linhas, limite = 3) {
  const grupos = Object.fromEntries(TIPOS.map(t => [t, new Map()]));
  const qtdTotal = Object.fromEntries(TIPOS.map(t => [t, 0]));
  const soma = (tipo, chave, nome, total) => {
    const g = grupos[tipo].get(chave) || { nome, qtd: 0, total: 0 };
    g.qtd += 1; g.total += total;
    grupos[tipo].set(chave, g);
  };
  for (const i of linhas) {
    const nome = txt(i.nome_do_item);
    const tipo = tipoDoItem(nome);
    if (!tipo) continue;
    const total = totalDaLinha(i);
    if (tipo === "photocard") {
      const membros = membrosDoItem(nome);
      if (!membros.length) continue;
      membros.forEach(m => soma(tipo, m, m, total));
    } else if (tipo === "pelucia") {
      const skzoo = skzooDoItem(nome);
      soma(tipo, skzoo || normNome(nome), skzoo || nome, total);
    } else soma(tipo, normNome(nome), nome, total);
    qtdTotal[tipo] += 1;
  }
  return TIPOS.filter(t => grupos[t].size > 0).map(tipo => ({
    tipo, qtdTotal: qtdTotal[tipo],
    top: [...grupos[tipo].values()].sort((a, b) => b.qtd - a.qtd || b.total - a.total || a.nome.localeCompare(b.nome)).slice(0, limite).map(({ nome, qtd }) => ({ nome, qtd })),
  }));
}

/**
 * Membros mais claimados: cada linha do ano conta 1 claim para cada membro citado no nome do item (de qualquer tipo; um card de unit conta
 * para os dois). Ordem: mais claims; empate: maior valor (só para desempatar, nunca aparece), depois nome. [{ nome, qtd }]
 */
export function membrosMaisClaimados(linhas) {
  const por = new Map();
  for (const i of linhas) {
    const total = totalDaLinha(i);
    for (const m of membrosDoItem(txt(i.nome_do_item))) {
      const g = por.get(m) || { nome: m, qtd: 0, total: 0 };
      g.qtd += 1; g.total += total;
      por.set(m, g);
    }
  }
  return [...por.values()].sort((a, b) => b.qtd - a.qtd || b.total - a.total || a.nome.localeCompare(b.nome)).map(({ nome, qtd }) => ({ nome, qtd }));
}

/** Ship do ano da joiner: os dois membros que ela mais claimou. null se ela tem claim de menos de dois membros. */
export function shipDoAno(linhas) {
  const [a, b] = membrosMaisClaimados(linhas);
  return a && b ? shipDaDupla(a.nome, b.nome) : null;
}

/** Linhas do ano com algum valor ainda em aberto (item, frete ou taxa com valor e sem baixa). */
export function emAberto(linhas) {
  return linhas.filter(i =>
    (num(i.valor_item) > 0 && !resolvido(i.pago_item)) ||
    (num(i.frete_inter) > 0 && !resolvido(i.pago_frete)) ||
    (num(i.taxa_rf) > 0 && !resolvido(i.pago_rf))).length;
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
export function montarWrapped({ joiner = {}, itens = [], badges = [], ano = ANO_WRAPPED } = {}) {
  const { doAno, semData } = linhasDoAno(itens, ano);
  const cegs = cegsDoAno(doAno);
  const total = cegs.reduce((a, c) => a + c.total, 0);
  const abertos = emAberto(doAno);
  const peso = c => (total > 0 ? c.total : c.qtd);
  const somaPeso = cegs.reduce((a, c) => a + peso(c), 0) || 1;
  const relevo = [...cegs].sort((a, b) => peso(b) - peso(a)).map(c => ({ nome: c.nome, total: c.total, qtd: c.qtd, pct: Math.round(peso(c) / somaPeso * 100) }));
  return {
    ano, nome: primeiroNome(joiner), handle: arroba(joiner),
    vazio: doAno.length === 0, semData,
    cegs, itens: doAno.length, total, abertos,
    reciboMeses: reciboPorMes(cegs),
    cartas: itensMaisPedidos(doAno, 3),
    categorias: topPorTipo(doAno, 3),
    ship: shipDoAno(doAno),
    relevo,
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
    d.cartas[0] ? `Item nº 1: ${d.cartas[0].nome}` : null,
  ].filter(Boolean).join("\n");
}
