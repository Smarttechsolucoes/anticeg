-- DESFAZ o antiSETS inteiro (antisets.sql e, se já aplicados, antisets_ienes_foto.sql, antisets_enviar_gom.sql e antisets_aviso.sql): apaga as funções antisets_* (as versões com e sem ienes),
-- as 3 tabelas (antisets, antisets_vagas, antisets_favoritos) e as 2 regras de storage das fotos (antisets_fotos_*).
-- ATENÇÃO: apagar as tabelas apaga também os sets, as reservas e os ♡ que as joiners tenham feito até aqui. Não há outra tabela envolvida.
-- O bucket "antisets-fotos" e as fotos já enviadas NÃO são apagados por aqui (o Supabase só apaga bucket com arquivo pelo painel: Storage → antisets-fotos → apagar).
-- Rode só se for mesmo desligar o antiSETS. Tudo em uma transação.
begin;

drop function if exists public.antisets_mural();
drop function if exists public.antisets_criar(text, text, text, integer, jsonb, integer[], integer);
drop function if exists public.antisets_criar(text, text, text, integer, jsonb, integer[], integer, integer, numeric, text);
drop function if exists public.antisets_editar(uuid, text, text, integer, integer, jsonb);
drop function if exists public.antisets_editar(uuid, text, text, integer, integer, jsonb, integer, numeric, text);
drop function if exists public.antisets_reservar(uuid, integer[]);
drop function if exists public.antisets_liberar(uuid, integer);
drop function if exists public.antisets_favoritar(uuid, boolean);
drop function if exists public.antisets_cancelar(uuid);
drop function if exists public.antisets_admin_status(uuid, text);
drop function if exists public.antisets_total_confere(integer, numeric, integer);
drop function if exists public.antisets_foto_ok(text);
drop function if exists public.antisets_enviar_gom(uuid);
drop function if exists public.antisets_desfazer_envio(uuid);
drop function if exists public.antisets_avisar(uuid, text, text);
do $r$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists antisets_fotos_enviar on storage.objects';
    execute 'drop policy if exists antisets_fotos_ver_as_minhas on storage.objects';
  end if;
end $r$;
drop table if exists public.antisets_favoritos;
drop table if exists public.antisets_vagas;
drop table if exists public.antisets;

do $g$
begin
  if to_regclass('public.antisets') is not null or to_regclass('public.antisets_vagas') is not null or to_regclass('public.antisets_favoritos') is not null
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%')
     or exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'antisets\_fotos\_%') then
    raise exception 'Sobrou algo do antiSETS. Nada foi alterado.';
  end if;
end $g$;

commit;

select 'antiSETS removido' as resultado;
