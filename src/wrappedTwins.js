// ANTICEG Wrapped, CLAIM TWINS: entre todas as joiners (decisão da dona em 06/12: todas autorizam aparecer), acha quem tem a coleção de claims mais parecida com a de cada uma.
// Funções puras, sem rede e sem banco. RODA NO NAVEGADOR: a tela (Wrapped.jsx) recebe de wrapped_claims_comunidade() (supabase/sql/wrapped_twins.sql) uma linha por
// claim de 2026 de todas as joiners (cadastro, @, CEG, nome do item, vencimentos, status; sem valor, pagamento nem dado pessoal: o mesmo que a lista de cada CEG
// já mostra à comunidade), agrupa por cadastro atual (participantesDeLinhas: uma troca de @ durante o ano não separa a coleção) e pede twinDe().
// O que a tela MOSTRA é só o resultado de twinDe(): o @ da twin, os dois membros e até 3 coincidências. As linhas das outras joiners não vão para a tela.
//
// Regras (as da dona do produto):
//   1. Vale o claim confirmado do ano (linhasDoAno); cancelado, "Disponível" e linha que não é produto (frete, taxa...) ficam de fora.
//   2. Mais peso: o MESMO ITEM/VERSÃO do mesmo membro (o set é ignorado: o mesmo POB em sets diferentes é o mesmo item).
//      Depois: o mesmo MEMBRO na mesma CEG (mesmo lançamento ou loja). Por último: o ESTILO (membros mais claimados e tipos de item).
//   3. Os itens em comum entram em PROPORÇÃO às duas coleções (Ochiai: comuns / raiz(tamanho A x tamanho B)), então quem dá claim em tudo não vira twin de todo mundo.
//      Cada item conta uma vez, não importa quantas linhas ou sets ele tenha.
//   4. Só vira twin quem tem pelo menos uma coincidência REAL (item igual ou o mesmo membro na mesma CEG): estilo parecido sozinho não basta.
//   5. "Twins de verdade" = a escolha é recíproca (cada uma é a primeira da outra). Pouca informação = "mistério".

import { MEMBROS, tipoDoItem, membrosDoItem, ehProduto, semAcento } from "./wrappedCategorias.js";
import { linhasDoAno, membrosMaisClaimados, ANO_WRAPPED } from "./wrappedDados.js";

/** Quem tem menos itens distintos que isto não entra na comparação (pouca informação). */
export const MIN_ITENS = 3;
/** Quanto cada camada vale na nota (somam 1). A camada do item igual domina; o estilo só refina. */
export const PESOS = { item: 0.55, membroNaCeg: 0.30, estilo: 0.15 };

const txt = v => String(v ?? "").trim();
const MEMBROS_G = MEMBROS.map(m => new RegExp(m.re.source, "g"));

/** Claim cancelado na masterlist (coluna status). Linha cancelada nunca entra na comparação. */
export const ehCancelado = linha => /cancel/.test(semAcento(linha && linha.status));

/**
 * O "nome da versão" do item: o nome sem o membro, sem a palavra photocard/card e SEM o set. Assim "LEE KNOW PHOTOCARD SOUNDWAVE POB SET A" e
 * "... SET B" viram a mesma versão ("soundwave pob").
 */
export function versaoDoItem(nome) {
  let n = semAcento(nome);
  for (const re of MEMBROS_G) n = n.replace(re, " ");
  return n
    .replace(/\(?\bset[\s-]+(?:[a-z]|\d{1,2})\b\)?/g, " ")
    .replace(/\b(photo ?-?cards?|pcs?|cards?|unit|polaroid)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

const titulo = s => s.replace(/\b[a-z]/g, c => c.toUpperCase());

function itemDaLinha(linha) {
  const nome = txt(linha.nome_do_item);
  const membros = membrosDoItem(nome);
  const versao = versaoDoItem(nome);
  const ceg = txt(linha.ceg);
  return { nome, ceg, membros, versao, tipo: tipoDoItem(nome) || "outro", chave: `${semAcento(ceg)}|${[...membros].sort().join("+")}|${versao}` };
}

/** As linhas que contam como claim da joiner no ano: do ano, não canceladas, produto de verdade. */
export function claimsDoAno(linhas, ano = ANO_WRAPPED) {
  return linhasDoAno(linhas, ano).doAno.filter(l => !ehCancelado(l) && ehProduto(l.nome_do_item));
}

/**
 * O perfil de coleção de um participante: itens distintos (cada um uma vez), pares membro+CEG, contagem por membro e por tipo, e o membro mais claimado.
 * `participante` = { id, arroba, linhas }.
 */
export function perfilDe({ id, arroba, linhas }, ano = ANO_WRAPPED) {
  const claims = claimsDoAno(linhas, ano);
  const itens = new Map();
  for (const l of claims) {
    const it = itemDaLinha(l);
    if (!it.membros.length && !it.versao) continue;                  // nome sem membro e sem versão não diz nada
    if (!itens.has(it.chave)) itens.set(it.chave, it);
  }
  const membroNaCeg = new Set(), membros = new Map(), tipos = new Map();
  for (const it of itens.values()) {
    for (const m of it.membros) { membroNaCeg.add(`${semAcento(it.ceg)}|${m}`); membros.set(m, (membros.get(m) || 0) + 1); }
    tipos.set(it.tipo, (tipos.get(it.tipo) || 0) + 1);
  }
  const top = membrosMaisClaimados(claims)[0];
  return { id, arroba: txt(arroba).replace(/^@+/, ""), itens, membroNaCeg, membros, tipos, topMembro: top ? top.nome : null };
}

const ochiai = (a, b) => {
  if (!a.size || !b.size) return { c: 0, comuns: [] };
  const comuns = [...a].filter(x => b.has(x)).sort();
  return { c: comuns.length / Math.sqrt(a.size * b.size), comuns };
};
const cosseno = (a, b) => {
  let dot = 0, na = 0, nb = 0;
  for (const [k, v] of a) { na += v * v; dot += v * (b.get(k) || 0); }
  for (const v of b.values()) nb += v * v;
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
};

/** Compara dois perfis. `evidencia` = quantas coincidências reais existem (item igual + membro na mesma CEG); sem nenhuma, não há twin. */
export function comparar(a, b) {
  const item = ochiai(new Set(a.itens.keys()), new Set(b.itens.keys()));
  const naCeg = ochiai(a.membroNaCeg, b.membroNaCeg);
  const estilo = (cosseno(a.membros, b.membros) + cosseno(a.tipos, b.tipos)) / 2;
  return {
    score: PESOS.item * item.c + PESOS.membroNaCeg * naCeg.c + PESOS.estilo * estilo,
    itensComuns: item.comuns, membrosNaCegComuns: naCeg.comuns,
    evidencia: item.comuns.length + naCeg.comuns.length,
  };
}

/**
 * Junta as linhas que o servidor devolve (uma por claim, de todas as joiners: { cadastro, arroba, ceg, nome_do_item, venc_*, status }) em participantes,
 * UM por cadastro, para a troca de @ não dividir a coleção de ninguém. `cadastro` vem em minúsculas do servidor; o @ mostrado é o de hoje.
 */
export function participantesDeLinhas(linhas) {
  const por = new Map();
  for (const r of linhas || []) {
    const id = txt(r && r.cadastro).toLowerCase();
    if (!id) continue;
    const p = por.get(id) || { id, arroba: "", linhas: [] };
    if (!p.arroba) p.arroba = txt(r.arroba);
    p.linhas.push(r);
    por.set(id, p);
  }
  return [...por.values()].map(p => ({ ...p, arroba: p.arroba || p.id }));
}

const elegivel = p => p.itens.size >= MIN_ITENS;

/** A melhor twin de `p` no `pool` (já só com quem tem informação). Empate: nota, mais itens iguais, mais membro+CEG iguais, depois o id (não depende da ordem de entrada). */
function melhorDe(p, pool) {
  let melhor = null;
  for (const q of pool) {
    if (q.id === p.id) continue;
    const c = comparar(p, q);
    if (c.evidencia === 0) continue;
    const r = { outro: q, cmp: c };
    if (!melhor || cmpMelhor(r, melhor) < 0) melhor = r;
  }
  return melhor;
}
const cmpMelhor = (x, y) =>
  y.cmp.score - x.cmp.score
  || y.cmp.itensComuns.length - x.cmp.itensComuns.length
  || y.cmp.membrosNaCegComuns.length - x.cmp.membrosNaCegComuns.length
  || String(x.outro.id).localeCompare(String(y.outro.id));

/** "N photocards iguais" / "1 photocard igual". */
const iguais = (n, un, unPlural) => `${n} ${n === 1 ? un : unPlural} ${n === 1 ? "igual" : "iguais"}`;

/**
 * Até 3 coincidências, todas reais (saem dos itens que as duas têm; nada é inventado):
 *   1. quantos itens iguais (photocards, se for o caso); sem item igual, o mesmo membro na mesma CEG
 *   2. o membro com mais claim das duas, ou os dois membros se forem diferentes
 *   3. a mesma POB (nome real), ou então a CEG em que as duas estiveram
 */
export function coincidenciasDe(a, b, cmp) {
  const comuns = cmp.itensComuns.map(k => a.itens.get(k));
  const cards = comuns.filter(i => i.tipo === "photocard");
  const linhas = [];

  if (cards.length) linhas.push(`Vocês deram claim em ${iguais(cards.length, "photocard", "photocards")}.`);
  else if (comuns.length) linhas.push(`Vocês deram claim em ${iguais(comuns.length, "item", "itens")}.`);
  else if (cmp.membrosNaCegComuns.length) {
    const [cegKey, membro] = cmp.membrosNaCegComuns[0].split("|");
    const ceg = [...a.itens.values()].find(i => semAcento(i.ceg) === cegKey)?.ceg || cegKey;
    linhas.push(`Vocês pegaram ${membro} na mesma CEG: ${ceg}.`);
  }

  if (a.topMembro && b.topMembro) {
    linhas.push(a.topMembro === b.topMembro
      ? `${a.topMembro} foi o membro com mais claim das duas.`
      : `Seu membro com mais claim é ${a.topMembro}; o da sua twin é ${b.topMembro}.`);
  }

  const pob = comuns.filter(i => /\bpob\b/.test(i.versao)).sort((x, y) => x.chave.localeCompare(y.chave))[0];
  if (pob) {
    const rotulo = titulo(pob.versao.replace(/\bpob\b/g, " ").replace(/\s+/g, " ").trim()) || pob.ceg;
    linhas.push(`E vocês ainda pegaram a mesma POB: ${rotulo}.`);
  } else if (comuns.length) {
    const cegs = [...new Set(comuns.map(i => i.ceg))].slice(0, 2);
    linhas.push(`As duas estavam ${cegs.length === 1 ? "na CEG" : "nas CEGs"} ${cegs.join(" e ")}.`);
  }
  return linhas.slice(0, 3);
}

/**
 * O que a tela pode receber sobre a twin de `id` (e SÓ isto): { estado: "misterio" } ou
 * { estado: "twin", selo: "verdadeira" | null, twin: { arroba }, membros: { voce, twin }, coincidencias: [até 3 frases] }.
 * Não devolve nota, tamanho da coleção da outra pessoa, nem as outras candidatas.
 * `participantes` = todas as joiners (decisão da dona em 06/12: todas autorizam aparecer): [{ id, arroba, linhas }].
 */
export function twinDe(participantes, id, ano = ANO_WRAPPED) {
  const perfis = (participantes || []).map(p => perfilDe(p, ano));
  const eu = perfis.find(p => p.id === id);
  if (!eu || !elegivel(eu)) return { estado: "misterio" };
  const pool = perfis.filter(elegivel);
  const minha = melhorDe(eu, pool);
  if (!minha) return { estado: "misterio" };
  const dela = melhorDe(minha.outro, pool);
  const reciproca = !!dela && dela.outro.id === eu.id;
  return {
    estado: "twin",
    selo: reciproca ? "verdadeira" : null,
    twin: { arroba: minha.outro.arroba },
    membros: { voce: eu.topMembro, twin: minha.outro.topMembro },
    coincidencias: coincidenciasDe(eu, minha.outro, minha.cmp),
  };
}

/** O texto do card compartilhável. O @ da twin fica OCULTO por padrão (sempre o mesmo tamanho: não dá pista); `mostrarArroba` o mostra. Sem twin, vazio. */
export function textoDoCard(twin, ano = ANO_WRAPPED, mostrarArroba = false) {
  if (!twin || twin.estado !== "twin") return "";
  return [
    `CLAIM TWINS · antiCEG Wrapped ${ano}`,
    `Minha claim twin é ${mostrarArroba ? `@${twin.twin.arroba}` : "@••••••"}`,
    twin.selo === "verdadeira" ? "Twins de verdade ✦" : null,
    "",
    ...twin.coincidencias,
  ].filter(x => x !== null).join("\n");
}
