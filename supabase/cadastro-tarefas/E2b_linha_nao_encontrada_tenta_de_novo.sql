-- E2b — "LINHA NÃO ENCONTRADA" PASSA A SER TENTADA DE NOVO (com espera longa). PREPARADO, NÃO APLICADO.
-- Problema (já aconteceu com uma joiner): a tarefa de cadastro rodou ANTES de a linha da pessoa existir na aba Dados. O Apps Script respondeu "linha_nao_encontrada" como definitiva,
--   a fila foi direto para 6 tentativas em ~40 segundos e a tarefa ficou em "falhou" / "precisa de atenção" mesmo depois de a linha ser criada.
-- O que muda, junto com a mudança em supabase/functions/_shared/perfilsync.ts (o item volta para a fila marcado "linha_nao_encontrada: ...", sem ser definitivo):
--   a função perfil_sync_proximos espera 30 min x 2^tentativas para esse motivo (30 min, 1 h, 2 h, 4 h, 8 h, 16 h = ~31 h no total) em vez de 2 min x 2^tentativas.
--   Quando as 6 tentativas acabam, a tarefa vai para "precisa de atenção" como hoje (perfil_sync_marcar não muda).
-- NÃO muda: nenhum outro motivo de falha; a fila antiga de e-mail; o Apps Script (nada para publicar lá).
-- ORDEM: aplique ESTE SQL primeiro e publique a função perfil-sync depois (supabase functions deploy perfil-sync). Se a função for publicada antes, as tentativas dessa falha voltam a esperar só 2 minutos (6 tentativas em ~2 h): sem dano, só curto.
-- Uma transação; se uma conferência falhar: "Nada foi alterado.".
-- DESFAZER: rode de novo o create or replace de supabase/joiners-auth/J6_perfil_obrigatorio_aplicar.sql (função perfil_sync_proximos).
begin;

do $g$
declare v_def text;
begin
  if to_regprocedure('public.perfil_sync_proximos(integer)') is null then raise exception 'perfil_sync_proximos não existe. Nada foi alterado.'; end if;
  v_def := pg_get_functiondef('public.perfil_sync_proximos(integer)'::regprocedure);
  if position('linha\_nao\_encontrada' in v_def) > 0 then raise exception 'Esta alteração já foi aplicada. Nada foi alterado.'; end if;
  if position('p.tentativas < 6' in v_def) = 0 or position('perfil_sync_pendente' in v_def) = 0 then raise exception 'A função no banco não tem o formato esperado (J6). Nada foi alterado.'; end if;
end $g$;

create or replace function public.perfil_sync_proximos(p_limite integer default 10) returns table (id bigint, joiner_id bigint, tipo text, dados jsonb, tentativas integer)
language sql security definer set search_path = '' as $$
  select p.id, p.joiner_id, p.tipo, p.dados, p.tentativas from public.perfil_sync_pendente p
   where p.status in ('pendente', 'falhou') and p.tentativas < 6
     and (p.tentado_em is null
          or p.tentado_em < now() - ((case when p.ultimo_erro like 'linha\_nao\_encontrada%' then interval '30 minutes' else interval '2 minutes' end) * power(2, p.tentativas)))
   order by p.criado_em limit greatest(1, least(coalesce(p_limite, 10), 50))
$$;
revoke all on function public.perfil_sync_proximos(integer) from public, anon, authenticated;
grant execute on function public.perfil_sync_proximos(integer) to service_role;

do $v$
declare v_def text;
begin
  v_def := pg_get_functiondef('public.perfil_sync_proximos(integer)'::regprocedure);
  if position('linha\_nao\_encontrada' in v_def) = 0 or position('p.tentativas < 6' in v_def) = 0 then raise exception 'A função não ficou como esperado. Nada foi alterado.'; end if;
  if has_function_privilege('anon', 'public.perfil_sync_proximos(integer)', 'execute') or has_function_privilege('authenticated', 'public.perfil_sync_proximos(integer)', 'execute') then raise exception 'A função ficou aberta a anon/authenticated. Nada foi alterado.'; end if;
end $v$;

select 'E2b aplicado: linha_nao_encontrada espera 30 min x 2^tentativas' as conferencia,
       (select count(*) from public.perfil_sync_pendente where status in ('pendente', 'falhou') and tentativas < 6) as itens_na_fila_agora;

commit;
