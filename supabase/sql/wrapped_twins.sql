-- WRAPPED / CLAIM TWINS — função de LEITURA que entrega à tela os claims de 2026 de todas as joiners (decisão da administradora em 06/12/2026:
-- "pode deixar sempre autorizado": todas as joiners entram na comparação e o @ da twin aparece para quem a recebe).
--
-- O QUE FAZ: cria UMA função, wrapped_claims_comunidade(), que devolve um JSON com uma entrada por claim de 2026:
--   { cadastro, arroba, ceg, nome_do_item, venc_item, venc_frete, venc_rf, status }
--   * cadastro = o COG do cadastro em minúsculas (a tela junta tudo por cadastro, então uma troca de @ não divide a coleção de ninguém);
--   * arroba   = o @ de HOJE da joiner (joiners_publico.twitter; se não houver, o COG);
--   * entram só linhas com algum vencimento (item, frete ou taxa) em 2026; a tela refaz a regra exata do ano.
-- O QUE NÃO FAZ / NÃO ENTREGA: valor do item, frete, taxa, pagamento, e-mail, WhatsApp, CPF, endereço, nome real, pedidos. Não grava NADA e não altera nenhuma tabela.
--   Linhas "Disponível" (coluna nome) não saem. É o mesmo tipo de informação que a lista de cada CEG (ceg_itens) já mostra à comunidade: @, item e CEG.
-- QUEM PODE CHAMAR: só quem está logada com uma conta ligada a um cadastro (contas_joiner). Visitante sem login recebe "permission denied"; conta sem cadastro recebe erro.
--   A conta de visitante (anon) não tem permissão de executar.
-- A COMPARAÇÃO ENTRE AS PESSOAS é feita no navegador (src/wrappedTwins.js, testado); a tela só mostra o @ da twin, os dois membros e até 3 coincidências.
--
-- ANTES DE APLICAR, rode (só leitura) e confira que as colunas usadas existem; devem voltar 11 linhas:
--   select table_name, column_name, data_type from information_schema.columns
--    where table_schema = 'public'
--      and ((table_name = 'masterlist' and column_name in ('cog','ceg','nome','nome_do_item','venc_item','venc_frete','venc_rf','status'))
--        or (table_name = 'joiners_publico' and column_name in ('cog','twitter'))
--        or (table_name = 'contas_joiner' and column_name = 'user_id'))
--    order by 1, 2;
-- DEPOIS DE APLICAR (logada no site, por exemplo no console do navegador, ou como a conta de uma joiner no SQL Editor com a role authenticated), a conferência está no fim deste arquivo.
-- Desfazer: wrapped_twins_reverter.sql (apaga só esta função; nenhuma tabela ou dado é tocado).
begin;

create or replace function public.wrapped_claims_comunidade()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  v_res jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.contas_joiner c where c.user_id = auth.uid()) then
    raise exception 'entre na sua conta' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'cadastro', lower(btrim(m.cog)),
           'arroba', coalesce(nullif(btrim(j.twitter), ''), btrim(m.cog)),
           'ceg', m.ceg,
           'nome_do_item', m.nome_do_item,
           'venc_item', m.venc_item,
           'venc_frete', m.venc_frete,
           'venc_rf', m.venc_rf,
           'status', m.status)), '[]'::jsonb)
    into v_res
    from public.masterlist m
    left join public.joiners_publico j on j.cog = m.cog
   where coalesce(btrim(m.cog), '') <> ''
     and coalesce(btrim(m.ceg), '') <> ''
     and coalesce(btrim(m.nome_do_item), '') <> ''
     and coalesce(m.nome, '') !~* '^\s*dispon[ií]vel\s*$'
     and (left(m.venc_item::text, 4) = '2026' or left(m.venc_frete::text, 4) = '2026' or left(m.venc_rf::text, 4) = '2026');

  return v_res;
end;
$function$;

revoke all on function public.wrapped_claims_comunidade() from public, anon;
grant execute on function public.wrapped_claims_comunidade() to authenticated;

commit;

-- CONFERÊNCIA DEPOIS DE APLICAR (só leitura):
--   1) a função existe e só a role authenticated executa:
--        select p.proname, p.prosecdef as security_definer,
--               has_function_privilege('anon', p.oid, 'execute') as anon_executa,
--               has_function_privilege('authenticated', p.oid, 'execute') as logada_executa
--          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--         where n.nspname = 'public' and p.proname = 'wrapped_claims_comunidade';
--      esperado: security_definer = true, anon_executa = false, logada_executa = true.
--   2) o que ela devolve (no SQL Editor a sessão não tem auth.uid(), então este teste é feito logada no site; no Editor a chamada recusa com "entre na sua conta", que é o esperado).
