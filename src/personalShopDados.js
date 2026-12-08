// PERSONAL SHOPPER · COREIA (/na-coreia/personal-shop) — wishlist de compras na Coreia do Sul.
// Não é um pedido de compra nem de pagamento: é uma manifestação de interesse (foto obrigatória por produto).
// Aqui ficam as datas, os textos e as regras de validação; a tela está em PersonalShop.jsx.

export const PERSONAL_SHOP_CFG = {
  tabela: "pedidos_personal_shop", pasta: "personal-shop", produto: "PERSONAL SHOPPER · COREIA",
  titulo: "Personal Shopper", sub: "Uma wishlist especial para suas compras na Coreia do Sul.",
  // janela de envio (horário de Brasília). Antes: a página abre, mas não aceita envio. Depois: encerrada.
  abre: new Date("2026-12-15T00:00:00-03:00"),
  fecha: new Date("2027-01-03T23:59:59-03:00"),
  periodo: "15/12/2026 — 03/01/2027",
  maxItens: 30,
  // o servidor (pedido_loja_criar) recusa dados acima de 30.000 bytes: paramos antes, com uma mensagem clara
  maxBytes: 26000,
  // link do grupo de atualizações; se for null o botão não aparece
  grupoWhatsapp: null,
};

/** "embreve" | "aberto" | "encerrado" */
// Regras de compra e pagamento do Personal Shopper (texto da dona, 08/12/2026).
// As mesmas frases aparecem no card da /na-coreia, no formulário e na FAQ: mudar aqui muda nos três.
export const REGRAS_PS = {
  compra: "A compra será realizada apenas em JANEIRO de 2027.",
  pagamento: "O pagamento dos itens solicitados deve ser feito APÓS o envio da cotação, em até 24h. Caso contrário, será cancelado.",
  taxas: "Seu pedido pode ter taxa da Receita Federal e frete internacional.",
  bateria: "Não serão aceitos itens com bateria.",
};
export const LISTA_REGRAS_PS = [REGRAS_PS.compra, REGRAS_PS.pagamento, REGRAS_PS.taxas, REGRAS_PS.bateria];

export function janelaDeEnvio(agora = new Date(), cfg = PERSONAL_SHOP_CFG) {
  if (agora < cfg.abre) return "embreve";
  if (agora > cfg.fecha) return "encerrado";
  return "aberto";
}

export const CATEGORIAS = ["Skincare", "Maquiagem e beleza", "K-pop", "Colecionáveis", "Moda e acessórios", "Papelaria e lifestyle", "Outros"];

// onde pesquisar: grupo → [nome, endereço]
export const PESQUISA = [
  { grupo: "Variedades e papelaria", lojas: [["Daiso Mall", "https://www.daisomall.co.kr/"], ["ARTBOX", "https://www.artboxmall.com/"]] },
  { grupo: "Skincare e maquiagem", lojas: [["Olive Young Coreia", "https://www.oliveyoung.co.kr/"], ["Olive Young Global (inglês)", "https://global.oliveyoung.com/"]] },
  { grupo: "K-pop e colecionáveis", lojas: [["Pocamarket (photocards)", "https://pocamarket.com/"], ["Ktown4u", "https://www.ktown4u.com/"], ["WITHMUU", "https://www.withmuu.com/"], ["Soundwave", "https://www.sound-wave.co.kr/"]] },
];

// tamanhos máximos dos campos de texto (mantêm o pedido abaixo do limite do servidor)
export const LIMITES = { produto: 100, marca: 60, loja: 80, link: 400, info: 400 };
export const QTD_MAX = 99;

export const produtoVazio = uid => ({
  uid, salvo: false,
  foto: null,          // Blob já reduzido (JPEG), pronto para enviar
  previewUrl: null,    // endereço local só para mostrar a prévia
  fotoId: null,        // nome único do arquivo no storage (muda a cada foto escolhida)
  fotoUrl: null,       // endereço público depois de enviada (evita reenviar numa nova tentativa)
  produto: "", marca: "", categoria: "", qtd: "1", loja: "", link: "", orcamento: "", info: "",
});

const txt = v => String(v ?? "").trim();

/** Só endereços http(s): o link é aberto depois por quem avalia a wishlist. Devolve a URL limpa ou null. */
export function linkSeguro(v) {
  const s = txt(v);
  if (!s) return null;
  try { const u = new URL(s); return u.protocol === "http:" || u.protocol === "https:" ? u.href : null; } catch { return null; }
}

/** Mensagem de erro do produto, ou null se estiver tudo certo para salvar. */
export function validarProduto(p) {
  if (!p.foto) return "Adicione uma foto de referência.";
  const q = Number(p.qtd);
  if (!Number.isInteger(q) || q < 1 || q > QTD_MAX) return `A quantidade deve ser um número inteiro entre 1 e ${QTD_MAX}.`;
  if (txt(p.link) && !linkSeguro(p.link)) return "O link de referência precisa começar com http:// ou https://.";
  if (txt(p.orcamento)) {
    const o = Number(String(p.orcamento).replace(",", "."));
    if (!Number.isFinite(o) || o < 0) return "O orçamento máximo deve ser um valor maior ou igual a zero.";
  }
  for (const [campo, max] of Object.entries(LIMITES)) if (txt(p[campo]).length > max) return `Um dos campos passou de ${max} caracteres.`;
  return null;
}

/** Um produto no formato guardado no banco (itens[] do pedido). `fotoUrl` é o endereço depois do envio da imagem. */
export function itemParaPedido(p, n, fotoUrl) {
  const o = txt(p.orcamento) ? Number(String(p.orcamento).replace(",", ".")) : null;
  return {
    n, foto_url: fotoUrl,
    produto: txt(p.produto) || null, marca: txt(p.marca) || null, categoria: txt(p.categoria) || null,
    qtd: Number(p.qtd), loja: txt(p.loja) || null, link: linkSeguro(p.link), orcamento_max: o, info: txt(p.info) || null,
  };
}

export const tamanhoEmBytes = obj => new TextEncoder().encode(JSON.stringify(obj)).length;

/** O pedido completo, na forma que a tabela pedidos_personal_shop recebe. */
export function montarPedido({ id, nome, email, social, itens }) {
  return {
    id, nome: txt(nome), email: txt(email), social: txt(social) || null,
    itens, qtd_total: itens.reduce((a, i) => a + i.qtd, 0),
    aceite: true, status: "recebido",
  };
}

/** Linhas do resumo do produto (o título e a quantidade). */
export const tituloDoProduto = p => `${txt(p.produto) || "Produto de referência"} · ${Number(p.qtd) || 1} un.`;
