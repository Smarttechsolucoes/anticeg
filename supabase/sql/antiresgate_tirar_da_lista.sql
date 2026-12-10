-- ANTIRESGATE — a administração tira itens da lista da página /antiresgate (e devolve), pelo banco.
-- Contexto (10/12/2026): o botão "tirar da lista" da página gravava masterlist.oculto_joiner direto e o banco recusou:
--   "permission denied for table masterlist". A conta logada, mesmo a da administradora, não tem permissão de gravar essa coluna pelo navegador.
-- A saída segura é uma função do banco, que só a administração consegue chamar (is_admin()) e que faz só isto.
--
-- O QUE FAZ (tudo numa transação: se qualquer conferência falhar, NADA muda). Duas funções:
--   1) antiresgate_tirar(p_id, p_tirar): marca (p_tirar = true) ou desmarca (false) o item como OCULTO (oculto_joiner). Oculto = sai da lista do
--      ANTIRESGATE (a regra de quem entra, antiresgate_elegiveis(), já exclui os ocultos). Só funciona em linha "disponivel"/"disponível" cujo CEG
--      não é vazio nem CLAIM: item que tem dono, de set ou inexistente é recusado e nada é alterado.
--   2) antiresgate_tirados(): devolve os itens "disponível" ocultados (id, CEG, item, valor, frete, taxa), para a seção "Tirados da lista" da página
--      (a conta logada também não consegue ler a coluna oculto_joiner direto).
-- O QUE NÃO FAZ: não apaga nada, não muda política nem permissão de tabela, não toca em item que tenha dono, não mexe em pagamentos nem claims,
--   não mexe na planilha. Quem não é administração (ou não está logada) recebe "somente a administração" e nada acontece.
-- QUEM CHAMA: só conta logada que seja administração (is_admin()). Visitante (anon) não tem permissão de executar.
--
-- ANTES DE APLICAR (só leitura): as colunas usadas devem voltar 8 linhas:
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'masterlist'
--      and column_name in ('id','nome','ceg','nome_do_item','valor_item','frete_inter','taxa_rf','oculto_joiner') order by 1;
-- Este arquivo confere isso sozinho (e o tipo de oculto_joiner) e PARA sem mudar nada se algo não bater.
-- Rode como dono das tabelas (postgres, no SQL Editor): é o dono que consegue gravar oculto_joiner.
-- DEPOIS DE APLICAR: a conferência está no fim deste arquivo. Desfazer: antiresgate_tirar_da_lista_reverter.sql.
begin;

-- 0) conferências: nada é alterado se alguma falhar
do $$
declare
  n integer;
  t text;
begin
  select count(*) into n from information_schema.columns
   where table_schema = 'public' and table_name = 'masterlist'
     and column_name in ('id','nome','ceg','nome_do_item','valor_item','frete_inter','taxa_rf','oculto_joiner');
  if n <> 8 then raise exception 'ANTIRESGATE (tirar da lista): a masterlist deveria ter as 8 colunas usadas, tem % . Nada foi alterado.', n; end if;

  select data_type into t from information_schema.columns where table_schema = 'public' and table_name = 'masterlist' and column_name = 'oculto_joiner';
  if t is distinct from 'boolean' then raise exception 'ANTIRESGATE (tirar da lista): masterlist.oculto_joiner deveria ser verdadeiro/falso (é %). Nada foi alterado.', coalesce(t, 'inexistente'); end if;

  if to_regprocedure('public.is_admin()') is null then raise exception 'ANTIRESGATE (tirar da lista): a função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.antiresgate_elegiveis()') is null then raise exception 'ANTIRESGATE (tirar da lista): rode antes o antiresgate.sql (a função antiresgate_elegiveis() não existe). Nada foi alterado.'; end if;

  -- quem cria as funções precisa poder gravar oculto_joiner (elas rodam com a permissão de quem as criou)
  if not has_column_privilege(current_user, 'public.masterlist', 'oculto_joiner', 'UPDATE') then
    raise exception 'ANTIRESGATE (tirar da lista): rode este arquivo como dono das tabelas (postgres, no SQL Editor); com o papel atual as funções não conseguiriam gravar oculto_joiner. Nada foi alterado.';
  end if;
end $$;

-- 1) tirar / devolver um item "disponível" da lista (só administração)
create or replace function public.antiresgate_tirar(p_id bigint, p_tirar boolean default true)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  n integer;
begin
  if auth.uid() is null or not (select public.is_admin()) then
    raise exception 'somente a administração' using errcode = '42501';
  end if;
  if p_id is null or p_tirar is null then
    raise exception 'informe o item e se é para tirar ou devolver' using errcode = '22023';
  end if;
  update public.masterlist m
     set oculto_joiner = p_tirar
   where m.id = p_id
     and (m.nome ilike 'disponivel' or m.nome ilike 'disponível')
     and coalesce(m.ceg, '') not in ('', 'CLAIM');
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'item não encontrado ou não é um item "disponível"' using errcode = 'P0002';
  end if;
  return true;
end;
$function$;
revoke all on function public.antiresgate_tirar(bigint, boolean) from public, anon;
grant execute on function public.antiresgate_tirar(bigint, boolean) to authenticated;

-- 2) os itens "disponível" que estão tirados da lista (só administração)
create or replace function public.antiresgate_tirados()
 returns table (id bigint, ceg text, nome_do_item text, valor_item numeric, frete_inter numeric, taxa_rf numeric)
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
#variable_conflict use_column
begin
  if auth.uid() is null or not (select public.is_admin()) then
    raise exception 'somente a administração' using errcode = '42501';
  end if;
  return query
    select m.id::bigint, m.ceg::text, m.nome_do_item::text, m.valor_item::numeric, m.frete_inter::numeric, m.taxa_rf::numeric
      from public.masterlist m
     where (m.nome ilike 'disponivel' or m.nome ilike 'disponível')
       and m.oculto_joiner is true
       and coalesce(m.ceg, '') not in ('', 'CLAIM')
     order by m.ceg, m.nome_do_item, m.id;
end;
$function$;
revoke all on function public.antiresgate_tirados() from public, anon;
grant execute on function public.antiresgate_tirados() to authenticated;

-- 3) autoconferência (dentro da transação): se algo não ficou como deveria, tudo é desfeito
do $$
begin
  if to_regprocedure('public.antiresgate_tirar(bigint, boolean)') is null or to_regprocedure('public.antiresgate_tirados()') is null then
    raise exception 'ANTIRESGATE (tirar da lista): as funções não foram criadas. Transação desfeita.';
  end if;
  if has_function_privilege('anon', 'public.antiresgate_tirar(bigint, boolean)', 'execute') or has_function_privilege('anon', 'public.antiresgate_tirados()', 'execute') then
    raise exception 'ANTIRESGATE (tirar da lista): visitante conseguiria executar as funções. Transação desfeita.';
  end if;
  if not has_function_privilege('authenticated', 'public.antiresgate_tirar(bigint, boolean)', 'execute') or not has_function_privilege('authenticated', 'public.antiresgate_tirados()', 'execute') then
    raise exception 'ANTIRESGATE (tirar da lista): conta logada não executa as funções. Transação desfeita.';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- CONFERÊNCIA DEPOIS DE APLICAR (só leitura):
--   1) permissões: select has_function_privilege('anon', 'public.antiresgate_tirar(bigint, boolean)', 'execute') as anon_tira,
--                         has_function_privilege('authenticated', 'public.antiresgate_tirar(bigint, boolean)', 'execute') as logada_tira;
--      esperado: anon_tira = false, logada_tira = true. (Quem não é administração recebe "somente a administração" ao chamar.)
--   2) no SQL Editor a sessão não tem auth.uid(): chamar as funções ali recusa com "somente a administração" (é o esperado). Teste pela página /antiresgate, logada como administradora.
--   3) quantos itens "disponível" estão tirados da lista agora:
--        select count(*) from public.masterlist where (nome ilike 'disponivel' or nome ilike 'disponível') and oculto_joiner is true and coalesce(ceg, '') not in ('', 'CLAIM');
