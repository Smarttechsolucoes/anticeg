-- AntiBesties (/antibesties), etapa 1: perfil social, feed, comentários, salvos, avisos, denúncia, bloqueio e moderação.
-- Rode UMA vez no SQL Editor do Supabase, ANTES de publicar a página (sem isto, a área simplesmente não aparece para ninguém).
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) cria tabelas NOVAS (prefixo ab_), fechadas para qualquer acesso direto: o site só conversa com elas pelas funções abaixo;
--   2) cria as funções. Todas descobrem QUEM é a pessoa pelo login (meu_joiner_id()); ninguém escolhe em nome de quem fala;
--   3) ABRE PARA TODAS as joiners com conta ativa e cadastro completo (ab_config.acesso = 'todas'). Visitante não entra.
--      Para fechar na hora: aba Moderação, botão "Só administração";
--   4) cria o bucket PRIVADO 'antibesties' para as fotos (só quem tem acesso à área vê; cada uma só grava e apaga as próprias).
-- Nenhuma tabela, função ou regra existente é alterada. Para desfazer: antibesties_reverter.sql.
begin;

do $g$
begin
  if to_regprocedure('public.meu_joiner_id()') is null then raise exception 'A função meu_joiner_id() não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'A função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then raise exception 'O Storage do Supabase não foi encontrado. Nada foi alterado.'; end if;
  if exists (select 1 from storage.buckets where id = 'antibesties') then raise exception 'O bucket antibesties já existe. Nada foi alterado.'; end if;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname like 'ab\_%') then
    raise exception 'Já existe tabela ab_* (este script já foi aplicado?). Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ab\_%') then
    raise exception 'Já existe função ab_*. Nada foi alterado.';
  end if;
end $g$;

-- 1) tabelas --------------------------------------------------------------------------------------------------------------------

create table public.ab_config (
  id            boolean primary key default true check (id),
  acesso        text not null default 'admin' check (acesso in ('admin', 'grupo', 'todas')),
  regras        text not null check (char_length(regras) between 20 and 4000),
  atualizado_em timestamptz not null default now()
);
insert into public.ab_config (acesso, regras) values ('todas',
'☆ Respeito sempre: sem ofensa, preconceito, assédio ou exposição de outras pessoas.
☆ Sem venda, troca ou golpe no feed. Compras são pelos canais da antiCEG.
☆ Não publique dados pessoais, seus ou de outras pessoas: endereço, CPF, telefone, comprovantes.
☆ Poste só foto que você pode compartilhar. Nada de conteúdo adulto ou violento.
☆ Viu algo errado? Use Denunciar. A moderação pode ocultar publicações e suspender contas.');

create table public.ab_convidadas (
  joiner_id bigint primary key references public.joiners (id) on delete cascade,
  criado_em timestamptz not null default now()
);

create table public.ab_perfis (
  joiner_id        bigint primary key references public.joiners (id) on delete cascade,
  id               uuid not null unique default gen_random_uuid(),   -- o identificador que o site vê (o número do cadastro não sai do banco)
  apelido          text not null check (char_length(apelido) between 2 and 24),
  bio              text not null default '' check (char_length(bio) <= 280),
  foto             text,
  capa             text,
  grupos           text not null default '' check (char_length(grupos) <= 80),
  bias             text not null default '' check (char_length(bias) <= 40),
  wrecker          text not null default '' check (char_length(wrecker) <= 40),
  coleciona        text not null default '' check (char_length(coleciona) <= 140),
  instagram        text not null default '' check (instagram ~ '^[A-Za-z0-9._]{0,30}$'),
  x                text not null default '' check (x ~ '^[A-Za-z0-9_]{0,15}$'),
  tiktok           text not null default '' check (tiktok ~ '^[A-Za-z0-9._]{0,24}$'),
  aceitou_regras_em timestamptz not null default now(),
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now()
);
create unique index ab_perfis_apelido on public.ab_perfis (lower(apelido));

create table public.ab_publicacoes (
  id        uuid primary key default gen_random_uuid(),
  autor     bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  texto     text not null default '' check (char_length(texto) <= 1000),
  fotos     text[] not null default '{}' check (cardinality(fotos) <= 4),
  criado_em timestamptz not null default clock_timestamp(),
  oculto    boolean not null default false,
  check (char_length(texto) > 0 or cardinality(fotos) > 0)
);
create index ab_publicacoes_recentes on public.ab_publicacoes (criado_em desc);
create index ab_publicacoes_por_autor on public.ab_publicacoes (autor, criado_em desc);
create index ab_publicacoes_por_foto on public.ab_publicacoes using gin (fotos);

create table public.ab_comentarios (
  id         uuid primary key default gen_random_uuid(),
  publicacao uuid not null references public.ab_publicacoes (id) on delete cascade,
  autor      bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  pai        uuid references public.ab_comentarios (id) on delete cascade,
  texto      text not null check (char_length(texto) between 1 and 500),
  criado_em  timestamptz not null default clock_timestamp(),
  oculto     boolean not null default false
);
create index ab_comentarios_por_publicacao on public.ab_comentarios (publicacao, criado_em);
create index ab_comentarios_por_autor on public.ab_comentarios (autor, criado_em desc);

create table public.ab_curtidas (
  publicacao uuid not null references public.ab_publicacoes (id) on delete cascade,
  joiner_id  bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  criado_em  timestamptz not null default now(),
  primary key (publicacao, joiner_id)
);

create table public.ab_salvos (
  publicacao uuid not null references public.ab_publicacoes (id) on delete cascade,
  joiner_id  bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  criado_em  timestamptz not null default clock_timestamp(),
  primary key (publicacao, joiner_id)
);
create index ab_salvos_por_pessoa on public.ab_salvos (joiner_id, criado_em desc);

create table public.ab_bloqueios (
  joiner_id bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  bloqueado bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (joiner_id, bloqueado),
  check (joiner_id <> bloqueado)
);

create table public.ab_denuncias (
  id           bigint generated always as identity primary key,
  denunciante  bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  tipo         text not null check (tipo in ('publicacao', 'comentario', 'perfil')),
  alvo         uuid not null,
  motivo       text not null check (char_length(motivo) between 3 and 300),
  status       text not null default 'aberta' check (status in ('aberta', 'resolvida')),
  acao         text,
  criado_em    timestamptz not null default now(),
  resolvido_em timestamptz,
  unique (denunciante, tipo, alvo)
);
create index ab_denuncias_abertas on public.ab_denuncias (status, criado_em);

create table public.ab_suspensoes (
  joiner_id bigint primary key references public.joiners (id) on delete cascade,
  ate       timestamptz,            -- vazio = sem data para acabar
  motivo    text not null default '' check (char_length(motivo) <= 300),
  criado_em timestamptz not null default now()
);

create table public.ab_avisos (
  id         bigint generated always as identity primary key,
  para       bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  de         bigint not null references public.ab_perfis (joiner_id) on delete cascade,
  tipo       text not null check (tipo in ('curtida', 'comentario', 'resposta')),
  publicacao uuid not null references public.ab_publicacoes (id) on delete cascade,
  comentario uuid references public.ab_comentarios (id) on delete cascade,
  criado_em  timestamptz not null default clock_timestamp(),
  lido       boolean not null default false
);
create index ab_avisos_de_cada_uma on public.ab_avisos (para, criado_em desc);
-- curtir, descurtir e curtir de novo não repete o aviso
create unique index ab_avisos_uma_curtida on public.ab_avisos (para, de, publicacao) where tipo = 'curtida';

do $g$
declare t text;
begin
  foreach t in array array['ab_config','ab_convidadas','ab_perfis','ab_publicacoes','ab_comentarios','ab_curtidas','ab_salvos','ab_bloqueios','ab_denuncias','ab_suspensoes','ab_avisos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public, authenticated', t);
  end loop;
end $g$;

-- 2) funções internas (o site não chama) -------------------------------------------------------------------------------------------

-- a pessoa logada pode entrar na área? (conta ativa com cadastro completo, não bloqueada, e dentro da fase de abertura)
create function public.ab_pode_entrar() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.joiners j, public.ab_config c
    where j.id = public.meu_joiner_id() and coalesce(j.bloqueado, false) = false
      and (public.is_admin() or c.acesso = 'todas'
           or (c.acesso = 'grupo' and exists (select 1 from public.ab_convidadas g where g.joiner_id = j.id)))
  )
$$;

-- quem sou eu, para ler: precisa de acesso e de perfil criado (o perfil é criado aceitando as regras)
create function public.ab_eu() returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.meu_joiner_id();
begin
  if v is null or not public.ab_pode_entrar() then raise exception 'sem_acesso' using errcode = '42501'; end if;
  if not exists (select 1 from public.ab_perfis p where p.joiner_id = v) then raise exception 'sem_perfil' using errcode = 'P0001'; end if;
  return v;
end $$;

create function public.ab_suspensa(p_joiner bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ab_suspensoes s where s.joiner_id = p_joiner and (s.ate is null or s.ate > now()))
$$;

-- quem sou eu, para escrever: o mesmo, e sem suspensão
create function public.ab_eu_escrevo() returns bigint language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  if public.ab_suspensa(v) then raise exception 'suspensa' using errcode = 'P0001'; end if;
  return v;
end $$;

create function public.ab_bloqueio_entre(a bigint, b bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ab_bloqueios k where (k.joiner_id = a and k.bloqueado = b) or (k.joiner_id = b and k.bloqueado = a))
$$;

create function public.ab_e_admin(p_joiner bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.contas_joiner c join public.admin_roles r on r.user_id = c.user_id where c.joiner_id = p_joiner)
$$;

-- o que os outros veem de uma autora: nunca o @, o nome, o e-mail nem o número do cadastro
create function public.ab_autora(p_joiner bigint) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'apelido', p.apelido, 'foto', p.foto, 'foto_site', j.foto_perfil, 'gom', public.ab_e_admin(p.joiner_id))
  from public.ab_perfis p join public.joiners j on j.id = p.joiner_id where p.joiner_id = p_joiner
$$;

create function public.ab_vejo_publicacao(p_eu bigint, p_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.ab_publicacoes x where x.id = p_id
      and (not x.oculto or x.autor = p_eu or public.is_admin()) and not public.ab_bloqueio_entre(p_eu, x.autor))
$$;

create function public.ab_publicacao_json(p_eu bigint, p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', x.id, 'autora', public.ab_autora(x.autor), 'texto', x.texto, 'fotos', to_jsonb(x.fotos), 'criado', x.criado_em,
    'oculta', x.oculto, 'minha', x.autor = p_eu,
    'curtidas', (select count(*) from public.ab_curtidas c where c.publicacao = x.id),
    'curti', exists (select 1 from public.ab_curtidas c where c.publicacao = x.id and c.joiner_id = p_eu),
    'salvei', exists (select 1 from public.ab_salvos s where s.publicacao = x.id and s.joiner_id = p_eu),
    'comentarios', (select count(*) from public.ab_comentarios m where m.publicacao = x.id and not m.oculto and not public.ab_bloqueio_entre(p_eu, m.autor)))
  from public.ab_publicacoes x where x.id = p_id
$$;

-- 3) funções do site --------------------------------------------------------------------------------------------------------------

-- o que a tela precisa ao abrir. Quem não tem acesso recebe só {"pode": false}.
create function public.ab_estado() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.meu_joiner_id(); v_adm boolean := public.is_admin(); r jsonb;
begin
  if not public.ab_pode_entrar() then
    return jsonb_build_object('pode', false, 'admin', v_adm);
  end if;
  select jsonb_build_object(
    'pode', true, 'admin', v_adm, 'acesso', c.acesso, 'regras', c.regras,
    'nome_sugerido', left(coalesce(nullif(btrim(j.nome_site), ''), ''), 24), 'foto_site', j.foto_perfil,
    'suspensa', public.ab_suspensa(v),
    'suspensa_ate', (select s.ate from public.ab_suspensoes s where s.joiner_id = v and (s.ate is null or s.ate > now())),
    'avisos_novos', (select count(*) from public.ab_avisos a where a.para = v and not a.lido and not public.ab_bloqueio_entre(v, a.de)),
    'perfil', (select jsonb_build_object('id', p.id, 'apelido', p.apelido, 'bio', p.bio, 'foto', p.foto, 'capa', p.capa, 'grupos', p.grupos,
                 'bias', p.bias, 'wrecker', p.wrecker, 'coleciona', p.coleciona, 'instagram', p.instagram, 'x', p.x, 'tiktok', p.tiktok)
               from public.ab_perfis p where p.joiner_id = v))
  into r from public.joiners j, public.ab_config c where j.id = v;
  return r;
end $$;

-- a foto informada tem de estar na pasta da própria pessoa e existir de verdade
create function public.ab_foto_minha(p_caminho text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_caminho ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}\.jpg$' and p_caminho !~ '\.\.'
     and split_part(p_caminho, '/', 1) = (select auth.uid())::text
     and exists (select 1 from storage.objects o where o.bucket_id = 'antibesties' and o.name = p_caminho)
$$;

-- quem vê cada foto: a administração; e, dentro da área, a própria pessoa ou todas quando a foto está em uso (publicação no ar, perfil ou capa).
-- Foto de publicação ocultada, ou enviada e ainda não publicada, não aparece para as outras nem listando o bucket.
create function public.ab_foto_visivel(p_nome text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (public.ab_pode_entrar() and (
       split_part(p_nome, '/', 1) = (select auth.uid())::text
    or exists (select 1 from public.ab_publicacoes x where x.fotos @> array[p_nome] and not x.oculto)
    or exists (select 1 from public.ab_perfis a where a.foto = p_nome or a.capa = p_nome)))
$$;

-- foto de publicação ocultada fica guardada para a moderação: a autora não apaga o arquivo
create function public.ab_foto_retida(p_nome text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ab_publicacoes x where x.fotos @> array[p_nome] and x.oculto)
$$;

create function public.ab_salvar_perfil(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v bigint := public.meu_joiner_id();
  v_antigo public.ab_perfis%rowtype;
  v_apelido text := btrim(regexp_replace(coalesce(p->>'apelido', ''), '\s+', ' ', 'g'));
  v_foto text := nullif(p->>'foto', '');
  v_capa text := nullif(p->>'capa', '');
  v_ig text := regexp_replace(btrim(coalesce(p->>'instagram', '')), '^@', '');
  v_x  text := regexp_replace(btrim(coalesce(p->>'x', '')), '^@', '');
  v_tt text := regexp_replace(btrim(coalesce(p->>'tiktok', '')), '^@', '');
begin
  if v is null or not public.ab_pode_entrar() then raise exception 'sem_acesso' using errcode = '42501'; end if;
  if public.ab_suspensa(v) then raise exception 'suspensa' using errcode = 'P0001'; end if;
  select * into v_antigo from public.ab_perfis a where a.joiner_id = v;
  if v_antigo.joiner_id is null and coalesce(p->>'aceito', '') <> 'true' then raise exception 'aceite_necessario' using errcode = 'P0001'; end if;
  if char_length(v_apelido) not between 2 and 24 or v_apelido ~ '[<>@]' then raise exception 'apelido_invalido' using errcode = 'P0001'; end if;
  if not public.is_admin() and lower(regexp_replace(v_apelido, '[^A-Za-z]', '', 'g')) ~ '(anticeg|antigom|antibestie|^gom$|admin|moderad)' then
    raise exception 'apelido_reservado' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.ab_perfis a where lower(a.apelido) = lower(v_apelido) and a.joiner_id <> v) then
    raise exception 'apelido_em_uso' using errcode = 'P0001';
  end if;
  if v_ig !~ '^[A-Za-z0-9._]{0,30}$' or v_x !~ '^[A-Za-z0-9_]{0,15}$' or v_tt !~ '^[A-Za-z0-9._]{0,24}$' then
    raise exception 'rede_invalida' using errcode = 'P0001';
  end if;
  if (v_foto is not null and v_foto is distinct from v_antigo.foto and not public.ab_foto_minha(v_foto))
     or (v_capa is not null and v_capa is distinct from v_antigo.capa and not public.ab_foto_minha(v_capa)) then
    raise exception 'foto_invalida' using errcode = 'P0001';
  end if;
  insert into public.ab_perfis as a (joiner_id, apelido, bio, foto, capa, grupos, bias, wrecker, coleciona, instagram, x, tiktok)
  values (v, v_apelido, left(btrim(coalesce(p->>'bio', '')), 280), v_foto, v_capa,
          left(btrim(coalesce(p->>'grupos', '')), 80), left(btrim(coalesce(p->>'bias', '')), 40), left(btrim(coalesce(p->>'wrecker', '')), 40),
          left(btrim(coalesce(p->>'coleciona', '')), 140), v_ig, v_x, v_tt)
  on conflict (joiner_id) do update set apelido = excluded.apelido, bio = excluded.bio, foto = excluded.foto, capa = excluded.capa,
    grupos = excluded.grupos, bias = excluded.bias, wrecker = excluded.wrecker, coleciona = excluded.coleciona,
    instagram = excluded.instagram, x = excluded.x, tiktok = excluded.tiktok, atualizado_em = now();
  return public.ab_estado()->'perfil';
end $$;

-- perfil de outra pessoa (ou o meu, como as outras veem)
create function public.ab_perfil(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu(); q public.ab_perfis%rowtype;
begin
  select * into q from public.ab_perfis a where a.id = p_id;
  if q.joiner_id is null then raise exception 'perfil_indisponivel' using errcode = 'P0001'; end if;
  -- quem me bloqueou não aparece para mim; quem eu bloqueei aparece só para eu poder desbloquear
  if exists (select 1 from public.ab_bloqueios k where k.joiner_id = q.joiner_id and k.bloqueado = v) then raise exception 'perfil_indisponivel' using errcode = 'P0001'; end if;
  if exists (select 1 from public.ab_bloqueios k where k.joiner_id = v and k.bloqueado = q.joiner_id) then
    return jsonb_build_object('id', q.id, 'apelido', q.apelido, 'eu_bloqueei', true, 'meu', false);
  end if;
  return public.ab_autora(q.joiner_id) || jsonb_build_object('bio', q.bio, 'capa', q.capa, 'grupos', q.grupos, 'bias', q.bias, 'wrecker', q.wrecker,
    'coleciona', q.coleciona, 'instagram', q.instagram, 'x', q.x, 'tiktok', q.tiktok, 'desde', q.criado_em, 'meu', q.joiner_id = v, 'eu_bloqueei', false,
    'publicacoes', (select count(*) from public.ab_publicacoes x where x.autor = q.joiner_id and not x.oculto));
end $$;

-- o feed: do mais novo para o mais antigo, de 20 em 20 (p_antes = data do último que já apareceu)
create function public.ab_feed(p_modo text default 'todas', p_antes timestamptz default null, p_perfil uuid default null, p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu(); r jsonb;
begin
  select coalesce(jsonb_agg(public.ab_publicacao_json(v, t.id) || jsonb_build_object('ordem', t.ordem) order by t.ordem desc), '[]'::jsonb) into r
  from (
    select x.id, case when p_modo = 'salvos' then s.criado_em else x.criado_em end as ordem
    from public.ab_publicacoes x
    left join public.ab_salvos s on s.publicacao = x.id and s.joiner_id = v
    where (not x.oculto or x.autor = v)
      and not public.ab_bloqueio_entre(v, x.autor)
      and (p_modo <> 'salvos' or s.joiner_id is not null)
      and (p_modo <> 'perfil' or x.autor = (select a.joiner_id from public.ab_perfis a where a.id = p_perfil))
      and (p_modo <> 'uma' or x.id = p_id)
      and (p_antes is null or (case when p_modo = 'salvos' then s.criado_em else x.criado_em end) < p_antes)
    order by ordem desc
    limit 20
  ) t;
  return r;
end $$;

create function public.ab_publicar(p_texto text, p_fotos text[] default '{}') returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v bigint := public.ab_eu_escrevo();
  v_texto text := btrim(coalesce(p_texto, ''));
  v_fotos text[] := coalesce(p_fotos, '{}');
  v_id uuid;
  f text;
begin
  if char_length(v_texto) > 1000 then raise exception 'texto_longo' using errcode = 'P0001'; end if;
  if v_texto = '' and cardinality(v_fotos) = 0 then raise exception 'vazia' using errcode = 'P0001'; end if;
  if cardinality(v_fotos) > 4 then raise exception 'muitas_fotos' using errcode = 'P0001'; end if;
  foreach f in array v_fotos loop
    if not coalesce(public.ab_foto_minha(f), false) then raise exception 'foto_invalida' using errcode = 'P0001'; end if;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('ab_escrita:' || v::text, 0));   -- duas abas ao mesmo tempo não furam o limite
  if (select count(*) from public.ab_publicacoes x where x.autor = v and x.criado_em > now() - interval '24 hours') >= 20 then
    raise exception 'limite_publicacoes' using errcode = 'P0001';
  end if;
  if v_texto <> '' and exists (select 1 from public.ab_publicacoes x where x.autor = v and x.texto = v_texto and x.criado_em > now() - interval '10 minutes') then
    raise exception 'repetida' using errcode = 'P0001';
  end if;
  insert into public.ab_publicacoes (autor, texto, fotos) values (v, v_texto, v_fotos) returning id into v_id;
  return public.ab_publicacao_json(v, v_id);
end $$;

-- apagar a própria publicação (leva junto comentários, curtidas, salvos e avisos). Devolve as fotos para o site apagar os arquivos.
create function public.ab_apagar_publicacao(p_id uuid) returns text[] language plpgsql security definer set search_path = '' as $$
declare v bigint := public.ab_eu(); v_fotos text[];
begin
  -- publicação oculta pela moderação fica guardada para análise
  delete from public.ab_publicacoes x where x.id = p_id and x.autor = v and not x.oculto returning x.fotos into v_fotos;
  if not found then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  return v_fotos;
end $$;

create function public.ab_curtir(p_id uuid, p_sim boolean) returns integer language plpgsql security definer set search_path = '' as $$
declare v bigint := public.ab_eu_escrevo(); v_dona bigint;
begin
  if not public.ab_vejo_publicacao(v, p_id) then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  select x.autor into v_dona from public.ab_publicacoes x where x.id = p_id;
  if p_sim then
    insert into public.ab_curtidas (publicacao, joiner_id) values (p_id, v) on conflict do nothing;
    if found and v_dona <> v then
      insert into public.ab_avisos (para, de, tipo, publicacao) values (v_dona, v, 'curtida', p_id) on conflict do nothing;
    end if;
  else
    delete from public.ab_curtidas c where c.publicacao = p_id and c.joiner_id = v;
  end if;
  return (select count(*) from public.ab_curtidas c where c.publicacao = p_id);
end $$;

create function public.ab_salvar(p_id uuid, p_sim boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  if p_sim then
    if not public.ab_vejo_publicacao(v, p_id) then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
    insert into public.ab_salvos (publicacao, joiner_id) values (p_id, v) on conflict do nothing;
  else
    delete from public.ab_salvos s where s.publicacao = p_id and s.joiner_id = v;
  end if;
  return p_sim;
end $$;

create function public.ab_comentarios_de(p_publicacao uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  if not public.ab_vejo_publicacao(v, p_publicacao) then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.id, 'pai', m.pai, 'autora', public.ab_autora(m.autor), 'texto', m.texto, 'criado', m.criado_em, 'meu', m.autor = v) order by m.criado_em)
    from (select * from public.ab_comentarios c where c.publicacao = p_publicacao and not c.oculto and not public.ab_bloqueio_entre(v, c.autor)
          order by c.criado_em limit 300) m), '[]'::jsonb);
end $$;

create function public.ab_comentar(p_publicacao uuid, p_texto text, p_pai uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v bigint := public.ab_eu_escrevo();
  v_texto text := btrim(coalesce(p_texto, ''));
  v_dona bigint; v_pai public.ab_comentarios%rowtype; v_id uuid;
begin
  if char_length(v_texto) not between 1 and 500 then raise exception 'comentario_invalido' using errcode = 'P0001'; end if;
  if not public.ab_vejo_publicacao(v, p_publicacao) then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  if p_pai is not null then
    select * into v_pai from public.ab_comentarios c where c.id = p_pai and c.publicacao = p_publicacao and not c.oculto;
    if v_pai.id is null or public.ab_bloqueio_entre(v, v_pai.autor) then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ab_escrita:' || v::text, 0));
  if (select count(*) from public.ab_comentarios c where c.autor = v and c.criado_em > now() - interval '1 hour') >= 40 then
    raise exception 'limite_comentarios' using errcode = 'P0001';
  end if;
  -- a resposta de uma resposta fica na mesma conversa (um nível só)
  insert into public.ab_comentarios (publicacao, autor, pai, texto) values (p_publicacao, v, coalesce(v_pai.pai, v_pai.id), v_texto) returning id into v_id;
  select x.autor into v_dona from public.ab_publicacoes x where x.id = p_publicacao;
  if v_pai.id is not null and v_pai.autor <> v then
    insert into public.ab_avisos (para, de, tipo, publicacao, comentario) values (v_pai.autor, v, 'resposta', p_publicacao, v_id);
  end if;
  if v_dona <> v and v_dona is distinct from v_pai.autor then
    insert into public.ab_avisos (para, de, tipo, publicacao, comentario) values (v_dona, v, 'comentario', p_publicacao, v_id);
  end if;
  return v_id;
end $$;

create function public.ab_apagar_comentario(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  delete from public.ab_comentarios c where c.id = p_id and c.autor = v and not c.oculto;
  if not found then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  return true;
end $$;

-- denunciar. Com 3 pessoas diferentes, a publicação ou o comentário sai do ar até a moderação olhar.
create function public.ab_denunciar(p_tipo text, p_alvo uuid, p_motivo text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v bigint := public.ab_eu(); v_motivo text := btrim(coalesce(p_motivo, '')); v_dona bigint;
begin
  if char_length(v_motivo) not between 3 and 300 then raise exception 'motivo_invalido' using errcode = 'P0001'; end if;
  if p_tipo = 'publicacao' then select x.autor into v_dona from public.ab_publicacoes x where x.id = p_alvo;
  elsif p_tipo = 'comentario' then select c.autor into v_dona from public.ab_comentarios c where c.id = p_alvo;
  elsif p_tipo = 'perfil' then select a.joiner_id into v_dona from public.ab_perfis a where a.id = p_alvo;
  else raise exception 'nao_encontrada' using errcode = 'P0001';
  end if;
  if v_dona is null or v_dona = v then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  if (select count(*) from public.ab_denuncias d where d.denunciante = v and d.criado_em > now() - interval '24 hours') >= 20 then
    raise exception 'limite_denuncias' using errcode = 'P0001';
  end if;
  insert into public.ab_denuncias (denunciante, tipo, alvo, motivo) values (v, p_tipo, p_alvo, v_motivo) on conflict (denunciante, tipo, alvo) do nothing;
  if not public.ab_e_admin(v_dona) and (select count(*) from public.ab_denuncias d where d.tipo = p_tipo and d.alvo = p_alvo and d.status = 'aberta') >= 3 then
    if p_tipo = 'publicacao' then update public.ab_publicacoes set oculto = true where id = p_alvo;
    elsif p_tipo = 'comentario' then update public.ab_comentarios set oculto = true where id = p_alvo;
    end if;
  end if;
  return true;
end $$;

create function public.ab_bloquear(p_perfil uuid, p_sim boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare v bigint := public.ab_eu(); v_outra bigint;
begin
  select a.joiner_id into v_outra from public.ab_perfis a where a.id = p_perfil;
  if v_outra is null or v_outra = v then raise exception 'perfil_indisponivel' using errcode = 'P0001'; end if;
  if p_sim then
    if public.ab_e_admin(v_outra) then raise exception 'bloqueio_da_moderacao' using errcode = 'P0001'; end if;
    insert into public.ab_bloqueios (joiner_id, bloqueado) values (v, v_outra) on conflict do nothing;
  else
    delete from public.ab_bloqueios k where k.joiner_id = v and k.bloqueado = v_outra;
  end if;
  return p_sim;
end $$;

create function public.ab_bloqueadas() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'apelido', a.apelido) order by lower(a.apelido))
    from public.ab_bloqueios k join public.ab_perfis a on a.joiner_id = k.bloqueado where k.joiner_id = v), '[]'::jsonb);
end $$;

create function public.ab_meus_avisos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'de', public.ab_autora(a.de), 'publicacao', a.publicacao, 'criado', a.criado_em, 'lido', a.lido,
             'trecho', left(coalesce(m.texto, x.texto), 80)) order by a.criado_em desc)
    from (select * from public.ab_avisos z where z.para = v and not public.ab_bloqueio_entre(v, z.de) order by z.criado_em desc limit 50) a
    join public.ab_publicacoes x on x.id = a.publicacao and (not x.oculto or x.autor = v)
    left join public.ab_comentarios m on m.id = a.comentario
    where m.id is null or not m.oculto), '[]'::jsonb);
end $$;

create function public.ab_avisos_lidos() returns boolean language plpgsql security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  update public.ab_avisos set lido = true where para = v and not lido;
  return true;
end $$;

-- 4) moderação (só administradora) ------------------------------------------------------------------------------------------------

create function public.ab_exigir_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'somente_admin' using errcode = '42501'; end if;
end $$;

create function public.ab_admin_painel() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ab_exigir_admin();
  return (select jsonb_build_object(
    'acesso', c.acesso, 'regras', c.regras,
    'numeros', jsonb_build_object('perfis', (select count(*) from public.ab_perfis), 'publicacoes', (select count(*) from public.ab_publicacoes),
                                  'comentarios', (select count(*) from public.ab_comentarios)),
    'convidadas', coalesce((select jsonb_agg(jsonb_build_object('cog', j.cog, 'apelido', p.apelido) order by lower(j.cog))
                    from public.ab_convidadas g join public.joiners j on j.id = g.joiner_id left join public.ab_perfis p on p.joiner_id = g.joiner_id), '[]'::jsonb),
    'suspensas', coalesce((select jsonb_agg(jsonb_build_object('perfil', p.id, 'cog', j.cog, 'apelido', p.apelido, 'ate', s.ate, 'motivo', s.motivo) order by s.criado_em desc)
                    from public.ab_suspensoes s join public.joiners j on j.id = s.joiner_id left join public.ab_perfis p on p.joiner_id = s.joiner_id
                    where s.ate is null or s.ate > now()), '[]'::jsonb),
    'denuncias', coalesce((select jsonb_agg(d.obj order by d.primeira) from (
        select min(n.criado_em) as primeira, jsonb_build_object(
          'tipo', n.tipo, 'alvo', n.alvo, 'quantas', count(*), 'motivos', jsonb_agg(n.motivo order by n.criado_em),
          'texto', max(coalesce(x.texto, m.texto, pf.bio)), 'fotos', coalesce((select to_jsonb(y.fotos) from public.ab_publicacoes y where y.id = n.alvo), '[]'::jsonb),
          'oculto', bool_or(coalesce(x.oculto, m.oculto, false)),
          'perfil', max(a.id::text), 'apelido', max(a.apelido), 'cog', max(j.cog)) as obj
        from public.ab_denuncias n
        left join public.ab_publicacoes x on n.tipo = 'publicacao' and x.id = n.alvo
        left join public.ab_comentarios m on n.tipo = 'comentario' and m.id = n.alvo
        left join public.ab_perfis pf on n.tipo = 'perfil' and pf.id = n.alvo
        left join public.ab_perfis a on a.joiner_id = coalesce(x.autor, m.autor, pf.joiner_id)
        left join public.joiners j on j.id = a.joiner_id
        where n.status = 'aberta'
        group by n.tipo, n.alvo) d), '[]'::jsonb))
    from public.ab_config c);
end $$;

-- ocultar / restaurar / ignorar (mantém como está). Em todos os casos as denúncias daquele alvo ficam resolvidas.
create function public.ab_admin_moderar(p_tipo text, p_alvo uuid, p_acao text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.ab_exigir_admin();
  if p_acao not in ('ocultar', 'restaurar', 'ignorar') then raise exception 'nao_encontrada' using errcode = 'P0001'; end if;
  if p_acao <> 'ignorar' then
    if p_tipo = 'publicacao' then update public.ab_publicacoes set oculto = (p_acao = 'ocultar') where id = p_alvo;
    elsif p_tipo = 'comentario' then update public.ab_comentarios set oculto = (p_acao = 'ocultar') where id = p_alvo;
    elsif p_tipo = 'perfil' and p_acao = 'ocultar' then update public.ab_perfis set bio = '', foto = null, capa = null, atualizado_em = now() where id = p_alvo;
    end if;
  end if;
  update public.ab_denuncias set status = 'resolvida', acao = p_acao, resolvido_em = now() where tipo = p_tipo and alvo = p_alvo and status = 'aberta';
  return true;
end $$;

-- suspender (não publica, não comenta, não curte). p_dias: 0 tira a suspensão; vazio = sem data para acabar.
create function public.ab_admin_suspender(p_perfil uuid, p_dias integer, p_motivo text default '') returns boolean language plpgsql security definer set search_path = '' as $$
declare v_alvo bigint;
begin
  perform public.ab_exigir_admin();
  select a.joiner_id into v_alvo from public.ab_perfis a where a.id = p_perfil;
  if v_alvo is null then raise exception 'perfil_indisponivel' using errcode = 'P0001'; end if;
  if p_dias = 0 then
    delete from public.ab_suspensoes where joiner_id = v_alvo;
  else
    if public.ab_e_admin(v_alvo) then raise exception 'somente_admin' using errcode = '42501'; end if;
    insert into public.ab_suspensoes (joiner_id, ate, motivo) values (v_alvo, case when p_dias is null then null else now() + make_interval(days => least(greatest(p_dias, 1), 3650)) end, left(btrim(coalesce(p_motivo, '')), 300))
    on conflict (joiner_id) do update set ate = excluded.ate, motivo = excluded.motivo, criado_em = now();
  end if;
  return true;
end $$;

create function public.ab_admin_config(p_acesso text, p_regras text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.ab_exigir_admin();
  update public.ab_config set acesso = coalesce(p_acesso, acesso), regras = coalesce(nullif(btrim(p_regras), ''), regras), atualizado_em = now() where id;
  return true;
end $$;

create function public.ab_admin_convidar(p_cog text, p_sim boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_quantos integer; v_cog text := lower(regexp_replace(btrim(coalesce(p_cog, '')), '^@', ''));
begin
  perform public.ab_exigir_admin();
  select count(*), min(j.id) into v_quantos, v_id from public.joiners j where lower(j.cog) = v_cog;
  if v_quantos <> 1 then raise exception 'arroba_nao_encontrada' using errcode = 'P0001'; end if;
  if p_sim then insert into public.ab_convidadas (joiner_id) values (v_id) on conflict do nothing;
  else delete from public.ab_convidadas where joiner_id = v_id;
  end if;
  return true;
end $$;

-- quem pode chamar o quê: as internas, ninguém pelo site (menos as três que as regras das fotos usam)
do $g$
declare f record;
  v_do_site text[] := array['ab_pode_entrar','ab_foto_visivel','ab_foto_retida','ab_estado','ab_salvar_perfil','ab_perfil','ab_feed','ab_publicar','ab_apagar_publicacao','ab_curtir','ab_salvar',
    'ab_comentarios_de','ab_comentar','ab_apagar_comentario','ab_denunciar','ab_bloquear','ab_bloqueadas','ab_meus_avisos','ab_avisos_lidos',
    'ab_admin_painel','ab_admin_moderar','ab_admin_suspender','ab_admin_config','ab_admin_convidar'];
begin
  for f in select p.proname, p.oid::regprocedure as assinatura from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'ab\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.assinatura);
    if f.proname = any (v_do_site) then execute format('grant execute on function %s to authenticated', f.assinatura); end if;
  end loop;
end $g$;

-- 5) fotos: bucket privado -----------------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('antibesties', 'antibesties', false, 3145728, array['image/jpeg']);

create policy ab_fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'antibesties' and public.ab_foto_visivel(name));
create policy ab_fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'antibesties' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.ab_pode_entrar()));
create policy ab_fotos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'antibesties' and (storage.foldername(name))[1] = (select auth.uid())::text and not public.ab_foto_retida(name));

-- cercas: mesmo que exista (ou venha a existir) uma regra ampla para "qualquer conta logada" no Storage, ela não abre este bucket.
-- Para os outros buckets as cercas não mudam nada.
create policy ab_cerca_visitante on storage.objects as restrictive for all to anon
  using (bucket_id <> 'antibesties') with check (bucket_id <> 'antibesties');
create policy ab_cerca_ver on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'antibesties' or public.ab_foto_visivel(name));
create policy ab_cerca_enviar on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'antibesties' or ((storage.foldername(name))[1] = (select auth.uid())::text and (select public.ab_pode_entrar())));
create policy ab_cerca_mudar on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'antibesties') with check (bucket_id <> 'antibesties');
create policy ab_cerca_apagar on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'antibesties' or ((storage.foldername(name))[1] = (select auth.uid())::text and not public.ab_foto_retida(name)));

-- conferência: qualquer falha desfaz tudo
do $g$
declare t text;
begin
  foreach t in array array['ab_config','ab_convidadas','ab_perfis','ab_publicacoes','ab_comentarios','ab_curtidas','ab_salvos','ab_bloqueios','ab_denuncias','ab_suspensoes','ab_avisos'] loop
    if not (select c.relrowsecurity from pg_class c where c.oid = ('public.' || t)::regclass) then raise exception 'Segurança por linha desligada em %. Nada foi alterado.', t; end if;
    if has_any_column_privilege('anon', 'public.' || t, 'SELECT') or has_any_column_privilege('anon', 'public.' || t, 'INSERT')
       or has_any_column_privilege('authenticated', 'public.' || t, 'SELECT') or has_any_column_privilege('authenticated', 'public.' || t, 'INSERT')
       or has_any_column_privilege('authenticated', 'public.' || t, 'UPDATE') or has_table_privilege('authenticated', 'public.' || t, 'DELETE') then
      raise exception 'A tabela % ficou acessível direto pelo site. Nada foi alterado.', t;
    end if;
  end loop;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ab\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')) then
    raise exception 'O visitante consegue chamar alguma função ab_*. Nada foi alterado.';
  end if;
  if has_function_privilege('authenticated', 'public.ab_autora(bigint)', 'EXECUTE') or has_function_privilege('authenticated', 'public.ab_publicacao_json(bigint, uuid)', 'EXECUTE') then
    raise exception 'Uma função interna ficou aberta. Nada foi alterado.';
  end if;
  if (select acesso from public.ab_config) <> 'todas' then raise exception 'A fase não ficou como esperado. Nada foi alterado.'; end if;
  if not exists (select 1 from storage.buckets where id = 'antibesties' and not public) then raise exception 'O bucket não ficou privado. Nada foi alterado.'; end if;
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'ab\_%') <> 8 then
    raise exception 'As regras das fotos não ficaram como esperado. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e 0 perfis
select 'aberta para todas as joiners com conta ativa' as conferencia, ((select acesso from public.ab_config) = 'todas')::text as resultado
union all select 'tabelas sem acesso direto', (not has_any_column_privilege('authenticated', 'public.ab_perfis', 'SELECT') and not has_any_column_privilege('anon', 'public.ab_publicacoes', 'SELECT'))::text
union all select 'visitante não chama as funções', (not has_function_privilege('anon', 'public.ab_estado()', 'EXECUTE'))::text
union all select 'bucket de fotos privado', (exists (select 1 from storage.buckets where id = 'antibesties' and not public))::text
union all select 'perfis criados (esperado 0)', (select count(*) from public.ab_perfis)::text;
