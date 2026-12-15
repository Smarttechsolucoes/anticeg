-- DESFAZ o antisets.sql: apaga as 8 funções antisets_* e as 3 tabelas (antisets, antisets_vagas, antisets_favoritos).
-- ATENÇÃO: apagar as tabelas apaga também os sets, as reservas e os ♡ que as joiners tenham feito até aqui. Não há outra tabela envolvida.
-- Rode só se for mesmo desligar o antiSETS. Tudo em uma transação.
begin;

drop function if exists public.antisets_mural();
drop function if exists public.antisets_criar(text, text, text, integer, jsonb, integer[], integer);
drop function if exists public.antisets_editar(uuid, text, text, integer, integer, jsonb);
drop function if exists public.antisets_reservar(uuid, integer[]);
drop function if exists public.antisets_liberar(uuid, integer);
drop function if exists public.antisets_favoritar(uuid, boolean);
drop function if exists public.antisets_cancelar(uuid);
drop function if exists public.antisets_admin_status(uuid, text);
drop table if exists public.antisets_favoritos;
drop table if exists public.antisets_vagas;
drop table if exists public.antisets;

do $g$
begin
  if to_regclass('public.antisets') is not null or to_regclass('public.antisets_vagas') is not null or to_regclass('public.antisets_favoritos') is not null
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%') then
    raise exception 'Sobrou algo do antiSETS. Nada foi alterado.';
  end if;
end $g$;

commit;

select 'antiSETS removido' as resultado;
