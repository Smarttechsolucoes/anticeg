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

// ── Conteúdo da página dos joiners (/na-coreia) ─────────────────────────────────────────────────────────────────────────
// Para mexer nos textos da página é só editar aqui; o layout fica em NaCoreia.jsx / NaCoreia.css.
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const diaMes = d => { const [dia, mes] = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }).split("/"); return `${Number(dia)} ${MESES[Number(mes) - 1]}`; };
/** "15 dez a 3 jan" (dia e mês curto), a partir das datas do item. */
export const periodoCurto = cfg => `${diaMes(cfg.abre)} a ${diaMes(cfg.fecha)}`;

// "passaporte": item = id de NA_COREIA_ITENS (cartão com link e situação reais); sem item = ainda sem página (cartão informativo)
export const PASSAPORTE = [
  { cor: "laranja", item: "personal-shop", titulo: "Personal Shopper", texto: "Monte sua wishlist de beleza, K-pop e muito mais. Sem pagamento nesta etapa." },
  { cor: "lilas", quando: "Conforme divulgação", titulo: "Encomendas antecipadas", texto: "Merch de shows e eventos, conforme abertura de pedidos." },
  { cor: "verde", quando: "Durante a viagem", titulo: "Claims ao vivo", texto: "Achadinhos diretamente das lojas, conforme oportunidades divulgadas no grupo." },
  { cor: "offwhite", quando: "Conforme disponibilidade", titulo: "Photocards especiais", texto: "Cards de eventos, pop-ups e lojas físicas." },
];

export const ACOMPANHE = [
  { titulo: "Meus pedidos", texto: "Acompanhe suas solicitações e confirmações." },
  { titulo: "Diário da ANTIGOM", texto: "Novidades e momentos da viagem." },
];

export const AGENDA = [
  { quando: "01–02 JAN · 2027", titulo: "RUN IT TOUR — SEOUL 🇰🇷", texto: "Compras presenciais em Seul." },
];
export const AGENDA_AVISO = "As próximas etapas e oportunidades serão anunciadas no grupo conforme a disponibilidade e a logística da viagem. Acompanhe os comunicados, sem calendário fixo de compras ou visitas.";

export const FAQ = [
  { p: "A wishlist garante a compra?", r: "Não. A aquisição depende da disponibilidade e viabilidade logística." },
  { p: "Preciso pagar agora?", r: "Não. As orientações serão divulgadas no grupo no início de janeiro." },
  { p: "Preços e brindes são garantidos?", r: "Não. Os preços online são referências e promoções podem variar." },
  { p: "Como será o envio?", r: "Modalidade e prazos serão definidos posteriormente." },
];
