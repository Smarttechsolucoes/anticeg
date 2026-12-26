-- E2 — REMOÇÃO DE E-MAIL NÃO CRIA MAIS TAREFA QUE NUNCA SINCRONIZA. PREPARADO, NÃO APLICADO. Pré-requisito: E1 aplicado (gatilho emergencia.joiners_tarefa_cadastro).
-- Problema (já aconteceu com cadastros antigos): a administração tirou o e-mail de um cadastro ANTIGO de propósito. O gatilho de E1 tratou a remoção como
--   qualquer outra troca: criou a tarefa e pôs na fila "e-mail = vazio" para a aba Dados. O Apps Script recusa e-mail vazio (dados_invalidos, resposta definitiva), então a tarefa
--   ficou em "a planilha precisa de atenção" para sempre, sem nada que a joiner ou a administração possam fazer.
-- O que muda: se o NOVO e-mail está vazio (e antes havia um), o e-mail NÃO entra nos campos que vão para a planilha. Se sobrar outro campo (nome), a tarefa nasce normal só com ele.
--   Se o e-mail removido era a única mudança, nasce UMA tarefa já resolvida, com planilha_status 'nao_se_aplica' e uma nota que explica; nada vai para a fila (perfil_sync_pendente).
--   A remoção continua registrada em joiner_perfil_historico (gatilho próprio) e agora também aparece no painel, só que como encerrada.
-- NÃO muda: troca de e-mail para outro e-mail (continua indo para a planilha), nome, @, itens, pagamentos, contas, as tarefas já existentes.
-- Tudo em uma transação; se uma conferência falhar: "Nada foi alterado.".
-- DESFAZER: rode o corpo da função de E1_cadastro_tarefas_aplicar.sql (função emergencia.joiners_tarefa_cadastro) de novo com create or replace.
begin;

do $g$
declare v_def text;
begin
  if to_regprocedure('emergencia.joiners_tarefa_cadastro()') is null then raise exception 'E1 não está aplicado (falta emergencia.joiners_tarefa_cadastro). Nada foi alterado.'; end if;
  if to_regclass('public.cadastro_tarefas') is null or to_regclass('public.perfil_sync_pendente') is null then raise exception 'Faltam as tabelas de E1. Nada foi alterado.'; end if;
  v_def := pg_get_functiondef('emergencia.joiners_tarefa_cadastro()'::regprocedure);
  if position('v_removido' in v_def) > 0 then raise exception 'Esta alteração já foi aplicada. Nada foi alterado.'; end if;
  if position('perfil_sync_pendente' in v_def) = 0 or position('cadastro_tarefas' in v_def) = 0 then raise exception 'A função no banco não tem o formato de E1. Nada foi alterado.'; end if;
end $g$;

create or replace function emergencia.joiners_tarefa_cadastro() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_origem text; v_uid uuid := (select auth.uid()); v_tx bigint := txid_current();
  v_campos jsonb := '{}'::jsonb; v_admin boolean := false; v_id bigint; v_fila bigint;
  v_mudou_email boolean; v_removido boolean;
begin
  v_origem := case when coalesce(current_setting('anticeg.perfil_autorizado', true), '') = '1' then 'conta_verificada' when emergencia.papel_confiavel() then 'administracao_ou_servidor' else 'site' end;
  v_admin := v_uid is not null and (select public.is_admin());
  v_mudou_email := lower(btrim(coalesce(new.email, ''))) is distinct from lower(btrim(coalesce(old.email, '')));
  -- e-mail que ficou VAZIO: a planilha não aceita e-mail vazio, então não há o que sincronizar
  v_removido := v_mudou_email and btrim(coalesce(new.email, '')) = '';
  if new.nome is distinct from old.nome then v_campos := v_campos || jsonb_build_object('nome', jsonb_build_object('de', old.nome, 'para', new.nome)); end if;
  if v_mudou_email and not v_removido then v_campos := v_campos || jsonb_build_object('email', jsonb_build_object('de', old.email, 'para', new.email)); end if;
  if v_campos <> '{}'::jsonb then
    select t.id into v_id from public.cadastro_tarefas t where t.joiner_id = new.id and t.txid = v_tx and t.tipo = 'alteracao';
    if v_id is null then
      insert into public.cadastro_tarefas (joiner_id, tipo, txid, campos, origem, planilha_status, lida_em, lida_por)
      values (new.id, 'alteracao', v_tx, v_campos, v_origem, 'pendente', case when v_admin then now() end, case when v_admin then v_uid end) returning id into v_id;
      insert into public.perfil_sync_pendente (joiner_id, tipo, dados, tarefa_id) values (new.id, 'cadastro', jsonb_build_object('tarefa_id', v_id), v_id) returning id into v_fila;
      update public.cadastro_tarefas set fila_id = v_fila where id = v_id;
    else
      -- mais de uma atualização na mesma gravação: mantém o "de" do primeiro e acrescenta o "para" mais novo
      update public.cadastro_tarefas t set campos = (
        select jsonb_object_agg(k, case when t.campos ? k and v_campos ? k then jsonb_build_object('de', t.campos -> k -> 'de', 'para', v_campos -> k -> 'para') when v_campos ? k then v_campos -> k else t.campos -> k end)
          from (select jsonb_object_keys(t.campos || v_campos) as k) x) where t.id = v_id;
    end if;
  elsif v_removido then
    -- a remoção do e-mail foi a ÚNICA mudança desta gravação: tarefa já encerrada, só para constar no painel; nada vai para a fila
    if not exists (select 1 from public.cadastro_tarefas t where t.joiner_id = new.id and t.txid = v_tx and t.tipo = 'alteracao') then
      insert into public.cadastro_tarefas (joiner_id, tipo, txid, campos, origem, planilha_status, lida_em, lida_por, resolvida_em, nota)
      values (new.id, 'alteracao', v_tx, jsonb_build_object('email', jsonb_build_object('de', old.email, 'para', new.email)), v_origem, 'nao_se_aplica',
              now(), case when v_admin then v_uid end, now(),
              'E-mail removido do cadastro: não há o que sincronizar com a planilha. Se a linha antiga ainda estiver na aba Dados, ela continua como está até alguém tirar.');
    end if;
  end if;
  return null;
end $$;
revoke all on function emergencia.joiners_tarefa_cadastro() from public, anon, authenticated;

do $v$
declare v_def text;
begin
  v_def := pg_get_functiondef('emergencia.joiners_tarefa_cadastro()'::regprocedure);
  if position('v_removido' in v_def) = 0 or position('nao_se_aplica' in v_def) = 0 then raise exception 'A função não ficou como esperado. Nada foi alterado.'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.joiners'::regclass and tgname = 'joiners_tarefa_cadastro' and not tgisinternal) then raise exception 'O gatilho em joiners sumiu. Nada foi alterado.'; end if;
end $v$;

select 'E2 aplicado: remoção de e-mail não cria mais tarefa pendente' as conferencia,
       (select count(*) from public.cadastro_tarefas) as tarefas_existentes_inalteradas;

commit;
