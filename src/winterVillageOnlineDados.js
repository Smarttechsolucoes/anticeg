// ── Formulário Winter Village Pop-up ONLINE (/na-coreia/winter-village-online) ───────────────────────────
// SKZ x SKZOO POP-UP STORE · RUN IT & STAY in Winter Village, loja online. Catálogo (34 itens) enviado pela dona em 16/12/2026.
// Regras da dona (16/12): TODOS os itens serão comprados no dia 8 de janeiro (não há leva 1 e 2); os preços em R$ são os mesmos
// do formulário do Offline (ver PRECOS_REAIS); os itens que não existem no Offline ficam SEM PREÇO por enquanto (aparecem, mas
// ainda não dá para pedir: opção.trava); o Rechargeable Handwarmer fica com a etiqueta "INDISPONÍVEL PARA COMPRA".
// Fotos reduzidas (1000x1000) em public/winter-village-online/, baixadas dos links da dona (os links originais são temporários).
// Usa o mesmo formulário e o mesmo painel dos outros forms de loja (SmolMerchFormPage / AdminSmolMerch).
import { WINTER_VILLAGE_CFG, fotoWv } from "./winterVillageDados.js";

// a capa (arte do evento) é a mesma do Offline; as fotos dos produtos ficam na pasta do ONLINE
export const fotoWvOnline = arq => arq === "capa.jpg" ? fotoWv(arq) : `/winter-village-online/${encodeURIComponent(arq)}`;

// os 8 personagens SKZOO, na ordem das fotos
const PERSONAGENS = ["Wolf Chan", "Leebit", "DWAEKKI", "Jiniret", "HAN QUOKKA", "BbokAri", "PuppyM", "FoxI.Ny"];

// o id da opção vai gravado no pedido: não mudar depois que o formulário abrir
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const SEM_PRECO = "AINDA NÃO DÁ PARA PEDIR";   // o preço já aparece como "preço em breve" logo acima
const INDISPONIVEL = "INDISPONÍVEL PARA COMPRA";
// preco: número (R$) ou null (ainda sem preço: o item aparece, mas a opção fica travada até a dona definir o preço)
const produto = (n, nome, foto, preco, rotulos, extra = {}) => {
  const indisponivel = !!extra.indisponivel;
  const { indisponivel: _i, ...resto } = extra;
  const lista = (Array.isArray(rotulos[0]) ? rotulos : rotulos.map(l => [l, preco])).map(([label, p]) => [label, p ?? null]);
  return {
    id: `wo${n}`, nome, foto, ...resto,
    ...(indisponivel ? { etiqueta: INDISPONIVEL, etiquetaVermelha: true } : {}),
    opcoes: lista.map(([label, p]) => ({
      id: `wo${n}-${slug(label)}`, label, preco: p,
      ...(indisponivel ? { trava: INDISPONIVEL } : p == null ? { trava: SEM_PRECO } : {}),
    })),
  };
};

const personagem = { botao: "ESCOLHER MEMBRO →" };
const ALEATORIO = ["Aleatório"];
const UNIDADE = ["Unidade"];
const FOTOCARD = "Acompanha photocard.";

export const WINTER_VILLAGE_ONLINE_PRODUTOS = [
  // ── itens que já têm preço (os mesmos preços do formulário do Offline, em R$) ──
  produto("01", "SKZOO Secret Ornament", "secret-ornament.jpg", 105, ALEATORIO, { avisos: ["Secret: aleatório (1 de 8).", "Medidas: 6 a 7 x 10 a 11 cm (varia por personagem)."] }),
  produto("02", "SKZOO Secret Plush Keyring Micro Ver.", "secret-plush-keyring-micro.jpg", 82, PERSONAGENS, { ...personagem, avisos: ["Secret: Original ou Milk, aleatório (1 de 2).", "Medidas: 5,5 a 6 x 6 a 7,5 cm (varia por personagem)."] }),
  produto("03", "SKZOO Secret Mini Charm", "secret-mini-charm.jpg", 65, ALEATORIO, { avisos: ["Secret: aleatório (1 de 16: Original ou Baby, 8 personagens).", "Medidas: 1,7 a 2,2 x 2,5 a 3,3 cm (varia por personagem)."] }),
  produto("04", "SKZOO Secret Lucky Keyring", "secret-lucky-keyring.jpg", 60, ALEATORIO, { avisos: ["Secret: aleatório.", "Medidas: 4,5 x 11,6 cm."] }),
  produto("05", "SKZOO Holiday Plush Mini Ver.", "holiday-plush-mini.jpg", 149, PERSONAGENS, { ...personagem, avisos: ["Medidas: 10 x 17 cm."] }),
  produto("06", "SKZOO Plush Giant Ver.", "plush-giant.jpg", 606, PERSONAGENS, { ...personagem, avisos: ["Medidas: 42 cm de largura x 90 a 104 cm de altura (varia por personagem)."] }),
  produto("07", "SKZOO Plush Baby Ver.", "plush-baby.jpg", 184, PERSONAGENS, { ...personagem, avisos: ["Medidas: 19 a 20 x 29 a 34 cm (varia por personagem)."] }),
  produto("08", "SKZOO Plush Warmer Ver.", "plush-warmer.jpg", 134, PERSONAGENS, { ...personagem, avisos: ["Medidas: 9 a 12 x 16 a 20 cm (varia por personagem)."] }),
  // indisponível para compra (decisão da dona em 16/12)
  produto("09", "SKZOO Rechargeable Handwarmer", "handwarmer.jpg", 209, PERSONAGENS, { ...personagem, indisponivel: true, avisos: ["Medidas: 7,9 x 7,1 cm."] }),
  produto("10", "SKZOO Happy Holiday Card Set", "card-set.jpg", 50, PERSONAGENS, { ...personagem, avisos: ["Cartão 9,2 x 10,8 cm · papel de carta 13 x 18 cm · adesivo 2,5 x 2,5 cm · envelope 14 x 10 cm."] }),
  produto("11", "SKZOO Snowy Sticker", "snowy-sticker.jpg", 70, PERSONAGENS, { ...personagem, avisos: ["Medidas: 10 x 15 cm."] }),
  produto("12", "SKZOO Roll Sticker", "roll-sticker.jpg", 45, UNIDADE, { avisos: ["Medidas: 325 x 5 cm."] }),
  produto("13", "SKZOO Mug", "mug.jpg", 243, PERSONAGENS, { ...personagem, avisos: ["Caneca 13 x 8,8 cm (400 ml) · tampa 11 x 5 cm."] }),
  produto("14", "SKZOO Tissue Cover", "tissue-cover.jpg", 124, PERSONAGENS, { ...personagem, avisos: ["Medidas: 13 x 13 cm."] }),
  produto("15", "SKZOO Laptop Pouch", "laptop-pouch.jpg", 238, PERSONAGENS, { ...personagem, avisos: [FOTOCARD, "Medidas: 41 x 30,5 cm (Wolf Chan, Leebit, DWAEKKI, Jiniret) ou 35,5 x 26 cm (os outros)."] }),
  produto("16", "SKZOO Face Pouch", "face-pouch.jpg", 179, PERSONAGENS, { ...personagem, avisos: ["Medidas: 16,8 x 15,6 cm."] }),
  produto("17", "SKZOO Pajama Robe", "pajama-robe.jpg", 556, PERSONAGENS, { ...personagem, avisos: [FOTOCARD, "Tamanho único: peito 71 cm · manga 80 cm · comprimento 100 cm."] }),
  // no Offline a bolsa M (R$84) e a XL (R$94) são dois produtos; aqui é um item só, com o tamanho como opção e o preço de cada um
  produto("18", "SKZOO Reusable Bag", "reusable-bag.jpg", null, [["Tamanho M", 84], ["Tamanho XL", 94]], { avisos: ["M: 45 x 37 cm · XL: 65 x 54,5 cm."], botao: "ESCOLHER TAMANHO →" }),
  produto("19", "SKZOO Desktop Figure", "desktop-figure.jpg", 124, PERSONAGENS, { ...personagem, avisos: ["Medidas: 5,9 a 6,5 x 7,2 a 8,2 cm (varia por personagem)."] }),
  produto("20", "SKZOO T-Shirt", "t-shirt.jpg", 248, PERSONAGENS, { ...personagem, avisos: ["Tamanho único: peito 58 cm · manga 48 cm · comprimento 74 cm."] }),
  produto("21", "SKZOO Music Box", "music-box.jpg", 606, UNIDADE, { avisos: [FOTOCARD, "Caixa de música 10 x 15 cm."] }),

  // ── itens novos (não existem no Offline): SEM PREÇO por enquanto; a dona vai definir ──
  produto("22", "SKZOO Glasses Case", "glasses-case.jpg", null, [...PERSONAGENS, "Paninho"], { ...personagem, avisos: ["Medidas: 16 x 6,5 a 9,6 cm (varia por personagem); Paninho 15 x 15 cm."] }),
  produto("23", "SKZOO Secret Clicker Keyring", "secret-clicker-keyring.jpg", null, ALEATORIO, { avisos: ["Secret: aleatório (1 de 8).", "Medidas: 4,6 a 5,1 x 6 a 7,3 cm (varia por personagem)."] }),
  produto("24", "Secret Acrylic Keyring", "secret-acrylic-keyring.jpg", null, ALEATORIO, { avisos: ["Secret: aleatório.", "Chaveiro 5 x 11 cm · conector 2 x 1,4 cm."] }),
  produto("25", "SKZOO Plush Dancing Ver.", "plush-dancing.jpg", null, PERSONAGENS, { ...personagem, avisos: ["Medidas: 20 x 26 a 34 cm (varia por personagem)."] }),
  produto("26", "Long Sleeve", "long-sleeve.jpg", null, UNIDADE, { avisos: ["Tamanho único: ombro 49,5 cm · peito 56,5 cm · manga 58 cm · comprimento 69,5 cm."] }),
  produto("27", "Long Sleeve by Bang Chan", "long-sleeve-bang-chan.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Tamanho único: ombro 47,5 cm · peito 56,5 cm · manga 58 cm · comprimento 53 cm."] }),
  produto("28", "Soon-Doong-Dori Cutlery by Lee Know", "cutlery-lee-know.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Colher 4 x 19,5 x 2,3 cm · garfo 2,4 x 19,4 x 2,8 cm · faca 2,2 x 19,1 x 2,3 cm."] }),
  produto("29", "DWAEKKI Silver Bracelet by Changbin", "dwaekki-silver-bracelet.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Pulseira 20,5 cm."] }),
  produto("30", "Metal Keyring by Hyunjin", "metal-keyring-hyunjin.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Chaveiro 2 x 3,5 cm."] }),
  produto("31", "HAN QUOKKA Plush Lying Ver. by HAN", "han-quokka-plush-lying.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Pelúcia 32 x 52 cm."] }),
  produto("32", "Silver Pin Badge Set by I.N", "silver-pin-badge-in.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Pin 0,8 x 1,3 cm."] }),
  produto("33", "PuppyM Plush Back Clip by Seungmin", "plush-back-clip-seungmin.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Clip de pelúcia 9 x 10 cm."] }),
  produto("34", "BbokAri Plush Shoes by Felix", "plush-shoes-felix.jpg", null, UNIDADE, { avisos: [FOTOCARD, "Tamanho único (230 a 260 mm)."] }),
];

export const WINTER_VILLAGE_ONLINE_CFG = {
  ...WINTER_VILLAGE_CFG,
  tabela: "pedidos_winter_village_online", pasta: "winter-village-online", produto: "WINTER VILLAGE POP-UP ONLINE",
  titulo: "Winter Village Pop-up Online", sub: "SKZ x SKZOO Pop-up Store · RUN IT & STAY in Winter Village · compra ONLINE",
  // fundo azul (o azul-gelo da arte do evento, mais forte), com a mesma neve; aviso = caixa de AVISOS IMPORTANTES em azul sólido
  tema: { escuro: true, fundo: "linear-gradient(180deg,#2f7be0 0%,#1f5fbf 45%,#123f87 100%)", preco: "#cfe6ff", aviso: "#1a56b0" },
  fotoQuadrada: "#f5f5f5",      // as fotos da loja online são quadradas com fundo cinza-claro
  // POB ONLINE: arte enviada pela dona em 16/12 (a regra é a mesma da POB OFFLINE, o photocard é outro); a POB OFFLINE é só da compra presencial
  pob: { titulo: "POB ONLINE", foto: "pob-online.jpg" },
  // todos os itens são comprados no dia 8 de janeiro: o formulário fecha na véspera (7/01, fim do dia, horário de Brasília)
  deadline: new Date("2027-01-07T23:59:59-03:00"), pedidosAte: "07/01",
  // duas opções de pagamento (herdadas do Offline: pagamentoAgora): pagar agora (PIX ou cartão, com comprovante) ou pagar depois.
  // Prazo do "pagar depois" (decisão da dona, 16/12): junto com o fechamento do formulário, 7 de janeiro (não herdar o 28 de dezembro do Offline).
  pagarAte: "7 de janeiro",
  textoDepois: "Seu pedido será registrado sem pagamento agora. O prazo de pagamento é até **7 de janeiro**, junto com o fechamento do formulário.",
  sucessoDepois: "Avisaremos como pagar. O pagamento precisa ser feito até 7 de janeiro.",
  avisos: [
    "Compra **ONLINE** do Winter Village Pop-up.",
    "Todos os itens serão comprados no dia **8 de janeiro**.",
    "Forms aberto até o dia **7 de janeiro**.",
    "Os itens com **preço em breve** ainda não podem ser pedidos: eles são liberados quando o preço for definido.",
    "Os itens **Secret** são aleatórios: não dá para escolher o design.",
    "**Pagamento:** você pode pagar **agora** (PIX ou cartão, com comprovante) ou **depois** (até **7 de janeiro**, junto com o fechamento do formulário).",
    "O envio da **ONLINE** está previsto pela JYPE para **meados de abril** (JYP > WH).",
    "**Envio internacional** apenas em **maio**.",
    "**POB ONLINE:** gastar aprox. **R$200** e ganha **2 photocards ALEATÓRIOS**.",
  ],
};

// menor e maior preço entre os itens
const PRECOS = WINTER_VILLAGE_ONLINE_PRODUTOS.flatMap(p => p.opcoes.map(o => o.preco)).filter(v => typeof v === "number");
export const WINTER_VILLAGE_ONLINE_FAIXA = PRECOS.length ? { min: Math.min(...PRECOS), max: Math.max(...PRECOS) } : null;
