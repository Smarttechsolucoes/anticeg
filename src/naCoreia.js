// "Na Coreia": tudo o que a antiCEG abre para compras na Coreia do Sul.
// Esta lista alimenta a página dos joiners (/na-coreia), o menu "Na Coreia" do painel admin e os links para copiar.
// Para abrir mais uma coisa: acrescente uma entrada aqui (e, se ela tiver tela no admin, uma aba em AdminTab).
import { PERSONAL_SHOP_CFG, LISTA_REGRAS_PS, janelaDeEnvio } from "./personalShopDados.js";
import { COOLHUNTING_CFG } from "./coolhuntingDados.js";
import { POCAMARKET_CFG } from "./pocamarketDados.js";

export const SITE_BASE = "https://anticeg.vercel.app";
export const CAMINHO_NA_COREIA = "/na-coreia";

// Bloqueio da página principal (/na-coreia): enquanto for true, só administradoras abrem; as demais pessoas são mandadas para o início do site, sem ver nada da página.
// Para liberar de vez: troque a linha por `= false` (nos testes de navegador, VITE_NA_COREIA_ABERTA=true libera sem mexer aqui).
// Só vale para a página principal: os formulários de dentro (/na-coreia/personal-shop, /pocamarket, /coolhunting, /winter-village-offline) seguem
// com os links e as regras de cada um. É um bloqueio de tela (a página é só texto público), não uma barreira de segurança.
export const NA_COREIA_SO_ADMIN = import.meta.env?.VITE_NA_COREIA_ABERTA !== "true";
/** A página principal aparece inteira para esta pessoa? Administradora sempre; as demais só com o bloqueio desligado. */
export const naCoreiaVisivel = (ehAdmin, soAdmin = NA_COREIA_SO_ADMIN) => !!ehAdmin || !soAdmin;

export const NA_COREIA_ITENS = [
  { id: "personal-shop", titulo: "Personal Shopper", sub: "Monte sua wishlist de compras na Coreia do Sul",
    caminho: "/na-coreia/personal-shop", abaAdmin: "coreia-personal-shop", cfg: PERSONAL_SHOP_CFG },
  // sem `cfg` = sem janela de datas: fica sempre aberto
  { id: "coolhunting", titulo: "Seoul Coolhunting", sub: "Mural de post-its com lugares para ir em Seoul",
    caminho: COOLHUNTING_CFG.caminho, cfg: null },
  { id: "pocamarket", titulo: "Pocamarket", sub: "Solicite photocards dos vendedores participantes dos eventos do Pocamarket",
    caminho: "/na-coreia/pocamarket", abaAdmin: "coreia-pocamarket", cfg: POCAMARKET_CFG },
];

export const linkCompleto = caminho => SITE_BASE + caminho;

/** O endereço do navegador é este caminho? Ignora a barra do fim (/na-coreia/ = /na-coreia) e maiúsculas/minúsculas (/ANTIRESGATE = /antiresgate). */
export const ehCaminho = (pathname, alvo) => String(pathname || "").replace(/\/+$/, "").toLowerCase() === String(alvo || "").toLowerCase();

const dm = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Situação do item para o cartão: { chave: embreve | aberto | encerrado, rotulo } */
export function situacaoDoItem(item, agora = new Date()) {
  if (!item.cfg) return { chave: "aberto", rotulo: "ABERTO" };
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
// `paradas` (opcional) = lista com título, ex.: "Primeira parada:" e os eventos (nome, data e observação).
export const EXPLORAR = [
  { id: "personal-shop", item: "personal-shop", cor: "laranja", glifo: "☆", titulo: "Personal Shopper",
    // "\u2060" (junção invisível) depois do hífen: no celular o "K-" não fica sozinho no fim da linha
    resumo: "Monte sua wishlist de K-\u2060beauty, K-\u2060pop e coisinhas variadas. Sem pagamento nesta etapa.",
    passos: cfg => [
      "Monte a wishlist: cada produto com foto, quantidade e, se tiver, o link.",
      `Envie de ${diaMes(cfg.abre)} a ${diaMes(cfg.fecha)}, com até ${cfg.maxItens} produtos por pessoa.`,
      ...LISTA_REGRAS_PS,
    ],
    nota: "A wishlist não garante a compra: ela depende da disponibilidade e da logística." },
  { id: "merch-events", cor: "lilas", glifo: "✳", titulo: "Merch & Events", quando: "Em breve",
    resumo: "Encomendas antecipadas de merchs e produtos de shows, eventos, pop-ups e lançamentos específicos na Coreia.",
    paradas: { titulo: "Primeira parada:", itens: [
      { nome: "Winter Village Pop-up Offline", quando: "31/12", obs: "pedidos encerrados", href: "/na-coreia/winter-village-offline" },
      { nome: "RUN IT TOUR Offline", quando: "01/01 e 02/01", obs: "formulário em breve" },
    ] },
    tags: ["Shows e eventos", "Pop-ups", "RUN IT TOUR — SEOUL"] },
  { id: "claims", cor: "verde", glifo: "◉", titulo: "Claims ao vivo", quando: "Durante a viagem",
    resumo: "Achadinhos diretamente das lojas, conforme oportunidades divulgadas no grupo." },
  { id: "pocamarket", item: "pocamarket", cor: "offwhite", glifo: "◧", titulo: "Pocamarket",
    resumo: "Formulário exclusivo para pedir photocards dos vendedores participantes dos eventos presenciais do Pocamarket. As compras e retiradas seguem a programação dos eventos.",
    passos: cfg => [
      "Adicione cada photocard com o print do anúncio ou uma foto e, se tiver, o vendedor, o preço e o link.",
      `Envie de ${diaMes(cfg.abre)} a ${diaMes(cfg.fecha)}, com até ${cfg.maxItens} photocards por pessoa. Vale de qualquer artista.`,
      "As orientações e os prazos de pagamento são informados depois da validação das solicitações.",
    ],
    nota: "A solicitação não garante a compra: ela depende da disponibilidade e da participação dos vendedores nos eventos.",
    tags: ["Formulário exclusivo", "Photocards"] },
  { id: "coolhunting", item: "coolhunting", cor: "amarelo", glifo: "◎", titulo: "Seoul Coolhunting",
    resumo: "Indicações de lugares para ir, lojas para visitar e lugares para gastar em Seoul. Uma área colaborativa para participar das descobertas da anticomu na Coreia!",
    passos: () => [
      "Escreva no post-it o lugar para ir em Seoul (e, se quiser, por que ir).",
      "Escolha a cor do post-it e cole no mural: ele aparece na hora para todo mundo.",
    ] },
];

const MAIUSC = t => t.toUpperCase();
const WINTER_VILLAGE = { de: new Date("2026-12-31T00:00:00-03:00"), ate: new Date("2026-12-31T23:59:59-03:00") };
const RUN_IT_TOUR = { de: new Date("2027-01-01T00:00:00-03:00"), ate: new Date("2027-01-02T23:59:59-03:00") };
const PS = PERSONAL_SHOP_CFG;
// Linha do tempo (em ordem). Marco com `ate` é um período; sem `ate` é um momento. `texto` é opcional.
export const LINHA_DO_TEMPO = [
  { id: "abre", cor: "verde", de: PS.abre, quando: MAIUSC(diaMes(PS.abre)), titulo: "Personal Shopper abre", texto: "Hora de montar a wishlist." },
  { id: "winter-village", cor: "amarelo", ...WINTER_VILLAGE, quando: "31 DEZ", titulo: "Winter Village Pop-up", texto: "Compra presencial." },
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

/** Texto curto da situação para a aba: "Abre 15/12" / "Aberto" / "Encerrado". */
export function rotuloCurtoDoItem(item, agora = new Date()) {
  if (!item.cfg) return "Aberto";
  const j = janelaDeEnvio(agora, item.cfg);
  return j === "embreve" ? `Abre ${dm(item.cfg.abre)}` : j === "aberto" ? "Aberto" : "Encerrado";
}

export const ACOMPANHE = [
  { titulo: "Meus pedidos", texto: "Acompanhe suas solicitações e confirmações." },
  { titulo: "Diário da ANTIGOM", texto: "Novidades e momentos da viagem." },
];

export const AGENDA_AVISO = "As próximas etapas e oportunidades serão anunciadas no grupo conforme a disponibilidade e a logística da viagem. Acompanhe os comunicados, sem calendário fixo de compras ou visitas.";
