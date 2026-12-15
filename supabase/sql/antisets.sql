-- antiSETS (/mercari/antisets): sets do Mercari JP divididos entre as joiners. Quem cria o set é o responsável e só ele edita.
-- Rode UMA vez no SQL Editor do Supabase, ANTES de publicar a página (sem isto, a página mostra "Não consegui carregar os sets").
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) cria 3 tabelas NOVAS, fechadas para qualquer acesso direto (nem visitante nem joiner logada leem ou gravam nada por elas):
--        antisets (o set), antisets_vagas (as vagas de cada set), antisets_favoritos (o ♡ de cada joiner);
--   2) cria as funções pelas quais o site conversa com elas. Todas descobrem QUEM é a pessoa pelo login (meu_cog()); ninguém escolhe o @:
--        antisets_mural()      lê os sets. O @ de quem reservou cada vaga só aparece para o responsável do set, para a própria pessoa e para a administradora;
--        antisets_criar(...)   cria o set (o criador vira o responsável e já fica com a(s) vaga(s) dele);
--        antisets_editar(...)  edita o set: SÓ o responsável (nem a administradora edita o conteúdo dos outros);
--        antisets_reservar(...) / antisets_liberar(...)  reservar e desistir de vagas (com trava de linha: duas pessoas não levam a mesma vaga);
--        antisets_favoritar(...) o ♡;
--        antisets_cancelar(...)  cancelar: o responsável (se ninguém mais reservou) ou a administradora;
--        antisets_admin_status(...) administradora encerra, reabre ou cancela;
--   3) regras que o banco aplica (o site apenas as mostra): link do Mercari JP único por set vivo, valores em centavos (mínimo R$ 1,00 por vaga),
--      OT8 divide igual entre os 8 membros (os centavos que sobram vão para as primeiras vagas), set variado de 2 a 16 vagas com soma igual ao total,
--      o responsável ocupa ao menos 1 vaga e sobra ao menos 1 livre para a comunidade, limite de 5 sets criados por pessoa em 24 horas e 20 abertos.
-- Nenhuma tabela, função ou regra existente é alterada. Para desfazer: antisets_reverter.sql.
begin;

do $g$
begin
  if to_regprocedure('public.meu_cog()') is null then raise exception 'A função meu_cog() não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'A função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regclass('public.antisets') is not null or to_regclass('public.antisets_vagas') is not null or to_regclass('public.antisets_favoritos') is not null then
    raise exception 'Alguma tabela antisets* já existe (este script já foi aplicado?). Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%') then
    raise exception 'Alguma função antisets_* já existe. Nada foi alterado.';
  end if;
end $g$;

-- 1) tabelas (fechadas: o site só usa as funções)
create table public.antisets (
  id             uuid primary key default gen_random_uuid(),
  cog            text not null,
  nome           text not null check (char_length(nome) between 1 and 48),
  anuncio        text not null check (anuncio ~ '^m[0-9]{11}$'),
  tipo           text not null check (tipo in ('ot8', 'variado')),
  total_centavos integer not null check (total_centavos between 200 and 5000000),
  tema           smallint not null default 0 check (tema between 0 and 3),
  status         text not null default 'aberto' check (status in ('aberto', 'completo', 'encerrado', 'cancelado')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index antisets_anuncio_vivo on public.antisets (anuncio) where status <> 'cancelado';
create index antisets_por_cog on public.antisets (lower(cog), created_at desc);
create index antisets_recentes on public.antisets (created_at desc);

create table public.antisets_vagas (
  set_id         uuid not null references public.antisets (id) on delete cascade,
  ordem          smallint not null check (ordem between 0 and 15),
  nome           text not null check (char_length(nome) between 1 and 48),
  valor_centavos integer not null check (valor_centavos >= 100),
  cog            text,
  reservado_em   timestamptz,
  primary key (set_id, ordem),
  check ((cog is null) = (reservado_em is null))
);
create index antisets_vagas_por_cog on public.antisets_vagas (lower(cog)) where cog is not null;

create table public.antisets_favoritos (
  set_id     uuid not null references public.antisets (id) on delete cascade,
  cog        text not null,
  created_at timestamptz not null default now(),
  primary key (set_id, cog)
);

alter table public.antisets enable row level security;
alter table public.antisets_vagas enable row level security;
alter table public.antisets_favoritos enable row level security;
revoke all on table public.antisets, public.antisets_vagas, public.antisets_favoritos from anon, public, authenticated;

-- 2) funções ------------------------------------------------------------------------------------------------------------------

-- ler o mural. Cancelados não aparecem; encerrados só para quem participa (responsável ou reservou) e para a administradora.
create function public.antisets_mural() returns jsonb language plpgsql stable security definer set search_path = '' as $$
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

-- criar. p_vagas só vale no set variado: [{"nome": "...", "valor_centavos": 1234}, ...]. p_minhas = posições (0, 1, ...) que o criador fica.
create function public.antisets_criar(p_nome text, p_anuncio text, p_tipo text, p_total_centavos integer, p_vagas jsonb, p_minhas integer[], p_tema integer default 0)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_cog   text := public.meu_cog();
  v_nome  text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_anu   text := lower(btrim(coalesce(p_anuncio, '')));
  v_id    uuid;
  v_n     integer;
  v_membros text[] := array['Bang Chan', 'Lee Know', 'Changbin', 'Hyunjin', 'Han', 'Felix', 'Seungmin', 'I.N'];
  v_nomes text[]; v_valores integer[];
  v_minhas integer[];
  i integer;
begin
  if v_cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  if char_length(v_nome) not between 1 and 48 then raise exception 'nome_invalido' using errcode = 'P0001'; end if;
  if v_anu !~ '^m[0-9]{11}$' then raise exception 'link_invalido' using errcode = 'P0001'; end if;
  if p_tipo not in ('ot8', 'variado') then raise exception 'tipo_invalido' using errcode = 'P0001'; end if;
  if p_total_centavos is null or p_total_centavos not between 200 and 5000000 then raise exception 'total_invalido' using errcode = 'P0001'; end if;
  if p_tema is null or p_tema not between 0 and 3 then raise exception 'tema_invalido' using errcode = 'P0001'; end if;

  if (select count(*) from public.antisets a where lower(a.cog) = lower(v_cog) and a.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'limite_diario' using errcode = 'P0001';
  end if;
  if (select count(*) from public.antisets a where lower(a.cog) = lower(v_cog) and a.status in ('aberto', 'completo')) >= 20 then
    raise exception 'limite_abertos' using errcode = 'P0001';
  end if;

  if p_tipo = 'ot8' then
    v_n := 8;
    if p_total_centavos < 800 then raise exception 'total_invalido' using errcode = 'P0001'; end if;
    v_nomes := v_membros;
    v_valores := array(select p_total_centavos / 8 + case when g < p_total_centavos % 8 then 1 else 0 end from generate_series(0, 7) g order by g);
  else
    if p_vagas is null or jsonb_typeof(p_vagas) <> 'array' then raise exception 'vagas_invalidas' using errcode = 'P0001'; end if;
    v_n := jsonb_array_length(p_vagas);
    if v_n not between 2 and 16 then raise exception 'vagas_invalidas' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(p_vagas) e
               where jsonb_typeof(e) <> 'object' or coalesce(e->>'valor_centavos', '') !~ '^[0-9]{1,9}$' or jsonb_typeof(e->'nome') <> 'string') then
      raise exception 'vagas_invalidas' using errcode = 'P0001';
    end if;
    v_nomes := array(select btrim(regexp_replace(e->>'nome', '\s+', ' ', 'g')) from jsonb_array_elements(p_vagas) with ordinality t(e, o) order by o);
    v_valores := array(select (e->>'valor_centavos')::integer from jsonb_array_elements(p_vagas) with ordinality t(e, o) order by o);
    if exists (select 1 from unnest(v_nomes) n where char_length(n) not between 1 and 48) then raise exception 'vagas_invalidas' using errcode = 'P0001'; end if;
    if exists (select 1 from unnest(v_valores) v where v < 100) then raise exception 'valor_minimo' using errcode = 'P0001'; end if;
    if (select sum(v) from unnest(v_valores) v) <> p_total_centavos then raise exception 'soma_diferente' using errcode = 'P0001'; end if;
  end if;

  v_minhas := array(select distinct m from unnest(coalesce(p_minhas, '{}'::integer[])) m order by m);
  if coalesce(array_length(v_minhas, 1), 0) < 1 or exists (select 1 from unnest(v_minhas) m where m is null or m < 0 or m >= v_n) then
    raise exception 'sem_vaga_do_responsavel' using errcode = 'P0001';
  end if;
  if p_tipo = 'ot8' and array_length(v_minhas, 1) <> 1 then raise exception 'sem_vaga_do_responsavel' using errcode = 'P0001'; end if;
  if array_length(v_minhas, 1) >= v_n then raise exception 'sem_vaga_livre' using errcode = 'P0001'; end if;

  begin
    insert into public.antisets (cog, nome, anuncio, tipo, total_centavos, tema) values (v_cog, v_nome, v_anu, p_tipo, p_total_centavos, p_tema) returning id into v_id;
  exception when unique_violation then
    raise exception 'link_repetido' using errcode = 'P0001';
  end;
  for i in 0 .. v_n - 1 loop
    insert into public.antisets_vagas (set_id, ordem, nome, valor_centavos, cog, reservado_em)
    values (v_id, i, v_nomes[i + 1], v_valores[i + 1], case when i = any (v_minhas) then v_cog end, case when i = any (v_minhas) then now() end);
  end loop;
  return v_id;
end $$;

-- editar: SÓ o responsável. Nome e tema sempre; link, total e vagas só enquanto ninguém mais reservou
-- (vagas já reservadas por outras pessoas nunca mudam de nome nem de valor). No OT8 as vagas são sempre os 8 membros, divididas igual.
create function public.antisets_editar(p_set uuid, p_nome text, p_anuncio text, p_tema integer, p_total_centavos integer, p_vagas jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog  text := public.meu_cog();
  a      public.antisets%rowtype;
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_anu  text := lower(btrim(coalesce(p_anuncio, '')));
  v_outros boolean;
  v_n integer;
  v_nomes text[]; v_valores integer[];
  i integer;
begin
  if v_cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found or lower(a.cog) <> lower(v_cog) then raise exception 'sem_permissao' using errcode = '42501'; end if;
  if a.status <> 'aberto' then raise exception 'set_fechado' using errcode = 'P0001'; end if;
  if char_length(v_nome) not between 1 and 48 then raise exception 'nome_invalido' using errcode = 'P0001'; end if;
  if v_anu !~ '^m[0-9]{11}$' then raise exception 'link_invalido' using errcode = 'P0001'; end if;
  if p_tema is null or p_tema not between 0 and 3 then raise exception 'tema_invalido' using errcode = 'P0001'; end if;
  if p_total_centavos is null or p_total_centavos not between 200 and 5000000 then raise exception 'total_invalido' using errcode = 'P0001'; end if;

  v_outros := exists (select 1 from public.antisets_vagas v where v.set_id = a.id and v.cog is not null and lower(v.cog) <> lower(a.cog));

  if v_outros and (v_anu <> a.anuncio or p_total_centavos <> a.total_centavos) then raise exception 'travado_por_claims' using errcode = 'P0001'; end if;

  if a.tipo = 'ot8' then
    if p_total_centavos <> a.total_centavos then
      if p_total_centavos < 800 then raise exception 'total_invalido' using errcode = 'P0001'; end if;
      update public.antisets_vagas v set valor_centavos = p_total_centavos / 8 + case when v.ordem < p_total_centavos % 8 then 1 else 0 end where v.set_id = a.id;
    end if;
  elsif p_vagas is not null then
    if jsonb_typeof(p_vagas) <> 'array' then raise exception 'vagas_invalidas' using errcode = 'P0001'; end if;
    select count(*) into v_n from public.antisets_vagas where set_id = a.id;
    if jsonb_array_length(p_vagas) <> v_n then raise exception 'vagas_invalidas' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(p_vagas) e
               where jsonb_typeof(e) <> 'object' or coalesce(e->>'valor_centavos', '') !~ '^[0-9]{1,9}$' or jsonb_typeof(e->'nome') <> 'string') then
      raise exception 'vagas_invalidas' using errcode = 'P0001';
    end if;
    v_nomes := array(select btrim(regexp_replace(e->>'nome', '\s+', ' ', 'g')) from jsonb_array_elements(p_vagas) with ordinality t(e, o) order by o);
    v_valores := array(select (e->>'valor_centavos')::integer from jsonb_array_elements(p_vagas) with ordinality t(e, o) order by o);
    if exists (select 1 from unnest(v_nomes) n where char_length(n) not between 1 and 48) then raise exception 'vagas_invalidas' using errcode = 'P0001'; end if;
    if exists (select 1 from unnest(v_valores) v where v < 100) then raise exception 'valor_minimo' using errcode = 'P0001'; end if;
    if (select sum(v) from unnest(v_valores) v) <> p_total_centavos then raise exception 'soma_diferente' using errcode = 'P0001'; end if;
    -- vaga de outra pessoa não muda
    if exists (select 1 from public.antisets_vagas v
               where v.set_id = a.id and v.cog is not null and lower(v.cog) <> lower(a.cog)
                 and (v.nome <> v_nomes[v.ordem + 1] or v.valor_centavos <> v_valores[v.ordem + 1])) then
      raise exception 'travado_por_claims' using errcode = 'P0001';
    end if;
    for i in 0 .. v_n - 1 loop
      update public.antisets_vagas set nome = v_nomes[i + 1], valor_centavos = v_valores[i + 1] where set_id = a.id and ordem = i;
    end loop;
  elsif p_total_centavos <> a.total_centavos then
    raise exception 'soma_diferente' using errcode = 'P0001';
  end if;

  begin
    update public.antisets set nome = v_nome, anuncio = v_anu, tema = p_tema, total_centavos = p_total_centavos, updated_at = now() where id = a.id;
  exception when unique_violation then
    raise exception 'link_repetido' using errcode = 'P0001';
  end;
end $$;

-- reservar vagas (todas ou nenhuma). Quando a última vaga livre é reservada, o set fica "completo".
create function public.antisets_reservar(p_set uuid, p_ordens integer[]) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog text := public.meu_cog();
  a public.antisets%rowtype;
  v_ordens integer[];
  v_feitas integer;
begin
  if v_cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found or a.status = 'cancelado' then raise exception 'set_inexistente' using errcode = 'P0001'; end if;
  if a.status <> 'aberto' then raise exception 'set_fechado' using errcode = 'P0001'; end if;
  v_ordens := array(select distinct o from unnest(coalesce(p_ordens, '{}'::integer[])) o where o is not null);
  if coalesce(array_length(v_ordens, 1), 0) not between 1 and 16 then raise exception 'escolha_vagas' using errcode = 'P0001'; end if;
  update public.antisets_vagas set cog = v_cog, reservado_em = now() where set_id = a.id and ordem = any (v_ordens) and cog is null;
  get diagnostics v_feitas = row_count;
  if v_feitas <> array_length(v_ordens, 1) then raise exception 'vaga_ocupada' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.antisets_vagas where set_id = a.id and cog is null) then
    update public.antisets set status = 'completo', updated_at = now() where id = a.id;
  end if;
end $$;

-- desistir de uma vaga própria (só enquanto o set está aberto). O responsável não larga a última vaga dele (cancela o set).
create function public.antisets_liberar(p_set uuid, p_ordem integer) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog text := public.meu_cog();
  a public.antisets%rowtype;
  v_dona text;
begin
  if v_cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found or a.status = 'cancelado' then raise exception 'set_inexistente' using errcode = 'P0001'; end if;
  if a.status <> 'aberto' then raise exception 'set_fechado' using errcode = 'P0001'; end if;
  select v.cog into v_dona from public.antisets_vagas v where v.set_id = a.id and v.ordem = p_ordem;
  if v_dona is null or lower(v_dona) <> lower(v_cog) then raise exception 'vaga_nao_e_sua' using errcode = 'P0001'; end if;
  if lower(a.cog) = lower(v_cog) and (select count(*) from public.antisets_vagas v where v.set_id = a.id and lower(v.cog) = lower(v_cog)) <= 1 then
    raise exception 'ultima_vaga_do_responsavel' using errcode = 'P0001';
  end if;
  update public.antisets_vagas set cog = null, reservado_em = null where set_id = a.id and ordem = p_ordem;
end $$;

create function public.antisets_favoritar(p_set uuid, p_ligado boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_cog text := public.meu_cog();
begin
  if v_cog is null then raise exception 'conta_inativa' using errcode = '42501'; end if;
  if p_ligado then
    insert into public.antisets_favoritos (set_id, cog) select a.id, v_cog from public.antisets a where a.id = p_set and a.status <> 'cancelado' on conflict do nothing;
  else
    delete from public.antisets_favoritos where set_id = p_set and lower(cog) = lower(v_cog);
  end if;
end $$;

-- cancelar: o responsável (só se ninguém mais reservou) ou a administradora
create function public.antisets_cancelar(p_set uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog text := public.meu_cog();
  a public.antisets%rowtype;
begin
  if v_cog is null and not public.is_admin() then raise exception 'conta_inativa' using errcode = '42501'; end if;
  select * into a from public.antisets where id = p_set for update;
  if not found or a.status = 'cancelado' then raise exception 'set_inexistente' using errcode = 'P0001'; end if;
  if not public.is_admin() then
    if lower(a.cog) <> lower(coalesce(v_cog, '')) then raise exception 'sem_permissao' using errcode = '42501'; end if;
    if exists (select 1 from public.antisets_vagas v where v.set_id = a.id and v.cog is not null and lower(v.cog) <> lower(a.cog)) then
      raise exception 'travado_por_claims' using errcode = 'P0001';
    end if;
  end if;
  update public.antisets set status = 'cancelado', updated_at = now() where id = a.id;
end $$;

-- administradora: encerrar (compra feita), reabrir ou cancelar
create function public.antisets_admin_status(p_set uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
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
  update public.antisets set status = p_status, updated_at = now() where id = a.id;
end $$;

revoke all on function public.antisets_mural(), public.antisets_criar(text, text, text, integer, jsonb, integer[], integer),
  public.antisets_editar(uuid, text, text, integer, integer, jsonb), public.antisets_reservar(uuid, integer[]), public.antisets_liberar(uuid, integer),
  public.antisets_favoritar(uuid, boolean), public.antisets_cancelar(uuid), public.antisets_admin_status(uuid, text) from public, anon, authenticated;
grant execute on function public.antisets_mural(), public.antisets_criar(text, text, text, integer, jsonb, integer[], integer),
  public.antisets_editar(uuid, text, text, integer, integer, jsonb), public.antisets_reservar(uuid, integer[]), public.antisets_liberar(uuid, integer),
  public.antisets_favoritar(uuid, boolean), public.antisets_cancelar(uuid), public.antisets_admin_status(uuid, text) to authenticated;

-- conferência: qualquer falha desfaz tudo
do $g$
declare t text;
begin
  foreach t in array array['antisets', 'antisets_vagas', 'antisets_favoritos'] loop
    if not (select c.relrowsecurity from pg_class c where c.oid = ('public.' || t)::regclass) then raise exception 'A segurança por linha não ficou ligada em %. Nada foi alterado.', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'SELECT') or has_table_privilege('anon', 'public.' || t, 'INSERT') or has_table_privilege('anon', 'public.' || t, 'UPDATE') or has_table_privilege('anon', 'public.' || t, 'DELETE') then
      raise exception 'O visitante tem permissão em %. Nada foi alterado.', t;
    end if;
    if has_table_privilege('authenticated', 'public.' || t, 'SELECT') or has_table_privilege('authenticated', 'public.' || t, 'INSERT') or has_table_privilege('authenticated', 'public.' || t, 'UPDATE') or has_table_privilege('authenticated', 'public.' || t, 'DELETE')
       or has_any_column_privilege('authenticated', 'public.' || t, 'SELECT') or has_any_column_privilege('authenticated', 'public.' || t, 'INSERT') or has_any_column_privilege('authenticated', 'public.' || t, 'UPDATE') then
      raise exception 'A conta logada tem acesso direto a %. Nada foi alterado.', t;
    end if;
  end loop;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%') <> 8 then
    raise exception 'As funções não ficaram como esperado. Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%'
             and (has_function_privilege('anon', p.oid, 'EXECUTE') or not has_function_privilege('authenticated', p.oid, 'EXECUTE') or not p.prosecdef)) then
    raise exception 'As permissões das funções não ficaram como esperado. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e 0 sets
select 'visitante sem acesso às tabelas' as conferencia,
  (not has_table_privilege('anon', 'public.antisets', 'SELECT') and not has_table_privilege('anon', 'public.antisets_vagas', 'SELECT') and not has_table_privilege('anon', 'public.antisets_favoritos', 'SELECT'))::text as resultado
union all select 'conta logada só pelas funções (sem acesso direto)',
  (not has_table_privilege('authenticated', 'public.antisets', 'SELECT') and not has_table_privilege('authenticated', 'public.antisets', 'INSERT') and not has_table_privilege('authenticated', 'public.antisets_vagas', 'UPDATE'))::text
union all select '8 funções criadas, visitante sem permissão de uso',
  ((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%' and not has_function_privilege('anon', p.oid, 'EXECUTE')) = 8)::text
union all select 'link do Mercari único por set vivo',
  (exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'antisets_anuncio_vivo'))::text
union all select 'sets na tabela (esperado 0)', (select count(*) from public.antisets)::text;
