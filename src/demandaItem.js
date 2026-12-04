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
