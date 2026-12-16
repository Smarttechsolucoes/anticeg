// ── Winter Village · MEMBER CLAIM (/na-coreia/winter-village-member-claim e aba da página /na-coreia/winter-village) ─────────
// Pedido da dona em 16/12/2026: só o SKZOO Secret Ornament, a R$130 (nesta aba), pagamento SÓ DEPOIS de garantir o item,
// sem POB, formulário em vermelho natalino. A pessoa escolhe o membro (member claim).
// Tabela própria (pedidos_winter_village_claim). Prazo e quantidade: ainda não informados (sem prazo e sem limite).
// Usa o mesmo formulário e o mesmo painel dos outros forms de loja (SmolMerchFormPage / AdminSmolMerch).
import { WINTER_VILLAGE_CFG } from "./winterVillageDados.js";
import { fotoWvOnline } from "./winterVillageOnlineDados.js";

// a capa (arte do evento) é a do Offline e a foto do Secret Ornament é a da loja online
export const fotoWvClaim = fotoWvOnline;

export const PRECO_CLAIM = 130;
const PERSONAGENS = ["Wolf Chan", "Leebit", "DWAEKKI", "Jiniret", "HAN QUOKKA", "BbokAri", "PuppyM", "FoxI.Ny"];
// o id da opção vai gravado no pedido: não mudar depois que o formulário abrir
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const WINTER_VILLAGE_CLAIM_PRODUTOS = [
  {
    id: "wc01", nome: "SKZOO Secret Ornament", foto: "secret-ornament.jpg",
    avisos: ["Medidas: 6 a 7 x 10 a 11 cm (varia por personagem)."],
    opcoes: PERSONAGENS.map(label => ({ id: `wc01-${slug(label)}`, label, preco: PRECO_CLAIM })),
  },
];

export const WINTER_VILLAGE_CLAIM_CFG = {
  ...WINTER_VILLAGE_CFG,
  tabela: "pedidos_winter_village_claim", pasta: "winter-village-claim", produto: "WINTER VILLAGE · MEMBER CLAIM",
  titulo: "Winter Village Member Claim", sub: "SKZ x SKZOO Pop-up Store · RUN IT & STAY in Winter Village · MEMBER CLAIM",
  // vermelho natalino, com a mesma neve; aviso = caixa de AVISOS IMPORTANTES em vermelho escuro sólido
  tema: { escuro: true, fundo: "linear-gradient(180deg,#d62839 0%,#b01426 45%,#7a0c1b 100%)", preco: "#ffe3e3", aviso: "#8f1022" },
  colunas: 1,                    // um produto só: ocupa a largura toda, com os 8 membros na lista
  fotoQuadrada: "#f5f5f5",
  pob: null,                     // member claim não inclui nenhuma POB
  deadline: null, pedidosAte: null, pagarAte: null,   // sem prazo informado ainda
  pagamentoAgora: false,         // só "pagar depois": o pagamento é feito depois de garantir o item
  textoDepois: "Seu pedido será registrado sem pagamento agora. O pagamento é feito **apenas depois de garantir o item**.",
  sucessoDepois: "Avisaremos quando o seu item for garantido e como pagar. O pagamento é feito apenas depois de garantir o item.",
  avisos: [
    "**MEMBER CLAIM:** só o **SKZOO Secret Ornament**, por **R$130**, com o membro que você escolher.",
    "O pagamento é feito **apenas depois de garantir o item**: ao enviar o pedido você não paga nada agora.",
    "Não inclui nenhuma **POB**.",
  ],
};

export const WINTER_VILLAGE_CLAIM_FAIXA = { min: PRECO_CLAIM, max: PRECO_CLAIM };
