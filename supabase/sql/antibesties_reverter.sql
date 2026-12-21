-- Desfaz o antibesties.sql: tira as funções, as tabelas ab_* e as regras das fotos. APAGA tudo o que foi publicado na AntiBesties.
-- Só use antes do lançamento ou depois de guardar uma cópia do conteúdo.
-- O bucket 'antibesties' não é apagado por SQL: se quiser, apague no painel do Supabase (Storage). Sem as regras, ninguém além do painel o acessa.
begin;

drop policy if exists ab_fotos_ver on storage.objects;
drop policy if exists ab_fotos_enviar on storage.objects;
drop policy if exists ab_fotos_apagar on storage.objects;
drop policy if exists ab_cerca_visitante on storage.objects;
drop policy if exists ab_cerca_ver on storage.objects;
drop policy if exists ab_cerca_enviar on storage.objects;
drop policy if exists ab_cerca_mudar on storage.objects;
drop policy if exists ab_cerca_apagar on storage.objects;

do $g$
declare f record;
begin
  for f in select p.oid::regprocedure as assinatura from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ab\_%' loop
    execute format('drop function %s cascade', f.assinatura);
  end loop;
end $g$;

drop table if exists public.ab_avisos, public.ab_suspensoes, public.ab_denuncias, public.ab_bloqueios, public.ab_salvos, public.ab_curtidas,
  public.ab_comentarios, public.ab_publicacoes, public.ab_perfis, public.ab_convidadas, public.ab_config;

commit;
