// ── Formulário WAVE MAKER · coleção oficial (/pop-up-wave-maker) ─────────────────────────────────────
// Produtos oficiais do Stray Kids JAPAN SEASON'S GREETINGS 2027 "WAVE MAKER" (JYP Japan Online Store). Pedido da dona em 21/12/2026.
// Só o PREÇO FINAL em reais fica aqui: o que entra na conta não vai para o navegador nem para o repositório.
// Usa o mesmo formulário e o mesmo painel dos outros forms de loja (SmolMerchFormPage / AdminSmolMerch).
// O servidor recalcula o pedido (supabase/sql/pedidos_pop_up_wave_maker.sql): mudou preço aqui, tem de mudar lá também.

export const POP_UP_WAVE_MAKER_CAMINHO = "/pop-up-wave-maker";
export const fotoWm = arq => `/pop-up-wave-maker/${encodeURIComponent(arq)}`;

export const LISTA = [
  { id: "sk26-sgw-0027", categoria: "Geral", nome: "Jacket", opcao: "M", preco: 490, membro: null, medidas: "altura 69 x largura 67 cm, manga 87 cm (aprox.)", foto: "jacket-m.jpg" },
  { id: "sk26-sgw-0040", categoria: "Geral", nome: "Jacket", opcao: "L", preco: 490, membro: null, medidas: "altura 71 x largura 70 cm, manga 89 cm (aprox.)", foto: "jacket-l.jpg" },
  { id: "sk26-sgw-0029", categoria: "Geral", nome: "PC Bag", opcao: null, preco: 260, membro: null, medidas: "29 x 42 x 3 cm (aprox.)", foto: "pc-bag.jpg" },
  { id: "sk26-sgw-0028", categoria: "Geral", nome: "Cap", opcao: null, preco: 135, membro: null, medidas: "circunferência 58 cm (aprox.)", foto: "cap.jpg" },
  { id: "sk26-sgw-0030", categoria: "Geral", nome: "Sticker", opcao: null, preco: 70, membro: null, medidas: "170 x 100 mm", foto: "sticker.jpg" },
  { id: "sk26-sgw-0039", categoria: "Geral", nome: "Random Key Holder (8 tipos)", opcao: null, preco: 35, membro: null, medidas: "56 x 44 mm", foto: "random-key-holder.jpg", aleatorio: true },
  { id: "sk26-sgw-0018", categoria: "Geral", nome: "Random Trading Card (50 tipos)", opcao: null, preco: 25, membro: null, medidas: "148 x 105 mm", foto: "random-trading-card.jpg", aleatorio: true },
  { id: "sk26-sgw-0031", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "Wolf Chan", preco: 70, membro: "Bang Chan", medidas: "93 x 28 mm (aprox.)", foto: "key-holder-wolf-chan.jpg" },
  { id: "sk26-sgw-0032", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "Leebit", preco: 70, membro: "Lee Know", medidas: "88 x 35 mm (aprox.)", foto: "key-holder-leebit.jpg" },
  { id: "sk26-sgw-0033", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "DWAEKKI", preco: 70, membro: "Changbin", medidas: "90 x 30 mm (aprox.)", foto: "key-holder-dwaekki.jpg" },
  { id: "sk26-sgw-0034", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "Jiniret", preco: 70, membro: "Hyunjin", medidas: "84 x 38 mm (aprox.)", foto: "key-holder-jiniret.jpg" },
  { id: "sk26-sgw-0035", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "HAN QUOKKA", preco: 70, membro: "HAN", medidas: "85 x 35 mm (aprox.)", foto: "key-holder-han-quokka.jpg" },
  { id: "sk26-sgw-0036", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "BbokAri", preco: 70, membro: "Felix", medidas: "88 x 34 mm (aprox.)", foto: "key-holder-bbokari.jpg" },
  { id: "sk26-sgw-0037", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "PuppyM", preco: 70, membro: "Seungmin", medidas: "87 x 40 mm (aprox.)", foto: "key-holder-puppym.jpg" },
  { id: "sk26-sgw-0038", categoria: "Key Holder SKZOO", nome: "Key Holder", opcao: "FoxI.Ny", preco: 70, membro: "I.N", medidas: "85 x 41 mm (aprox.)", foto: "key-holder-foxi-ny.jpg" },
  { id: "sk26-sgw-0019", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "Bang Chan", preco: 40, membro: "Bang Chan", medidas: "107 x 37 mm", foto: "acrylic-stand-bang-chan.jpg" },
  { id: "sk26-sgw-0020", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "Lee Know", preco: 40, membro: "Lee Know", medidas: "107 x 46 mm", foto: "acrylic-stand-lee-know.jpg" },
  { id: "sk26-sgw-0021", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "Changbin", preco: 40, membro: "Changbin", medidas: "106 x 37 mm", foto: "acrylic-stand-changbin.jpg" },
  { id: "sk26-sgw-0022", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "Hyunjin", preco: 40, membro: "Hyunjin", medidas: "106 x 35 mm", foto: "acrylic-stand-hyunjin.jpg" },
  { id: "sk26-sgw-0023", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "HAN", preco: 40, membro: "HAN", medidas: "106 x 40 mm", foto: "acrylic-stand-han.jpg" },
  { id: "sk26-sgw-0024", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "Felix", preco: 40, membro: "Felix", medidas: "106 x 40 mm", foto: "acrylic-stand-felix.jpg" },
  { id: "sk26-sgw-0025", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "Seungmin", preco: 40, membro: "Seungmin", medidas: "106 x 36 mm", foto: "acrylic-stand-seungmin.jpg" },
  { id: "sk26-sgw-0026", categoria: "Acrylic Stand", nome: "Acrylic Stand", opcao: "I.N", preco: 40, membro: "I.N", medidas: "106 x 41 mm", foto: "acrylic-stand-i-n.jpg" },
  { id: "sk26-sgw-0001", categoria: "Poster", nome: "Poster", opcao: "Bang Chan", preco: 40, membro: "Bang Chan", medidas: "A2 (594 x 420 mm)", foto: "poster-bang-chan.jpg" },
  { id: "sk26-sgw-0002", categoria: "Poster", nome: "Poster", opcao: "Lee Know", preco: 40, membro: "Lee Know", medidas: "A2 (594 x 420 mm)", foto: "poster-lee-know.jpg" },
  { id: "sk26-sgw-0003", categoria: "Poster", nome: "Poster", opcao: "Changbin", preco: 40, membro: "Changbin", medidas: "A2 (594 x 420 mm)", foto: "poster-changbin.jpg" },
  { id: "sk26-sgw-0004", categoria: "Poster", nome: "Poster", opcao: "Hyunjin", preco: 40, membro: "Hyunjin", medidas: "A2 (594 x 420 mm)", foto: "poster-hyunjin.jpg" },
  { id: "sk26-sgw-0005", categoria: "Poster", nome: "Poster", opcao: "HAN", preco: 40, membro: "HAN", medidas: "A2 (594 x 420 mm)", foto: "poster-han.jpg" },
  { id: "sk26-sgw-0006", categoria: "Poster", nome: "Poster", opcao: "Felix", preco: 40, membro: "Felix", medidas: "A2 (594 x 420 mm)", foto: "poster-felix.jpg" },
  { id: "sk26-sgw-0007", categoria: "Poster", nome: "Poster", opcao: "Seungmin", preco: 40, membro: "Seungmin", medidas: "A2 (594 x 420 mm)", foto: "poster-seungmin.jpg" },
  { id: "sk26-sgw-0008", categoria: "Poster", nome: "Poster", opcao: "I.N", preco: 40, membro: "I.N", medidas: "A2 (594 x 420 mm)", foto: "poster-i-n.jpg" },
  { id: "sk26-sgw-0010", categoria: "Photo Badge", nome: "Photo Badge", opcao: "Bang Chan", preco: 25, membro: "Bang Chan", medidas: "56 mm de diâmetro", foto: "photo-badge-bang-chan.jpg" },
  { id: "sk26-sgw-0011", categoria: "Photo Badge", nome: "Photo Badge", opcao: "Lee Know", preco: 25, membro: "Lee Know", medidas: "56 mm de diâmetro", foto: "photo-badge-lee-know.jpg" },
  { id: "sk26-sgw-0012", categoria: "Photo Badge", nome: "Photo Badge", opcao: "Changbin", preco: 25, membro: "Changbin", medidas: "56 mm de diâmetro", foto: "photo-badge-changbin.jpg" },
  { id: "sk26-sgw-0013", categoria: "Photo Badge", nome: "Photo Badge", opcao: "Hyunjin", preco: 25, membro: "Hyunjin", medidas: "56 mm de diâmetro", foto: "photo-badge-hyunjin.jpg" },
  { id: "sk26-sgw-0014", categoria: "Photo Badge", nome: "Photo Badge", opcao: "HAN", preco: 25, membro: "HAN", medidas: "56 mm de diâmetro", foto: "photo-badge-han.jpg" },
  { id: "sk26-sgw-0015", categoria: "Photo Badge", nome: "Photo Badge", opcao: "Felix", preco: 25, membro: "Felix", medidas: "56 mm de diâmetro", foto: "photo-badge-felix.jpg" },
  { id: "sk26-sgw-0016", categoria: "Photo Badge", nome: "Photo Badge", opcao: "Seungmin", preco: 25, membro: "Seungmin", medidas: "56 mm de diâmetro", foto: "photo-badge-seungmin.jpg" },
  { id: "sk26-sgw-0017", categoria: "Photo Badge", nome: "Photo Badge", opcao: "I.N", preco: 25, membro: "I.N", medidas: "56 mm de diâmetro", foto: "photo-badge-i-n.jpg" },
];

// o id (código do produto na loja) vai gravado no pedido: não mudar depois que o formulário abrir
export const POP_UP_WAVE_MAKER_PRODUTOS = LISTA.map(i => ({
  id: i.id, nome: i.nome, foto: i.foto, secao: i.categoria, membro: i.membro,
  medidas: `Medidas: ${i.medidas}`,
  ...(i.aleatorio ? { avisos: ["Aleatório: não dá para escolher."] } : {}),
  opcoes: [{ id: i.id, label: i.opcao || "Unidade", preco: i.preco }],
}));

// filtro: o membro e o personagem SKZOO dele aparecem juntos
const SKZOO = { "Bang Chan": "Wolf Chan", "Lee Know": "Leebit", "Changbin": "DWAEKKI", "Hyunjin": "Jiniret", "HAN": "HAN QUOKKA", "Felix": "BbokAri", "Seungmin": "PuppyM", "I.N": "FoxI.Ny" };

export const POP_UP_WAVE_MAKER_CFG = {
  tabela: "pedidos_pop_up_wave_maker", pasta: "pop-up-wave-maker", produto: "WAVE MAKER · COLEÇÃO OFICIAL",
  grupoWhatsapp: "https://chat.whatsapp.com/LoJCNp8htV31x9oeYvPqyc",
  titulo: "WAVE MAKER", sub: "Stray Kids JAPAN SEASON'S GREETINGS 2027 · produtos oficiais da JYP Japan Online Store",
  tema: { escuro: true, fundo: "linear-gradient(180deg,#0b3c9e 0%,#082c78 45%,#061a47 100%)", preco: "#9fd0ff", aviso: "#0d47b8" },
  // pedidos até 12/01 às 23h59 (horário de Brasília); quem escolher pagar depois tem até 13/01
  deadline: new Date("2027-01-13T00:00:00-03:00"), pedidosAte: "12/01 às 23h59", pagarAte: "13 de janeiro",
  fechaNoClique: true,             // tela aberta depois do prazo não envia
  cabecalho: true,
  dadosTravados: true,
  colunas: 2,
  fotoGrande: true, fotoQuadrada: "#ffffff",
  secoesEmTitulos: true,           // produtos por categoria, com um título antes de cada uma
  filtroMembro: Object.entries(SKZOO).map(([membro, skzoo]) => ({ id: membro, rotulo: `${membro} · ${skzoo}` })),
  resumoPedido: true,
  resumoNoSucesso: true,           // a tela de confirmação mostra o que foi pedido
  itensComFoto: true,
  pagamentoAgora: true,
  cartaoComprovante: true,
  textoDepois: "Seu pedido será registrado sem pagamento agora. O prazo de pagamento é até **13 de janeiro**.",
  sucessoDepois: "Avisaremos como pagar. O pagamento precisa ser feito até 13 de janeiro.",
  confirmacao: "Estou ciente: itens random não têm escolha, o pedido depende do estoque da loja e o envio pela loja é a partir de meados de abril de 2027.",
  avisos: [
    "Pedidos até **12 de janeiro às 23h59** (horário de Brasília).",
    "Pagamento **agora** (PIX ou cartão, com comprovante) ou **depois**, até **13 de janeiro**.",
    "Envio pela loja a partir de **meados de abril de 2027**. Junto com itens de outra data, tudo sai na data mais tardia.",
    "Itens **random** são aleatórios: não dá para escolher.",
    "O pedido depende do **estoque da loja**: pode esgotar.",
    "Cor e especificações podem variar.",
    "Frete internacional, taxa da Receita Federal e frete nacional não estão incluídos e serão cobrados depois.",
  ],
};

const PRECOS = LISTA.map(i => i.preco);
export const POP_UP_WAVE_MAKER_FAIXA = { min: Math.min(...PRECOS), max: Math.max(...PRECOS) };
