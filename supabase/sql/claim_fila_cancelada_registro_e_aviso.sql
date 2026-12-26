-- CLAIM · registro de QUEM cancelou uma reserva e aviso para a joiner da fila de espera cancelada. NÃO APLICADO: só vale depois que a dona rodar no SQL Editor do Supabase.
-- Problema (já aconteceu): a reserva de uma joiner era vaga de FILA (set_id nulo) e foi cancelada junto com dezenas de outras da fila quando o claim encerrou
--   (botão "Cancelar todos os standby" do painel). Nada registrou quem nem quando cancelou, e para a joiner a vaga simplesmente sumiu da tela.
-- O que faz:
--   1) acrescenta em claim_reservas as colunas cancelado_em, cancelado_por e cancelado_motivo (nulas nas reservas já existentes: o passado não tem como ser reconstruído);
--   2) um gatilho BEFORE UPDATE OF status preenche essas colunas SEMPRE que uma reserva passa para 'cancelado', por qualquer caminho (painel, função do claim, joiner):
--        cancelado_por = 'admin:<id da conta>' | 'joiner' | 'sistema' (sem login, ex.: chave de serviço);  cancelado_motivo = 'fila_encerrada' quando era vaga de fila (standby sem set);
--      se a reserva for reaberta, as três colunas voltam a nulo;
--   3) cria claim_minhas_filas_canceladas(): devolve à joiner logada SÓ as próprias vagas de fila canceladas pela administração nos últimos 14 dias (a tela mostra o aviso).
-- NÃO muda o painel nem nenhuma regra do claim; nenhuma linha é apagada; os valores das colunas existentes não mudam.
-- Uma transação; se uma conferência falhar: "Nada foi alterado.".
-- DESFAZER:  drop trigger if exists registra_cancelamento on public.claim_reservas;  drop function public.claim_reservas_registra_cancelamento();  drop function public.claim_minhas_filas_canceladas();
--            e, se quiser, alter table public.claim_reservas drop column cancelado_em, drop column cancelado_por, drop column cancelado_motivo;
begin;

do $g$
begin
  if to_regclass('public.claim_reservas') is null or to_regclass('public.claim_eventos') is null then raise exception 'As tabelas do claim não existem. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null or to_regprocedure('public.meu_cog()') is null then raise exception 'Faltam is_admin() ou meu_cog(). Nada foi alterado.'; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'claim_reservas' and column_name = 'cancelado_em') then raise exception 'Esta alteração já foi aplicada. Nada foi alterado.'; end if;
end $g$;

alter table public.claim_reservas add column cancelado_em timestamptz, add column cancelado_por text, add column cancelado_motivo text;

create function public.claim_reservas_registra_cancelamento() returns trigger language plpgsql security definer set search_path = '' as $fn$
declare v_uid uuid := (select auth.uid());
begin
  if new.status = 'cancelado' and old.status is distinct from 'cancelado' then
    new.cancelado_em := now();
    new.cancelado_por := case when v_uid is null then 'sistema'
                              when coalesce((select public.is_admin()), false) then 'admin:' || v_uid::text
                              else 'joiner' end;
    -- vaga de FILA (sem set) que estava em standby: é o que o painel cancela em bloco ao encerrar o claim
    new.cancelado_motivo := coalesce(new.cancelado_motivo, case when old.set_id is null and old.status = 'standby' then 'fila_encerrada' end);
  elsif old.status = 'cancelado' and new.status is distinct from 'cancelado' then
    new.cancelado_em := null; new.cancelado_por := null; new.cancelado_motivo := null;
  end if;
  return new;
end
$fn$;
revoke all on function public.claim_reservas_registra_cancelamento() from public, anon, authenticated;
create trigger registra_cancelamento before update of status on public.claim_reservas for each row execute function public.claim_reservas_registra_cancelamento();

create function public.claim_minhas_filas_canceladas() returns table (reserva_id bigint, evento_id bigint, evento_nome text, membro text, cancelado_em timestamptz)
language sql stable security definer set search_path = '' as $fn$
  select r.id, r.evento_id, e.nome, r.membro, r.cancelado_em
    from public.claim_reservas r
    join public.claim_eventos e on e.id = r.evento_id
   where public.meu_cog() is not null
     and r.joiner_cog = public.meu_cog()
     and r.status = 'cancelado' and r.set_id is null
     and r.cancelado_motivo = 'fila_encerrada' and r.cancelado_por like 'admin:%'
     and r.cancelado_em > now() - interval '14 days'
   order by r.cancelado_em desc, r.id desc
   limit 50
$fn$;
revoke all on function public.claim_minhas_filas_canceladas() from public, anon;
grant execute on function public.claim_minhas_filas_canceladas() to authenticated, service_role;

do $v$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.claim_reservas'::regclass and tgname = 'registra_cancelamento' and not tgisinternal) then raise exception 'O gatilho não ficou criado. Nada foi alterado.'; end if;
  if has_function_privilege('anon', 'public.claim_minhas_filas_canceladas()', 'execute') then raise exception 'A função ficou aberta ao visitante. Nada foi alterado.'; end if;
  if (select count(*) from public.claim_reservas where cancelado_em is not null) <> 0 then raise exception 'As reservas já existentes não deveriam ter sido marcadas. Nada foi alterado.'; end if;
end $v$;

select 'registro de cancelamento e aviso da fila criados' as conferencia,
       (select count(*) from public.claim_reservas) as reservas_inalteradas,
       (select count(*) from public.claim_reservas where status = 'cancelado') as ja_canceladas_sem_registro;

commit;
