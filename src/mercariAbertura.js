// Caixinha Mercari: aberta ou pausada. Para reabrir: MERCARI_FECHADO = false (e tirar o texto de retorno, se quiser).
export const MERCARI_FECHADO = true;
export const MERCARI_VOLTA_EM = "início de janeiro";

// Os testes de navegador que enviam pedido ligam VITE_MERCARI_TESTE_ABERTO=true; no site publicado essa variável não existe.
export const mercariFechado = (env = {}) => MERCARI_FECHADO && env?.VITE_MERCARI_TESTE_ABERTO !== "true";

export const MERCARI_AVISO_TITULO = "TEMPORARIAMENTE FECHADO";
export const MERCARI_AVISO_TEXTO = `A caixinha Mercari está pausada e volta no ${MERCARI_VOLTA_EM}. Você continua podendo ver seus pedidos e o Meu Storage.`;
export const MERCARI_BOTAO_FECHADO = `Caixinha fechada · volta no ${MERCARI_VOLTA_EM}`;
export const MERCARI_CARD_TAGS_FECHADO = ["Pausada", `Volta no ${MERCARI_VOLTA_EM}`];
export const MERCARI_CARD_INFO_FECHADO = `A caixinha está pausada e volta no ${MERCARI_VOLTA_EM}. Seus pedidos e o Meu Storage continuam disponíveis.`;
