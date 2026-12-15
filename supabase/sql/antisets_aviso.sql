-- antiSETS: "Avisar quem deu claim". Quando o set fecha (todas as vagas reservadas), o responsável do set avisa as contas que deram claim:
-- "Seu antiSET fechou! Entre em contato com a responsável <nome> @<arroba> no número <whatsapp> para fazer o pagamento da sua parte."
-- Complementa o antisets.sql, o antisets_ienes_foto.sql e o antisets_enviar_gom.sql (já aplicados). Rode UMA vez no SQL Editor do Supabase, antes de publicar a página.
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) acrescenta 3 colunas em antisets: aviso_em, aviso_nome e aviso_whatsapp (o nome e o WhatsApp que o responsável escolheu mostrar; vazios = ainda não avisou).
--      Travas no banco: as 3 vêm juntas, o WhatsApp só tem números (12 a 15 dígitos, com o 55 do Brasil), o nome tem de 1 a 60 caracteres sem @ / \ < >,
--      e só set que já saiu de "aberto" pode ter aviso. Os sets que já existem ficam como estão;
--   2) cria antisets_avisar(set, nome, whatsapp): só o responsável, só com o set COMPLETO e com pelo menos 1 claim de outra pessoa. Pode ser repetido (corrige o número);
--   3) antisets_mural() passa a devolver "aviso" (em, nome, whatsapp) SÓ para o responsável, para a administradora e para quem tem vaga naquele set;
--   4) reabrir o set (status "aberto", só a administradora) também limpa o aviso, como já limpava o envio do pedido.
-- Não manda e-mail nem notificação a ninguém: o aviso aparece dentro do próprio antiSETS, no set e no topo da página de quem deu claim.
-- Nenhuma outra tabela, função ou regra existente é alterada. Para desfazer tudo: antisets_reverter.sql (remove também as tabelas do antiSETS).
begin;

do $g$
begin
  if to_regclass('public.antisets') is null then raise exception 'A tabela antisets não existe. Nada foi alterado.'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'antisets' and column_name = 'enviado_gom_em') then
    raise exception 'Rode antes o antisets_enviar_gom.sql. Nada foi alterado.';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'antisets' and column_name in ('aviso_em', 'aviso_nome', 'aviso_whatsapp')) then
    raise exception 'A tabela antisets já tem colunas de aviso (este script já foi aplicado?). Nada foi alterado.';
  end if;
  if to_regprocedure('public.antisets_avisar(uuid, text, text)') is not null then
    raise exception 'Já existe antisets_avisar. Nada foi alterado.';
  end if;
  if to_regprocedure('public.meu_cog()') is null or to_regprocedure('public.is_admin()') is null then raise exception 'meu_cog() ou is_admin() não existe. Nada foi alterado.'; end if;
end $g$;

-- 1) colunas e travas
alter table public.antisets
  add column aviso_em timestamptz,
  add column aviso_nome text,
  add column aviso_whatsapp text,
  add constraint antisets_aviso_junto check ((aviso_em is null) = (aviso_nome is null) and (aviso_em is null) = (aviso_whatsapp is null)),
  add constraint antisets_aviso_whatsapp_ok check (aviso_whatsapp is null or aviso_whatsapp ~ '^[0-9]{12,15}$'),
  add constraint antisets_aviso_nome_ok check (aviso_nome is null or (char_length(aviso_nome) between 1 and 60 and aviso_nome !~ '[@/\\<>]')),
  add constraint antisets_aviso_so_fechado check (aviso_em is null or status <> 'aberto');

-- 2) avisar quem deu claim (só o responsável, só set completo, com claim de outra pessoa; pode repetir para corrigir o número)
create function public.antisets_avisar(p_set uuid, p_nome text, p_whatsapp text) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog text := public.meu_cog();
  a public.antisets%rowtype;
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_fone text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
begin
  if v_cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found or lower(a.cog) <> lower(v_cog) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if a.status <> 'completo' or exists (select 1 from public.antisets_vagas v where v.set_id = a.id and v.cog is null) then
    raise exception 'nao_esta_completo' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.antisets_vagas v where v.set_id = a.id and v.cog is not null and lower(v.cog) <> lower(a.cog)) then
    raise exception 'sem_claims' using errcode = 'P0001';
  end if;
  if char_length(v_nome) < 1 or char_length(v_nome) > 60 or v_nome ~ '[@/\\<>]' then raise exception 'nome_invalido' using errcode = 'P0001'; end if;
  if v_fone ~ '^[0-9]{10,11}$' then v_fone := '55' || v_fone; end if;   -- DDD + número do Brasil, sem o 55
  if v_fone !~ '^[0-9]{12,15}$' then raise exception 'whatsapp_invalido' using errcode = 'P0001'; end if;
  update public.antisets set aviso_em = now(), aviso_nome = v_nome, aviso_whatsapp = v_fone, updated_at = now() where id = a.id;
end $$;

-- 3) administradora: encerrar, reabrir ou cancelar (igual ao anterior; reabrir limpa o envio do pedido e o aviso)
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
  update public.antisets set status = p_status,
    enviado_gom_em = case when p_status = 'aberto' then null else enviado_gom_em end,
    aviso_em = case when p_status = 'aberto' then null else aviso_em end,
    aviso_nome = case when p_status = 'aberto' then null else aviso_nome end,
    aviso_whatsapp = case when p_status = 'aberto' then null else aviso_whatsapp end,
    updated_at = now() where id = a.id;
end $$;

-- 4) ler o mural (igual ao anterior + aviso, visível só ao responsável, à administradora e a quem tem vaga no set)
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
        'aviso', case when a.aviso_em is not null and (v_adm or lower(a.cog) = v_eu
                          or exists (select 1 from public.antisets_vagas w where w.set_id = a.id and lower(w.cog) = v_eu))
                      then jsonb_build_object('em', a.aviso_em, 'nome', a.aviso_nome, 'whatsapp', a.aviso_whatsapp) end,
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

-- permissões: só conta logada (a função nova e as 2 que foram refeitas)
revoke all on function public.antisets_avisar(uuid, text, text), public.antisets_admin_status(uuid, text), public.antisets_mural() from public, anon, authenticated;
grant execute on function public.antisets_avisar(uuid, text, text), public.antisets_admin_status(uuid, text), public.antisets_mural() to authenticated;

-- conferência: qualquer falha desfaz tudo
do $g$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%') <> 13 then
    raise exception 'As funções não ficaram como esperado. Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%'
             and (has_function_privilege('anon', p.oid, 'EXECUTE') or not p.prosecdef and p.proname <> 'antisets_total_confere')) then
    raise exception 'As permissões das funções não ficaram como esperado. Nada foi alterado.';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%'
        and has_function_privilege('authenticated', p.oid, 'EXECUTE')) <> 11 then
    raise exception 'A conta logada deveria usar exatamente 11 funções. Nada foi alterado.';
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

-- resultado (somente leitura): o esperado é 5 linhas "true" e a contagem dos sets já avisados (0)
select 'colunas do aviso criadas' as conferencia,
  ((select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'antisets' and column_name in ('aviso_em', 'aviso_nome', 'aviso_whatsapp')) = 3)::text as resultado
union all select 'avisar existe e só a conta logada usa',
  (has_function_privilege('authenticated', 'public.antisets_avisar(uuid, text, text)', 'EXECUTE') and not has_function_privilege('anon', 'public.antisets_avisar(uuid, text, text)', 'EXECUTE'))::text
union all select 'conta logada usa 11 funções; visitante nenhuma',
  ((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%' and has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 11
   and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')) = 0)::text
union all select 'só set fechado pode ter aviso (trava no banco)',
  (exists (select 1 from pg_constraint where conname = 'antisets_aviso_so_fechado' and conrelid = 'public.antisets'::regclass))::text
union all select 'tabela do antiSETS continua fechada para acesso direto',
  (not has_table_privilege('anon', 'public.antisets', 'SELECT') and not has_table_privilege('authenticated', 'public.antisets', 'SELECT'))::text
union all select 'sets com aviso já enviado (esperado 0)', (select count(*) from public.antisets where aviso_em is not null)::text;
