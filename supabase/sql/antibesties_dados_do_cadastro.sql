-- AntiBesties: nome, @ e foto passam a vir do cadastro que a comunidade já usa (nada para preencher de novo).
-- Pré-requisito: antibesties.sql já aplicado. Rode UMA vez no SQL Editor do Supabase.
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) o nome que aparece é o "nome do site" do cadastro (ou o @, para quem não tem); o @ e a foto também vêm do cadastro.
--      Quem mudar no Meu Perfil muda na AntiBesties na hora;
--   2) o apelido separado deixa de ser usado (a coluna fica, sem obrigação e sem a regra de não repetir);
--   3) para entrar, basta aceitar as regras. Bio, capa, bias e redes continuam opcionais.
-- Nome civil, e-mail, telefone, endereço e CPF continuam sem aparecer. Nenhum dado do cadastro é alterado.
begin;

do $g$
begin
  if to_regclass('public.ab_perfis') is null or to_regprocedure('public.ab_autora(bigint)') is null then raise exception 'Rode antes o antibesties.sql. Nada foi alterado.'; end if;
  if to_regprocedure('public.ab_nome(bigint)') is not null then raise exception 'Este script já foi aplicado. Nada foi alterado.'; end if;
end $g$;

alter table public.ab_perfis alter column apelido drop not null;
drop index public.ab_perfis_apelido;

-- o nome de cada uma, como a comunidade já vê. Quem não é da administração e escreveu um nome que se passa por ela aparece pelo @.
create function public.ab_nome(p_joiner bigint) returns text language sql stable security definer set search_path = '' as $$
  select case when not public.ab_e_admin(j.id) and lower(regexp_replace(coalesce(j.nome_site, ''), '[^A-Za-z]', '', 'g')) ~ '(anticeg|antigom|antibestie|^gom$|admin|moderad)'
              then j.cog else coalesce(nullif(btrim(j.nome_site), ''), j.cog) end
  from public.joiners j where j.id = p_joiner
$$;
revoke all on function public.ab_nome(bigint) from public, anon, authenticated;

create or replace function public.ab_autora(p_joiner bigint) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'apelido', public.ab_nome(p.joiner_id), 'arroba', j.cog, 'foto_site', j.foto_perfil, 'gom', public.ab_e_admin(p.joiner_id))
  from public.ab_perfis p join public.joiners j on j.id = p.joiner_id where p.joiner_id = p_joiner
$$;

create or replace function public.ab_estado() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.meu_joiner_id(); v_adm boolean := public.is_admin(); r jsonb;
begin
  if not public.ab_pode_entrar() then
    return jsonb_build_object('pode', false, 'admin', v_adm);
  end if;
  select jsonb_build_object(
    'pode', true, 'admin', v_adm, 'acesso', c.acesso, 'regras', c.regras,
    'eu', jsonb_build_object('apelido', public.ab_nome(v), 'arroba', j.cog, 'foto_site', j.foto_perfil),
    'nome_sugerido', public.ab_nome(v), 'foto_site', j.foto_perfil,
    'suspensa', public.ab_suspensa(v),
    'suspensa_ate', (select s.ate from public.ab_suspensoes s where s.joiner_id = v and (s.ate is null or s.ate > now())),
    'avisos_novos', (select count(*) from public.ab_avisos a where a.para = v and not a.lido and not public.ab_bloqueio_entre(v, a.de)),
    'perfil', (select jsonb_build_object('id', p.id, 'apelido', public.ab_nome(v), 'arroba', j.cog, 'bio', p.bio, 'capa', p.capa, 'grupos', p.grupos,
                 'bias', p.bias, 'wrecker', p.wrecker, 'coleciona', p.coleciona, 'instagram', p.instagram, 'x', p.x, 'tiktok', p.tiktok)
               from public.ab_perfis p where p.joiner_id = v))
  into r from public.joiners j, public.ab_config c where j.id = v;
  return r;
end $$;

create or replace function public.ab_salvar_perfil(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v bigint := public.meu_joiner_id();
  v_antigo public.ab_perfis%rowtype;
  v_capa text := nullif(p->>'capa', '');
  v_ig text := regexp_replace(btrim(coalesce(p->>'instagram', '')), '^@', '');
  v_x  text := regexp_replace(btrim(coalesce(p->>'x', '')), '^@', '');
  v_tt text := regexp_replace(btrim(coalesce(p->>'tiktok', '')), '^@', '');
begin
  if v is null or not public.ab_pode_entrar() then raise exception 'sem_acesso' using errcode = '42501'; end if;
  if public.ab_suspensa(v) then raise exception 'suspensa' using errcode = 'P0001'; end if;
  select * into v_antigo from public.ab_perfis a where a.joiner_id = v;
  if v_antigo.joiner_id is null and coalesce(p->>'aceito', '') <> 'true' then raise exception 'aceite_necessario' using errcode = 'P0001'; end if;
  if v_ig !~ '^[A-Za-z0-9._]{0,30}$' or v_x !~ '^[A-Za-z0-9_]{0,15}$' or v_tt !~ '^[A-Za-z0-9._]{0,24}$' then
    raise exception 'rede_invalida' using errcode = 'P0001';
  end if;
  if v_capa is not null and v_capa is distinct from v_antigo.capa and not public.ab_foto_minha(v_capa) then
    raise exception 'foto_invalida' using errcode = 'P0001';
  end if;
  insert into public.ab_perfis as a (joiner_id, bio, capa, grupos, bias, wrecker, coleciona, instagram, x, tiktok)
  values (v, left(btrim(coalesce(p->>'bio', '')), 280), v_capa,
          left(btrim(coalesce(p->>'grupos', '')), 80), left(btrim(coalesce(p->>'bias', '')), 40), left(btrim(coalesce(p->>'wrecker', '')), 40),
          left(btrim(coalesce(p->>'coleciona', '')), 140), v_ig, v_x, v_tt)
  on conflict (joiner_id) do update set bio = excluded.bio, capa = excluded.capa,
    grupos = excluded.grupos, bias = excluded.bias, wrecker = excluded.wrecker, coleciona = excluded.coleciona,
    instagram = excluded.instagram, x = excluded.x, tiktok = excluded.tiktok, atualizado_em = now();
  return public.ab_estado()->'perfil';
end $$;

create or replace function public.ab_perfil(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu(); q public.ab_perfis%rowtype;
begin
  select * into q from public.ab_perfis a where a.id = p_id;
  if q.joiner_id is null then raise exception 'perfil_indisponivel' using errcode = 'P0001'; end if;
  if exists (select 1 from public.ab_bloqueios k where k.joiner_id = q.joiner_id and k.bloqueado = v) then raise exception 'perfil_indisponivel' using errcode = 'P0001'; end if;
  if exists (select 1 from public.ab_bloqueios k where k.joiner_id = v and k.bloqueado = q.joiner_id) then
    return jsonb_build_object('id', q.id, 'apelido', public.ab_nome(q.joiner_id), 'eu_bloqueei', true, 'meu', false);
  end if;
  return public.ab_autora(q.joiner_id) || jsonb_build_object('bio', q.bio, 'capa', q.capa, 'grupos', q.grupos, 'bias', q.bias, 'wrecker', q.wrecker,
    'coleciona', q.coleciona, 'instagram', q.instagram, 'x', q.x, 'tiktok', q.tiktok, 'desde', q.criado_em, 'meu', q.joiner_id = v, 'eu_bloqueei', false,
    'publicacoes', (select count(*) from public.ab_publicacoes x where x.autor = q.joiner_id and not x.oculto));
end $$;

create or replace function public.ab_bloqueadas() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := public.ab_eu();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'apelido', public.ab_nome(a.joiner_id)) order by lower(public.ab_nome(a.joiner_id)))
    from public.ab_bloqueios k join public.ab_perfis a on a.joiner_id = k.bloqueado where k.joiner_id = v), '[]'::jsonb);
end $$;

create or replace function public.ab_admin_painel() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.ab_exigir_admin();
  return (select jsonb_build_object(
    'acesso', c.acesso, 'regras', c.regras,
    'numeros', jsonb_build_object('perfis', (select count(*) from public.ab_perfis), 'publicacoes', (select count(*) from public.ab_publicacoes),
                                  'comentarios', (select count(*) from public.ab_comentarios)),
    'convidadas', coalesce((select jsonb_agg(jsonb_build_object('cog', j.cog, 'apelido', public.ab_nome(g.joiner_id)) order by lower(j.cog))
                    from public.ab_convidadas g join public.joiners j on j.id = g.joiner_id), '[]'::jsonb),
    'suspensas', coalesce((select jsonb_agg(jsonb_build_object('perfil', p.id, 'cog', j.cog, 'apelido', public.ab_nome(s.joiner_id), 'ate', s.ate, 'motivo', s.motivo) order by s.criado_em desc)
                    from public.ab_suspensoes s join public.joiners j on j.id = s.joiner_id left join public.ab_perfis p on p.joiner_id = s.joiner_id
                    where s.ate is null or s.ate > now()), '[]'::jsonb),
    'denuncias', coalesce((select jsonb_agg(d.obj order by d.primeira) from (
        select min(n.criado_em) as primeira, jsonb_build_object(
          'tipo', n.tipo, 'alvo', n.alvo, 'quantas', count(*), 'motivos', jsonb_agg(n.motivo order by n.criado_em),
          'texto', max(coalesce(x.texto, m.texto, pf.bio)), 'fotos', coalesce((select to_jsonb(y.fotos) from public.ab_publicacoes y where y.id = n.alvo), '[]'::jsonb),
          'oculto', bool_or(coalesce(x.oculto, m.oculto, false)),
          'perfil', max(a.id::text), 'apelido', max(public.ab_nome(a.joiner_id)), 'cog', max(j.cog)) as obj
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

-- conferência: qualquer falha desfaz tudo
do $g$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ab\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')) then
    raise exception 'O visitante consegue chamar alguma função ab_*. Nada foi alterado.';
  end if;
  if has_function_privilege('authenticated', 'public.ab_nome(bigint)', 'EXECUTE') or has_function_privilege('authenticated', 'public.ab_autora(bigint)', 'EXECUTE') then
    raise exception 'Uma função interna ficou aberta. Nada foi alterado.';
  end if;
  if not has_function_privilege('authenticated', 'public.ab_estado()', 'EXECUTE') or not has_function_privilege('authenticated', 'public.ab_salvar_perfil(jsonb)', 'EXECUTE') then
    raise exception 'O site perdeu o acesso a uma função. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 3 linhas "true"
select 'nome vem do cadastro' as conferencia, (to_regprocedure('public.ab_nome(bigint)') is not null)::text as resultado
union all select 'apelido separado não é mais obrigatório', (select (not attnotnull)::text from pg_attribute where attrelid = 'public.ab_perfis'::regclass and attname = 'apelido')
union all select 'visitante continua sem acesso', (not has_function_privilege('anon', 'public.ab_estado()', 'EXECUTE'))::text;
