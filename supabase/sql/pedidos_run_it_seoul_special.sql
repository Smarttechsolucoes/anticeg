-- Pedidos do formulário RUN IT SEOUL SPECIAL (/run-it-seoul-special) — compra presencial na RUN IT SEOUL.
-- Pagamento: pagar agora (PIX ou cartão, com comprovante) ou pagar depois (até 01/01/2027). Pedidos até 31/12/2026 23h59 (Brasília).
-- Rode UMA vez no SQL Editor do Supabase ANTES de o formulário ser publicado.
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz:
--   1) cria a tabela pedidos_run_it_seoul_special JÁ FECHADA, como as demais lojas: visitante sem acesso; só a administradora (tudo) e a própria pessoa (ler os seus, pelo e-mail);
--   2) cria nela um gatilho que REFAZ o pedido no servidor: preço, nome, quantidade e total saem do catálogo abaixo (o que o navegador mandar de valor é ignorado),
--      recusa item desconhecido ou repetido e recusa pedido depois do prazo;
--   3) acrescenta 'pedidos_run_it_seoul_special' à lista de lojas da função pedido_loja_criar(), reescrita A PARTIR DA DEFINIÇÃO QUE ESTÁ NO BANCO.
-- Nenhuma linha de nenhuma outra tabela é alterada ou apagada.
-- DESFAZER (se ainda não houver pedidos): drop table public.pedidos_run_it_seoul_special cascade; drop function public.pedidos_run_it_seoul_special_confere();
--   e tirar 'pedidos_run_it_seoul_special', da lista v_lojas da função pedido_loja_criar (a definição de antes está no resultado de pg_get_functiondef que você guardou).
begin;

create temp table ris_antes on commit drop as
  select p.proacl::text as acl, p.prosecdef as definer, p.proconfig::text as config, pg_get_functiondef(p.oid) as def
    from pg_proc p where p.oid = to_regprocedure('public.pedido_loja_criar(text,jsonb)');

do $g$
declare v_def text;
begin
  if to_regprocedure('public.pedido_loja_criar(text,jsonb)') is null then raise exception 'A função pedido_loja_criar não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'A função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regclass('public.pedidos_run_it_seoul_special') is not null then raise exception 'A tabela do RUN IT SEOUL SPECIAL já existe (este script já foi aplicado?). Nada foi alterado.'; end if;
  select m.def into v_def from ris_antes m;
  if position('pedidos_run_it_seoul_special' in v_def) > 0 then raise exception 'A função já tem a pedidos_run_it_seoul_special. Nada foi alterado.'; end if;
  if position($q$v_lojas text[] := array[$q$ in v_def) = 0 or position('login_necessario' in v_def) = 0 then
    raise exception 'A função pedido_loja_criar no banco não tem o formato esperado (lista v_lojas). Nada foi alterado.';
  end if;
end $g$;

-- 1) a tabela, fechada desde o nascimento
create table public.pedidos_run_it_seoul_special (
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

alter table public.pedidos_run_it_seoul_special enable row level security;
revoke all on table public.pedidos_run_it_seoul_special from anon, public;
grant select, insert, update, delete on table public.pedidos_run_it_seoul_special to authenticated;
create policy admin_tudo on public.pedidos_run_it_seoul_special for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy le_proprios_por_email on public.pedidos_run_it_seoul_special for select to authenticated
  using (lower(trim(email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', ''))));

-- 2) o gatilho: o servidor refaz o pedido (só preços finais em reais aqui)
create function public.pedidos_run_it_seoul_special_confere() returns trigger language plpgsql set search_path = '' as $fn$
declare
  c_catalogo constant jsonb := $cat${
      "ris-long-sleeve-branca": {"produto":"LONG SLEEVE","opcao":"Branca","preco":260},
      "ris-long-sleeve-preta": {"produto":"LONG SLEEVE","opcao":"Preta","preco":260},
      "ris-secret-acrylic-keyring": {"produto":"SECRET ACRYLIC KEYRING","opcao":"Aleatório (1 de 16)","preco":60},
      "ris-image-picket-bang-chan": {"produto":"IMAGE PICKET","opcao":"Bang Chan","preco":55},
      "ris-image-picket-lee-know": {"produto":"IMAGE PICKET","opcao":"Lee Know","preco":55},
      "ris-image-picket-changbin": {"produto":"IMAGE PICKET","opcao":"Changbin","preco":55},
      "ris-image-picket-hyunjin": {"produto":"IMAGE PICKET","opcao":"Hyunjin","preco":55},
      "ris-image-picket-han": {"produto":"IMAGE PICKET","opcao":"Han","preco":55},
      "ris-image-picket-felix": {"produto":"IMAGE PICKET","opcao":"Felix","preco":55},
      "ris-image-picket-seungmin": {"produto":"IMAGE PICKET","opcao":"Seungmin","preco":55},
      "ris-image-picket-in": {"produto":"IMAGE PICKET","opcao":"I.N","preco":55},
      "ris-card-holder-keyring-bang-chan": {"produto":"CARD HOLDER KEYRING","opcao":"Bang Chan","preco":130},
      "ris-card-holder-keyring-lee-know": {"produto":"CARD HOLDER KEYRING","opcao":"Lee Know","preco":130},
      "ris-card-holder-keyring-changbin": {"produto":"CARD HOLDER KEYRING","opcao":"Changbin","preco":130},
      "ris-card-holder-keyring-hyunjin": {"produto":"CARD HOLDER KEYRING","opcao":"Hyunjin","preco":130},
      "ris-card-holder-keyring-han": {"produto":"CARD HOLDER KEYRING","opcao":"Han","preco":130},
      "ris-card-holder-keyring-felix": {"produto":"CARD HOLDER KEYRING","opcao":"Felix","preco":130},
      "ris-card-holder-keyring-seungmin": {"produto":"CARD HOLDER KEYRING","opcao":"Seungmin","preco":130},
      "ris-card-holder-keyring-in": {"produto":"CARD HOLDER KEYRING","opcao":"I.N","preco":130},
      "ris-photocard-bang-chan": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"Bang Chan","preco":80},
      "ris-photocard-lee-know": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"Lee Know","preco":80},
      "ris-photocard-changbin": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"Changbin","preco":80},
      "ris-photocard-hyunjin": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"Hyunjin","preco":80},
      "ris-photocard-han": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"Han","preco":80},
      "ris-photocard-felix": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"Felix","preco":80},
      "ris-photocard-seungmin": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"Seungmin","preco":80},
      "ris-photocard-in": {"produto":"PHOTOCARD (sem o holder keyring)","opcao":"I.N","preco":80},
      "ris-holder-keyring-bang-chan": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"Bang Chan","preco":50},
      "ris-holder-keyring-lee-know": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"Lee Know","preco":50},
      "ris-holder-keyring-changbin": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"Changbin","preco":50},
      "ris-holder-keyring-hyunjin": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"Hyunjin","preco":50},
      "ris-holder-keyring-han": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"Han","preco":50},
      "ris-holder-keyring-felix": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"Felix","preco":50},
      "ris-holder-keyring-seungmin": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"Seungmin","preco":50},
      "ris-holder-keyring-in": {"produto":"HOLDER KEYRING (sem o photocard)","opcao":"I.N","preco":50}
  }$cat$;
  i jsonb; p jsonb; v_id text; v_q integer; v_vistos text[] := '{}'; v_itens jsonb := '[]'::jsonb; v_total numeric := 0; v_qtd integer := 0;
begin
  if not coalesce(public.is_admin(), false) and now() >= timestamptz '2027-01-01 00:00:00-03' then raise exception 'pedidos_encerrados'; end if;
  if new.itens is null or jsonb_typeof(new.itens) <> 'array' or jsonb_array_length(new.itens) not between 1 and 35 then raise exception 'itens_invalidos'; end if;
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
revoke all on function public.pedidos_run_it_seoul_special_confere() from public, anon;
create trigger confere_pedido before insert on public.pedidos_run_it_seoul_special for each row execute function public.pedidos_run_it_seoul_special_confere();

-- 3) a função das lojas: a definição atual do banco, com a tabela nova no começo da lista
do $g$
declare v_def text; v_novo text;
begin
  select m.def into v_def from ris_antes m;
  v_novo := replace(v_def, $q$v_lojas text[] := array[$q$, $q$v_lojas text[] := array['pedidos_run_it_seoul_special',$q$);
  if v_novo = v_def then raise exception 'Não consegui acrescentar a tabela à função. Nada foi alterado.'; end if;
  execute v_novo;
end $g$;

-- 4) conferência: qualquer falha desfaz tudo
do $g$
declare a record; depois text;
begin
  select * into a from ris_antes;
  depois := pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure);
  if replace(depois, $q$'pedidos_run_it_seoul_special',$q$, '') is distinct from a.def or position($q$array['pedidos_run_it_seoul_special',$q$ in depois) = 0 then
    raise exception 'A função não ficou como esperado. Nada foi alterado.';
  end if;
  if (select p.proacl::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.acl
     or (select p.prosecdef from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.definer
     or (select p.proconfig::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.config then
    raise exception 'As permissões ou a configuração da função mudaram. Nada foi alterado.';
  end if;
  if has_table_privilege('anon', 'public.pedidos_run_it_seoul_special', 'SELECT') or has_table_privilege('anon', 'public.pedidos_run_it_seoul_special', 'INSERT')
     or has_table_privilege('anon', 'public.pedidos_run_it_seoul_special', 'UPDATE') or has_table_privilege('anon', 'public.pedidos_run_it_seoul_special', 'DELETE') then
    raise exception 'O visitante tem permissão na tabela. Nada foi alterado.';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.pedidos_run_it_seoul_special'::regclass) then raise exception 'A segurança por linha não ficou ligada. Nada foi alterado.'; end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_run_it_seoul_special') <> 2 then raise exception 'As regras da tabela não ficaram como esperado. Nada foi alterado.'; end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.pedidos_run_it_seoul_special'::regclass and tgname = 'confere_pedido' and tgenabled <> 'D') <> 1 then raise exception 'O gatilho de conferência não ficou ligado. Nada foi alterado.'; end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e 0 pedidos
select 'função aceita pedidos_run_it_seoul_special' as conferencia, (position('pedidos_run_it_seoul_special' in pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure)) > 0)::text as resultado
union all select 'visitante sem acesso à tabela', (not has_table_privilege('anon', 'public.pedidos_run_it_seoul_special', 'SELECT') and not has_table_privilege('anon', 'public.pedidos_run_it_seoul_special', 'INSERT'))::text
union all select 'regras da tabela (admin_tudo + le_proprios_por_email)', ((select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_run_it_seoul_special') = 2)::text
union all select 'gatilho que recalcula o total ligado', ((select count(*) from pg_trigger where tgrelid = 'public.pedidos_run_it_seoul_special'::regclass and tgname = 'confere_pedido') = 1)::text
union all select 'pedidos na tabela (esperado 0)', (select count(*) from public.pedidos_run_it_seoul_special)::text;
