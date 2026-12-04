// ── Formulário SKZOO Inside bubble (pop-up bubble HOUSE NYC, 4 a 26/12/2026) ─────────────────────
// Catálogo e preços da order sheet enviada pela dona (R$, sem frete). Fotos em public/skzoo-bubble/.
// Usa o mesmo formulário e o mesmo painel dos outros forms de loja (SmolMerchFormPage / AdminSmolMerch).
export const fotoBubble = arq => `/skzoo-bubble/${encodeURIComponent(arq)}`;

const MEMBROS = ["Wolf Chan", "Leebit", "DWAEKKI", "Jiniret", "HAN QUOKKA", "BbokAri", "PuppyM", "FoxI.Ny"];

// o id da opção vai gravado no pedido: não mudar depois que o formulário abrir
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const produto = (n, nome, preco, rotulos, extra = {}) => ({
  id: `sb${n}`, nome, foto: `${n}.jpg`, ...extra,
  opcoes: rotulos.map(label => ({ id: `sb${n}-${slug(label)}`, label, preco })),
});

const membros = { botao: "ESCOLHER MEMBRO →" };
const tamanhos = { botao: "ESCOLHER TAMANHO →" };
const SEMANA_2 = "DROP DA SEMANA 2";

export const SKZOO_BUBBLE_PRODUTOS = [
  produto("01", "SKZOO & TASY Bubble Plush Keychain", 230, [...MEMBROS, "TASY"], { ...membros, foto: "01-pelucias.jpg" }),   // foto real, na pop-up
  produto("02", "SKZOO Ornament Ball Keychain", 230, MEMBROS, { ...membros, foto: "02-na-loja.jpg" }),
  produto("03", "SKZOO Pull Up Plush Keychain", 230, MEMBROS, { ...membros, foto: "03-na-loja.jpg" }),
  produto("04", "SKZOO Plush Mirror & Comb Keychain", 213, MEMBROS, membros),
  produto("05", "SKZOO Secret Acrylic Stand A (New York Ver.)", 82, ["Aleatório"], { avisos: ["Aleatório: 1 de 8 designs"] }),
  produto("06", "SKZOO Secret Acrylic Stand B (bubble Ver.)", 82, ["Aleatório"], { avisos: ["Aleatório: 1 de 8 designs"] }),
  produto("07", "SKZOO Pop Up Can Socks", 158, ["Aleatório"], { avisos: ["Lata com 2 tipos, meia aleatória (1 de 8) + 1 SKZOO message card"] }),
  produto("08", "T-Shirt", 341, ["S", "M", "L", "XL"], tamanhos),
  produto("09", "Zip-Up Hoodie", 655, ["S", "M", "L"], { ...tamanhos, avisos: ["Acompanha 8 photocards"] }),
  produto("10", "Drawstring Bag", 308, ["Unidade"], { avisos: ["Acompanha 8 polaroid cards"] }),
  produto("11", "Beanie", 262, ["Unidade"]),
  produto("12", "SKZOO Lanyard Set", 125, MEMBROS, { ...membros, etiqueta: SEMANA_2 }),
  produto("13", "SKZOO Secret Glitter Button Pin", 62, ["Aleatório"], { etiqueta: SEMANA_2, avisos: ["Aleatório: 1 de 8 designs"] }),
];

export const SKZOO_BUBBLE_CFG = {
  tabela: "pedidos_skzoo_bubble", pasta: "skzoo-bubble", produto: "SKZOO INSIDE BUBBLE",
  titulo: "SKZOO Inside bubble", sub: "bubble HOUSE NYC · pop-up de 4 a 26 de dezembro de 2026",
  capa: "capa.png",              // a arte do evento entra no lugar do título escrito
  // o fundo da order sheet: céu azul -> rosa algodão-doce, com quadros brancos (ver temaForm.js)
  tema: { fundo: "linear-gradient(180deg,#bfe2f6 0%,#f8c9dd 55%,#f8c9dd 100%)", texto: "#3f3150", tinta: "63,49,80", preco: "#c2357a" },
  // pedidos fecham junto com o prazo de pagamento do "com prazo"
  deadline: new Date("2026-12-18T23:59:59-03:00"), pedidosAte: "18/12", pagarAte: "18/12",
  imediatoAte: new Date("2026-12-05T18:00:00-03:00"),   // depois disso só resta o "com prazo"
  bloqueado: false,
  cabecalho: true,               // barra ANTICEG no topo
  dadosTravados: true,           // joiner cadastrada: dados do cadastro travados, com o botão "Editar"
  colunas: 2,                    // produtos em duas colunas; membro/tamanho numa janela
  fotoGrande: true,
  resumoPedido: true,            // lista o que foi marcado antes de pagar
  itensComFoto: true,            // painel admin: visão por item, para fazer a compra
  grupoWhatsapp: "https://chat.whatsapp.com/G0zUzHzf0pKColzu19j1Bq",   // grupo da bubble house (botão na tela de confirmação)
  pagamentoAgora: true,          // duas opções: imediato (PIX ou cartão, com comprovante) ou com prazo
  cartaoComprovante: true,       // cartão: paga no link e anexa o comprovante
  rotulosPagamento: ["Imediato", "Com prazo"],
  notaImediato: "A compra será realizada no dia **06 de dezembro**.",
  textoDepois: "A compra será realizada no dia **22 de dezembro**, e o pagamento precisa ser feito até **18 de dezembro**. Mesmo que pague adiantado, o seu item será comprado apenas no dia 22, mediante estoque.",
  sucessoDepois: "Avisaremos como pagar. O pagamento precisa ser feito até 18 de dezembro.",
  textoImediatoEncerrado: "O pagamento **Imediato** encerrou em 05/12 às 18h.",
  erroImediatoEncerrado: "O pagamento Imediato encerrou em 05/12 às 18h. Seu pedido pode seguir Com prazo (compra em 22/12). Se você já pagou, fale com a organização antes de enviar.",
  modosCompra: { agora: "imediato (compra 06/12)", depois: "com prazo (compra 22/12)" },   // painel admin
  // caixa obrigatória no fim do formulário
  confirmacao: "Estou ciente que o meu pedido está incluso apenas os itens e que NÃO acompanha photocard pob benefit.",
  // **texto** = negrito
  avisos: [
    "**NÃO ACOMPANHA POB DE $85 BENEFIT.**",
    "As compras serão feitas no dia **06** e no dia **22 de dezembro**, o estoque pode acabar caso escolha pagamento com prazo.",
    "**Imediato:** aceito até **05/12 às 18h**; a compra será realizada no dia 06 de dezembro.",
    "**Com prazo:** pagamento até **18 de dezembro**; a compra será realizada no dia 22 de dezembro.",
    "Mesmo que pague adiantado, o seu item será comprado apenas no dia 22, mediante estoque.",
    "Alguns itens podem **esgotar** antes.",
    "Ainda será adicionado o valor do **frete internacional** e **taxa da receita federal**.",
    "O envio internacional será feito no **primeiro trimestre de 2027**.",
  ],
};
