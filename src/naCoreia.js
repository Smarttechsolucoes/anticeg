// "Na Coreia": tudo o que a antiCEG abre para compras na Coreia do Sul.
// Esta lista alimenta a página dos joiners (/na-coreia), o menu "Na Coreia" do painel admin e os links para copiar.
// Para abrir mais uma coisa: acrescente uma entrada aqui (e, se ela tiver tela no admin, uma aba em AdminTab).
import { PERSONAL_SHOP_CFG, janelaDeEnvio } from "./personalShopDados.js";

export const SITE_BASE = "https://anticeg.vercel.app";
export const CAMINHO_NA_COREIA = "/na-coreia";

export const NA_COREIA_ITENS = [
  { id: "personal-shop", titulo: "Personal Shopper", sub: "Monte sua wishlist de compras na Coreia do Sul",
    caminho: "/na-coreia/personal-shop", abaAdmin: "coreia-personal-shop", cfg: PERSONAL_SHOP_CFG },
];

export const linkCompleto = caminho => SITE_BASE + caminho;

/** O endereço do navegador é este caminho? Ignora a barra do fim (/na-coreia/ = /na-coreia). */
export const ehCaminho = (pathname, alvo) => String(pathname || "").replace(/\/+$/, "") === alvo;

const dm = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Situação do item para o cartão: { chave: embreve | aberto | encerrado, rotulo } */
export function situacaoDoItem(item, agora = new Date()) {
  const j = janelaDeEnvio(agora, item.cfg);
  if (j === "embreve") return { chave: j, rotulo: `EM BREVE · abre ${dm(item.cfg.abre)}` };
  if (j === "aberto") return { chave: j, rotulo: `ABERTO · até ${dm(item.cfg.fecha)}` };
  return { chave: j, rotulo: "ENCERRADO" };
}
