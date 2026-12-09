// De qual linha da masterlist é cada item de uma demanda de pagamento?
// A demanda guarda o id da linha. Enquanto esse id for a mesma peça (CEG + nome), ele vale SÓ para aquela linha:
// pagar uma unidade não pode esconder a outra igual. Se o id sumiu ou passou a ser outra peça (o sync recria linhas),
// não dá para saber qual unidade foi paga: aí vale para todas com a mesma CEG + nome (na dúvida, não cobra).
const mesmaPeca = (a, b) => !!a.ceg && !!a.nome_do_item && a.ceg === b.ceg && a.nome_do_item === b.nome_do_item;

// `linhas` = todas as linhas da pessoa. Devolve (linha, itemDaDemanda) => boolean.
export function casadorDeDemandas(linhas = []) {
  const porId = new Map(linhas.map(l => [l.id, l]));
  return (linha, itemDemanda) => {
    if (!itemDemanda) return false;
    if (itemDemanda.id === linha.id) return true;
    const original = porId.get(itemDemanda.id);
    return !(original && mesmaPeca(itemDemanda, original)) && mesmaPeca(itemDemanda, linha);
  };
}

// Estado do pagamento de cada linha, a partir das demandas (pedidos de pagamento) da pessoa. Não depende da ordem das demandas.
//  map[id]     = "pago" ou "em_analise" ("pago" vale mais; uma demanda REJEITADA não marca a linha: antes, se viesse antes de um pagamento
//                aprovado do mesmo item, a linha ficava com o selo "em análise" mesmo já estando paga)
//  confirm[id] = o que foi confirmado como pago { item, frete, rf }
export function estadoDosPagamentos(demandas = [], linhas = []) {
  const casa = casadorDeDemandas(linhas);
  const map = {}, confirm = {};
  for (const d of demandas || []) {
    if (d.status !== "pago" && d.status !== "em_analise") continue;
    for (const it of d.itens || []) {
      const ids = new Set([it.id, ...linhas.filter(m => casa(m, it)).map(m => m.id)]);
      for (const id of ids) {
        if (d.status === "pago") {
          map[id] = "pago";
          const c = (confirm[id] ||= {});
          if (Number(it.valor_item || 0) > 0) c.item = true;
          if (Number(it.frete_inter || 0) > 0) c.frete = true;
          if (Number(it.taxa_rf || 0) > 0) c.rf = true;
        } else if (map[id] !== "pago") map[id] = "em_analise";
      }
    }
  }
  return { map, confirm };
}
