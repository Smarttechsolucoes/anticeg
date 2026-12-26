// Aviso para a joiner cuja vaga na FILA DE ESPERA (standby) do claim foi cancelada pela administração. Funções puras, sem rede nem React (testáveis com `node --test`).
// Antes disso a reserva cancelada simplesmente sumia da tela dela, sem nenhuma explicação (já aconteceu: dezenas de vagas de fila canceladas de uma vez ao encerrar um evento).

export const CHAVE_AVISOS_FILA = "anticeg_fila_claim_avisos_vistos";

// linhas da função claim_minhas_filas_canceladas() -> um aviso por evento (com os membros em que ela estava na fila)
export function agruparAvisos(linhas) {
  const por = new Map();
  for (const l of Array.isArray(linhas) ? linhas : []) {
    if (!l || l.evento_id == null) continue;
    const g = por.get(l.evento_id) || { evento_id: l.evento_id, evento_nome: l.evento_nome || "este claim", em: l.cancelado_em || null, membros: [], ids: [] };
    if (l.membro && !g.membros.includes(l.membro)) g.membros.push(l.membro);
    g.ids.push(l.reserva_id);
    if (l.cancelado_em && (!g.em || l.cancelado_em > g.em)) g.em = l.cancelado_em;
    por.set(l.evento_id, g);
  }
  return [...por.values()].sort((a, b) => String(b.em || "").localeCompare(String(a.em || "")));
}

// some depois do "entendi": só aparece de novo se surgir uma reserva cancelada que ela ainda não viu
export function filtrarNaoVistos(grupos, vistos) {
  const v = new Set((Array.isArray(vistos) ? vistos : []).map(String));
  return grupos.filter(g => g.ids.some(id => !v.has(String(id))));
}

const dia = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }); };

export function tituloAvisoFila(grupos) {
  return grupos.length === 1 ? "Sua vaga na fila de espera foi encerrada" : "Suas vagas na fila de espera foram encerradas";
}

// texto de UM evento
export function textoAvisoFila(g) {
  const quando = g.em ? ` em ${dia(g.em)}` : "";
  const quem = g.membros.length ? ` Você estava na fila para: ${g.membros.join(", ")}.` : "";
  return `A fila de espera de ${g.evento_nome} foi encerrada pela administração${quando}.${quem} Ela não vale mais para esse claim. Se você ainda quer o item, fale com a gente no grupo.`;
}
