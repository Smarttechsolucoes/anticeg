// Aviso de pagamentos em atraso: quais pendências mostrar para a joiner logada. Funções puras (testáveis no Node).
// A lista do que pode ser cobrado é APROVADA antes (config `aviso_pendencias`, só "id:parte", sem dado pessoal). Aqui só se tira o que deixou de estar em aberto:
// nada fora da lista aparece, então o aviso no site mostra o mesmo que foi conferido para o e-mail.
import { multaDoItem, diasAtraso, diasParaVencer } from "./multa.js";

export const PARTES_AVISO = [
  { p: "item",  rotulo: "Item",    valor: "valor_item",  venc: "venc_item",  pago: "pago_item" },
  { p: "frete", rotulo: "Frete",   valor: "frete_inter", venc: "venc_frete", pago: "pago_frete" },
  { p: "rf",    rotulo: "Taxa RF", valor: "taxa_rf",     venc: "venc_rf",    pago: "pago_rf" },
];

const dataISO = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : "");

// valor da config (texto JSON): { ativo, prazo, ate, itens: ["123:item", ...] }. Qualquer coisa fora disso desliga o aviso.
export function lerConfigAviso(texto) {
  let c;
  try { c = JSON.parse(texto); } catch { return null; }
  if (!c || c.ativo !== true || !dataISO(c.prazo) || !dataISO(c.ate) || !Array.isArray(c.itens) || !c.itens.length) return null;
  return { prazo: dataISO(c.prazo), ate: dataISO(c.ate), itens: new Set(c.itens.map(String)) };
}

export const prazoEncerrado = (prazo, agora = new Date()) => (diasParaVencer(prazo, agora) ?? -1) < 0;

const mesmoItem = (i, it) => it && (it.id === i.id || (it.ceg === i.ceg && it.nome_do_item === i.nome_do_item));

export function pendenciasDoAviso({ itens = [], demandas = [], config, agora = new Date() }) {
  if (!config || prazoEncerrado(config.prazo, agora)) return [];
  const linhas = [];
  for (const i of itens) {
    // comprovante em análise para este item: não cobra enquanto não for analisado
    if (demandas.some(d => d.status === "em_analise" && (d.itens || []).some(it => mesmoItem(i, it)))) continue;
    for (const P of PARTES_AVISO) {
      if (!config.itens.has(`${i.id}:${P.p}`)) continue;
      const valor = Number(i[P.valor] || 0), venc = dataISO(i[P.venc]);
      if (i[P.pago] === true || !(valor > 0) || !venc || venc > config.ate) continue;   // pago, zerado ou prazo prorrogado
      if (demandas.some(d => d.status === "pago" && (d.itens || []).some(it => it.id === i.id && it.ceg === i.ceg && it.nome_do_item === i.nome_do_item && Number(it[P.valor] || 0) > 0))) continue;
      linhas.push({ id: i.id, ceg: i.ceg, item: i.nome_do_item, parte: P.rotulo, venc, valor, multa: multaDoItem(i, venc, agora), dias: diasAtraso(venc, agora) });
    }
  }
  return linhas.sort((a, b) => a.venc.localeCompare(b.venc) || String(a.ceg).localeCompare(String(b.ceg)) || a.id - b.id);
}

export function totaisAviso(linhas) {
  const cent = n => Math.round(Number(n || 0) * 100);
  const base = linhas.reduce((s, l) => s + cent(l.valor), 0), multa = linhas.reduce((s, l) => s + cent(l.multa), 0);
  return { base: base / 100, multa: multa / 100, total: (base + multa) / 100, quantidade: linhas.length };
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
  return modelo.map(([id, ceg, item, parte, venc, valor]) => ({ id: -id, ceg, item, parte, venc, valor, multa: multaDoItem({ cog: "conta_teste" }, venc, agora), dias: diasAtraso(venc, agora) }));
}
