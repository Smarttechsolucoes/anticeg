-- Desfaz envio_dez26_lista_cotacao.sql: remove as 9 colunas novas de envio_solicitacoes.
-- ATENÇÃO: apagar as colunas descarta o que foi gravado nelas (situação/versão da lista, pedidos de correção, foto da caixa, data de postagem).
-- Os itens de cada pedido ficam na coluna `itens`, que NÃO é tocada. Rode só se tiver certeza (ou salve antes: select id, lista_status, lista_versao, lista_correcao_obs, foto_caixa_url, postado_em from envio_solicitacoes where lista_status is not null or foto_caixa_url is not null).
begin;
alter table public.envio_solicitacoes drop constraint if exists envio_solicitacoes_lista_status_chk;
alter table public.envio_solicitacoes
  drop column if exists lista_status,
  drop column if exists lista_versao,
  drop column if exists lista_enviada_em,
  drop column if exists lista_aprovada_em,
  drop column if exists lista_correcao_obs,
  drop column if exists lista_correcao_em,
  drop column if exists cotacao_valor_anterior,
  drop column if exists foto_caixa_url,
  drop column if exists postado_em;
commit;

notify pgrst, 'reload schema';
