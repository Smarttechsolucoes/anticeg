// Aviso de pagamentos em atraso: quais pendências mostrar para a joiner logada. Funções puras (testáveis no Node).
// A lista do que pode ser cobrado é APROVADA antes (config `aviso_pendencias`, só "id:parte", sem dado pessoal). Aqui só se tira o que deixou de estar em aberto:
// nada fora da lista aparece, então o aviso no site mostra o mesmo que foi conferido para o e-mail.
import { multaDoItem, multaCheiaDoItem, diasAtraso, diasParaVencer, congeladaEm } from "./multa.js";
import { casadorDeDemandas } from "./demandaItem.js";

export const PARTES_AVISO = [
  { p: "item",  rotulo: "Item",    valor: "valor_item",  venc: "venc_item",  pago: "pago_item" },
  { p: "frete", rotulo: "Frete",   valor: "frete_inter", venc: "venc_frete", pago: "pago_frete" },
  { p: "rf",    rotulo: "Taxa RF", valor: "taxa_rf",     venc: "venc_rf",    pago: "pago_rf" },
];

// contato para dúvidas sobre este aviso (informado pela dona do produto em 04/12/2026)
export const CONTATO_AVISO = { nome: "staff Nath", telefone: "+55 11 94506-4480", whatsapp: "5511945064480" };

const dataISO = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : "");

// valor da config (texto JSON): { ativo, prazo, ate, itens: ["123:item", ...] }. Qualquer coisa fora disso desliga o aviso.
export function lerConfigAviso(texto) {
  let c;
  try { c = JSON.parse(texto); } catch { return null; }
  if (!c || c.ativo !== true || !dataISO(c.prazo) || !dataISO(c.ate) || !Array.isArray(c.itens) || !c.itens.length) return null;
  return { prazo: dataISO(c.prazo), ate: dataISO(c.ate), itens: new Set(c.itens.map(String)) };
}

export const prazoEncerrado = (prazo, agora = new Date()) => (diasParaVencer(prazo, agora) ?? -1) < 0;

export function pendenciasDoAviso({ itens = [], demandas = [], config, agora = new Date() }) {
  if (!config || prazoEncerrado(config.prazo, agora)) return [];
  const linhas = [];
  // o comprovante vale para a própria linha (mesma regra do formulário de pagamento: src/demandaItem.js)
  const mesmoItem = casadorDeDemandas(itens);
  for (const i of itens) {
    // comprovante em análise é POR PARTE (como no Meu Perfil → Pagamentos): quem enviou só o frete continua devendo o item
    const emAnalise = demandas.filter(d => d.status === "em_analise").flatMap(d => d.itens || []).filter(it => mesmoItem(i, it));
    for (const P of PARTES_AVISO) {
      if (emAnalise.some(it => Number(it[P.valor] || 0) > 0)) continue;
      if (!config.itens.has(`${i.id}:${P.p}`)) continue;
      const valor = Number(i[P.valor] || 0), venc = dataISO(i[P.venc]);
      if (i[P.pago] === true || !(valor > 0) || !venc || venc > config.ate) continue;   // pago, zerado ou prazo prorrogado
      if (demandas.some(d => d.status === "pago" && (d.itens || []).some(it => it.id === i.id && it.ceg === i.ceg && it.nome_do_item === i.nome_do_item && Number(it[P.valor] || 0) > 0))) continue;
      linhas.push({ id: i.id, p: P.p, ceg: i.ceg, item: i.nome_do_item, parte: P.rotulo, venc, valor, multa: emAnalise.length ? 0 : multaDoItem(i, venc, agora), multaCheia: emAnalise.length ? 0 : multaCheiaDoItem(i, venc, agora), dias: diasAtraso(venc, agora), ...(congeladaEm(i.cog) ? { congeladaEm: congeladaEm(i.cog) } : {}) });
    }
  }
  return linhas.sort((a, b) => a.venc.localeCompare(b.venc) || String(a.ceg).localeCompare(String(b.ceg)) || a.id - b.id);
}

// ENVIO OFICIAL por e-mail: quem recebe e o quê, com a mesma conta do aviso no site. `joiners` = TODOS os cadastros (para achar e-mail repetido).
export function destinatariosDoAviso({ itens = [], demandas = [], joiners = [], config, agora = new Date() }) {
  const porCog = new Map();
  for (const i of itens) if (i.cog) (porCog.get(i.cog) || porCog.set(i.cog, []).get(i.cog)).push(i);
  const minusculo = e => String(e || "").trim().toLowerCase();
  const vezes = new Map();
  for (const j of joiners) { const e = minusculo(j.email); if (e) vezes.set(e, (vezes.get(e) || 0) + 1); }
  const saida = [];
  for (const [cog, meus] of porCog) {
    const linhas = pendenciasDoAviso({ itens: meus.filter(i => !i.oculto_joiner), demandas: demandas.filter(d => d.joiner_cog === cog), config, agora });
    if (!linhas.length) continue;
    const cadastros = joiners.filter(j => j.cog === cog);
    const email = cadastros.length === 1 ? String(cadastros[0].email || "").trim() : "";
    const problema = cadastros.length > 1 ? "dois cadastros com este @" : !cadastros.length ? "sem cadastro" : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? "sem e-mail" : "";
    saida.push({ cog, nome: cadastros[0]?.nome || cog, email, problema, repetido: !problema && vezes.get(minusculo(email)) > 1, linhas, total: totaisAviso(linhas).total });
  }
  return saida.sort((a, b) => a.cog.localeCompare(b.cog, "pt-BR", { sensitivity: "base" }));
}

// o que o navegador da administradora manda à função de e-mail: só o @, os ids/partes e a multa; o resto o servidor lê do banco
export const pedidoDeEnvio = d => ({ evento: "aviso_pendencias", joiner_cog: d.cog, linhas: d.linhas.map(l => ({ id: l.id, p: l.p, multa: l.multa, multaCheia: l.multaCheia })) });

export function totaisAviso(linhas) {
  const cent = n => Math.round(Number(n || 0) * 100);
  const base = linhas.reduce((s, l) => s + cent(l.valor), 0), multa = linhas.reduce((s, l) => s + cent(l.multa), 0);
  const cheia = linhas.reduce((s, l) => s + cent(l.multaCheia ?? l.multa), 0);   // sem o desconto, só para mostrar quanto se economiza
  return { base: base / 100, multa: multa / 100, multaCheia: cheia / 100, total: (base + multa) / 100, quantidade: linhas.length };
}

// agrupa as partes por item, para a pessoa reconhecer cada compra
export function porItem(linhas) {
  const m = new Map();
  for (const l of linhas) {
    if (!m.has(l.id)) m.set(l.id, { id: l.id, ceg: l.ceg, item: l.item, partes: [] });
    m.get(l.id).partes.push(l);
  }
  return [...m.values()];
}

export const brl = n => "R$ " + Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dataBR = iso => dataISO(iso).split("-").reverse().join("/");
export const textoFaltam = (prazo, agora = new Date()) => {
  const d = diasParaVencer(prazo, agora);
  return d === null || d < 0 ? "prazo encerrado" : d === 0 ? "é hoje" : d === 1 ? "falta 1 dia" : `faltam ${d} dias`;
};

// dados FICTÍCIOS do modo de teste (nunca vêm do banco)
export function pendenciasFicticias(agora = new Date()) {
  const modelo = [
    [1, "CEG EXEMPLO · ÁLBUM", "Photocard Membro A — versão POB", "Item", "2026-09-10", 45],
    [1, "CEG EXEMPLO · ÁLBUM", "Photocard Membro A — versão POB", "Frete", "2026-10-15", 14.5],
    [1, "CEG EXEMPLO · ÁLBUM", "Photocard Membro A — versão POB", "Taxa RF", "2026-10-15", 4],
    [2, "CEG EXEMPLO · POP-UP", "Pelúcia de teste com um nome bem comprido para conferir a quebra de linha no celular", "Item", "2026-10-31", 220],
    [3, "CEG EXEMPLO · REVISTA", "Revista de teste (capa B)", "Frete", "2026-11-10", 32],
  ];
  return modelo.map(([id, ceg, item, parte, venc, valor]) => ({ id: -id, p: PARTES_AVISO.find(x => x.rotulo === parte).p, ceg, item, parte, venc, valor, multa: multaDoItem({ cog: "conta_teste" }, venc, agora), multaCheia: multaCheiaDoItem({ cog: "conta_teste" }, venc, agora), dias: diasAtraso(venc, agora) }));
}

// ── "Reportar erro: realizei o pagamento" ──────────────────────────────────────────────────────
// O reporte vira um comprovante EM ANÁLISE (pagamento_demandas): a staff aprova ou recusa. Nada é marcado como pago aqui.
export const chaveLinha = l => `${l.id}:${l.p}`;
export const ARQUIVO_MAX_MB = 15;

export function validarReporte({ selecionadas, arquivo, codigo }) {
  if (!selecionadas?.length) return "Marque pelo menos um pagamento.";
  if (!arquivo && !String(codigo || "").trim()) return "Anexe o comprovante ou informe o código da transação.";
  if (arquivo && arquivo.size > ARQUIVO_MAX_MB * 1024 * 1024) return `O arquivo é muito grande (máximo ${ARQUIVO_MAX_MB} MB).`;
  return "";
}

export function montarDemandaJaPaguei({ cog, selecionadas, itens, dataPagamento, codigo, observacao, comprovanteUrl }) {
  const porId = new Map();
  for (const l of selecionadas) {
    const i = (itens || []).find(x => x.id === l.id);
    const P = PARTES_AVISO.find(x => x.p === l.p);
    if (!i || !P) continue;
    if (!porId.has(i.id)) porId.set(i.id, { id: i.id, id_linha: i.id_linha || null, ceg: i.ceg, nome_do_item: i.nome_do_item, valor_item: 0, frete_inter: 0, taxa_rf: 0, multa: 0 });
    porId.get(i.id)[P.valor] = Number(l.valor || 0);
  }
  const lista = [...porId.values()];
  const total = lista.reduce((s, it) => s + PARTES_AVISO.reduce((a, P) => a + Math.round(it[P.valor] * 100), 0), 0) / 100;
  const obs = [
    "JÁ PAGUEI (reportado pelo aviso de atraso; conferir a data do pagamento antes de aprovar)",
    "Partes: " + selecionadas.filter(l => porId.has(l.id)).map(l => `${l.item} [${l.parte}]`).join("; "),
    dataISO(dataPagamento) && `Data do pagamento informada: ${dataBR(dataPagamento)}`,
    String(codigo || "").trim() && `Código da transação: ${String(codigo).trim().slice(0, 120)}`,
    String(observacao || "").trim() && `Observação: ${String(observacao).trim().slice(0, 500)}`,
  ].filter(Boolean).join(" · ");
  return { joiner_cog: cog, itens: lista, valor_total: total, cashback_aplicado: null, comprovante_url: comprovanteUrl || null, obs };
}
