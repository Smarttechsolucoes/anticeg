-- Desfaz antiresgate_tirar_da_lista.sql: tira as duas funções. A página /antiresgate passa a mostrar o aviso de erro ao tentar tirar/devolver e a seção "Tirados da lista" fica vazia.
-- NÃO devolve os itens já tirados da lista (eles continuam com oculto_joiner = true, fora do ANTIRESGATE). Para devolver todos de uma vez, ANTES de desfazer:
--   update public.masterlist set oculto_joiner = false
--    where (nome ilike 'disponivel' or nome ilike 'disponível') and oculto_joiner is true and coalesce(ceg, '') not in ('', 'CLAIM');
-- (confira antes com um select count(*) no mesmo filtro). Nenhum item, dono, pagamento ou claim é alterado por este arquivo.
begin;
drop function if exists public.antiresgate_tirar(bigint, boolean);
drop function if exists public.antiresgate_tirados();
commit;

notify pgrst, 'reload schema';
