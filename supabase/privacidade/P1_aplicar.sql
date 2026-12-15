-- P1 — PRIVACIDADE (15/12/2026). Duas coisas, numa transação só (qualquer conferência que falhe desfaz tudo):
--   1) ARQUIVOS: visitante sem login e joiner comum deixam de LISTAR as pastas de storage-itens (uma pasta por @).
--      As fotos continuam abrindo pelo link direto (o bucket segue público) e o admin continua listando tudo.
--      Cada joiner logada ainda vê a própria pasta. NÃO mexe nas regras de enviar nem de apagar.
--   2) LISTA PÚBLICA DE CADASTROS (joiners_publico): deixa de mostrar cadastros em que alguém digitou um e-mail
--      no lugar do @ (hoje são 2). Nenhum cadastro é alterado nem apagado.
-- Estado de partida: o que o SQL de leitura mostrou em 15/12/2026. Para desfazer: P1_reverter.sql.
begin;

do $$
declare n integer;
begin
  select count(*) into n from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd = 'SELECT'
    and ((policyname = 'allow select storage-itens' and roles = '{anon}') or (policyname = 'storage_itens_ver_logada' and roles = '{authenticated}'));
  if n <> 2 then raise exception 'As regras de leitura de storage-itens não estão como esperado (% de 2). Nada foi alterado.', n; end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'storage_itens_ver_admin_ou_propria') then
    raise exception 'O P1 já foi aplicado. Nada foi alterado.'; end if;
  select count(*) into n from information_schema.columns where table_schema = 'public' and table_name = 'joiners_publico';
  if n <> 5 or (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'joiners_publico'
                and column_name in ('cog', 'nome_site', 'twitter', 'foto_perfil', 'recrutador')) <> 5 then
    raise exception 'A lista pública não tem as 5 colunas esperadas. Nada foi alterado.'; end if;
end $$;

-- 1) ARQUIVOS
drop policy "allow select storage-itens" on storage.objects;
drop policy "storage_itens_ver_logada" on storage.objects;
create policy "storage_itens_ver_admin_ou_propria" on storage.objects for select to authenticated
  using (bucket_id = 'storage-itens'::text and ((select public.is_admin()) or split_part(name, '/', 1) = (select public.meu_cog())));

-- 2) LISTA PÚBLICA (mesmas 5 colunas; só some quem tem e-mail digitado em cog, @, nome ou recrutador)
create or replace view public.joiners_publico as
  select j.cog, j.nome_site, j.twitter, j.foto_perfil, j.recrutador
  from public.joiners j
  where concat_ws(' ', j.cog, j.twitter, j.nome_site, j.recrutador) !~* '[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}';

-- CONFERÊNCIA (qualquer falha desfaz tudo)
do $$
declare n integer; v_total integer; v_vis integer; v_esc integer;
begin
  select count(*) into n from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd in ('SELECT', 'ALL')
    and roles && array['anon', 'public']::name[] and coalesce(qual, '') like '%storage-itens%';
  if n <> 0 then raise exception 'Visitante ainda lê storage-itens (% regra(s)). Transação desfeita.', n; end if;
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'storage_itens_ver_admin_ou_propria' and roles = '{authenticated}') <> 1 then
    raise exception 'A regra nova de leitura não ficou criada. Transação desfeita.'; end if;
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname in ('storage_itens_apagar', 'allow upload', 'storage-itens ver recem enviado autenticado')) <> 3 then
    raise exception 'As regras de enviar/apagar mudaram de lugar. Transação desfeita.'; end if;
  select count(*) into v_total from public.joiners;
  select count(*) into v_vis from public.joiners_publico;
  select count(*) into v_esc from public.joiners j where concat_ws(' ', j.cog, j.twitter, j.nome_site, j.recrutador) ~* '[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}';
  if v_esc > 10 or v_vis <> v_total - v_esc then raise exception 'Lista pública: % visíveis de % (escondidos %). Esperado poucos escondidos. Transação desfeita.', v_vis, v_total, v_esc; end if;
  if not has_table_privilege('anon', 'public.joiners_publico', 'SELECT') or not has_table_privilege('authenticated', 'public.joiners_publico', 'SELECT')
     or has_table_privilege('anon', 'public.joiners_publico', 'INSERT') or has_table_privilege('anon', 'public.joiners_publico', 'UPDATE') then
    raise exception 'As permissões da lista pública mudaram. Transação desfeita.'; end if;
end $$;

commit;

select 'cadastros escondidos da lista pública' as resultado, count(*)::text as valor from public.joiners j
 where concat_ws(' ', j.cog, j.twitter, j.nome_site, j.recrutador) ~* '[^@[:space:]]+@[^@[:space:]]+\.[a-z]{2,}'
union all select 'cadastros visíveis na lista pública', count(*)::text from public.joiners_publico;
