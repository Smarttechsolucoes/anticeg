-- Mural SEOUL COOLHUNTING (/na-coreia/coolhunting): post-its em que as joiners indicam lugares para ir em Seoul.
-- Rode UMA vez no SQL Editor do Supabase, ANTES de publicar a página (sem a tabela, o mural mostra "Não consegui carregar o mural").
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) cria a tabela coolhunting_postits JÁ FECHADA para o visitante (sem login não lê nem escreve nada);
--   2) regras da tabela:
--        - ler o mural: joiner com conta ativa (meu_cog() não nulo) ou administradora;
--        - colar: só a joiner com conta ativa, e o post-it sai SEMPRE no nome dela (o banco preenche o @ pelo meu_cog(); ninguém escolhe o @);
--          a joiner só manda o texto e a cor (as outras colunas nem aceitam valor vindo do site);
--        - tirar do mural: a própria autora ou a administradora; editar: ninguém pelo site;
--   3) um gatilho antes de gravar: preenche o @ e a hora, limpa espaços repetidos e recusa o 11º post-it da mesma pessoa em 24 horas.
-- Nenhuma outra tabela, função ou regra existente é alterada.
begin;

do $g$
begin
  if to_regprocedure('public.meu_cog()') is null then raise exception 'A função meu_cog() não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'A função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regclass('public.coolhunting_postits') is not null then raise exception 'A tabela coolhunting_postits já existe (este script já foi aplicado?). Nada foi alterado.'; end if;
  if to_regprocedure('public.coolhunting_postit_antes()') is not null then raise exception 'A função coolhunting_postit_antes já existe. Nada foi alterado.'; end if;
end $g$;

-- 1) a tabela
create table public.coolhunting_postits (
  id          uuid primary key default gen_random_uuid(),
  cog         text not null,
  texto       text not null check (char_length(texto) between 2 and 120),
  cor         text not null check (cor in ('amarelo', 'rosa', 'azul', 'verde', 'laranja', 'lilas')),
  created_at  timestamptz not null default now()
);
create index coolhunting_postits_recentes on public.coolhunting_postits (created_at desc);
create index coolhunting_postits_por_cog on public.coolhunting_postits (cog, created_at desc);

-- 3) o gatilho (antes das regras de acesso, que conferem o @ já preenchido)
create function public.coolhunting_postit_antes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.cog := public.meu_cog();
  if new.cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  new.texto := btrim(regexp_replace(coalesce(new.texto, ''), '\s+', ' ', 'g'));
  new.created_at := now();
  if (select count(*) from public.coolhunting_postits p where p.cog = new.cog and p.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'limite_diario' using errcode = 'P0001', hint = 'No máximo 10 post-its por pessoa em 24 horas.';
  end if;
  return new;
end $$;
revoke all on function public.coolhunting_postit_antes() from public, anon, authenticated;
create trigger coolhunting_postit_antes before insert on public.coolhunting_postits
  for each row execute function public.coolhunting_postit_antes();

-- 2) acesso
alter table public.coolhunting_postits enable row level security;
revoke all on table public.coolhunting_postits from anon, public, authenticated;
grant select, delete on table public.coolhunting_postits to authenticated;
grant insert (texto, cor) on table public.coolhunting_postits to authenticated;
create policy le_mural on public.coolhunting_postits for select to authenticated
  using ((select public.meu_cog()) is not null or (select public.is_admin()));
create policy cola_o_proprio on public.coolhunting_postits for insert to authenticated
  with check (cog = (select public.meu_cog()));
create policy tira_o_proprio_ou_admin on public.coolhunting_postits for delete to authenticated
  using (cog = (select public.meu_cog()) or (select public.is_admin()));

-- conferência: qualquer falha desfaz tudo
do $g$
begin
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.coolhunting_postits'::regclass) then raise exception 'A segurança por linha não ficou ligada. Nada foi alterado.'; end if;
  if has_table_privilege('anon', 'public.coolhunting_postits', 'SELECT') or has_table_privilege('anon', 'public.coolhunting_postits', 'INSERT')
     or has_table_privilege('anon', 'public.coolhunting_postits', 'UPDATE') or has_table_privilege('anon', 'public.coolhunting_postits', 'DELETE')
     or has_any_column_privilege('anon', 'public.coolhunting_postits', 'INSERT') then
    raise exception 'O visitante tem permissão na tabela. Nada foi alterado.';
  end if;
  if has_table_privilege('authenticated', 'public.coolhunting_postits', 'UPDATE') or has_any_column_privilege('authenticated', 'public.coolhunting_postits', 'UPDATE') then
    raise exception 'A conta logada pode editar post-its. Nada foi alterado.';
  end if;
  if has_column_privilege('authenticated', 'public.coolhunting_postits', 'cog', 'INSERT') or has_column_privilege('authenticated', 'public.coolhunting_postits', 'created_at', 'INSERT')
     or has_column_privilege('authenticated', 'public.coolhunting_postits', 'id', 'INSERT')
     or not has_column_privilege('authenticated', 'public.coolhunting_postits', 'texto', 'INSERT') or not has_column_privilege('authenticated', 'public.coolhunting_postits', 'cor', 'INSERT') then
    raise exception 'As colunas que o site pode preencher não ficaram só texto e cor. Nada foi alterado.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'coolhunting_postits') <> 3
     or (select count(*) from pg_policies where schemaname = 'public' and tablename = 'coolhunting_postits' and policyname in ('le_mural', 'cola_o_proprio', 'tira_o_proprio_ou_admin')) <> 3 then
    raise exception 'As regras da tabela não ficaram como esperado. Nada foi alterado.';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.coolhunting_postits'::regclass and tgname = 'coolhunting_postit_antes' and tgenabled = 'O') then
    raise exception 'O gatilho não ficou ligado. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e 0 post-its
select 'visitante sem acesso ao mural' as conferencia, (not has_table_privilege('anon', 'public.coolhunting_postits', 'SELECT') and not has_any_column_privilege('anon', 'public.coolhunting_postits', 'INSERT'))::text as resultado
union all select 'site só preenche texto e cor', (has_column_privilege('authenticated', 'public.coolhunting_postits', 'texto', 'INSERT') and not has_column_privilege('authenticated', 'public.coolhunting_postits', 'cog', 'INSERT'))::text
union all select 'regras da tabela (ler, colar, tirar)', ((select count(*) from pg_policies where schemaname = 'public' and tablename = 'coolhunting_postits') = 3)::text
union all select 'gatilho do @ e do limite diário', (exists (select 1 from pg_trigger where tgrelid = 'public.coolhunting_postits'::regclass and tgname = 'coolhunting_postit_antes'))::text
union all select 'post-its na tabela (esperado 0)', (select count(*) from public.coolhunting_postits)::text;
