-- antiSETS: "Enviar pedido para a GOM". Quando o set fecha (todas as vagas reservadas), SÓ o responsável do set pode enviar o pedido para a GOM.
-- Complementa o antisets.sql e o antisets_ienes_foto.sql (já aplicados). Rode UMA vez no SQL Editor do Supabase, antes de publicar a página.
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) acrescenta a coluna antisets.enviado_gom_em (quando o pedido foi enviado; vazio = ainda não enviou). Os sets que já existem ficam como estão;
--   2) cria antisets_enviar_gom(set): só o responsável, só com o set COMPLETO, uma vez só. O set continua "completo" e passa a aparecer na fila da GOM;
--   3) cria antisets_desfazer_envio(set): só a administradora (GOM) devolve o pedido ao responsável (some da fila; o set segue completo);
--   4) depois de enviado, o responsável não cancela mais o set (só a administradora). Reabrir o set (status "aberto") também limpa o envio;
--   5) antisets_mural() passa a devolver enviado_gom_em.
-- Não manda e-mail nem notificação a ninguém: a fila fica na própria página do antiSETS (aba só da administradora).
-- Nenhuma outra tabela, função ou regra existente é alterada. Para desfazer tudo: antisets_reverter.sql (remove também as tabelas do antiSETS).
begin;

do $g$
begin
  if to_regclass('public.antisets') is null then raise exception 'A tabela antisets não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.antisets_criar(text, text, text, integer, jsonb, integer[], integer, integer, numeric, text)') is null then
    raise exception 'Rode antes o antisets_ienes_foto.sql. Nada foi alterado.';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'antisets' and column_name = 'enviado_gom_em') then
    raise exception 'A tabela antisets já tem a coluna enviado_gom_em (este script já foi aplicado?). Nada foi alterado.';
  end if;
  if to_regprocedure('public.antisets_enviar_gom(uuid)') is not null or to_regprocedure('public.antisets_desfazer_envio(uuid)') is not null then
    raise exception 'Já existe antisets_enviar_gom ou antisets_desfazer_envio. Nada foi alterado.';
  end if;
  if to_regprocedure('public.meu_cog()') is null or to_regprocedure('public.is_admin()') is null then raise exception 'meu_cog() ou is_admin() não existe. Nada foi alterado.'; end if;
end $g$;

-- 1) coluna. Só set que já saiu de "aberto" pode ter envio (reabrir limpa; ver antisets_admin_status)
alter table public.antisets
  add column enviado_gom_em timestamptz,
  add constraint antisets_envio_so_fechado check (enviado_gom_em is null or status <> 'aberto');

-- 2) enviar o pedido para a GOM (só o responsável, só set completo, uma vez)
create function public.antisets_enviar_gom(p_set uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog text := public.meu_cog();
  a public.antisets%rowtype;
begin
  if v_cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found or lower(a.cog) <> lower(v_cog) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if a.status <> 'completo' or exists (select 1 from public.antisets_vagas v where v.set_id = a.id and v.cog is null) then
    raise exception 'nao_esta_completo' using errcode = 'P0001';
  end if;
  if a.enviado_gom_em is not null then raise exception 'ja_enviado' using errcode = 'P0001'; end if;
  update public.antisets set enviado_gom_em = now(), updated_at = now() where id = a.id;
end $$;

-- 3) a administradora devolve o pedido ao responsável (some da fila da GOM; o set segue completo)
create function public.antisets_desfazer_envio(p_set uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a public.antisets%rowtype;
begin
  if not public.is_admin() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found then raise exception 'set_inexistente' using errcode = 'P0001'; end if;
  if a.enviado_gom_em is null then raise exception 'nao_enviado' using errcode = 'P0001'; end if;
  update public.antisets set enviado_gom_em = null, updated_at = now() where id = a.id;
end $$;

-- 4a) cancelar: igual ao anterior, mas o responsável não cancela depois de enviar o pedido (só a administradora)
create or replace function public.antisets_cancelar(p_set uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog text := public.meu_cog();
  a public.antisets%rowtype;
begin
  if v_cog is null and not public.is_admin() then raise exception 'conta_inativa' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found or a.status = 'cancelado' then raise exception 'set_inexistente' using errcode = 'P0001'; end if;
  if not public.is_admin() then
    if lower(a.cog) <> lower(coalesce(v_cog, '')) then raise exception 'sem_permissao' using errcode = '42501'; end if;
    if a.enviado_gom_em is not null then raise exception 'ja_enviado' using errcode = 'P0001'; end if;
    if exists (select 1 from public.antisets_vagas v where v.set_id = a.id and v.cog is not null and lower(v.cog) <> lower(a.cog)) then
      raise exception 'travado_por_claims' using errcode = 'P0001';
    end if;
  end if;
  update public.antisets set status = 'cancelado', updated_at = now() where id = a.id;
end $$;

-- 4b) administradora: encerrar, reabrir ou cancelar (igual ao anterior; reabrir limpa o envio à GOM)
create or replace function public.antisets_admin_status(p_set uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
declare a public.antisets%rowtype;
begin
  if not public.is_admin() then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if p_status not in ('aberto', 'completo', 'encerrado', 'cancelado') then raise exception 'status_invalido' using errcode = 'P0001'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found then raise exception 'set_inexistente' using errcode = 'P0001'; end if;
  if p_status = 'aberto' and not exists (select 1 from public.antisets_vagas where set_id = a.id and cog is null) then
    raise exception 'sem_vaga_livre' using errcode = 'P0001';
  end if;
  if p_status = 'completo' and exists (select 1 from public.antisets_vagas where set_id = a.id and cog is null) then
    raise exception 'ainda_tem_vaga_livre' using errcode = 'P0001';
  end if;
  update public.antisets set status = p_status, enviado_gom_em = case when p_status = 'aberto' then null else enviado_gom_em end, updated_at = now() where id = a.id;
end $$;

-- 5) ler o mural (igual ao anterior + enviado_gom_em)
create or replace function public.antisets_mural() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_cog text := public.meu_cog();
  v_adm boolean := public.is_admin();
  v_eu  text := lower(coalesce(v_cog, ''));
begin
  if v_cog is null and not v_adm then raise exception 'conta_inativa' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x.obj order by x.criado desc) from (
      select a.created_at as criado, jsonb_build_object(
        'id', a.id, 'responsavel', a.cog, 'nome', a.nome, 'anuncio', a.anuncio, 'tipo', a.tipo, 'total', a.total_centavos,
        'valor_jpy', a.valor_jpy, 'cambio', a.cambio, 'foto', a.foto, 'enviado_gom_em', a.enviado_gom_em,
        'tema', a.tema, 'status', a.status, 'criado', a.created_at,
        'meu', lower(a.cog) = v_eu,
        'favorito', exists (select 1 from public.antisets_favoritos f where f.set_id = a.id and lower(f.cog) = v_eu),
        'vagas', (select jsonb_agg(jsonb_build_object(
                    'ordem', v.ordem, 'nome', v.nome, 'valor', v.valor_centavos,
                    'reservada', v.cog is not null,
                    'minha', v.cog is not null and lower(v.cog) = v_eu,
                    'quem', case when v.cog is not null and (v_adm or lower(a.cog) = v_eu or lower(v.cog) = v_eu) then v.cog end
                  ) order by v.ordem)
                  from public.antisets_vagas v where v.set_id = a.id)
      ) as obj
      from public.antisets a
      where a.status in ('aberto', 'completo')
         or (a.status = 'encerrado' and (v_adm or lower(a.cog) = v_eu
              or exists (select 1 from public.antisets_vagas v where v.set_id = a.id and lower(v.cog) = v_eu)))
      order by a.created_at desc
      limit 400
    ) x
  ), '[]'::jsonb);
end $$;

-- permissões: só conta logada (as 2 funções novas e as 3 que foram refeitas)
revoke all on function public.antisets_enviar_gom(uuid), public.antisets_desfazer_envio(uuid), public.antisets_cancelar(uuid),
  public.antisets_admin_status(uuid, text), public.antisets_mural() from public, anon, authenticated;
grant execute on function public.antisets_enviar_gom(uuid), public.antisets_desfazer_envio(uuid), public.antisets_cancelar(uuid),
  public.antisets_admin_status(uuid, text), public.antisets_mural() to authenticated;

-- conferência: qualquer falha desfaz tudo
do $g$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%') <> 12 then
    raise exception 'As funções não ficaram como esperado. Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%'
             and (has_function_privilege('anon', p.oid, 'EXECUTE') or not p.prosecdef and p.proname <> 'antisets_total_confere')) then
    raise exception 'As permissões das funções não ficaram como esperado. Nada foi alterado.';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%'
        and has_function_privilege('authenticated', p.oid, 'EXECUTE')) <> 10 then
    raise exception 'A conta logada deveria usar exatamente 10 funções. Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('antisets_total_confere', 'antisets_foto_ok')
             and has_function_privilege('authenticated', p.oid, 'EXECUTE')) then
    raise exception 'As funções ajudantes ficaram abertas para a conta logada. Nada foi alterado.';
  end if;
  if has_table_privilege('anon', 'public.antisets', 'SELECT') or has_table_privilege('authenticated', 'public.antisets', 'SELECT')
     or has_any_column_privilege('authenticated', 'public.antisets', 'INSERT') or has_any_column_privilege('authenticated', 'public.antisets', 'UPDATE') then
    raise exception 'A tabela antisets ficou aberta. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 5 linhas "true" e a contagem dos sets já enviados (0)
select 'coluna enviado_gom_em criada' as conferencia,
  (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'antisets' and column_name = 'enviado_gom_em'))::text as resultado
union all select 'enviar e desfazer envio existem e só a conta logada usa',
  (has_function_privilege('authenticated', 'public.antisets_enviar_gom(uuid)', 'EXECUTE') and has_function_privilege('authenticated', 'public.antisets_desfazer_envio(uuid)', 'EXECUTE')
   and not has_function_privilege('anon', 'public.antisets_enviar_gom(uuid)', 'EXECUTE') and not has_function_privilege('anon', 'public.antisets_desfazer_envio(uuid)', 'EXECUTE'))::text
union all select 'conta logada usa 10 funções; visitante nenhuma',
  ((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%' and has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 10
   and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')) = 0)::text
union all select 'só set fechado pode ter pedido enviado (trava no banco)',
  (exists (select 1 from pg_constraint where conname = 'antisets_envio_so_fechado' and conrelid = 'public.antisets'::regclass))::text
union all select 'tabela do antiSETS continua fechada para acesso direto',
  (not has_table_privilege('anon', 'public.antisets', 'SELECT') and not has_table_privilege('authenticated', 'public.antisets', 'SELECT'))::text
union all select 'sets com pedido já enviado (esperado 0)', (select count(*) from public.antisets where enviado_gom_em is not null)::text;
