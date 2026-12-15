// Regras da Caixinha Mercari sem navegador nem banco (testáveis com node --test).
// Cada pedido guarda os itens numa lista (coluna `itens`): { nome, link, valor_jpy, valor_brl, foto, cancelado?, cancelado_em? }.
// Item cancelado continua na lista (histórico), mas sai dos totais do pedido.

// Câmbio fixo da Caixinha Mercari: R$ 1 = ¥ CAMBIO_IENES_POR_REAL (ninguém altera pela tela). Era 31,62; em 15/12/2026 passou a 30,75, o que
// acrescenta cerca de R$ 2 no item médio dos pedidos (¥ 1.814). Pedidos já feitos guardam o câmbio e o valor da época e não mudam.
export const CAMBIO_IENES_POR_REAL = 30.75;

const num = v => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const centavos = v => Math.round(v * 100) / 100;
const lista = itens => (Array.isArray(itens) ? itens : []);

function somar(itens) {
  return {
    valor_jpy_total: Math.round(itens.reduce((t, i) => t + num(i.valor_jpy), 0)),
    valor_brl_total: centavos(itens.reduce((t, i) => t + num(i.valor_brl), 0)),
  };
}

export const itensAtivos = itens => lista(itens).filter(i => !i.cancelado);
export const totaisCancelados = itens => somar(lista(itens).filter(i => i.cancelado));

// Marca (ou desmarca) UM item e devolve a lista nova com os totais só dos itens que continuam. null = nada a fazer.
export function marcarItem(itens, indice, cancelar, quando = new Date().toISOString()) {
  const atual = lista(itens)[indice];
  if (!atual || !!atual.cancelado === !!cancelar) return null;
  const novos = lista(itens).map((item, i) => {
    if (i !== indice) return item;
    const resto = { ...item };
    delete resto.cancelado; delete resto.cancelado_em;
    return cancelar ? { ...resto, cancelado: true, cancelado_em: quando } : resto;
  });
  const ativos = itensAtivos(novos);
  return { itens: novos, ...somar(ativos), todosCancelados: ativos.length === 0 };
}

// ── Um pedido por link: a administradora aprova, paga, finaliza ou cancela cada um separadamente ──
// O pagamento foi um só: cada pedido guarda no item quanto era o conjunto (compra_total_brl) para a conferência do comprovante.
const daCompra = (item, compra, itens) => ({ ...item, compra, compra_qtd: itens.length, compra_total_brl: somar(itens).valor_brl_total });

// Pedido NOVO: uma linha por item, com os campos comuns (dono, comprovante, câmbio...) repetidos.
export function linhasDaCompra(comum, itens, compra) {
  return lista(itens).map(item => ({ ...comum, itens: [itens.length > 1 ? daCompra(item, compra, itens) : item], ...somar([item]) }));
}

// Só estas colunas passam para os pedidos separados. `id` e `tem_comprovante` são do banco (copiar faria a gravação ser recusada).
const COPIAR = ["joiner_cog", "joiner_nome", "joiner_whatsapp", "taxa_cambio", "comprovante_url", "metodo_pagamento", "id_transacao", "status", "created_at"];

// Pedido agrupado que JÁ existe: o original fica com o 1º item e os demais viram pedidos novos. null = não há o que separar.
export function planoDeSeparacao(pedido) {
  const itens = lista(pedido?.itens);
  if (itens.length < 2) return null;
  const comum = Object.fromEntries(COPIAR.filter(k => k in pedido).map(k => [k, pedido[k]]));
  const partes = itens.map((item, i) => {
    const resto = { ...item };
    delete resto.cancelado; delete resto.cancelado_em;
    return {
      ...comum,
      itens: [{ ...daCompra(resto, `sep-${pedido.id}`, itens), separado_de: pedido.id, separado_item: i }],
      ...somar([item]),
      status: item.cancelado ? "recusado" : pedido.status,   // item que já estava cancelado nasce como pedido cancelado
    };
  });
  const { itens: it, valor_jpy_total, valor_brl_total, status } = partes[0];
  return { original: { itens: it, valor_jpy_total, valor_brl_total, status }, novos: partes.slice(1) };
}

// Se duas telas separarem o mesmo pedido juntas, sobram cópias: fica a de menor id de cada link e as outras são apagadas.
export function copiasRepetidas(linhas, originalId) {
  const vistos = new Set(), sobra = [];
  for (const l of [...lista(linhas)].sort((a, b) => a.id - b.id)) {
    const item = l.itens?.[0];
    if (l.id === originalId || lista(l.itens).length !== 1 || item.separado_de !== originalId) continue;
    const chave = `${item.separado_item}|${item.link}`;
    if (vistos.has(chave)) sobra.push(l.id); else vistos.add(chave);
  }
  return sobra;
}

// ── Pedidos antigos: a administradora anexa a foto depois ──
export const faltaFoto = pedido => lista(pedido?.itens).some(i => !i.foto);

// Põe a foto em UM item sem mexer em preço nem situação. null = o item não existe.
export function comFoto(itens, indice, foto) {
  if (!lista(itens)[indice]) return null;
  return lista(itens).map((item, i) => (i === indice ? { ...item, foto } : item));
}

// Foto anexada pela administradora: vai para o depósito PÚBLICO de fotos de itens, porque o privado só devolve o arquivo a quem o enviou
// e a dona do pedido não conseguiria ver. O endereço é sorteado e o site só o mostra para a dona e para a administradora.
export function caminhoDaFotoInterna(pedidoId, indice, agora = Date.now(), sorte = Math.random().toString(36).slice(2, 10)) {
  return `mercari-anuncios/${pedidoId}-${indice + 1}-${agora}-${sorte}.jpg`;
}

// Todas as fotos de anúncio de todos os pedidos, da mais nova para a mais antiga (tela Storage Mercari).
export function fotosDosPedidos(pedidos) {
  const saida = [];
  for (const p of lista(pedidos)) {
    lista(p.itens).forEach((item, indice) => {
      if (!item.foto) return;
      saida.push({
        chave: `${p.id}-${indice}`, pedidoId: p.id, indice, foto: item.foto, nome: item.nome || "", link: item.link || "",
        valor_jpy: num(item.valor_jpy), valor_brl: num(item.valor_brl), joiner_cog: p.joiner_cog || "", joiner_nome: p.joiner_nome || "",
        status: p.status || "", criado_em: p.created_at || "", cancelado: !!item.cancelado || p.status === "recusado",
      });
    });
  }
  return saida.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)) || a.indice - b.indice);
}

// Storage de UMA joiner (os pedidos já vêm só os dela): tudo o que não foi cancelado, mais novo primeiro, com ou sem foto.
export function itensDoStorage(pedidos) {
  const saida = [];
  for (const p of lista(pedidos)) {
    if (p.status === "recusado") continue;
    lista(p.itens).forEach((item, indice) => {
      if (item.cancelado) return;
      saida.push({
        chave: `${p.id}-${indice}`, indice, foto: item.foto || "", nome: item.nome || "", link: item.link || "",
        valor_jpy: num(item.valor_jpy), valor_brl: num(item.valor_brl), status: p.status || "", criado_em: p.created_at || "",
      });
    });
  }
  return saida.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)) || a.indice - b.indice);
}

export function filtrarFotos(fotos, busca) {
  const q = String(busca || "").trim().toLowerCase().replace(/^@+/, "");
  if (!q) return fotos;
  return fotos.filter(f => [f.joiner_cog, f.joiner_nome, f.nome, f.link].some(v => String(v).toLowerCase().includes(q)));
}

// ── Foto puxada do link do anúncio ──
// Só anúncio comum do Mercari Japão (…/item/m + 11 números). Mercari Shops, Mercari de outro país e link encurtado ficam no anexo manual.
export function idDoAnuncio(link) {
  const m = /(?:^|\s|\/\/)(?:jp\.mercari\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?item\/|(?:item\.|www\.)?mercari\.com\/jp\/(?:items\/)?)(m\d{11})(?![0-9a-z])/i.exec(String(link || ""));
  return m ? m[1].toLowerCase() : null;
}

// Endereço da 1ª foto do anúncio. Não é uma API oficial: se o Mercari mudar o formato, a busca falha e a joiner anexa na mão.
export const enderecoDaFoto = id => `https://static.mercdn.net/item/detail/orig/photos/${id}_1.jpg`;

// Devolve a imagem ou null em qualquer problema: anúncio que não existe (403), sem internet, demora, resposta que não é imagem.
export async function baixarFotoDoAnuncio(id, { buscar = fetch, prazo = 10000 } = {}) {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), prazo);
  try {
    const res = await buscar(enderecoDaFoto(id), { referrerPolicy: "no-referrer", signal: controle.signal });
    if (!res.ok) return null;
    const imagem = await res.blob();
    return imagem.type.startsWith("image/") && imagem.size > 0 ? imagem : null;
  } catch { return null; }
  finally { clearTimeout(relogio); }
}

// Nome do arquivo da foto: pasta do próprio @ (é o que o servidor autoriza a joiner a enviar).
// @ com caractere que o servidor não aceita em caminho (espaço, acento) cai numa pasta comum, para a foto obrigatória não travar o pedido.
export function caminhoDaFoto(cog, indice, agora = Date.now(), sorte = Math.random().toString(36).slice(2, 8)) {
  const c = String(cog || "");
  const serve = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,79}$/.test(c) && !c.includes("..");
  return `${serve ? `${c}/anuncios` : "mercari-anuncios"}/${agora}-${indice + 1}-${sorte}.jpg`;
}
