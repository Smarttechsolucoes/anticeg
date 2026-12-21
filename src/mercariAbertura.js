// Caixinha Mercari: janela curta de fim de ano. Aberta até MERCARI_FECHA_EM (horário de Brasília); depois fecha sozinha, sem publicar de novo.
// Para abrir outra vez (janeiro): mude MERCARI_FECHA_EM e MERCARI_FECHA_EM_TEXTO para o novo prazo.
export const MERCARI_FECHA_EM = "2026-12-23T00:00:00-03:00"; // fim do dia 22/12
export const MERCARI_FECHA_EM_TEXTO = "22/12 às 23h59";
export const MERCARI_VOLTA_EM = "início de janeiro";

// Os testes de navegador que enviam pedido ligam VITE_MERCARI_TESTE_ABERTO=true; no site publicado essa variável não existe.
export const mercariFechado = (env = {}, agora = Date.now()) => env?.VITE_MERCARI_TESTE_ABERTO !== "true" && agora >= Date.parse(MERCARI_FECHA_EM);

export const MERCARI_ABERTO_TITULO = `ABERTA ATÉ ${MERCARI_FECHA_EM_TEXTO.toUpperCase()}`;
export const MERCARI_ABERTO_TEXTO = `Envie seu pedido até ${MERCARI_FECHA_EM_TEXTO} (horário de Brasília). Depois disso a caixinha fecha e só volta no ${MERCARI_VOLTA_EM}.`;
export const MERCARI_CARD_TAGS_ABERTO = ["Pedidos abertos", "Até 22/12"];
export const MERCARI_CARD_INFO_ABERTO = `Encontrou algo no Mercari Japão? Manda o link e a gente compra pra você. Aberto só até ${MERCARI_FECHA_EM_TEXTO}.`;

export const MERCARI_AVISO_TITULO = "TEMPORARIAMENTE FECHADO";
export const MERCARI_AVISO_TEXTO = `A caixinha Mercari está pausada e volta no ${MERCARI_VOLTA_EM}. Você continua podendo ver seus pedidos e o Meu Storage.`;
export const MERCARI_BOTAO_FECHADO = `Caixinha fechada · volta no ${MERCARI_VOLTA_EM}`;
export const MERCARI_CARD_TAGS_FECHADO = ["Pausada", `Volta no ${MERCARI_VOLTA_EM}`];
export const MERCARI_CARD_INFO_FECHADO = `A caixinha está pausada e volta no ${MERCARI_VOLTA_EM}. Seus pedidos e o Meu Storage continuam disponíveis.`;
