-- Mural SEOUL COOLHUNTING, 2ª etapa: letra (fonte) do post-it, link opcional e o "♥ quero ir".
-- Pré-requisito: supabase/sql/coolhunting_postits.sql já aplicado (08/12/2026).
-- Rode UMA vez no SQL Editor do Supabase, ANTES de publicar o site novo (sem as colunas novas, o mural mostra "Não consegui carregar o mural").
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) coolhunting_postits ganha 3 colunas: fonte (uma de 5; as que já existem ficam 'marcador', a letra de hoje), link (opcional, só http/https,
--      até 300 caracteres) e curtidas (contador de ♥, que só o banco mexe). O site passa a poder preencher fonte e link (além de texto e cor);
--   2) o gatilho de antes de gravar passa a limpar o link também (vazio = sem link) e a começar o contador em 0 — o resto dele é igual;
--   3) tabela nova coolhunting_curtidas (um ♥ por pessoa por post-it), fechada para o visitante:
--        - cada joiner só vê, dá e tira o PRÓPRIO ♥ (ninguém vê quem curtiu; o mural mostra só o número);
--        - o banco põe o @ (meu_cog()) e recusa ♥ no próprio post-it;
--        - o contador do post-it sobe e desce sozinho; quando um post-it sai do mural, os ♥ dele saem junto.
-- Nenhum post-it existente é apagado ou mudado (só ganham fonte 'marcador', sem link e 0 ♥). Nenhuma outra tabela é alterada.
begin;

create temp table ch_antes on commit drop as
  select pg_get_functiondef(p.oid) as def, p.proacl::text as acl, p.prosecdef as definer, p.proconfig::text as config,
         (select count(*) from public.coolhunting_postits) as postits
    from pg_proc p where p.oid = to_regprocedure('public.coolhunting_postit_antes()');

do $g$
declare v_def text;
begin
  if to_regclass('public.coolhunting_postits') is null then raise exception 'A tabela coolhunting_postits não existe (rode antes o coolhunting_postits.sql). Nada foi alterado.'; end if;
  if to_regprocedure('public.coolhunting_postit_antes()') is null then raise exception 'O gatilho coolhunting_postit_antes não existe. Nada foi alterado.'; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'coolhunting_postits' and column_name in ('fonte', 'link', 'curtidas')) then
    raise exception 'A tabela já tem fonte/link/curtidas (este script já foi aplicado?). Nada foi alterado.';
  end if;
  if to_regclass('public.coolhunting_curtidas') is not null then raise exception 'A tabela coolhunting_curtidas já existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.coolhunting_curtida_antes()') is not null or to_regprocedure('public.coolhunting_curtida_conta()') is not null then
    raise exception 'As funções das curtidas já existem. Nada foi alterado.';
  end if;
  select a.def into v_def from ch_antes a;
  if position('limite_diario' in v_def) = 0 or position('new.link' in v_def) > 0 then
    raise exception 'O gatilho coolhunting_postit_antes não está como o publicado em 08/12. Nada foi alterado.';
  end if;
end $g$;

-- 1) colunas novas do post-it
alter table public.coolhunting_postits
  add column fonte text not null default 'marcador' check (fonte in ('marcador', 'caneta', 'fofa', 'pincel', 'maquina')),
  add column link text check (link is null or (char_length(link) <= 300 and link ~* '^https?://[^[:space:]]+$')),
  add column curtidas int not null default 0 check (curtidas >= 0);
grant insert (fonte, link) on table public.coolhunting_postits to authenticated;

-- 2) o gatilho do post-it: o mesmo de antes + link limpo + contador começando em 0
create or replace function public.coolhunting_postit_antes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.cog := public.meu_cog();
  if new.cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  new.texto := btrim(regexp_replace(coalesce(new.texto, ''), '\s+', ' ', 'g'));
  new.link := nullif(btrim(coalesce(new.link, '')), '');
  new.curtidas := 0;
  new.created_at := now();
  if (select count(*) from public.coolhunting_postits p where p.cog = new.cog and p.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'limite_diario' using errcode = 'P0001', hint = 'No máximo 10 post-its por pessoa em 24 horas.';
  end if;
  return new;
end $$;

-- 3) o "♥ quero ir"
create table public.coolhunting_curtidas (
  postit_id   uuid not null references public.coolhunting_postits (id) on delete cascade,
  cog         text not null,
  created_at  timestamptz not null default now(),
  primary key (postit_id, cog)
);
create index coolhunting_curtidas_por_cog on public.coolhunting_curtidas (cog);

create function public.coolhunting_curtida_antes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.cog := public.meu_cog();
  if new.cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  if exists (select 1 from public.coolhunting_postits p where p.id = new.postit_id and p.cog = new.cog) then
    raise exception 'curtida_propria' using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end $$;
create function public.coolhunting_curtida_conta() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.coolhunting_postits set curtidas = curtidas + 1 where id = new.postit_id;
    return new;
  end if;
  update public.coolhunting_postits set curtidas = greatest(curtidas - 1, 0) where id = old.postit_id;
  return old;
end $$;
revoke all on function public.coolhunting_curtida_antes() from public, anon, authenticated;
revoke all on function public.coolhunting_curtida_conta() from public, anon, authenticated;
create trigger coolhunting_curtida_antes before insert on public.coolhunting_curtidas
  for each row execute function public.coolhunting_curtida_antes();
create trigger coolhunting_curtida_conta after insert or delete on public.coolhunting_curtidas
  for each row execute function public.coolhunting_curtida_conta();

alter table public.coolhunting_curtidas enable row level security;
revoke all on table public.coolhunting_curtidas from anon, public, authenticated;
grant select, delete on table public.coolhunting_curtidas to authenticated;
grant insert (postit_id) on table public.coolhunting_curtidas to authenticated;
create policy ve_as_proprias on public.coolhunting_curtidas for select to authenticated
  using (cog = (select public.meu_cog()));
create policy curte_no_proprio_nome on public.coolhunting_curtidas for insert to authenticated
  with check (cog = (select public.meu_cog()));
create policy tira_a_propria on public.coolhunting_curtidas for delete to authenticated
  using (cog = (select public.meu_cog()));

-- conferência: qualquer falha desfaz tudo
do $g$
declare a record; depois text;
begin
  select * into a from ch_antes;
  depois := pg_get_functiondef('public.coolhunting_postit_antes()'::regprocedure);
  if position('new.link' in depois) = 0 or position('limite_diario' in depois) = 0 or position('public.meu_cog()' in depois) = 0 then
    raise exception 'O gatilho do post-it não ficou como esperado. Nada foi alterado.';
  end if;
  if (select p.proacl::text from pg_proc p where p.oid = 'public.coolhunting_postit_antes()'::regprocedure) is distinct from a.acl
     or (select p.prosecdef from pg_proc p where p.oid = 'public.coolhunting_postit_antes()'::regprocedure) is distinct from a.definer
     or (select p.proconfig::text from pg_proc p where p.oid = 'public.coolhunting_postit_antes()'::regprocedure) is distinct from a.config then
    raise exception 'As permissões ou a configuração do gatilho do post-it mudaram. Nada foi alterado.';
  end if;
  if (select count(*) from public.coolhunting_postits) <> a.postits
     or exists (select 1 from public.coolhunting_postits where fonte <> 'marcador' or link is not null or curtidas <> 0) then
    raise exception 'Os post-its que já existiam não ficaram iguais. Nada foi alterado.';
  end if;
  -- post-it: o site preenche só texto, cor, fonte e link; ninguém edita; visitante sem acesso
  if not has_column_privilege('authenticated', 'public.coolhunting_postits', 'fonte', 'INSERT') or not has_column_privilege('authenticated', 'public.coolhunting_postits', 'link', 'INSERT')
     or has_column_privilege('authenticated', 'public.coolhunting_postits', 'curtidas', 'INSERT') or has_column_privilege('authenticated', 'public.coolhunting_postits', 'cog', 'INSERT')
     or has_any_column_privilege('authenticated', 'public.coolhunting_postits', 'UPDATE') or has_any_column_privilege('anon', 'public.coolhunting_postits', 'SELECT')
     or has_any_column_privilege('anon', 'public.coolhunting_postits', 'INSERT') then
    raise exception 'As permissões do post-it não ficaram como esperado. Nada foi alterado.';
  end if;
  -- curtidas: fechada para o visitante; o site só manda o post-it; ninguém edita
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.coolhunting_curtidas'::regclass) then raise exception 'A segurança por linha das curtidas não ficou ligada. Nada foi alterado.'; end if;
  if has_any_column_privilege('anon', 'public.coolhunting_curtidas', 'SELECT') or has_any_column_privilege('anon', 'public.coolhunting_curtidas', 'INSERT')
     or has_table_privilege('anon', 'public.coolhunting_curtidas', 'DELETE') then
    raise exception 'O visitante tem permissão nas curtidas. Nada foi alterado.';
  end if;
  if has_column_privilege('authenticated', 'public.coolhunting_curtidas', 'cog', 'INSERT') or has_column_privilege('authenticated', 'public.coolhunting_curtidas', 'created_at', 'INSERT')
     or not has_column_privilege('authenticated', 'public.coolhunting_curtidas', 'postit_id', 'INSERT') or has_any_column_privilege('authenticated', 'public.coolhunting_curtidas', 'UPDATE') then
    raise exception 'As colunas que o site pode preencher nas curtidas não ficaram só o post-it. Nada foi alterado.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'coolhunting_curtidas') <> 3
     or (select count(*) from pg_policies where schemaname = 'public' and tablename = 'coolhunting_curtidas' and policyname in ('ve_as_proprias', 'curte_no_proprio_nome', 'tira_a_propria')) <> 3
     or (select count(*) from pg_policies where schemaname = 'public' and tablename = 'coolhunting_postits') <> 3 then
    raise exception 'As regras das tabelas não ficaram como esperado. Nada foi alterado.';
  end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.coolhunting_curtidas'::regclass and tgname in ('coolhunting_curtida_antes', 'coolhunting_curtida_conta') and tgenabled = 'O') <> 2 then
    raise exception 'Os gatilhos das curtidas não ficaram ligados. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e a contagem de post-its de antes (todos com a letra de hoje e 0 ♥)
select 'post-it aceita letra e link (e o site não mexe no ♥)' as conferencia, (has_column_privilege('authenticated', 'public.coolhunting_postits', 'fonte', 'INSERT') and has_column_privilege('authenticated', 'public.coolhunting_postits', 'link', 'INSERT') and not has_column_privilege('authenticated', 'public.coolhunting_postits', 'curtidas', 'INSERT'))::text as resultado
union all select 'visitante sem acesso às curtidas', (not has_any_column_privilege('anon', 'public.coolhunting_curtidas', 'SELECT') and not has_any_column_privilege('anon', 'public.coolhunting_curtidas', 'INSERT'))::text
union all select 'regras das curtidas (ver, dar e tirar o próprio ♥)', ((select count(*) from pg_policies where schemaname = 'public' and tablename = 'coolhunting_curtidas') = 3)::text
union all select 'gatilhos das curtidas', ((select count(*) from pg_trigger where tgrelid = 'public.coolhunting_curtidas'::regclass and tgname in ('coolhunting_curtida_antes', 'coolhunting_curtida_conta')) = 2)::text
union all select 'post-its no mural (iguais a antes, letra marcador, sem link, 0 ♥)', (select count(*) from public.coolhunting_postits)::text || ' / ' || (select count(*) from public.coolhunting_postits where fonte = 'marcador' and link is null and curtidas = 0)::text;
