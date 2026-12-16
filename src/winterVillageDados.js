// ── Formulário Winter Village Pop-up Offline (/na-coreia/winter-village-offline) ─────────────────────
// SKZ x SKZOO POP-UP STORE · RUN IT & STAY in Winter Village. Compra presencial OFFLINE na Coreia em 31/12/2026
// (primeira parada do Merch & Events). Lineup, nomes e tipos enviados pela dona; fotos em public/winter-village/.
// Preços em reais (já convertidos), enviados pela dona em 09/12, na ordem da lista de produtos abaixo. Sem frete informado.
// Aberto em 09/12 (prazos da dona): pedidos até 26/12 e pagamento até 28/12.
// Usa o mesmo formulário e o mesmo painel dos outros forms de loja (SmolMerchFormPage / AdminSmolMerch).
export const fotoWv = arq => `/winter-village/${encodeURIComponent(arq)}`;

// os 8 personagens SKZOO, na ordem das fotos
const PERSONAGENS = ["Wolf Chan", "Leebit", "DWAEKKI", "Jiniret", "HAN QUOKKA", "BbokAri", "PuppyM", "FoxI.Ny"];

// preço de cada produto (R$), pelo número do produto; todas as opções do produto custam o mesmo
const PRECOS = {
  "01": 105, "02": 82, "03": 65, "04": 60, "05": 149, "06": 606, "07": 184, "08": 134, "09": 209, "10": 50, "11": 70,
  "12": 45, "13": 243, "14": 124, "15": 238, "16": 179, "17": 556, "18": 84, "19": 94, "20": 124, "21": 248, "22": 606,
};

// o id da opção vai gravado no pedido: não mudar depois que o formulário abrir
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const produto = (n, nome, foto, rotulos, extra = {}) => ({
  id: `wv${n}`, nome, foto, ...extra,
  opcoes: rotulos.map(label => ({ id: `wv${n}-${slug(label)}`, label, preco: PRECOS[n] ?? null })),
});

const personagem = { botao: "ESCOLHER MEMBRO →" };
const ALEATORIO = ["Aleatório"];
const UNIDADE = ["Unidade"];
const LUCKY = "Lucky corner (vending machine e pop-up).";

export const WINTER_VILLAGE_PRODUTOS = [
  // Secret: o design é sorteado, não dá para escolher
  produto("01", "SKZOO Secret Ornament", "lucky-ornament.jpg", ALEATORIO, { avisos: [LUCKY, "Secret: aleatório (1 de 8)."] }),
  produto("02", "SKZOO Secret Plush Keyring Micro Ver.", "lucky-micro.jpg", PERSONAGENS, { ...personagem, avisos: [LUCKY, "Secret: Original ou Milk, aleatório (1 de 2)."] }),
  produto("03", "SKZOO Secret Mini Charm", "lucky-mini-charm.jpg", ALEATORIO, { avisos: [LUCKY, "Secret: aleatório (1 de 16)."] }),
  produto("04", "SKZOO Secret Lucky Keyring", "luckydraw-keyring.jpg", ALEATORIO, { avisos: ["Secret: aleatório (1 de 16)."] }),
  produto("05", "SKZOO Holiday Plush Mini Ver. (±15 cm)", "holiday-mini.jpg", PERSONAGENS, personagem),
  produto("06", "SKZOO Plush Giant Ver.", "plush-giant.jpg", PERSONAGENS, personagem),
  produto("07", "SKZOO Plush Baby Ver.", "plush-baby.jpg", PERSONAGENS, personagem),
  produto("08", "SKZOO Plush Warmer Ver.", "plush-warmer.jpg", PERSONAGENS, personagem),
  produto("09", "SKZOO Rechargeable Handwarmer", "handwarmer.jpg", PERSONAGENS, personagem),
  produto("10", "SKZOO Happy Holiday Card Set", "card-set.jpg", PERSONAGENS, personagem),
  produto("11", "SKZOO Snowy Sticker", "snowy-sticker.jpg", PERSONAGENS, personagem),
  produto("12", "SKZOO Roll Sticker", "roll-sticker.jpg", UNIDADE),
  produto("13", "SKZOO Mug", "mug.jpg", PERSONAGENS, personagem),
  produto("14", "SKZOO Tissue Cover", "tissue-cover.jpg", PERSONAGENS, personagem),
  produto("15", "SKZOO Laptop Pouch", "laptop-pouch.jpg", PERSONAGENS, { ...personagem, avisos: ["Acompanha photocard."] }),
  produto("16", "SKZOO Face Pouch", "face-pouch.jpg", PERSONAGENS, personagem),
  produto("17", "SKZOO Pajama Robe", "pijama-robe.jpg", PERSONAGENS, { ...personagem, avisos: ["Acompanha photocard."] }),
  // as duas bolsas aparecem juntas na mesma foto (a menor é a M, a maior é a XL); os 2 tipos de cada uma ainda sem nome
  produto("18", "SKZOO Reusable Bag M", "reusable-bag.jpg", ["Tipo 1", "Tipo 2"]),
  produto("19", "SKZOO Reusable Bag XL", "reusable-bag.jpg", ["Tipo 1", "Tipo 2"]),
  produto("20", "SKZOO Desktop Figure", "desktop-figure.jpg", PERSONAGENS, personagem),
  produto("21", "SKZOO T-Shirt", "t-shirt.jpg", PERSONAGENS, { ...personagem, avisos: ["Tamanho único."] }),
  produto("22", "SKZOO Music Box", "music-box.jpg", UNIDADE, { avisos: ["Acompanha set de photocards."] }),
];

export const WINTER_VILLAGE_CFG = {
  tabela: "pedidos_winter_village", pasta: "winter-village", produto: "WINTER VILLAGE POP-UP OFFLINE",
  titulo: "Winter Village Pop-up Offline", sub: "SKZ x SKZOO Pop-up Store · RUN IT & STAY in Winter Village · compra presencial OFFLINE",
  capa: "capa.jpg",              // a arte do evento entra no lugar do título escrito
  // fundo verde (o verde das fotos do evento), com neve caindo por cima (ver temaForm.js e Neve.jsx)
  // aviso = a caixa de AVISOS IMPORTANTES em verde sólido (o verde de fundo das fotos)
  tema: { escuro: true, fundo: "linear-gradient(180deg,#0f7a52 0%,#0b6444 45%,#07452f 100%)", preco: "#a6f2c9", aviso: "#088559" },
  neve: true,
  // true = "em breve": a página mostra os itens e os preços, mas não aceita pedido.
  bloqueado: false,
  // pedidos até o fim do dia 26/12; pagamento até 28/12 (horário de Brasília)
  deadline: new Date("2026-12-26T23:59:59-03:00"), pedidosAte: "26/12", pagarAte: "28 de dezembro",
  cabecalho: true,               // barra ANTICEG no topo
  dadosTravados: true,           // joiner cadastrada: dados do cadastro travados, com o botão "Editar"
  colunas: 2,                    // produtos em duas colunas; membro/versão numa janela
  fotoGrande: true, fotoQuadrada: "#088559", // foto em quadrado (a cor é o verde de fundo das fotos): nomes e preços ficam alinhados entre as duas colunas
  resumoPedido: true,            // lista o que foi marcado antes de pagar
  itensComFoto: true,            // painel admin: visão por item, para fazer a compra
  grupoWhatsapp: "https://chat.whatsapp.com/EGtNNQDUqgNKwz4zeOKHxz",   // grupo do Winter Village (botão na tela de confirmação)
  pagamentoAgora: true,          // duas opções: pagar agora (PIX ou cartão, com comprovante) ou pagar depois
  cartaoComprovante: true,       // cartão: paga no link e anexa o comprovante
  // POB OFFLINE: arte enviada pela dona (os photocards do pop-up), mostrada abaixo dos avisos
  pob: { titulo: "POB OFFLINE", foto: "pob-offline.jpg" },
  textoDepois: "Seu pedido será registrado sem pagamento agora. O prazo de pagamento é até **28 de dezembro**.",
  sucessoDepois: "Avisaremos como pagar. O pagamento precisa ser feito até 28 de dezembro.",
  // **texto** = negrito
  avisos: [
    "Encomenda antecipada para a compra **presencial** no pop-up com a **POB OFFLINE**, na Coreia.",
    "Caso o item se esgote, poderá ser direcionado para a compra **ONLINE**.",
    "Os itens **Secret** são aleatórios: não dá para escolher o design.",
    "Forms aberto até o dia **26 de dezembro**.",
    "Prazo de pagamento até o dia **28 de dezembro**.",
    "Envio Inter e Taxa RF previstos para **final de janeiro/início de fevereiro**.",
    "**POB OFF:** gastar aprox. **R$200** e ganha **2 photocards ALEATÓRIOS**.",
  ],
};

// menor e maior preço entre as opções que já têm valor
const PRECOS_WV = WINTER_VILLAGE_PRODUTOS.flatMap(p => p.opcoes.map(o => o.preco)).filter(v => typeof v === "number");
export const WINTER_VILLAGE_FAIXA = PRECOS_WV.length ? { min: Math.min(...PRECOS_WV), max: Math.max(...PRECOS_WV) } : null;

// ── Winter Village Pop-up ONLINE (/na-coreia/winter-village-online) ───────────────────────────────────
// Cópia do formulário Offline pedida pela dona em 16/12: MESMOS itens, preços e prazos (a confirmar com ela), fundo azul, sem a POB OFFLINE.
// Tabela própria (pedidos_winter_village_online) para os pedidos não se misturarem com os do Offline.
export const WINTER_VILLAGE_ONLINE_CFG = {
  ...WINTER_VILLAGE_CFG,
  tabela: "pedidos_winter_village_online", pasta: "winter-village-online", produto: "WINTER VILLAGE POP-UP ONLINE",
  titulo: "Winter Village Pop-up Online", sub: "SKZ x SKZOO Pop-up Store · RUN IT & STAY in Winter Village · compra ONLINE",
  // fundo azul (o azul-gelo da arte do evento, mais forte), com a mesma neve; aviso = caixa de AVISOS IMPORTANTES em azul sólido
  tema: { escuro: true, fundo: "linear-gradient(180deg,#2f7be0 0%,#1f5fbf 45%,#123f87 100%)", preco: "#cfe6ff", aviso: "#1a56b0" },
  pob: null,                     // a POB OFFLINE é só da compra presencial
  avisos: [
    "Compra **ONLINE** do Winter Village Pop-up.",
    "Os itens **Secret** são aleatórios: não dá para escolher o design.",
    "Forms aberto até o dia **26 de dezembro**.",
    "Prazo de pagamento até o dia **28 de dezembro**.",
    "Envio Inter e Taxa RF previstos para **final de janeiro/início de fevereiro**.",
  ],
};
