// Busca da aba PAGAMENTOS do Admin: por @ da joiner e por item (nome, CEG, código da linha). Funções puras, testadas em tests/pagamentos-busca.test.mjs.
//
// Como a busca funciona (a mesma em Formulário, Em aberto, Atrasados e Status):
//   • sem acento e sem diferença de maiúsculas;
//   • cada palavra digitada precisa aparecer (é "E": "ana lucky" = @ana E "lucky");
//   • uma palavra que COMEÇA com "@" procura só no @ da joiner (começo do @), para "@ana" não trazer item que tenha "ana" no nome;
//   • uma palavra sem "@" procura em tudo: @ e nome da joiner, nome do item, CEG e código da linha.
// Não busca e-mail, CPF nem endereço de ninguém.

export const semAcento = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Palavras da busca: [{ txt, arroba }]. Vazio = sem filtro. Um "@" sozinho é ignorado. */
export function termosDaBusca(q) {
  return semAcento(q).split(/\s+/).map(p => p.trim()).filter(Boolean)
    .map(p => p.startsWith("@") ? { txt: p.replace(/^@+/, ""), arroba: true } : { txt: p, arroba: false })
    .filter(t => t.txt.length > 0);
}

/** Texto do item que entra na busca: nome do item, CEG e código da linha. */
export const textoDoItem = it => [it?.nome_do_item, it?.ceg, it?.id_linha].filter(v => v != null && v !== "").join(" ");

/**
 * A linha casa com TODAS as palavras? `cog` = @ da joiner (sem @), `nome` = nome da joiner, `item` = texto do item (ou de todos os itens de uma demanda).
 * Palavra com "@": só o começo do @; palavra comum: em qualquer um dos três.
 */
export function casa(termos, { cog = "", nome = "", item = "" } = {}) {
  if (!termos || termos.length === 0) return true;
  const arroba = semAcento(cog), tudo = semAcento(`${cog} ${nome} ${item}`);
  return termos.every(t => t.arroba ? arroba.startsWith(t.txt) : tudo.includes(t.txt));
}

/** Uma demanda de pagamento (formulário) casa quando o @, o nome da joiner, o número (#id) ou qualquer item dela casa. */
export const demandaCasa = (termos, d, nomeDaJoiner) =>
  casa(termos, { cog: d?.joiner_cog, nome: nomeDaJoiner, item: `#${d?.id ?? ""} ${(d?.itens || []).map(textoDoItem).join(" ")}` });

/** Dentro de uma demanda, este item casa SOZINHO com as palavras que não são de @? (para destacar o item buscado). */
export function itemCasaSozinho(termos, it) {
  const comuns = (termos || []).filter(t => !t.arroba);
  return comuns.length > 0 && casa(comuns, { item: textoDoItem(it) });
}

/** Há palavra que fala de item (sem @)? Só então faz sentido destacar/atenuar itens. */
export const buscaTemItem = termos => (termos || []).some(t => !t.arroba);
