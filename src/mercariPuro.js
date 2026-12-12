// Regras da Caixinha Mercari sem navegador nem banco (testáveis com node --test).
// Cada pedido guarda os itens numa lista (coluna `itens`): { nome, link, valor_jpy, valor_brl, foto, cancelado?, cancelado_em? }.
// Item cancelado continua na lista (histórico), mas sai dos totais do pedido.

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

export function filtrarFotos(fotos, busca) {
  const q = String(busca || "").trim().toLowerCase().replace(/^@+/, "");
  if (!q) return fotos;
  return fotos.filter(f => [f.joiner_cog, f.joiner_nome, f.nome, f.link].some(v => String(v).toLowerCase().includes(q)));
}

// Nome do arquivo da foto: pasta do próprio @ (é o que o servidor autoriza a joiner a enviar).
// @ com caractere que o servidor não aceita em caminho (espaço, acento) cai numa pasta comum, para a foto obrigatória não travar o pedido.
export function caminhoDaFoto(cog, indice, agora = Date.now(), sorte = Math.random().toString(36).slice(2, 8)) {
  const c = String(cog || "");
  const serve = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,79}$/.test(c) && !c.includes("..");
  return `${serve ? `${c}/anuncios` : "mercari-anuncios"}/${agora}-${indice + 1}-${sorte}.jpg`;
}
