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

// "O que vem por aí": cada entrada é uma aba da página. `item` = id de NA_COREIA_ITENS (aba com link e situação reais);
// sem `item` = ainda não tem página (aba informativa, "em breve"). `passos` (opcional) recebe a configuração do item.
export const EXPLORAR = [
  { id: "personal-shop", item: "personal-shop", cor: "laranja", glifo: "☆", titulo: "Personal Shopper",
    resumo: "Monte sua wishlist de beleza, K-pop e muito mais. Sem pagamento nesta etapa.",
    passos: cfg => [
      "Monte a wishlist: cada produto com foto, quantidade e, se tiver, o link.",
      `Envie de ${diaMes(cfg.abre)} a ${diaMes(cfg.fecha)}, com até ${cfg.maxItens} produtos por pessoa.`,
      "As orientações de confirmação e pagamento saem no grupo no início de janeiro.",
    ],
    nota: "A wishlist não garante a compra: ela depende da disponibilidade e da logística." },
  { id: "cool-hunting", cor: "lilas", glifo: "✳", titulo: "Cool Hunting", quando: "Em breve",
    resumo: "Indicações de lugares para ir, lojas para visitar e lugares para gastar em Seoul.",
    tags: ["Lugares para ir", "Lojas para visitar", "Onde gastar em Seoul"] },
  { id: "claims", cor: "verde", glifo: "◉", titulo: "Claims ao vivo", quando: "Durante a viagem",
    resumo: "Achadinhos diretamente das lojas, conforme oportunidades divulgadas no grupo." },
  { id: "poca-market", cor: "offwhite", glifo: "◧", titulo: "Poca Market Shop", quando: "Formulário em breve",
    resumo: "Formulário para pedidos do Poca Market: a compra é feita online e a retirada, dentro da loja.",
    tags: ["Compra online", "Retirada na loja"] },
];

const MAIUSC = t => t.toUpperCase();
const RUN_IT_TOUR = { de: new Date("2027-01-01T00:00:00-03:00"), ate: new Date("2027-01-02T23:59:59-03:00") };
const PS = PERSONAL_SHOP_CFG;
// Linha do tempo (em ordem). Marco com `ate` é um período; sem `ate` é um momento.
export const LINHA_DO_TEMPO = [
  { id: "abre", cor: "verde", de: PS.abre, quando: MAIUSC(diaMes(PS.abre)), titulo: "Personal Shopper abre", texto: "Hora de montar a wishlist." },
  { id: "tour", cor: "laranja", ...RUN_IT_TOUR, quando: "01–02 JAN", titulo: "RUN IT TOUR — SEOUL 🇰🇷", texto: "Compras presenciais em Seul." },
  { id: "fecha", cor: "lilas", de: PS.fecha, quando: MAIUSC(diaMes(PS.fecha)), titulo: "Personal Shopper fecha", texto: "Último dia para enviar a wishlist." },
];

const chaveDia = d => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });   // AAAA-MM-DD no horário de Brasília
/** "HOJE" / "AMANHÃ" / "EM 5 DIAS", pelos dias do calendário (não pelas horas). */
export function rotuloDias(alvo, agora = new Date()) {
  const n = Math.round((Date.parse(chaveDia(alvo)) - Date.parse(chaveDia(agora))) / 86400000);
  return n <= 0 ? "HOJE" : n === 1 ? "AMANHÃ" : `EM ${n} DIAS`;
}

/** Estado de cada marco: passado | agora (período em andamento) | proximo (o primeiro que ainda vem) | futuro. */
export function linhaDoTempo(agora = new Date()) {
  let achouProximo = false;
  return LINHA_DO_TEMPO.map(m => {
    const fim = m.ate || m.de;
    let estado = agora > fim ? "passado" : (m.ate && agora >= m.de) ? "agora" : "futuro";
    if (estado === "futuro" && !achouProximo) { estado = "proximo"; achouProximo = true; }
    return { ...m, estado, faltam: estado === "proximo" ? rotuloDias(m.de, agora) : "" };
  });
}

/** Contagem regressiva até `alvo`: { d, h, m, s, fim } (para em zero). */
export function contagem(alvo, agora = new Date()) {
  const seg = Math.floor(Math.max(0, alvo.getTime() - agora.getTime()) / 1000);
  return { d: Math.floor(seg / 86400), h: Math.floor((seg % 86400) / 3600), m: Math.floor((seg % 3600) / 60), s: seg % 60, fim: seg === 0 };
}

/** O que a contagem da capa conta: { rotulo, alvo } (abre / fecha) ou null quando já encerrou. */
export function alvoDaContagem(item, agora = new Date()) {
  const j = janelaDeEnvio(agora, item.cfg);
  if (j === "embreve") return { rotulo: `${item.titulo} abre em`, alvo: item.cfg.abre };
  if (j === "aberto") return { rotulo: `${item.titulo} fecha em`, alvo: item.cfg.fecha };
  return null;
}

/** Texto curto da situação para a aba: "Abre 15/12" / "Aberto" / "Encerrado". */
export function rotuloCurtoDoItem(item, agora = new Date()) {
  const j = janelaDeEnvio(agora, item.cfg);
  return j === "embreve" ? `Abre ${dm(item.cfg.abre)}` : j === "aberto" ? "Aberto" : "Encerrado";
}

export const ACOMPANHE = [
  { titulo: "Meus pedidos", texto: "Acompanhe suas solicitações e confirmações." },
  { titulo: "Diário da ANTIGOM", texto: "Novidades e momentos da viagem." },
];

export const AGENDA_AVISO = "As próximas etapas e oportunidades serão anunciadas no grupo conforme a disponibilidade e a logística da viagem. Acompanhe os comunicados, sem calendário fixo de compras ou visitas.";

export const FAQ = [
  { p: "A wishlist garante a compra?", r: "Não. A aquisição depende da disponibilidade e viabilidade logística." },
  { p: "Preciso pagar agora?", r: "Não. As orientações serão divulgadas no grupo no início de janeiro." },
  { p: "Preços e brindes são garantidos?", r: "Não. Os preços online são referências e promoções podem variar." },
  { p: "Como será o envio?", r: "Modalidade e prazos serão definidos posteriormente." },
];
