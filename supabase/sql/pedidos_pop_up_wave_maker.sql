-- Pedidos do formulário WAVE MAKER · coleção oficial (/pop-up-wave-maker) — produtos da JYP Japan Online Store (Stray Kids SEASON'S GREETINGS 2027).
-- Pagamento: pagar agora (PIX ou cartão, com comprovante) ou pagar depois (até 13/01/2027). Pedidos até 12/01/2027 23h59 (Brasília).
-- Rode UMA vez no SQL Editor do Supabase ANTES de o formulário ser publicado.
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz:
--   1) cria a tabela pedidos_pop_up_wave_maker JÁ FECHADA, como as demais lojas: visitante sem acesso; só a administradora (tudo) e a própria pessoa (ler os seus, pelo e-mail);
--   2) cria nela um gatilho que REFAZ o pedido no servidor: preço, nome, quantidade e total saem do catálogo abaixo (o que o navegador mandar de valor é ignorado),
--      recusa item desconhecido ou repetido e recusa pedido depois do prazo;
--   3) acrescenta 'pedidos_pop_up_wave_maker' à lista de lojas da função pedido_loja_criar(), reescrita A PARTIR DA DEFINIÇÃO QUE ESTÁ NO BANCO.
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
  if to_regclass('public.pedidos_pop_up_wave_maker') is not null then raise exception 'A tabela do WAVE MAKER coleção já existe (este script já foi aplicado?). Nada foi alterado.'; end if;
  select m.def into v_def from wm_antes m;
  if position('pedidos_pop_up_wave_maker' in v_def) > 0 then raise exception 'A função já tem a pedidos_pop_up_wave_maker. Nada foi alterado.'; end if;
  if position($q$v_lojas text[] := array[$q$ in v_def) = 0 or position('login_necessario' in v_def) = 0 then
    raise exception 'A função pedido_loja_criar no banco não tem o formato esperado (lista v_lojas). Nada foi alterado.';
  end if;
end $g$;

-- 1) a tabela, fechada desde o nascimento
create table public.pedidos_pop_up_wave_maker (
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

alter table public.pedidos_pop_up_wave_maker enable row level security;
revoke all on table public.pedidos_pop_up_wave_maker from anon, public;
grant select, insert, update, delete on table public.pedidos_pop_up_wave_maker to authenticated;
create policy admin_tudo on public.pedidos_pop_up_wave_maker for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy le_proprios_por_email on public.pedidos_pop_up_wave_maker for select to authenticated
  using (lower(trim(email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', ''))));

-- 2) o gatilho: o servidor refaz o pedido (só preços finais em reais aqui)
create function public.pedidos_pop_up_wave_maker_confere() returns trigger language plpgsql set search_path = '' as $fn$
declare
  c_catalogo constant jsonb := $cat${
      "sk26-sgw-0027": {"produto":"Jacket","opcao":"M","preco":490},
      "sk26-sgw-0040": {"produto":"Jacket","opcao":"L","preco":490},
      "sk26-sgw-0029": {"produto":"PC Bag","opcao":"Unidade","preco":260},
      "sk26-sgw-0028": {"produto":"Cap","opcao":"Unidade","preco":135},
      "sk26-sgw-0030": {"produto":"Sticker","opcao":"Unidade","preco":70},
      "sk26-sgw-0039": {"produto":"Random Key Holder (8 tipos)","opcao":"Unidade","preco":35},
      "sk26-sgw-0018": {"produto":"Random Trading Card (50 tipos)","opcao":"Unidade","preco":25},
      "sk26-sgw-0031": {"produto":"Key Holder","opcao":"Wolf Chan","preco":70},
      "sk26-sgw-0032": {"produto":"Key Holder","opcao":"Leebit","preco":70},
      "sk26-sgw-0033": {"produto":"Key Holder","opcao":"DWAEKKI","preco":70},
      "sk26-sgw-0034": {"produto":"Key Holder","opcao":"Jiniret","preco":70},
      "sk26-sgw-0035": {"produto":"Key Holder","opcao":"HAN QUOKKA","preco":70},
      "sk26-sgw-0036": {"produto":"Key Holder","opcao":"BbokAri","preco":70},
      "sk26-sgw-0037": {"produto":"Key Holder","opcao":"PuppyM","preco":70},
      "sk26-sgw-0038": {"produto":"Key Holder","opcao":"FoxI.Ny","preco":70},
      "sk26-sgw-0019": {"produto":"Acrylic Stand","opcao":"Bang Chan","preco":40},
      "sk26-sgw-0020": {"produto":"Acrylic Stand","opcao":"Lee Know","preco":40},
      "sk26-sgw-0021": {"produto":"Acrylic Stand","opcao":"Changbin","preco":40},
      "sk26-sgw-0022": {"produto":"Acrylic Stand","opcao":"Hyunjin","preco":40},
      "sk26-sgw-0023": {"produto":"Acrylic Stand","opcao":"HAN","preco":40},
      "sk26-sgw-0024": {"produto":"Acrylic Stand","opcao":"Felix","preco":40},
      "sk26-sgw-0025": {"produto":"Acrylic Stand","opcao":"Seungmin","preco":40},
      "sk26-sgw-0026": {"produto":"Acrylic Stand","opcao":"I.N","preco":40},
      "sk26-sgw-0001": {"produto":"Poster","opcao":"Bang Chan","preco":40},
      "sk26-sgw-0002": {"produto":"Poster","opcao":"Lee Know","preco":40},
      "sk26-sgw-0003": {"produto":"Poster","opcao":"Changbin","preco":40},
      "sk26-sgw-0004": {"produto":"Poster","opcao":"Hyunjin","preco":40},
      "sk26-sgw-0005": {"produto":"Poster","opcao":"HAN","preco":40},
      "sk26-sgw-0006": {"produto":"Poster","opcao":"Felix","preco":40},
      "sk26-sgw-0007": {"produto":"Poster","opcao":"Seungmin","preco":40},
      "sk26-sgw-0008": {"produto":"Poster","opcao":"I.N","preco":40},
      "sk26-sgw-0010": {"produto":"Photo Badge","opcao":"Bang Chan","preco":25},
      "sk26-sgw-0011": {"produto":"Photo Badge","opcao":"Lee Know","preco":25},
      "sk26-sgw-0012": {"produto":"Photo Badge","opcao":"Changbin","preco":25},
      "sk26-sgw-0013": {"produto":"Photo Badge","opcao":"Hyunjin","preco":25},
      "sk26-sgw-0014": {"produto":"Photo Badge","opcao":"HAN","preco":25},
      "sk26-sgw-0015": {"produto":"Photo Badge","opcao":"Felix","preco":25},
      "sk26-sgw-0016": {"produto":"Photo Badge","opcao":"Seungmin","preco":25},
      "sk26-sgw-0017": {"produto":"Photo Badge","opcao":"I.N","preco":25}
  }$cat$;
  i jsonb; p jsonb; v_id text; v_q integer; v_vistos text[] := '{}'; v_itens jsonb := '[]'::jsonb; v_total numeric := 0; v_qtd integer := 0;
begin
  if not coalesce(public.is_admin(), false) and now() >= timestamptz '2027-01-13 00:00:00-03' then raise exception 'pedidos_encerrados'; end if;
  if new.itens is null or jsonb_typeof(new.itens) <> 'array' or jsonb_array_length(new.itens) not between 1 and 39 then raise exception 'itens_invalidos'; end if;
  for i in select value from jsonb_array_elements(new.itens) loop
    v_id := i ->> 'id'; p := c_catalogo -> v_id;
    if p is null or v_id = any (v_vistos) then raise exception 'item_invalido'; end if;
    if coalesce(i ->> 'qtd', '') !~ '^[0-9]{1,2}$' then raise exception 'quantidade_invalida'; end if;
    v_q := (i ->> 'qtd')::integer;
    if v_q < 1 or v_q > 20 then raise exception 'quantidade_invalida'; end if;
    v_vistos := v_vistos || v_id;
    v_itens := v_itens || jsonb_build_object('id', v_id, 'produto', p ->> 'produto', 'opcao', p ->> 'opcao', 'preco', (p ->> 'preco')::numeric, 'qtd', v_q);
    v_total := v_total + (p ->> 'preco')::numeric * v_q;
    v_qtd := v_qtd + v_q;
  end loop;
  new.itens := v_itens; new.valor_total := v_total; new.qtd_total := v_qtd;
  return new;
end $fn$;
revoke all on function public.pedidos_pop_up_wave_maker_confere() from public, anon;
create trigger confere_pedido before insert on public.pedidos_pop_up_wave_maker for each row execute function public.pedidos_pop_up_wave_maker_confere();

-- 3) a função das lojas: a definição atual do banco, com a tabela nova no começo da lista
do $g$
declare v_def text; v_novo text;
begin
  select m.def into v_def from wm_antes m;
  v_novo := replace(v_def, $q$v_lojas text[] := array[$q$, $q$v_lojas text[] := array['pedidos_pop_up_wave_maker',$q$);
  if v_novo = v_def then raise exception 'Não consegui acrescentar a tabela à função. Nada foi alterado.'; end if;
  execute v_novo;
end $g$;

-- 4) conferência: qualquer falha desfaz tudo
do $g$
declare a record; depois text;
begin
  select * into a from wm_antes;
  depois := pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure);
  if replace(depois, $q$'pedidos_pop_up_wave_maker',$q$, '') is distinct from a.def or position($q$array['pedidos_pop_up_wave_maker',$q$ in depois) = 0 then
    raise exception 'A função não ficou como esperado. Nada foi alterado.';
  end if;
  if (select p.proacl::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.acl
     or (select p.prosecdef from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.definer
     or (select p.proconfig::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.config then
    raise exception 'As permissões ou a configuração da função mudaram. Nada foi alterado.';
  end if;
  if has_table_privilege('anon', 'public.pedidos_pop_up_wave_maker', 'SELECT') or has_table_privilege('anon', 'public.pedidos_pop_up_wave_maker', 'INSERT')
     or has_table_privilege('anon', 'public.pedidos_pop_up_wave_maker', 'UPDATE') or has_table_privilege('anon', 'public.pedidos_pop_up_wave_maker', 'DELETE') then
    raise exception 'O visitante tem permissão na tabela. Nada foi alterado.';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.pedidos_pop_up_wave_maker'::regclass) then raise exception 'A segurança por linha não ficou ligada. Nada foi alterado.'; end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_pop_up_wave_maker') <> 2 then raise exception 'As regras da tabela não ficaram como esperado. Nada foi alterado.'; end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.pedidos_pop_up_wave_maker'::regclass and tgname = 'confere_pedido' and tgenabled <> 'D') <> 1 then raise exception 'O gatilho de conferência não ficou ligado. Nada foi alterado.'; end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e 0 pedidos
select 'função aceita pedidos_pop_up_wave_maker' as conferencia, (position('pedidos_pop_up_wave_maker' in pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure)) > 0)::text as resultado
union all select 'visitante sem acesso à tabela', (not has_table_privilege('anon', 'public.pedidos_pop_up_wave_maker', 'SELECT') and not has_table_privilege('anon', 'public.pedidos_pop_up_wave_maker', 'INSERT'))::text
union all select 'regras da tabela (admin_tudo + le_proprios_por_email)', ((select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_pop_up_wave_maker') = 2)::text
union all select 'gatilho que recalcula o total ligado', ((select count(*) from pg_trigger where tgrelid = 'public.pedidos_pop_up_wave_maker'::regclass and tgname = 'confere_pedido') = 1)::text
union all select 'pedidos na tabela (esperado 0)', (select count(*) from public.pedidos_pop_up_wave_maker)::text;
