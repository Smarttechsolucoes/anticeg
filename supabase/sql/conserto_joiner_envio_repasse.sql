-- CONSERTO: a joiner não consegue gravar nada no próprio pedido de envio (escolher PAC/SEDEX, anexar comprovante, aprovar lista, pedir correção) nem cancelar repasse.
-- Causa: tem_comprovante é uma coluna CALCULADA pelo banco; no gatilho que roda antes da gravação ela ainda não existe, e a comparação "mudou algo além do permitido?"
--        dá sempre "sim". A correção é o gatilho ignorar essa coluna (ninguém consegue escrever nela, então nada novo fica liberado).
-- Só muda duas funções de gatilho. Nenhuma linha, tabela, regra de acesso ou permissão é alterada. Uma transação: se algo não bater, nada muda.
begin;

create temp table conserto_prova (ordem int, momento text, resultado text) on commit preserve rows;

-- prova: tenta a gravação COMO JOINER num pedido real, sem mudar valor nenhum, e desfaz em seguida
create function pg_temp.provar(p_ordem int, p_momento text) returns void language plpgsql as $p$
declare v_id text; v_msg text;
begin
  select id::text into v_id from public.envio_solicitacoes where status = 'pagamento em aberto' order by created_at desc limit 1;
  if v_id is null then insert into conserto_prova values (p_ordem, p_momento, 'sem pedido para testar'); return; end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
  begin
    update public.envio_solicitacoes set comprovante_url = comprovante_url where id::text = v_id;
    raise exception 'desfazer_prova';
  exception when others then
    v_msg := case when sqlerrm = 'desfazer_prova' then 'gravação da joiner ACEITA' else 'RECUSADA: ' || sqlerrm end;
  end;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  insert into conserto_prova values (p_ordem, p_momento, v_msg);
end $p$;

select pg_temp.provar(1, 'antes do conserto');

do $g$
declare v_def text; v_novo text;
begin
  -- envio
  if to_regprocedure('public.trg_envio_protege()') is null then raise exception 'A função trg_envio_protege não existe. Nada foi alterado.'; end if;
  v_def := pg_get_functiondef('public.trg_envio_protege()'::regprocedure);
  if position('tem_comprovante' in v_def) > 0 then raise exception 'O envio já está consertado. Nada foi alterado.'; end if;
  v_novo := replace(v_def, $q$'lista_correcao_em'];$q$, $q$'lista_correcao_em', 'tem_comprovante'];$q$);
  if v_novo = v_def then raise exception 'A função trg_envio_protege não está no formato esperado. Nada foi alterado.'; end if;
  execute v_novo;
  -- repasse
  if to_regprocedure('public.trg_repassos_protege()') is null then raise exception 'A função trg_repassos_protege não existe. Nada foi alterado.'; end if;
  v_def := pg_get_functiondef('public.trg_repassos_protege()'::regprocedure);
  v_novo := replace(v_def, $q$(to_jsonb(new) - 'status') is distinct from (to_jsonb(old) - 'status')$q$,
                           $q$(to_jsonb(new) - array['status', 'tem_comprovante']) is distinct from (to_jsonb(old) - array['status', 'tem_comprovante'])$q$);
  if v_novo = v_def then raise exception 'A função trg_repassos_protege não está no formato esperado. Nada foi alterado.'; end if;
  execute v_novo;
end $g$;

select pg_temp.provar(2, 'depois do conserto');

do $g$
begin
  if exists (select 1 from conserto_prova where ordem = 2 and resultado like 'RECUSADA%') then
    raise exception 'A joiner ainda é recusada depois do conserto: %. Nada foi alterado.', (select resultado from conserto_prova where ordem = 2);
  end if;
end $g$;

commit;

-- resultado (somente leitura)
select momento, resultado from conserto_prova order by ordem;
