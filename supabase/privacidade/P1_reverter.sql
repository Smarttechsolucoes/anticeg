-- Desfaz o P1: volta as duas regras de leitura de storage-itens e a lista pública como estavam em 15/12/2026.
begin;

drop policy if exists "storage_itens_ver_admin_ou_propria" on storage.objects;
drop policy if exists "allow select storage-itens" on storage.objects;
drop policy if exists "storage_itens_ver_logada" on storage.objects;
create policy "allow select storage-itens" on storage.objects for select to anon using (bucket_id = 'storage-itens'::text);
create policy "storage_itens_ver_logada" on storage.objects for select to authenticated using (bucket_id = 'storage-itens'::text);

create or replace view public.joiners_publico as
  select j.cog, j.nome_site, j.twitter, j.foto_perfil, j.recrutador from public.joiners j;

do $$
begin
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname in ('allow select storage-itens', 'storage_itens_ver_logada')) <> 2
     or (select count(*) from public.joiners_publico) <> (select count(*) from public.joiners) then
    raise exception 'O estado anterior não foi restaurado por completo. Transação desfeita.'; end if;
end $$;

commit;
