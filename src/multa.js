// Regra de multa por atraso (R$ por dia, por componente: item, frete ou taxa RF).
// Os dias são contados em DIAS DE CALENDÁRIO no horário de Brasília, igual ao banco (registrar_multa_paga):
// vencia ontem => 1 dia de atraso desde o primeiro minuto de hoje (antes a conta usava meio-dia x meia-noite e só contava o 2º dia).

// R$3 por dia para prazos a partir de 01/10/2026, R$1 para os anteriores
export const MULTA_NOVA_DESDE = "2026-10-01";

// Joiners que NUNCA pagam multa (o mesmo vale no banco: supabase/p0-02/V6_sem_multa_ifelixcollector_aplicar.sql)
export const COGS_ISENTOS_MULTA = ["ifelixcollector"];
export const isentoMulta = cog => !!cog && COGS_ISENTOS_MULTA.includes(String(cog).toLowerCase());

const MS_DIA = 86400000;
const hojeBR = (agora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora); // "2026-10-28"
const emDias = iso => Date.parse(String(iso).slice(0, 10) + "T00:00:00Z") / MS_DIA;

export function diasAtraso(vencimento, agora = new Date()) {
  if (!vencimento) return 0;
  const diff = Math.round(emDias(hojeBR(agora)) - emDias(vencimento));
  return diff > 0 ? diff : 0;
}

// PAUSA DO ACRÉSCIMO DIÁRIO NA MIGRAÇÃO PARA O ACESSO COM SENHA (decisão de 08/11/2026, janela antecipada para 08/11): de 08/11 a 14/11/2026, INCLUSIVE, no horário de Brasília, o dia NÃO soma multa; a cobrança diária volta em 15/11.
// Só o acréscimo é pausado: as multas acumuladas até 07/11 continuam, os dias pausados nunca são cobrados depois (a conta é "dias de atraso menos dias pausados", sempre) e vencimentos, pagamentos e valores dos itens não mudam.
// `diasAtraso` continua sendo o atraso REAL (decide "atrasado" ou "no prazo"); quem calcula VALOR de multa usa `diasCobradosMulta`.
export const MULTA_PAUSA = { de: "2026-11-08", ate: "2026-11-14" };

// quantos dos dias de atraso (datas d com vencimento < d <= hoje) caem dentro da pausa
export function diasPausados(vencimento, agora = new Date()) {
  if (!vencimento) return 0;
  const inicio = Math.max(emDias(vencimento) + 1, emDias(MULTA_PAUSA.de));
  const fim = Math.min(emDias(hojeBR(agora)), emDias(MULTA_PAUSA.ate));
  return fim >= inicio ? Math.round(fim - inicio + 1) : 0;
}

// dias que realmente geram multa
export function diasCobradosMulta(vencimento, agora = new Date()) {
  return Math.max(0, diasAtraso(vencimento, agora) - diasPausados(vencimento, agora));
}

export function multaPorDia(vencimento) {
  return vencimento && String(vencimento).slice(0, 10) >= MULTA_NOVA_DESDE ? 3 : 1;
}

// DESCONTO DE 50% NA MULTA (decisão de 04/12/2026): quem pagar até 10/12/2026 (dia de Brasília, inclusive) paga metade da multa dos vencimentos de 01/08 a 15/11/2026.
// Vale o dia em que o pagamento é enviado; em 11/12 a multa volta ao valor cheio. `multaAtraso` já devolve o valor COM o desconto (é o que se cobra); `multaCheia` serve para mostrar "de R$ X".
export const MULTA_DESCONTO = { fator: 0.5, de: "2026-12-04", ate: "2026-12-10", vencDe: "2026-08-01", vencAte: "2026-11-15" };

export function temDescontoMulta(vencimento, agora = new Date()) {
  if (!vencimento) return false;
  const venc = String(vencimento).slice(0, 10), hoje = hojeBR(agora), d = MULTA_DESCONTO;
  return venc >= d.vencDe && venc <= d.vencAte && hoje >= d.de && hoje <= d.ate;
}

export function multaCheia(vencimento, agora = new Date()) {
  return diasCobradosMulta(vencimento, agora) * multaPorDia(vencimento);
}

export function multaAtraso(vencimento, agora = new Date()) {
  const cheia = multaCheia(vencimento, agora);
  return temDescontoMulta(vencimento, agora) ? cheia * MULTA_DESCONTO.fator : cheia;
}

// COBRANÇAS QUE O FORMULÁRIO ESCONDIA (corrigido em 04/12/2026): já havia um item igual pago e a linha em aberto não aparecia para pagar.
// Nelas a multa acumulada não é cobrada: a contagem só começa depois de 10/12/2026. A chave é "linha|vencimento", sem dado pessoal;
// se o vencimento da linha mudar, vale a regra normal.
export const MULTA_RECOMECA_EM = "2026-12-10";
export const COBRANCAS_ESCONDIDAS = new Set(["3391|2026-10-15", "4361|2026-11-10", "9702|2026-10-31", "9703|2026-10-31", "18381|2026-11-25", "18486|2026-11-18"]);
export const vencimentoDaMulta = (item, vencimento) => (item && vencimento && COBRANCAS_ESCONDIDAS.has(`${item.id}|${String(vencimento).slice(0, 10)}`) ? MULTA_RECOMECA_EM : vencimento);

// MULTA CONGELADA (pedido da administradora, 11/12/2026): a multa de quem aparece aqui para de crescer na data indicada e fica no valor DAQUELE dia, inclusive com o
// desconto de 50% que valia até 10/12 (a pessoa não conseguiu acessar o site para pagar a tempo). Chave: @ em minúsculas; valor: último dia contado ("AAAA-MM-DD", Brasília).
// O banco tem a mesma regra no gatilho que registra multa paga: supabase/p0-02/V7_multa_congelada_aplicar.sql. Para descongelar, tirar a linha daqui e rodar o V7_..._reverter.sql.
export const MULTA_CONGELADA = { "_doolsunet": "2026-12-10" };
export const congeladaEm = cog => (cog && MULTA_CONGELADA[String(cog).toLowerCase()]) || null;
// o instante que vale para a conta da multa: o próprio `agora`, ou o último dia da congelada quando `agora` já passou dele (meio-dia de Brasília)
export function dataDeMulta(cog, agora = new Date()) {
  const f = congeladaEm(cog);
  return f && hojeBR(agora) > f ? new Date(f + "T15:00:00Z") : agora;
}

// multa do item de um joiner (0 para os isentos); `item` é a linha da masterlist (precisa do cog e do id)
export function multaDoItem(item, vencimento, agora = new Date()) {
  return isentoMulta(item && item.cog) ? 0 : multaAtraso(vencimentoDaMulta(item, vencimento), dataDeMulta(item && item.cog, agora));
}

export function multaCheiaDoItem(item, vencimento, agora = new Date()) {
  return isentoMulta(item && item.cog) ? 0 : multaCheia(vencimentoDaMulta(item, vencimento), dataDeMulta(item && item.cog, agora));
}

// dias até vencer: 0 = vence hoje, 1 = amanhã, -1 = venceu ontem
export function diasParaVencer(vencimento, agora = new Date()) {
  if (!vencimento) return null;
  return Math.round(emDias(vencimento) - emDias(hojeBR(agora)));
}
