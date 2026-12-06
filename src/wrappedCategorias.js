// ANTICEG Wrapped: descobre o TIPO de um item (photocard, pelúcia, roupa, chaveiro) só pelo nome que está na masterlist.
// A masterlist não tem coluna de tipo, então isto é por palavras-chave (sem acento, sem diferença de maiúsculas). Item que não se encaixa
// em nenhum tipo simplesmente fica de fora dos "top 3 por tipo". Funções puras, sem rede.

export const semAcento = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Os 8 membros, com os apelidos e os SKZOO que representam cada um (usado nos photocards). */
export const MEMBROS = [
  { nome: "Bang Chan", re: /\b(bang ?chan|bangchan|chris|chan|wolf ?chan)\b/ },
  { nome: "Lee Know", re: /\b(lee ?know|leeknow|minho|leebit)\b/ },
  { nome: "Changbin", re: /\b(changbin|dwaekki)\b/ },
  { nome: "Hyunjin", re: /\b(hyunjin|jiniret)\b/ },
  { nome: "Han", re: /\b(han|jisung|han ?quokka|quokka)\b/ },
  { nome: "Felix", re: /\b(felix|lix|bbokari)\b/ },
  { nome: "Seungmin", re: /\b(seungmin|puppy ?m)\b/ },
  { nome: "I.N", re: /\b(i\.n|jeongin|fox ?[il]\.?ny)\b/ },
];

/** Os 8 SKZOO (usado nas pelúcias). */
export const SKZOO = [
  { nome: "Wolf Chan", re: /\bwolf ?chan\b/ },
  { nome: "Leebit", re: /\bleebit\b/ },
  { nome: "Dwaekki", re: /\bdwaekki\b/ },
  { nome: "FoxI.Ny", re: /\bfox ?[il]\.?ny\b/ },
  { nome: "Han Quokka", re: /\b(han ?quokka|quokka)\b/ },
  { nome: "Bbokari", re: /\bbbokari\b/ },
  { nome: "PuppyM", re: /\bpuppy ?m\b/ },
  { nome: "Jiniret", re: /\bjiniret\b/ },
];

const RE_CHAVEIRO = /key ?ring|key ?chain|chaveiro/;
const RE_ROUPA = /\b(hood|hoodie|moletom|fleece|jaqueta|jacket|camisa|camiseta|t-?shirt|tee|zip-?up|casaco|sweatshirt|crewneck|shorts?|calca|pants|bone|beanie|gorro|meias?|socks?|pijama|cardigan|windbreaker|jersey)\b/;
const RE_NAO_ROUPA = /blanket|cobertor|manta|travesseiro|pillow/;
const RE_PELUCIA = /plush|pelucia|plushie|bonec[oa]|\bdoll\b/;
const RE_PHOTOCARD = /photo ?-?card|\bpcs?\b|polaroid|unit card|trading card|\bcards?\b/;
const RE_NAO_PHOTOCARD = /holder|binder|sleeve|toploader|case|game|jogo|capa/;
const RE_NAO_ITEM = /^(frete|taxa|embalagem|ajuste|desconto|multa|reembolso|shipping|envio)\b/;

/** "photocard" | "pelucia" | "roupa" | "chaveiro" | null. Se o nome casa com mais de um, vale esta ordem: chaveiro, roupa, pelúcia, photocard. */
export function tipoDoItem(nome) {
  const n = semAcento(nome);
  if (!n) return null;
  if (RE_CHAVEIRO.test(n)) return "chaveiro";
  if (RE_ROUPA.test(n) && !RE_NAO_ROUPA.test(n)) return "roupa";
  if (RE_PELUCIA.test(n)) return "pelucia";
  if (RE_PHOTOCARD.test(n) && !RE_NAO_PHOTOCARD.test(n)) return "photocard";
  return null;
}

/**
 * Membros citados no nome (um card de unit com dois membros devolve os dois).
 * "IN" solto no começo do nome (ex.: "IN PHOTOCARD SKZOO") só vale para photocard: em outros itens seria a palavra "in".
 */
export function membrosDoItem(nome) {
  const n = semAcento(nome);
  const achados = MEMBROS.filter(m => m.re.test(n)).map(m => m.nome);
  if (!achados.includes("I.N") && /^in\b/.test(n) && tipoDoItem(nome) === "photocard") achados.push("I.N");
  return achados;
}

/** O SKZOO citado no nome, ou null. */
export const skzooDoItem = nome => { const n = semAcento(nome); const s = SKZOO.find(x => x.re.test(n)); return s ? s.nome : null; };

/** Falso para linhas que não são produto (frete, taxa, embalagem, ajuste...). */
export const ehProduto = nome => { const n = semAcento(nome); return n !== "" && !RE_NAO_ITEM.test(n); };
