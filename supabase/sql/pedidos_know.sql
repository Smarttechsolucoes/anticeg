-- Pedidos do formulário KNOW · LEE KNOW SPECIAL SOLO ALBUM (/know) — pré-venda da FANS shop (Stray Kids).
-- Pagamento: pagar agora (PIX ou cartão, com comprovante) ou pagar depois. PROVISÓRIO: pedidos até 11/01/2027 23h59 (Brasília), pagamento até 12/01/2027.
-- ATENÇÃO: os preços estão "EM BREVE" (null no catálogo): enquanto não houver preço, o servidor RECUSA qualquer pedido (item_sem_preco).
-- Quando a dona passar os valores, troque cada null pelo preço final em reais (o mesmo da tela) e confirme a data de fechamento. Não rode em produção antes disso.
-- Rode UMA vez no SQL Editor do Supabase ANTES de o formulário ser publicado.
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz:
--   1) cria a tabela pedidos_know JÁ FECHADA, como as demais lojas: visitante sem acesso; só a administradora (tudo) e a própria pessoa (ler os seus, pelo e-mail);
--   2) cria nela um gatilho que REFAZ o pedido no servidor: preço, nome, quantidade e total saem do catálogo abaixo (o que o navegador mandar de valor é ignorado),
--      recusa item desconhecido, repetido, sem preço (EM BREVE) ou marcado "esgotado":true no catálogo (nenhum hoje) e recusa pedido depois do prazo;
--   3) acrescenta 'pedidos_know' à lista de lojas da função pedido_loja_criar(), reescrita A PARTIR DA DEFINIÇÃO QUE ESTÁ NO BANCO.
-- Nenhuma linha de nenhuma outra tabela é alterada ou apagada.
begin;

create temp table wm_antes on commit drop as
  select p.proacl::text as acl, p.prosecdef as definer, p.proconfig::text as config, pg_get_functiondef(p.oid) as def
    from pg_proc p where p.oid = to_regprocedure('public.pedido_loja_criar(text,jsonb)');

do $g$
declare v_def text;
begin
  if to_regprocedure('public.pedido_loja_criar(text,jsonb)') is null then raise exception 'A função pedido_loja_criar não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'A função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regclass('public.pedidos_know') is not null then raise exception 'A tabela do KNOW já existe (este script já foi aplicado?). Nada foi alterado.'; end if;
  select m.def into v_def from wm_antes m;
  if position('pedidos_know' in v_def) > 0 then raise exception 'A função já tem a pedidos_know. Nada foi alterado.'; end if;
  if position($q$v_lojas text[] := array[$q$ in v_def) = 0 or position('login_necessario' in v_def) = 0 then
    raise exception 'A função pedido_loja_criar no banco não tem o formato esperado (lista v_lojas). Nada foi alterado.';
  end if;
end $g$;

-- 1) a tabela, fechada desde o nascimento
create table public.pedidos_know (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  email           text not null,
  social          text,
  itens           jsonb not null default '[]'::jsonb,
  qtd_total       int not null default 0,
  valor_total     numeric not null default 0,
  forma_pagamento text,                                    -- pix | cartao | depois
  comprovante_url text,
  status          text not null default 'aguardando',      -- aguardando (PIX) | cartao | pendente | confirmado | cancelado
  created_at      timestamptz not null default now()
);

alter table public.pedidos_know enable row level security;
revoke all on table public.pedidos_know from anon, public;
grant select, insert, update, delete on table public.pedidos_know to authenticated;
create policy admin_tudo on public.pedidos_know for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy le_proprios_por_email on public.pedidos_know for select to authenticated
  using (lower(trim(email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', ''))));

-- 2) o gatilho: o servidor refaz o pedido (só preços finais em reais aqui)
create function public.pedidos_know_confere() returns trigger language plpgsql set search_path = '' as $fn$
declare
  c_catalogo constant jsonb := $cat${
      "know-set": {"produto":"[SET] KNOW · YOU VER. + NOTHING VER.","opcao":"SET com as 2 versões","preco":null},
      "know-you": {"produto":"KNOW · YOU VER. / NOTHING VER.","opcao":"YOU VER.","preco":null},
      "know-nothing": {"produto":"KNOW · YOU VER. / NOTHING VER.","opcao":"NOTHING VER.","preco":null},
      "know-lofi": {"produto":"KNOW · LO-FI VER.","opcao":"Unidade","preco":null},
      "know-love-fight": {"produto":"KNOW · LOVE FIGHT VER.","opcao":"Unidade","preco":null},
      "know-playback": {"produto":"KNOW · PLAYBACK VER. (Limited Edition)","opcao":"Unidade","preco":null}
  }$cat$;
  i jsonb; p jsonb; v_id text; v_q integer; v_vistos text[] := '{}'; v_itens jsonb := '[]'::jsonb; v_total numeric := 0; v_qtd integer := 0;
begin
  if not coalesce(public.is_admin(), false) and now() >= timestamptz '2027-01-12 00:00:00-03' then raise exception 'pedidos_encerrados'; end if;
  if new.itens is null or jsonb_typeof(new.itens) <> 'array' or jsonb_array_length(new.itens) not between 1 and 6 then raise exception 'itens_invalidos'; end if;
  for i in select value from jsonb_array_elements(new.itens) loop
    v_id := i ->> 'id'; p := c_catalogo -> v_id;
    if p is null or v_id = any (v_vistos) then raise exception 'item_invalido'; end if;
    if coalesce(i ->> 'qtd', '') !~ '^[0-9]{1,2}$' then raise exception 'quantidade_invalida'; end if;
    v_q := (i ->> 'qtd')::integer;
    if v_q < 1 or v_q > 20 then raise exception 'quantidade_invalida'; end if;
    -- esgotado na loja: não aceita nem por requisição direta
    if coalesce((p ->> 'esgotado')::boolean, false) then raise exception 'item_esgotado'; end if;
    -- preço EM BREVE: nada é aceito antes de existir preço
    if (p ->> 'preco') is null then raise exception 'item_sem_preco'; end if;
    v_vistos := v_vistos || v_id;
    v_itens := v_itens || jsonb_build_object('id', v_id, 'produto', p ->> 'produto', 'opcao', p ->> 'opcao', 'preco', (p ->> 'preco')::numeric, 'qtd', v_q);
    v_total := v_total + (p ->> 'preco')::numeric * v_q;
    v_qtd := v_qtd + v_q;
  end loop;
  new.itens := v_itens; new.valor_total := v_total; new.qtd_total := v_qtd;
  return new;
end $fn$;
revoke all on function public.pedidos_know_confere() from public, anon;
create trigger confere_pedido before insert on public.pedidos_know for each row execute function public.pedidos_know_confere();

-- 3) a função das lojas: a definição atual do banco, com a tabela nova no começo da lista
do $g$
declare v_def text; v_novo text;
begin
  select m.def into v_def from wm_antes m;
  v_novo := replace(v_def, $q$v_lojas text[] := array[$q$, $q$v_lojas text[] := array['pedidos_know',$q$);
  if v_novo = v_def then raise exception 'Não consegui acrescentar a tabela à função. Nada foi alterado.'; end if;
  execute v_novo;
end $g$;

-- 4) conferência: qualquer falha desfaz tudo
do $g$
declare a record; depois text;
begin
  select * into a from wm_antes;
  depois := pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure);
  if replace(depois, $q$'pedidos_know',$q$, '') is distinct from a.def or position($q$array['pedidos_know',$q$ in depois) = 0 then
    raise exception 'A função não ficou como esperado. Nada foi alterado.';
  end if;
  if (select p.proacl::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.acl
     or (select p.prosecdef from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.definer
     or (select p.proconfig::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.config then
    raise exception 'As permissões ou a configuração da função mudaram. Nada foi alterado.';
  end if;
  if has_table_privilege('anon', 'public.pedidos_know', 'SELECT') or has_table_privilege('anon', 'public.pedidos_know', 'INSERT')
     or has_table_privilege('anon', 'public.pedidos_know', 'UPDATE') or has_table_privilege('anon', 'public.pedidos_know', 'DELETE') then
    raise exception 'O visitante tem permissão na tabela. Nada foi alterado.';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.pedidos_know'::regclass) then raise exception 'A segurança por linha não ficou ligada. Nada foi alterado.'; end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_know') <> 2 then raise exception 'As regras da tabela não ficaram como esperado. Nada foi alterado.'; end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.pedidos_know'::regclass and tgname = 'confere_pedido' and tgenabled <> 'D') <> 1 then raise exception 'O gatilho de conferência não ficou ligado. Nada foi alterado.'; end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e 0 pedidos
select 'função aceita pedidos_know' as conferencia, (position('pedidos_know' in pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure)) > 0)::text as resultado
union all select 'visitante sem acesso à tabela', (not has_table_privilege('anon', 'public.pedidos_know', 'SELECT') and not has_table_privilege('anon', 'public.pedidos_know', 'INSERT'))::text
union all select 'regras da tabela (admin_tudo + le_proprios_por_email)', ((select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_know') = 2)::text
union all select 'gatilho que recalcula o total ligado', ((select count(*) from pg_trigger where tgrelid = 'public.pedidos_know'::regclass and tgname = 'confere_pedido') = 1)::text
union all select 'pedidos na tabela (esperado 0)', (select count(*) from public.pedidos_know)::text;
