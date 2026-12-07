-- ANTIRESGATE — subaba da Lojinha (/disponiveis/antiresgate) para dar claim nos itens "Disponível" que NÃO estão na vitrine da ANTICEG.
-- Pedido da administradora em 07/12/2026: "segue a mesma lógica da estrutura de claim, mas na visualização da lojinha; a ideia é tentar dar um fim
-- em todos os itens que eu tenho disponíveis". Itens abandonados ficam para uma 2ª etapa (não entram aqui).
--
-- O QUE FAZ (tudo numa transação: se qualquer conferência falhar, NADA muda):
--   1) claims ganha a coluna `origem` (texto). As claims que já existem ficam com origem VAZIA (nenhuma linha é alterada);
--      as claims feitas pela subaba nova gravam origem = 'antiresgate'.
--   2) trava: o mesmo item não pode ter duas claims do ANTIRESGATE ativas (em análise ou aprovada). Quem chega depois recebe erro e a tela avisa
--      "alguém chegou primeiro". Claims rejeitadas não contam: o item volta sozinho para o ANTIRESGATE.
--   3) função antiresgate_itens(): devolve à tela os itens do ANTIRESGATE, só com as colunas da vitrine
--      (id, CEG, item, valor, frete, taxa, informações e status). ENTRA a linha que, ao mesmo tempo:
--        * tem nome "disponivel"/"disponível" (o mesmo critério da Lojinha e do painel);
--        * está FORA da ANTICEG (na_loja falso ou vazio) e o CEG não é CLAIM;
--        * não foi ocultada (oculto_joiner);
--        * NÃO tem nenhum pagamento marcado (item, frete ou taxa) — os itens "disponível" já pagos por alguém ficam de fora;
--        * NÃO tem claim em análise nem aprovada, de qualquer origem (ANTICEG, sets ou ANTIRESGATE).
--   4) gatilho antes de gravar uma claim com origem 'antiresgate': recusa se o item não está mais nessa lista ou se a joiner está bloqueada,
--      e copia CEG, nome do item e valor (item + frete + taxa) da masterlist: a tela não decide o preço.
--      Claims de outras origens NÃO passam pelo gatilho (condição WHEN), então a ANTICEG e as claims de sets continuam exatamente iguais.
-- O QUE NÃO FAZ: não altera nenhum item, dono, pagamento, vencimento ou claim existente; não publica nada na ANTICEG;
--   não muda quem pode ler ou gravar claims (as políticas de hoje continuam valendo: a joiner só cria a própria claim, sempre 'pendente').
-- QUEM CHAMA A FUNÇÃO: quem está logada com uma conta ligada a um cadastro (contas_joiner) ou a administradora (is_admin()).
--   Visitante (anon) não tem permissão de executar.
--
-- ANTES DE APLICAR (só leitura), confira as colunas usadas; devem voltar 22 linhas:
--   select table_name, column_name, data_type from information_schema.columns
--    where table_schema = 'public'
--      and ((table_name = 'masterlist' and column_name in ('id','ceg','nome','nome_do_item','valor_item','frete_inter','taxa_rf','info_adicionais','status',
--                                                           'na_loja','oculto_joiner','pago_item','pago_frete','pago_rf'))
--        or (table_name = 'claims' and column_name in ('id','joiner_cog','masterlist_id','ceg','nome_do_item','valor','status'))
--        or (table_name = 'joiners' and column_name = 'bloqueado'))
--    order by 1, 2;
-- Este arquivo confere isso sozinho (e os tipos) e PARA sem mudar nada se algo não bater.
-- DEPOIS DE APLICAR: a conferência está no fim deste arquivo. Desfazer: antiresgate_reverter.sql.
begin;

-- 0) conferências: nada é alterado se alguma falhar
do $$
declare
  n integer;
  t text;
begin
  select count(*) into n from information_schema.columns
   where table_schema = 'public' and table_name = 'masterlist'
     and column_name in ('id','ceg','nome','nome_do_item','valor_item','frete_inter','taxa_rf','info_adicionais','status','na_loja','oculto_joiner','pago_item','pago_frete','pago_rf');
  if n <> 14 then raise exception 'ANTIRESGATE: a masterlist não tem as 14 colunas esperadas (achei %). Nada foi alterado.', n; end if;

  select count(*) into n from information_schema.columns
   where table_schema = 'public' and table_name = 'masterlist'
     and column_name in ('na_loja','oculto_joiner','pago_item','pago_frete','pago_rf') and data_type = 'boolean';
  if n <> 5 then raise exception 'ANTIRESGATE: na_loja, oculto_joiner e pago_* deveriam ser verdadeiro/falso (boolean); % de 5 são. Nada foi alterado.', n; end if;

  select count(*) into n from information_schema.columns
   where table_schema = 'public' and table_name = 'masterlist'
     and column_name in ('valor_item','frete_inter','taxa_rf') and data_type in ('numeric','integer','bigint','smallint','real','double precision');
  if n <> 3 then raise exception 'ANTIRESGATE: valor_item, frete_inter e taxa_rf deveriam ser números; % de 3 são. Nada foi alterado.', n; end if;

  select count(*) into n from information_schema.columns
   where table_schema = 'public' and table_name = 'claims'
     and column_name in ('id','joiner_cog','masterlist_id','ceg','nome_do_item','valor','status');
  if n <> 7 then raise exception 'ANTIRESGATE: claims não tem as 7 colunas esperadas (achei %). Nada foi alterado.', n; end if;

  select data_type into t from information_schema.columns where table_schema = 'public' and table_name = 'claims' and column_name = 'valor';
  if t not in ('numeric','integer','bigint','smallint','real','double precision') then
    raise exception 'ANTIRESGATE: claims.valor deveria ser número (é %). Nada foi alterado.', t;
  end if;

  select data_type into t from information_schema.columns where table_schema = 'public' and table_name = 'claims' and column_name = 'origem';
  if t is not null and t <> 'text' then raise exception 'ANTIRESGATE: claims já tem uma coluna origem de outro tipo (%). Nada foi alterado.', t; end if;
  if t is not null then
    execute 'select count(*) from public.claims where origem is not null and origem <> ''antiresgate''' into n;
    if n > 0 then raise exception 'ANTIRESGATE: claims.origem já existe com outros valores. Nada foi alterado.'; end if;
  end if;

  select data_type into t from information_schema.columns where table_schema = 'public' and table_name = 'joiners' and column_name = 'bloqueado';
  if t is distinct from 'boolean' then raise exception 'ANTIRESGATE: joiners.bloqueado deveria ser verdadeiro/falso (é %). Nada foi alterado.', coalesce(t, 'inexistente'); end if;

  -- as funções leem claims e masterlist de TODAS as joiners (para não oferecer item que já tem claim): quem cria precisa passar por cima da proteção por linha
  -- (dono da tabela sem FORCE ROW LEVEL SECURITY, ou papel com BYPASSRLS). Sem isso a função veria 0 claims e ofereceria item já reservado.
  select count(*) into n from pg_class c
   where c.oid in ('public.claims'::regclass, 'public.masterlist'::regclass)
     and ((select r.rolbypassrls from pg_roles r where r.rolname = current_user)
          or (pg_has_role(current_user, c.relowner, 'USAGE') and not c.relforcerowsecurity));
  if n <> 2 then raise exception 'ANTIRESGATE: rode este arquivo como dono das tabelas (postgres, no SQL Editor); com o papel atual a função não enxergaria todas as claims. Nada foi alterado.'; end if;

  if to_regclass('public.contas_joiner') is null then raise exception 'ANTIRESGATE: a tabela contas_joiner não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'ANTIRESGATE: a função is_admin() não existe. Nada foi alterado.'; end if;
end $$;

-- 1) coluna origem (vazia nas claims que já existem)
alter table public.claims add column if not exists origem text;
alter table public.claims drop constraint if exists claims_origem_valida;
alter table public.claims add constraint claims_origem_valida check (origem is null or origem = 'antiresgate');

-- 2) trava: no máximo UMA claim ativa do ANTIRESGATE por item
create unique index if not exists claims_antiresgate_um_por_item
  on public.claims (masterlist_id)
  where origem = 'antiresgate' and coalesce(status, '') <> 'rejeitado';

-- 3) a regra de quem entra, num lugar só (uso interno: ninguém de fora executa)
create or replace function public.antiresgate_elegiveis()
 returns table (id bigint, ceg text, nome_do_item text, valor_item numeric, frete_inter numeric, taxa_rf numeric, info_adicionais text, status text)
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select m.id::bigint, m.ceg::text, m.nome_do_item::text, m.valor_item::numeric, m.frete_inter::numeric, m.taxa_rf::numeric, m.info_adicionais::text, m.status::text
    from public.masterlist m
   where (m.nome ilike 'disponivel' or m.nome ilike 'disponível')
     and m.na_loja is not true
     and coalesce(m.ceg, '') not in ('', 'CLAIM')
     and m.oculto_joiner is not true
     and m.pago_item is not true and m.pago_frete is not true and m.pago_rf is not true
     and not exists (select 1 from public.claims c where c.masterlist_id = m.id and coalesce(c.status, '') <> 'rejeitado')
   order by m.ceg, m.nome_do_item, m.id;
$function$;
revoke all on function public.antiresgate_elegiveis() from public, anon, authenticated;

-- 3b) o que a tela chama: exige conta logada ligada a um cadastro, ou a administradora
create or replace function public.antiresgate_itens()
 returns table (id bigint, ceg text, nome_do_item text, valor_item numeric, frete_inter numeric, taxa_rf numeric, info_adicionais text, status text)
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
#variable_conflict use_column
begin
  if auth.uid() is null or not ((select public.is_admin()) or exists (select 1 from public.contas_joiner cj where cj.user_id = auth.uid())) then
    raise exception 'entre na sua conta' using errcode = '42501';
  end if;
  return query select e.id, e.ceg, e.nome_do_item, e.valor_item, e.frete_inter, e.taxa_rf, e.info_adicionais, e.status from public.antiresgate_elegiveis() e;
end;
$function$;
revoke all on function public.antiresgate_itens() from public, anon;
grant execute on function public.antiresgate_itens() to authenticated;

-- 4) gatilho: só para claims com origem 'antiresgate'
create or replace function public.antiresgate_antes_da_claim()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v record;
begin
  if new.origem is distinct from 'antiresgate' then return new; end if;
  if exists (select 1 from public.joiners j where lower(btrim(j.cog)) = lower(btrim(new.joiner_cog)) and j.bloqueado is true) then
    raise exception 'ANTIRESGATE_BLOQUEADA: conta bloqueada por pagamentos em atraso' using errcode = 'P0001';
  end if;
  select e.ceg, e.nome_do_item, coalesce(e.valor_item, 0) + coalesce(e.frete_inter, 0) + coalesce(e.taxa_rf, 0) as total
    into v from public.antiresgate_elegiveis() e where e.id = new.masterlist_id;
  if not found then
    raise exception 'ANTIRESGATE_INDISPONIVEL: este item não está mais no ANTIRESGATE' using errcode = 'P0001';
  end if;
  new.ceg := v.ceg;
  new.nome_do_item := v.nome_do_item;
  new.valor := v.total;
  return new;
end;
$function$;
revoke all on function public.antiresgate_antes_da_claim() from public, anon, authenticated;

drop trigger if exists antiresgate_antes_da_claim on public.claims;
create trigger antiresgate_antes_da_claim
  before insert on public.claims
  for each row when (new.origem = 'antiresgate')
  execute function public.antiresgate_antes_da_claim();

-- 5) autoconferência (dentro da transação): se algo não ficou como deveria, tudo é desfeito
do $$
declare n integer;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'claims' and column_name = 'origem') then
    raise exception 'ANTIRESGATE: a coluna origem não foi criada. Transação desfeita.';
  end if;
  if exists (select 1 from public.claims where origem is not null and origem <> 'antiresgate') then
    raise exception 'ANTIRESGATE: apareceu origem inesperada em claims. Transação desfeita.';
  end if;
  if to_regclass('public.claims_antiresgate_um_por_item') is null then raise exception 'ANTIRESGATE: a trava não foi criada. Transação desfeita.'; end if;
  if has_function_privilege('anon', 'public.antiresgate_itens()', 'execute') then raise exception 'ANTIRESGATE: visitante conseguiria executar a função. Transação desfeita.'; end if;
  if not has_function_privilege('authenticated', 'public.antiresgate_itens()', 'execute') then raise exception 'ANTIRESGATE: conta logada não executa a função. Transação desfeita.'; end if;
  if has_function_privilege('authenticated', 'public.antiresgate_elegiveis()', 'execute') or has_function_privilege('anon', 'public.antiresgate_elegiveis()', 'execute') then
    raise exception 'ANTIRESGATE: a função interna ficou aberta. Transação desfeita.';
  end if;
  select count(*) into n from pg_trigger where tgrelid = 'public.claims'::regclass and tgname = 'antiresgate_antes_da_claim' and not tgisinternal;
  if n <> 1 then raise exception 'ANTIRESGATE: o gatilho não foi criado. Transação desfeita.'; end if;
end $$;

commit;

notify pgrst, 'reload schema';

-- CONFERÊNCIA DEPOIS DE APLICAR (só leitura):
--   1) quantos itens entram e quantos "disponível" ficaram de fora, e por quê (um item pode cair em mais de um motivo):
--        select count(*) filter (where na_loja is true) as na_anticeg,
--               count(*) filter (where na_loja is not true) as fora_da_anticeg,
--               count(*) filter (where na_loja is not true and (pago_item or pago_frete or pago_rf)) as fora_mas_com_pagamento,
--               count(*) filter (where na_loja is not true and oculto_joiner) as fora_mas_ocultos,
--               count(*) filter (where na_loja is not true and exists (select 1 from public.claims c where c.masterlist_id = m.id and coalesce(c.status, '') <> 'rejeitado')) as fora_mas_com_claim,
--               (select count(*) from public.antiresgate_elegiveis()) as entram_no_antiresgate
--          from public.masterlist m
--         where (m.nome ilike 'disponivel' or m.nome ilike 'disponível') and coalesce(m.ceg, '') not in ('', 'CLAIM');
--   2) permissões: select has_function_privilege('anon', 'public.antiresgate_itens()', 'execute') as anon_executa,
--                         has_function_privilege('authenticated', 'public.antiresgate_itens()', 'execute') as logada_executa;
--      esperado: anon_executa = false, logada_executa = true.
--   3) no SQL Editor a sessão não tem auth.uid(): chamar antiresgate_itens() ali recusa com "entre na sua conta" (é o esperado). A lista aparece logada no site.
