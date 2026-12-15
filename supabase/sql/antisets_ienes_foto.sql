-- antiSETS: valor em IENES (convertido igual à calculadora do Mercari) e FOTO do anúncio. Complementa o antisets.sql (já aplicado).
-- Rode UMA vez no SQL Editor do Supabase e, logo depois, publique a página (a tela nova usa estas funções; a antiga deixa de criar/editar set).
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz (e só isto):
--   1) acrescenta 3 colunas OPCIONAIS na tabela antisets: valor_jpy (o preço do anúncio em ienes), cambio (¥ por R$ usado na conta) e foto (caminho da foto).
--      Os sets que já existem ficam como estão (sem ienes e sem foto) e continuam funcionando;
--   2) cria o bucket de fotos "antisets-fotos": público para LER (a foto do anúncio aparece para todas as joiners), só JPEG, até 3 MB por arquivo.
--      Só quem tem cadastro ativo envia, e só para a PRÓPRIA pasta (o nome da pasta é o id do login). Ninguém altera nem apaga arquivo pela tela;
--   3) troca as funções antisets_criar e antisets_editar por versões que recebem ienes, câmbio e foto, e conferem no banco que
--      total em reais = (preço em ienes + taxas) ÷ câmbio, com a MESMA conta da calculadora do Mercari (±1 centavo de arredondamento);
--      a foto precisa existir no bucket e estar na pasta da própria pessoa. O banco recusa set novo sem ienes ou sem foto;
--   4) atualiza antisets_mural() para devolver valor_jpy, cambio e foto.
-- Nenhuma outra tabela, função ou regra existente é alterada. As funções antigas antisets_criar/antisets_editar (sem ienes) são APAGADAS:
-- por isso a página nova precisa entrar logo em seguida. Para desfazer tudo: antisets_reverter.sql (remove também as tabelas do antiSETS).
begin;

do $g$
begin
  if to_regclass('public.antisets') is null then raise exception 'A tabela antisets não existe (rode antes o antisets.sql). Nada foi alterado.'; end if;
  if to_regprocedure('public.antisets_criar(text, text, text, integer, jsonb, integer[], integer)') is null
     or to_regprocedure('public.antisets_editar(uuid, text, text, integer, integer, jsonb)') is null
     or to_regprocedure('public.antisets_mural()') is null then
    raise exception 'As funções antisets_* não estão como esperado (este script já foi aplicado?). Nada foi alterado.';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'antisets' and column_name in ('valor_jpy', 'cambio', 'foto')) then
    raise exception 'A tabela antisets já tem colunas de ienes ou foto. Nada foi alterado.';
  end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then raise exception 'O Storage do Supabase não foi encontrado. Nada foi alterado.'; end if;
  if exists (select 1 from storage.buckets where id = 'antisets-fotos') then raise exception 'O bucket antisets-fotos já existe. Nada foi alterado.'; end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'antisets\_fotos\_%') then
    raise exception 'Já existe regra de storage antisets_fotos_*. Nada foi alterado.';
  end if;
  if not has_function_privilege('authenticated', 'public.meu_cog()', 'EXECUTE') then raise exception 'A conta logada não consegue usar meu_cog(). Nada foi alterado.'; end if;
  if not has_table_privilege(current_user, 'storage.objects', 'SELECT') then raise exception 'Sem leitura em storage.objects para conferir a foto. Nada foi alterado.'; end if;
  -- a função que confere a foto roda com o poder de quem aplica este script: ele precisa enxergar todos os arquivos (ignorar a segurança por linha)
  if not exists (select 1 from pg_roles where rolname = current_user and (rolbypassrls or rolsuper)) then
    raise exception 'Quem roda o script não enxerga todos os arquivos do Storage (segurança por linha). Nada foi alterado.';
  end if;
end $g$;

-- 1) colunas (todas opcionais: set antigo não tem ienes nem foto; set novo é obrigado pelas funções abaixo)
alter table public.antisets
  add column valor_jpy integer check (valor_jpy between 300 and 3000000),
  add column cambio    numeric(10, 5) check (cambio between 10 and 100),
  add column foto      text check (foto ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}\.jpg$' and foto !~ '\.\.'),
  add constraint antisets_ienes_e_cambio check ((valor_jpy is null) = (cambio is null));

-- 2) bucket de fotos: leitura pública pelo endereço da foto; envio só pela própria pasta
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('antisets-fotos', 'antisets-fotos', true, 3145728, array['image/jpeg']);

create policy antisets_fotos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'antisets-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.meu_cog()) is not null);
create policy antisets_fotos_ver_as_minhas on storage.objects for select to authenticated
  using (bucket_id = 'antisets-fotos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 3) funções -------------------------------------------------------------------------------------------------------------------

-- a conta da calculadora do Mercari (src/App.jsx): s = ienes + ¥100; taxa de serviço 8% (arredondada); mais 8% sobre o resultado (arredondada);
-- reais = total em ienes ÷ câmbio. Aceita ±1 centavo (a tela calcula em ponto flutuante). Só as funções abaixo usam esta (ninguém a chama pela tela).
create function public.antisets_total_confere(p_jpy integer, p_cambio numeric, p_total integer)
returns boolean language plpgsql immutable set search_path = '' as $$
declare v_s integer; v_c integer; v_t integer;
begin
  if p_jpy is null or p_cambio is null or p_total is null or p_cambio <= 0 then return false; end if;
  v_s := p_jpy + 100;
  v_c := v_s + round(v_s * 0.08)::integer;
  v_t := v_c + round(v_c * 0.08)::integer;
  return abs(round(v_t::numeric * 100 / p_cambio) - p_total) <= 1;
end $$;

-- a foto precisa ser JPEG na pasta DA PRÓPRIA PESSOA (id do login) e já ter sido enviada ao bucket
create function public.antisets_foto_ok(p_foto text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if p_foto is null or p_foto !~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}\.jpg$' or p_foto ~ '\.\.' then return false; end if;
  if split_part(p_foto, '/', 1) <> auth.uid()::text then return false; end if;
  return exists (select 1 from storage.objects o where o.bucket_id = 'antisets-fotos' and o.name = p_foto);
end $$;

drop function public.antisets_criar(text, text, text, integer, jsonb, integer[], integer);
drop function public.antisets_editar(uuid, text, text, integer, integer, jsonb);

-- ler o mural (igual ao anterior + valor_jpy, cambio e foto)
create or replace function public.antisets_mural() returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
        'valor_jpy', a.valor_jpy, 'cambio', a.cambio, 'foto', a.foto,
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

-- criar. p_valor_jpy = preço do anúncio em ienes; p_cambio = ¥ por R$ (29.25); p_total_centavos = o total JÁ convertido (o banco confere a conta);
-- p_foto = caminho da foto no bucket antisets-fotos (<id do login>/<arquivo>.jpg). p_vagas só vale no set variado.
create function public.antisets_criar(p_nome text, p_anuncio text, p_tipo text, p_total_centavos integer, p_vagas jsonb, p_minhas integer[], p_tema integer,
                                      p_valor_jpy integer, p_cambio numeric, p_foto text)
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
  if p_valor_jpy is null or p_valor_jpy not between 300 and 3000000 then raise exception 'valor_ienes_invalido' using errcode = 'P0001'; end if;
  if p_cambio is null or p_cambio not between 10 and 100 then raise exception 'cambio_invalido' using errcode = 'P0001'; end if;
  if not public.antisets_total_confere(p_valor_jpy, p_cambio, p_total_centavos) then raise exception 'total_nao_confere' using errcode = 'P0001'; end if;
  if not public.antisets_foto_ok(p_foto) then raise exception 'foto_invalida' using errcode = 'P0001'; end if;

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
    insert into public.antisets (cog, nome, anuncio, tipo, total_centavos, tema, valor_jpy, cambio, foto)
    values (v_cog, v_nome, v_anu, p_tipo, p_total_centavos, p_tema, p_valor_jpy, p_cambio, p_foto) returning id into v_id;
  exception when unique_violation then
    raise exception 'link_repetido' using errcode = 'P0001';
  end;
  for i in 0 .. v_n - 1 loop
    insert into public.antisets_vagas (set_id, ordem, nome, valor_centavos, cog, reservado_em)
    values (v_id, i, v_nomes[i + 1], v_valores[i + 1], case when i = any (v_minhas) then v_cog end, case when i = any (v_minhas) then now() end);
  end loop;
  return v_id;
end $$;

-- editar: SÓ o responsável. Nome, tema e foto sempre; link, total/ienes e vagas só enquanto ninguém mais reservou
-- (vagas já reservadas por outras pessoas nunca mudam de nome nem de valor). No OT8 as vagas são sempre os 8 membros, divididas igual.
-- Ienes/câmbio vazios = manter (set antigo, sem ienes) e então o total não pode mudar. p_foto vazio = manter a foto atual.
create function public.antisets_editar(p_set uuid, p_nome text, p_anuncio text, p_tema integer, p_total_centavos integer, p_vagas jsonb,
                                       p_valor_jpy integer, p_cambio numeric, p_foto text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cog  text := public.meu_cog();
  a      public.antisets%rowtype;
  v_nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_anu  text := lower(btrim(coalesce(p_anuncio, '')));
  v_outros boolean;
  v_n integer;
  v_jpy integer; v_camb numeric;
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
  if p_foto is not null and not public.antisets_foto_ok(p_foto) then raise exception 'foto_invalida' using errcode = 'P0001'; end if;

  v_outros := exists (select 1 from public.antisets_vagas v where v.set_id = a.id and v.cog is not null and lower(v.cog) <> lower(a.cog));

  if v_outros and (v_anu <> a.anuncio or p_total_centavos <> a.total_centavos) then raise exception 'travado_por_claims' using errcode = 'P0001'; end if;

  if p_valor_jpy is null and p_cambio is null then
    if p_total_centavos <> a.total_centavos then raise exception 'valor_ienes_invalido' using errcode = 'P0001'; end if;
    v_jpy := a.valor_jpy; v_camb := a.cambio;
  else
    if p_valor_jpy is null or p_cambio is null or p_valor_jpy not between 300 and 3000000 or p_cambio not between 10 and 100 then
      raise exception 'valor_ienes_invalido' using errcode = 'P0001';
    end if;
    if not public.antisets_total_confere(p_valor_jpy, p_cambio, p_total_centavos) then raise exception 'total_nao_confere' using errcode = 'P0001'; end if;
    if v_outros and a.valor_jpy is not null and (p_valor_jpy <> a.valor_jpy or p_cambio <> a.cambio) then raise exception 'travado_por_claims' using errcode = 'P0001'; end if;
    v_jpy := p_valor_jpy; v_camb := p_cambio;
  end if;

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
    update public.antisets set nome = v_nome, anuncio = v_anu, tema = p_tema, total_centavos = p_total_centavos,
      valor_jpy = v_jpy, cambio = v_camb, foto = coalesce(p_foto, foto), updated_at = now() where id = a.id;
  exception when unique_violation then
    raise exception 'link_repetido' using errcode = 'P0001';
  end;
end $$;

-- permissões: as 8 funções da tela só para conta logada; as 2 ajudantes (conta e foto) só são chamadas por dentro das outras
revoke all on function public.antisets_total_confere(integer, numeric, integer), public.antisets_foto_ok(text) from public, anon, authenticated;
revoke all on function public.antisets_mural(), public.antisets_criar(text, text, text, integer, jsonb, integer[], integer, integer, numeric, text),
  public.antisets_editar(uuid, text, text, integer, integer, jsonb, integer, numeric, text) from public, anon, authenticated;
grant execute on function public.antisets_mural(), public.antisets_criar(text, text, text, integer, jsonb, integer[], integer, integer, numeric, text),
  public.antisets_editar(uuid, text, text, integer, integer, jsonb, integer, numeric, text) to authenticated;

-- conferência: qualquer falha desfaz tudo
do $g$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%') <> 10 then
    raise exception 'As funções não ficaram como esperado. Nada foi alterado.';
  end if;
  if to_regprocedure('public.antisets_criar(text, text, text, integer, jsonb, integer[], integer)') is not null
     or to_regprocedure('public.antisets_editar(uuid, text, text, integer, integer, jsonb)') is not null then
    raise exception 'Sobrou uma função antiga (sem ienes). Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%'
             and (has_function_privilege('anon', p.oid, 'EXECUTE') or not p.prosecdef and p.proname <> 'antisets_total_confere')) then
    raise exception 'As permissões das funções não ficaram como esperado. Nada foi alterado.';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('antisets_total_confere', 'antisets_foto_ok')
             and has_function_privilege('authenticated', p.oid, 'EXECUTE')) then
    raise exception 'As funções ajudantes ficaram abertas para a conta logada. Nada foi alterado.';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%'
        and has_function_privilege('authenticated', p.oid, 'EXECUTE')) <> 8 then
    raise exception 'A conta logada deveria usar exatamente 8 funções. Nada foi alterado.';
  end if;
  if not (public.antisets_total_confere(1000, 29.25, 4386) and public.antisets_total_confere(1814, 29.25, 7631)
          and not public.antisets_total_confere(1000, 29.25, 4000) and not public.antisets_total_confere(1000, 29.25, 4388)) then
    raise exception 'A conta de ienes para reais não bateu com a calculadora. Nada foi alterado.';
  end if;
  if not exists (select 1 from storage.buckets where id = 'antisets-fotos' and public and file_size_limit = 3145728 and allowed_mime_types = array['image/jpeg']) then
    raise exception 'O bucket de fotos não ficou como esperado. Nada foi alterado.';
  end if;
  if (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'antisets\_fotos\_%') <> 2 then
    raise exception 'As regras do bucket não ficaram como esperado. Nada foi alterado.';
  end if;
  if has_table_privilege('anon', 'public.antisets', 'SELECT') or has_table_privilege('authenticated', 'public.antisets', 'SELECT')
     or has_any_column_privilege('authenticated', 'public.antisets', 'INSERT') or has_any_column_privilege('authenticated', 'public.antisets', 'UPDATE') then
    raise exception 'A tabela antisets ficou aberta. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 6 linhas "true" e a contagem dos sets que já existiam
select 'conta de ienes igual à da calculadora (¥ 1.000 = R$ 43,86; ¥ 1.814 = R$ 76,31)' as conferencia,
  (public.antisets_total_confere(1000, 29.25, 4386) and public.antisets_total_confere(1814, 29.25, 7631))::text as resultado
union all select 'bucket de fotos: leitura pública, só JPEG, até 3 MB',
  (exists (select 1 from storage.buckets where id = 'antisets-fotos' and public and file_size_limit = 3145728 and allowed_mime_types = array['image/jpeg']))::text
union all select 'envio de foto só da pessoa logada com cadastro, na própria pasta (2 regras)',
  ((select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'antisets\_fotos\_%') = 2)::text
union all select 'conta logada usa só as 8 funções; visitante nenhuma',
  ((select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%' and has_function_privilege('authenticated', p.oid, 'EXECUTE')) = 8
   and (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antisets\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')) = 0)::text
union all select 'funções antigas (sem ienes) removidas',
  (to_regprocedure('public.antisets_criar(text, text, text, integer, jsonb, integer[], integer)') is null and to_regprocedure('public.antisets_editar(uuid, text, text, integer, integer, jsonb)') is null)::text
union all select 'tabela do antiSETS continua fechada para acesso direto',
  (not has_table_privilege('anon', 'public.antisets', 'SELECT') and not has_table_privilege('authenticated', 'public.antisets', 'SELECT'))::text
union all select 'sets que já existiam (ficam sem ienes e sem foto)', (select count(*) from public.antisets)::text;
