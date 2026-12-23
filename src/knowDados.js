// Formulário do álbum "KNOW" (LEE KNOW SPECIAL SOLO ALBUM, Stray Kids) · pré-venda da FANS shop.
// O navegador só vê o PREÇO FINAL em reais. Os valores de origem e a conta que leva até ele NUNCA entram neste arquivo
// (o repositório é público): a conta é feita fora do código e só o resultado arredondado vem para cá e para o SQL.
// Tudo que ainda depende de decisão da dona está em KNOW_PENDENCIAS; enquanto a lista não ficar vazia, o teste "pronto para publicar" falha de propósito.
export const KNOW_CAMINHO = "/know";
export const fotoKnow = arq => `/know/${encodeURIComponent(arq)}`;

export const KNOW_PENDENCIAS = [
  "preços finais em R$ (hoje a página mostra EM BREVE: falta a conta final, com os parâmetros da dona)",
  "endereço da página (provisório: /know)",
  "data e hora de fechamento dos pedidos (provisória)",
  "forma e prazo de pagamento (provisório: agora ou depois, como os outros forms)",
  "frete internacional e taxas: incluso ou cobrado depois (provisório: cobrado depois)",
  "limite por joiner (hoje só vale o padrão de 1 a 20 por item)",
  "destino do photocard inédito da FANS shop (o texto sobre esse brinde ainda não está na página)",
  "PLAYBACK: confirmar que a loja voltou a vender (a página o trata como álbum normal; o briefing de 23/12 dizia esgotado)",
];

// ── produtos ─────────────────────────────────────────────────────────────────
// ORDEM PARA ABRIR OS PEDIDOS: 1) a dona roda supabase/sql/pedidos_know.sql (com os mesmos preços) no Supabase; 2) só então publicar com os preços preenchidos aqui
// (sem a tabela, o histórico "Meus forms" e o painel admin não funcionam; por isso eles só aparecem sem o EM BREVE).
// o preço é por OPÇÃO (id da opção); o YOU/NOTHING tem 2 opções (YOU VER. e NOTHING VER.), com o mesmo preço
// preço final em reais; null = "EM BREVE" (a página só informa, o botão de pedido fica desligado e o servidor recusa pedidos)
// ATENÇÃO: esta linha precisa ficar numa linha só, sem chaves dentro (o teste de navegador troca os valores para exercitar o carrinho)
const PRECO = { "know-set": null, "know-you": null, "know-nothing": null, "know-lofi": null, "know-love-fight": null, "know-playback": null };

const FICHA_YOU = { rotulo: "FICHA · YOU VER.", foto: "ficha-you.jpg" };
const FICHA_NOTHING = { rotulo: "FICHA · NOTHING VER.", foto: "ficha-nothing.jpg" };

export const LISTA = [
  {
    id: "know-set", nome: "[SET] KNOW · YOU VER. + NOTHING VER.", rotulo: "SET", opcao: "SET com as 2 versões",
    foto: "you-nothing.jpg", etiqueta: "VEM AS 2 VERSÕES",
    medidas: "Medidas: 150×212×15 mm cada álbum",
    avisos: ["Você recebe as 2 versões (YOU e NOTHING), cada uma com todos os itens abaixo."],
    inclusos: [
      "2 capas de photobook, 1 por versão (150×212×15 mm)",
      "2 photobooks de 128 páginas, 1 por versão (148×210 mm)",
      "2 CD-R, 1 por versão (118×118 mm)",
      "2 folhas de letras, 1 por versão (297×210 mm)",
      "2 pôsteres dobrados, 1 por versão (297×420 mm)",
      "2 sets de adesivos, 1 por versão (3 folhas por set, cerca de 50×70 mm)",
      "2 adesivos estilo band-aid, 1 por versão (80×100 mm)",
      "2 photocards, 1 aleatório de 2 por versão (55×85 mm)",
    ],
    brinde: "2 sets de fotos impressas, 1 por versão (2 fotos por set, 89×102 mm)",
    fichas: [FICHA_YOU, FICHA_NOTHING],
  },
  {
    id: "know-you-nothing", nome: "KNOW · YOU VER. / NOTHING VER.", rotulo: "YOU / NOTHING",
    opcoes: [{ id: "know-you", label: "YOU VER." }, { id: "know-nothing", label: "NOTHING VER." }], botao: "ESCOLHER A VERSÃO →",
    foto: "you-nothing.jpg", etiqueta: "ESCOLHA YOU OU NOTHING",
    medidas: "Medidas: 150×212×15 mm",
    avisos: ["Você escolhe a versão: YOU, NOTHING ou 1 de cada."],
    inclusos: [
      "Capa do photobook (150×212×15 mm)",
      "Photobook de 128 páginas (148×210 mm)",
      "CD-R (118×118 mm)",
      "Folha de letras (297×210 mm)",
      "Pôster dobrado (297×420 mm)",
      "Set de adesivos com 3 folhas (cerca de 50×70 mm)",
      "Adesivo estilo band-aid (80×100 mm)",
      "1 photocard aleatório de 2 (55×85 mm)",
    ],
    brinde: "Set com 2 fotos impressas (89×102 mm)",
    fichas: [FICHA_YOU, FICHA_NOTHING],
  },
  {
    id: "know-lofi", nome: "KNOW · LO-FI VER.", rotulo: "LO-FI", opcao: "Unidade",
    foto: "lo-fi.jpg",
    medidas: "Medidas: 145×125 mm",
    inclusos: [
      "Jewel case",
      "CD-R (118×118 mm)",
      "Booklet de 16 páginas (120×120 mm)",
      "1 foto postal",
      "Set com 5 adesivos estilo chiclete (75×20 mm)",
      "1 photocard aleatório de 2 (55×85 mm)",
    ],
    brinde: "1 polaroid aleatória de 2 (72×86 mm)",
    fichas: [{ rotulo: "FICHA", foto: "ficha-lo-fi.jpg" }],
  },
  {
    id: "know-love-fight", nome: "KNOW · LOVE FIGHT VER.", rotulo: "LOVE FIGHT", opcao: "Unidade", etiqueta: "SEM CD · ÁLBUM DIGITAL",
    foto: "love-fight.jpg",
    medidas: "Medidas: 65×95×12 mm",
    alertas: ["**NÃO vem CD.** É um álbum digital, ouvido no app FANS pelo QR code. Depois de registrado, fica preso à conta e não pode ser transferido."],
    inclusos: [
      "Caixa (65×95×12 mm)",
      "Anel estilo band-aid, tamanho único",
      "1 polaroid (54×86 mm)",
      "1 photocard aleatório de 2 (55×85 mm)",
      "Set com 2 fotos 3×4 (30×40 mm)",
      "QR card (55×85 mm)",
      "Card de créditos e guia do álbum digital (55×85 mm)",
    ],
    brinde: "Set com 2 mini pôsteres (110×170 mm)",
    fichas: [{ rotulo: "FICHA", foto: "ficha-love-fight.jpg" }],
  },
  {
    id: "know-playback", nome: "KNOW · PLAYBACK VER. (Limited Edition)", rotulo: "PLAYBACK", opcao: "Unidade", etiqueta: "LIMITED EDITION",
    foto: "playback.jpg",
    medidas: "Medidas: 130×170 mm",
    inclusos: [
      "Caixa (130×170 mm)",
      "Fone de ouvido com fio, USB-C, controle de 3 botões, 32 ohms (60×50 mm)",
      "CD-R (118×118 mm)",
      "Booklet de 16 páginas (125×165 mm)",
      "2 photocards (55×85 mm)",
      "1 adesivo decorativo (50×70 mm)",
    ],
    brinde: "1 photocard holográfico aleatório de 2 (55×85 mm)",
    fichas: [{ rotulo: "FICHA", foto: "ficha-playback.jpg" }],
  },
];

// EM_BREVE: ainda falta o preço de algum álbum à venda; a página só informa e o pedido não abre
const opcoesDe = i => i.opcoes || [{ id: i.id, label: i.opcao }];
export const EM_BREVE = LISTA.some(i => opcoesDe(i).some(o => PRECO[o.id] == null));

export const KNOW_PRODUTOS = LISTA.map(i => ({
  id: i.id, nome: i.nome, foto: i.foto, medidas: i.medidas, etiqueta: i.etiqueta, botao: i.botao,
  avisos: i.avisos, alertas: i.alertas, inclusos: i.inclusos, brinde: i.brinde, fichas: i.fichas,
  opcoes: opcoesDe(i).map(o => ({ id: o.id, label: o.label, preco: PRECO[o.id], ...(PRECO[o.id] == null ? { trava: "EM BREVE", emBreve: true } : {}) })),
}));

// ── comparativo entre as versões (mesma ideia do "Comparar versões" do Suiatsu) ───
// a 1ª linha (Valor) sai sozinha dos preços acima; as colunas seguem a ordem de KNOW_PRODUTOS
export const KNOW_COMPARAR = {
  botao: "⇄ COMPARAR VERSÕES",
  titulo: "Comparar versões do KNOW",
  colunas: LISTA.map(i => ({ id: i.id, rotulo: i.rotulo })),
  linhas: [
    { rotulo: "Versão", valores: ["As 2: YOU + NOTHING", "Você escolhe: YOU, NOTHING ou 1 de cada", "Única", "Única", "Única"] },
    { rotulo: "Formato", valores: ["2 photobooks (150×212×15 mm cada)", "Photobook (150×212×15 mm)", "Jewel case (145×125 mm)", "Caixa (65×95×12 mm)", "Caixa (130×170 mm)"] },
    { rotulo: "CD", valores: ["2 CD-R", "1 CD-R", "1 CD-R", "NÃO vem CD · álbum digital (QR code no app FANS)", "1 CD-R"], alerta: [3] },
    { rotulo: "Livro / booklet", valores: ["2 photobooks de 128 p.", "1 photobook de 128 p.", "Booklet de 16 p. (120×120 mm)", "—", "Booklet de 16 p. (125×165 mm)"] },
    { rotulo: "Photocard", valores: ["2 (1 de 2 modelos por versão)", "1 (de 2 modelos)", "1 (de 2 modelos)", "1 (de 2 modelos)", "2 photocards"] },
    { rotulo: "Pôster e letras", valores: ["2 pôsteres dobrados + 2 folhas de letras", "1 pôster dobrado + 1 folha de letras", "—", "—", "—"] },
    { rotulo: "Adesivos", valores: ["2 sets (3 folhas) + 2 band-aid", "1 set (3 folhas) + 1 band-aid", "5 adesivos chiclete (75×20 mm)", "—", "1 adesivo decorativo (50×70 mm)"] },
    { rotulo: "Fotos", valores: ["—", "—", "1 foto postal", "1 polaroid + 2 fotos 3×4", "—"] },
    { rotulo: "Extras", valores: ["—", "—", "—", "Anel band-aid, QR card e card de créditos/guia", "Fone USB-C com fio (controle de 3 botões)"] },
    { rotulo: "Brinde de pré-venda", valores: ["2 sets de fotos impressas (89×102 mm)", "Set de 2 fotos impressas (89×102 mm)", "1 polaroid aleatória de 2 (72×86 mm)", "2 mini pôsteres (110×170 mm)", "1 photocard holográfico aleatório de 2"] },
  ],
};

// ── página ───────────────────────────────────────────────────────────────────
// fundo: preto com o padrão "KNOW" em diagonal das capas (bem apagado) e um brilho vermelho no topo
const PADRAO = encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='260' height='150'><g transform='rotate(-18 130 75)' fill='none' stroke='rgba(255,255,255,.055)' stroke-width='1.2' font-family='Arial Black,Arial,sans-serif' font-weight='900' font-size='30' letter-spacing='3'><text x='10' y='60'>KNOW</text><text x='150' y='128'>KNOW</text></g></svg>");

export const KNOW_CFG = {
  tabela: "pedidos_know", pasta: "know", produto: "KNOW · LEE KNOW SPECIAL SOLO ALBUM",
  grupoWhatsapp: "https://chat.whatsapp.com/FqcEhq1039j3ZH0YntnCHD",   // PROVISÓRIO: grupo geral até a dona passar o do KNOW
  capa: "know-logo.jpg", capaMistura: true,
  titulo: "KNOW", selo: "ANTI CEGS × PRÉ-VENDA",
  sub: "LEE KNOW SPECIAL SOLO ALBUM · Stray Kids · lançamento 19/01/2027",
  tema: { escuro: true, preco: "#e9ecf1", aviso: "#15161a", fundo: `radial-gradient(ellipse 90% 38% at 50% 0%, rgba(196,18,28,.30), rgba(196,18,28,0) 70%), url("data:image/svg+xml,${PADRAO}"), #050506` },
  // PROVISÓRIO: pedidos até 11/01 às 23h59 (a loja fecha em 18/01); quem escolher pagar depois tem até 12/01. Só aparecem na tela quando houver preço.
  deadline: new Date("2027-01-12T00:00:00-03:00"), ...(EM_BREVE ? {} : { pedidosAte: "11/01 às 23h59" }), pagarAte: "12 de janeiro",
  bloqueado: EM_BREVE, rotuloBloqueado: "PEDIDOS ABREM EM BREVE",
  fechaNoClique: true,
  cabecalho: true,
  dadosTravados: true,
  colunas: 2,                      // os álbuns lado a lado
  fotoGrande: true, fotoQuadrada: "#0b0b0d",
  precoDestaque: true,
  comparar: KNOW_COMPARAR,
  resumoPedido: true,
  resumoNoSucesso: true,
  pagamentoAgora: true,
  cartaoComprovante: true,
  textoDepois: "Seu pedido será registrado sem pagamento agora. O prazo de pagamento é até **12 de janeiro**.",
  sucessoDepois: "Avisaremos como pagar. O pagamento precisa ser feito até 12 de janeiro.",
  confirmacao: "Estou ciente: o LOVE FIGHT não vem CD, os itens aleatórios (como os photocards) não têm escolha e a composição pode mudar conforme a produção.",
  avisos: [
    ...(EM_BREVE
      ? ["Os **preços e a abertura dos pedidos** aqui no site saem **em breve**. Avisamos nos grupos quando abrir.", "Pré-venda na loja de **23/12/2026 a 18/01/2027**."]
      : ["Pré-venda na loja de **23/12/2026 a 18/01/2027**. Aqui os pedidos fecham antes: **até 11 de janeiro às 23h59** (horário de Brasília).",
         "Pagamento **agora** (PIX ou cartão, com comprovante) ou **depois**, até **12 de janeiro**."]),
    "A loja começa a enviar **após 19/01/2027**. Itens de pré-venda podem levar **15 dias úteis ou mais** para sair.",
    "As artes são **provisórias**: as fotos com “?” serão reveladas depois. A tracklist ainda não foi divulgada.",
    "Estoque **limitado**: pode esgotar antes do fim da pré-venda. Se a 1ª edição acabar, o álbum pode vir como **reprint**, sem os itens iniciais.",
    "Itens aleatórios têm a **mesma probabilidade**. A composição pode mudar sem aviso, conforme a produção.",
    ...(EM_BREVE ? [] : ["Frete internacional, taxa da Receita Federal e frete nacional não estão incluídos e serão cobrados depois."]),
  ],
};
