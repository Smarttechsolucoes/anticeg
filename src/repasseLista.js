// Lista de itens do formulário de repasse (Perfil › Repasse). Lógica pura, sem tela nem banco.
//
// Regras:
//  • item ocultado pela administração (oculto_joiner) não aparece: o resto do site já o esconde;
//  • item já enviado, cancelado ou repassado não pode ser repassado de novo;
//  • item com repasse "pendente" já pedido continua na lista, mas marcado "em análise" e sem poder ser escolhido
//    (evita pedir o mesmo repasse duas vezes).

export const STATUS_FORA_DO_REPASSE = ["Enviado Nacional", "Cancelado", "Repassado"];

export function itensParaRepasse(itens, repassos) {
  const emAnalise = new Set(
    (repassos || []).filter(r => r && r.status === "pendente" && r.item_id != null).map(r => String(r.item_id))
  );
  return (itens || [])
    .filter(i => i && !i.oculto_joiner && !STATUS_FORA_DO_REPASSE.includes(i.status))
    .map(i => ({ ...i, repasseEmAnalise: emAnalise.has(String(i.id)) }));
}

// Depois de atualizar a lista, a seleção da pessoa só mantém o que ainda pode ser repassado.
// Devolve { selecao, removidos } (removidos = quantos itens escolhidos saíram da lista).
export function manterSelecaoValida(selecao, lista) {
  const validos = new Set((lista || []).filter(i => !i.repasseEmAnalise).map(i => i.id));
  const mantidos = new Set([...(selecao || [])].filter(id => validos.has(id)));
  return { selecao: mantidos, removidos: (selecao ? selecao.size : 0) - mantidos.size };
}

// Resposta nova do banco + o que já estava na tela: o servidor não devolve o endereço do comprovante ao visitante,
// então o que ficou só na memória desta sessão (recibo do repasse recém-enviado) é preservado.
export function mesclarRepassos(novos, antigos) {
  const memoria = new Map((antigos || []).filter(r => r && r.comprovacao_url).map(r => [String(r.id), r.comprovacao_url]));
  return (novos || []).map(r => (memoria.has(String(r.id)) && !r.comprovacao_url ? { ...r, comprovacao_url: memoria.get(String(r.id)) } : r));
}
