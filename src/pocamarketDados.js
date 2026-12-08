// POCAMARKET · COREIA (/na-coreia/pocamarket) — solicitação de photocards dos vendedores participantes dos eventos presenciais do Pocamarket.
// Como no Personal Shopper: não é pedido de compra nem de pagamento; o envio não garante a compra (FAQ "Pocamarket" em naCoreiaFaq.js).
// Aqui ficam as datas, os textos e as regras de validação; a tela está em Pocamarket.jsx.
import { normalizarLink } from "./coolhuntingDados.js";

export const POCAMARKET_CFG = {
  tabela: "pedidos_pocamarket", pasta: "pocamarket", produto: "POCAMARKET · COREIA",
  titulo: "Pocamarket", sub: "Photocards dos vendedores participantes dos eventos presenciais do Pocamarket.",
  site: "https://pocamarket.com/",
  // janela de envio (horário de Brasília). Antes: a página abre, mas não aceita envio. Depois: encerrada.
  abre: new Date("2026-12-15T00:00:00-03:00"),
  fecha: new Date("2027-01-03T23:59:59-03:00"),
  periodo: "15/12/2026 — 03/01/2027",
  maxItens: 30,
  maxBytes: 26000,     // o servidor (pedido_loja_criar) recusa acima de 30.000 bytes
  grupoWhatsapp: null,
};

export const MEMBROS_SKZ = ["Bang Chan", "Lee Know", "Changbin", "Hyunjin", "Han", "Felix", "Seungmin", "I.N"];
export const LIMITES_PC = { artista: 60, membro: 40, album: 100, vendedor: 80, link: 400, info: 300 };
export const QTD_MAX_PC = 10;
const LINK_GUARDADO_MAX = 1000;   // o campo aceita 400 letras; acentos e hangul viram %XX no endereço e ele cresce
/** Link do anúncio: "" (sem link), o endereço com https:// completado, ou null (não é um endereço de site). */
export const linkDoAnuncio = v => normalizarLink(v, LINK_GUARDADO_MAX);

export const photocardVazio = uid => ({
  uid, salvo: false,
  foto: null, previewUrl: null, fotoId: null, fotoUrl: null,   // igual ao Personal Shopper (foto reduzida, prévia local, arquivo único, endereço depois de enviada)
  artista: "Stray Kids", membro: "", album: "", vendedor: "", link: "", preco: "", qtd: "1", info: "",
});

const txt = v => String(v ?? "").trim();
/** "15.000", "15,000", "₩ 15000", "15000원" → 15000. O won não tem centavos: ponto e vírgula são só separador de milhar. Outro texto → NaN. */
export const precoEmWon = v => { const s = String(v ?? "").replace(/[.,\s₩원]/g, ""); return /^\d{1,9}$/.test(s) ? Number(s) : NaN; };

/** Mensagem de erro do photocard, ou null se estiver tudo certo para salvar. */
export function validarPhotocard(p) {
  if (!p.foto) return "Adicione o print do anúncio ou uma foto do photocard.";
  const q = Number(p.qtd);
  if (!Number.isInteger(q) || q < 1 || q > QTD_MAX_PC) return `A quantidade deve ser um número inteiro entre 1 e ${QTD_MAX_PC}.`;
  if (linkDoAnuncio(p.link) === null) return "O link do anúncio não parece um endereço de site (ex.: pocamarket.com/...).";
  if (txt(p.preco)) {
    const w = precoEmWon(p.preco);
    if (!Number.isInteger(w)) return "O preço do anúncio deve ser só o número em won (₩), por exemplo 15000.";
  }
  for (const [campo, max] of Object.entries(LIMITES_PC)) if (txt(p[campo]).length > max) return `Um dos campos passou de ${max} caracteres.`;
  return null;
}

/** Um photocard no formato guardado no banco (itens[] do pedido). */
export function photocardParaPedido(p, n, fotoUrl) {
  return {
    n, foto_url: fotoUrl,
    artista: txt(p.artista) || null, membro: txt(p.membro) || null, album: txt(p.album) || null, vendedor: txt(p.vendedor) || null,
    link: linkDoAnuncio(p.link) || null, preco_krw: txt(p.preco) ? precoEmWon(p.preco) : null, qtd: Number(p.qtd), info: txt(p.info) || null,
  };
}

/** Nome curto do photocard (resumo do formulário, admin e "Meus forms"). Serve para o item já salvo no banco e para o do formulário. */
export function nomeDoPhotocard(i) {
  const partes = [txt(i.membro), txt(i.album)].filter(Boolean);
  if (partes.length) return partes.join(" · ");
  return txt(i.artista) ? `Photocard ${txt(i.artista)}` : "Photocard";
}
export const tituloDoPhotocard = p => `${nomeDoPhotocard(p)} · ${Number(p.qtd) || 1} un.`;

/** "₩ 12.000" */
export const won = n => `₩ ${Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
