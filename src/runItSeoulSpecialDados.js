// ── Formulário RUN IT SEOUL SPECIAL (/run-it-seoul-special) ──────────────────────────────────────────
// Compra PRESENCIAL na RUN IT SEOUL. Pedido da dona em 26/12/2026.
// Só o PREÇO FINAL em reais fica aqui: o que entra na conta não vai para o navegador nem para o repositório.
// Usa o mesmo formulário e o mesmo painel dos outros forms de loja (SmolMerchFormPage / AdminSmolMerch).
// O servidor recalcula o pedido (supabase/sql/pedidos_run_it_seoul_special.sql): mudou preço aqui, tem de mudar lá também.

export const RUN_IT_SEOUL_CAMINHO = "/run-it-seoul-special";
export const fotoRis = arq => `/run-it-seoul-special/${encodeURIComponent(arq)}`;

// os 8 tipos (um por membro); a foto da loja mostra os 8 juntos
export const TIPOS = ["Bang Chan", "Lee Know", "Changbin", "Hyunjin", "Han", "Felix", "Seungmin", "I.N"];
const slug = t => t.toLowerCase().replace(/\./g, "").replace(/\s+/g, "-");

// o id de cada opção vai gravado no pedido: não mudar depois que o formulário abrir
const porTipo = (prefixo, preco) => TIPOS.map(t => ({ id: `${prefixo}-${slug(t)}`, label: t, preco }));

// os dois avulsos aparecem juntos, com este título; os outros quatro ficam antes, sem título
export const ITENS_SOLTOS = "ITENS SOLTOS";
const SOLTOS = ITENS_SOLTOS;

export const RUN_IT_SEOUL_PRODUTOS = [
  { id: "ris-long-sleeve", nome: "LONG SLEEVE", foto: "long-sleeve.jpg", opcoes: [
    { id: "ris-long-sleeve-branca", label: "Branca", preco: 260 },
    { id: "ris-long-sleeve-preta",  label: "Preta",  preco: 260 },
  ] },
  { id: "ris-secret-acrylic-keyring", nome: "SECRET ACRYLIC KEYRING", foto: "secret-acrylic-keyring.jpg", avisos: ["Aleatório: 1 de 16 modelos. Não dá para escolher."], opcoes: [
    { id: "ris-secret-acrylic-keyring", label: "Aleatório (1 de 16)", preco: 60 },
  ] },
  { id: "ris-image-picket", nome: "IMAGE PICKET", foto: "image-picket.jpg", opcoes: porTipo("ris-image-picket", 55) },
  { id: "ris-card-holder-keyring", nome: "CARD HOLDER KEYRING", foto: "holder-set.jpg", avisos: ["Holder keyring + photocard, juntos."], opcoes: porTipo("ris-card-holder-keyring", 130) },
  { id: "ris-photocard", nome: "PHOTOCARD (sem o holder keyring)", foto: "holder-set.jpg", secao: SOLTOS, avisos: ["Quantidades limitadas."], opcoes: porTipo("ris-photocard", 80) },
  { id: "ris-holder-keyring", nome: "HOLDER KEYRING (sem o photocard)", foto: "holder-set.jpg", secao: SOLTOS, avisos: ["Quantidades limitadas."], opcoes: porTipo("ris-holder-keyring", 50) },
];

export const RUN_IT_SEOUL_CFG = {
  tabela: "pedidos_run_it_seoul_special", pasta: "run-it-seoul-special", produto: "RUN IT SEOUL SPECIAL",
  grupoWhatsapp: "https://chat.whatsapp.com/Icmz2dqOODyCTeDKPdSocL",
  titulo: "RUN IT SEOUL SPECIAL", sub: "Compra presencial na RUN IT SEOUL",
  tema: { escuro: true, fundo: "linear-gradient(180deg,#34363b 0%,#1b1c1f 45%,#09090b 100%)", preco: "#e6e9ee", aviso: "#2a2c31" },
  // pedidos até 31/12 às 23h59 (horário de Brasília); quem escolher pagar depois tem até 01/01
  deadline: new Date("2027-01-01T00:00:00-03:00"), pedidosAte: "31/12 às 23h59", pagarAte: "01 de janeiro",
  fechaNoClique: true,             // tela aberta depois do prazo não envia
  cabecalho: true,
  dadosTravados: true,
  colunas: 2,                      // dois produtos por linha; os tipos/cores de cada um abrem numa janela
  secoesEmTitulos: true,           // título antes de cada grupo (só os avulsos têm: ITENS SOLTOS)
  fotoGrande: true, fotoQuadrada: false,
  resumoPedido: true,
  resumoNoSucesso: true,           // a tela de confirmação mostra o que foi pedido
  itensComFoto: true,
  pagamentoAgora: true,
  cartaoComprovante: true,
  textoDepois: "Seu pedido será registrado sem pagamento agora. O prazo de pagamento é até **01 de janeiro**.",
  sucessoDepois: "Avisaremos como pagar. O pagamento precisa ser feito até 01 de janeiro.",
  confirmacao: "Estou ciente que:",
  confirmacaoItens: [
    "a compra é presencial na RUN IT SEOUL.",
    "não acompanha POB benefit.",
    "o item secret é aleatório (não dá para escolher).",
    "photocard e holder keyring avulsos têm quantidades limitadas.",
  ],
  avisos: [
    "Compra **presencial** na RUN IT SEOUL.",
    "Formulário aberto até **31 de dezembro** (horário de Brasília, 23h59).",
    "Pagamento **agora** (PIX ou cartão, com comprovante) ou **depois**, até **01 de janeiro**, junto com o fechamento do formulário.",
    "**NÃO** acompanha POB benefit!",
    "Envio internacional previsto para **fevereiro**.",
    "PHOTOCARD e HOLDER KEYRING avulsos: **quantidades limitadas**.",
    "Frete internacional, taxa da Receita Federal e frete nacional não estão incluídos e serão cobrados depois.",
  ],
};

const PRECOS = RUN_IT_SEOUL_PRODUTOS.flatMap(p => p.opcoes.map(o => o.preco));
export const RUN_IT_SEOUL_FAIXA = { min: Math.min(...PRECOS), max: Math.max(...PRECOS) };
