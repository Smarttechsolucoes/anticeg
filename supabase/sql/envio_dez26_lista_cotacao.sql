-- Envio Nacional · rodada de dezembro/2026 (formulário → cotação + lista → aprovação → pagamento → postagem).
-- Acrescenta em envio_solicitacoes as colunas da lista de itens da caixa, da aprovação pela joiner, da cotação atualizada e da foto da caixa.
-- SÓ ADICIONA COLUNAS: nenhuma linha existente é alterada, nenhum pedido antigo é tocado (pedidos criados antes de 10/12/2026 seguem o fluxo antigo no site).
-- NADA aqui roda sozinho. Rode no SQL Editor depois de ler. Para desfazer: envio_dez26_lista_cotacao_reverter.sql.
--
-- Os itens da lista ficam na coluna JÁ EXISTENTE `itens` (jsonb), agora com o id da MASTERLIST em cada item: [{ id, ceg, nome, valor:0, taxa:0, frete:0 }].
-- Antes de rodar, vale conferir (somente leitura) como o banco trata permissões nesta tabela:
--   select grantee, privilege_type, column_name from information_schema.column_privileges
--    where table_schema = 'public' and table_name = 'envio_solicitacoes' and column_name in ('cotacao_valor','modalidade_escolhida') order by 1, 2, 3;
--   select policyname, cmd, roles, qual, with_check from pg_policies where tablename = 'envio_solicitacoes';
begin;

alter table public.envio_solicitacoes
  add column if not exists lista_status           text,                       -- null | aguardando_aprovacao | correcao_pedida | aprovada
  add column if not exists lista_versao           integer not null default 0, -- sobe a cada vez que a GOM envia/atualiza a lista (a joiner só aprova a versão que viu)
  add column if not exists lista_enviada_em       timestamptz,
  add column if not exists lista_aprovada_em      timestamptz,
  add column if not exists lista_correcao_obs     text,                       -- o que a joiner pediu para corrigir
  add column if not exists lista_correcao_em      timestamptz,
  add column if not exists cotacao_valor_anterior text,                       -- valor antes da última atualização (só quando o valor mudou)
  add column if not exists foto_caixa_url         text,                       -- foto da caixa postada (bucket storage-itens, pasta caixas/)
  add column if not exists postado_em             timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'envio_solicitacoes_lista_status_chk') then
    alter table public.envio_solicitacoes
      add constraint envio_solicitacoes_lista_status_chk
      check (lista_status is null or lista_status in ('aguardando_aprovacao', 'correcao_pedida', 'aprovada'));
  end if;
end $$;

-- Permissões por coluna: as colunas novas ganham os MESMOS privilégios de quem já lê/escreve colunas equivalentes
--   · leitura (SELECT) de todas  ← quem lê `cotacao_valor` (a joiner lê a cotação)
--   · escrita (UPDATE) das 5 que só a equipe grava ← quem escreve `cotacao_valor`
--   · escrita (UPDATE) das 4 que a joiner também grava (aprovar / pedir correção) ← quem escreve `cotacao_valor` OU `modalidade_escolhida`
-- Se a tabela tem permissão na tabela inteira, estes GRANTs são redundantes e inofensivos. Não toca em RLS/policies.
do $$
declare
  r record;
  col text;
  todas      text[] := array['lista_status','lista_versao','lista_enviada_em','lista_aprovada_em','lista_correcao_obs','lista_correcao_em','cotacao_valor_anterior','foto_caixa_url','postado_em'];
  so_equipe  text[] := array['lista_versao','lista_enviada_em','cotacao_valor_anterior','foto_caixa_url','postado_em'];
  tb text := 'public.envio_solicitacoes';
begin
  -- SELECT
  foreach col in array todas loop
    for r in select distinct grantee from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'envio_solicitacoes' and column_name = 'cotacao_valor' and privilege_type = 'SELECT' and grantee <> 'postgres' loop
      execute format('grant select (%I) on %s to %s', col, tb, case when r.grantee = 'PUBLIC' then 'PUBLIC' else quote_ident(r.grantee) end);
    end loop;
  end loop;
  -- UPDATE (só equipe)
  foreach col in array so_equipe loop
    for r in select distinct grantee from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'envio_solicitacoes' and column_name = 'cotacao_valor' and privilege_type = 'UPDATE' and grantee <> 'postgres' loop
      execute format('grant update (%I) on %s to %s', col, tb, case when r.grantee = 'PUBLIC' then 'PUBLIC' else quote_ident(r.grantee) end);
    end loop;
  end loop;
  -- UPDATE (equipe + joiner)
  foreach col in array array['lista_status','lista_aprovada_em','lista_correcao_obs','lista_correcao_em'] loop
    for r in select distinct grantee from information_schema.column_privileges
              where table_schema = 'public' and table_name = 'envio_solicitacoes' and column_name in ('cotacao_valor','modalidade_escolhida') and privilege_type = 'UPDATE' and grantee <> 'postgres' loop
      execute format('grant update (%I) on %s to %s', col, tb, case when r.grantee = 'PUBLIC' then 'PUBLIC' else quote_ident(r.grantee) end);
    end loop;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';

-- Verificação (somente leitura): deve listar as 9 colunas novas.
-- select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = 'envio_solicitacoes' and column_name in
--   ('lista_status','lista_versao','lista_enviada_em','lista_aprovada_em','lista_correcao_obs','lista_correcao_em','cotacao_valor_anterior','foto_caixa_url','postado_em') order by 1;
