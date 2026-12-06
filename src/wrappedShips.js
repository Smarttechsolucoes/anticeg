// ANTICEG Wrapped: nome de cada ship (as 28 duplas dos 8 membros) e qual SKZOO representa cada membro. Dados puros, sem rede.
// A busca é em qualquer ordem: "Han + Lee Know" e "Lee Know + Han" dão sempre MinSung, e a dupla sai sempre na ordem de ORDEM.

/** Ordem em que os membros aparecem dentro de cada dupla (a mesma da lista de ships). */
export const ORDEM = ["Bang Chan", "Lee Know", "Changbin", "Hyunjin", "Han", "Felix", "Seungmin", "I.N"];

/** Qual SKZOO usar para cada membro (grafia dos nomes como aparecem nas stories). */
export const SKZOO_DO_MEMBRO = {
  "Bang Chan": "Wolf Chan",
  "Lee Know": "Leebit",
  "Changbin": "Dwaekki",
  "Hyunjin": "Jiniret",
  "Han": "Han Quokka",
  "Felix": "BbokAri",
  "Seungmin": "PuppyM",
  "I.N": "FoxI.Ny",
};

// [nome do ship, membro, membro]
const LISTA = [
  ["MinChan", "Bang Chan", "Lee Know"], ["BinChan", "Bang Chan", "Changbin"], ["HyunChan", "Bang Chan", "Hyunjin"], ["ChanSung", "Bang Chan", "Han"],
  ["ChanLix", "Bang Chan", "Felix"], ["ChanMin", "Bang Chan", "Seungmin"], ["ChanIn", "Bang Chan", "I.N"],
  ["MinBin", "Lee Know", "Changbin"], ["HyunHo", "Lee Know", "Hyunjin"], ["MinSung", "Lee Know", "Han"], ["MinLix", "Lee Know", "Felix"],
  ["2Min", "Lee Know", "Seungmin"], ["JeongHo", "Lee Know", "I.N"],
  ["ChangJin", "Changbin", "Hyunjin"], ["BinSung", "Changbin", "Han"], ["ChangLix", "Changbin", "Felix"], ["SeungBin", "Changbin", "Seungmin"], ["BinIn", "Changbin", "I.N"],
  ["HyunSung", "Hyunjin", "Han"], ["HyunLix", "Hyunjin", "Felix"], ["SeungJin", "Hyunjin", "Seungmin"], ["HyunIn", "Hyunjin", "I.N"],
  ["JiLix", "Han", "Felix"], ["HanSeung", "Han", "Seungmin"], ["HanIn", "Han", "I.N"],
  ["SeungLix", "Felix", "Seungmin"], ["JeongLix", "Felix", "I.N"],
  ["SeungIn", "Seungmin", "I.N"],
];

const indice = m => ORDEM.indexOf(m);
const chave = (a, b) => [indice(a), indice(b)].sort((x, y) => x - y).join("-");
const POR_DUPLA = new Map(LISTA.map(([nome, a, b]) => [chave(a, b), nome]));

/** Todos os ships como [nome, membroA, membroB] (para conferir e para testes). */
export const TODOS_OS_SHIPS = LISTA.map(l => [...l]);

/**
 * O ship de uma dupla de membros, em qualquer ordem. Devolve null se algum nome não for um dos 8 membros ou se forem o mesmo membro.
 * { nome: "MinSung", membros: ["Lee Know", "Han"], skzoo: ["Leebit", "Han Quokka"] }
 */
export function shipDaDupla(a, b) {
  if (indice(a) < 0 || indice(b) < 0 || a === b) return null;
  const nome = POR_DUPLA.get(chave(a, b));
  if (!nome) return null;
  const membros = [a, b].sort((x, y) => indice(x) - indice(y));
  return { nome, membros, skzoo: membros.map(m => SKZOO_DO_MEMBRO[m]) };
}
