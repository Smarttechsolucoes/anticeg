-- Pedidos do formulário POCAMARKET · COREIA (/na-coreia/pocamarket) — solicitação de photocards dos vendedores participantes dos eventos presenciais do Pocamarket.
-- Janela de envio: 15/12/2026 a 03/01/2027 (a mesma do Personal Shopper). É manifestação de interesse: NÃO há pagamento, comprovante nem valor neste formulário.
-- Rode UMA vez no SQL Editor do Supabase ANTES de publicar o formulário.
-- Tudo em uma transação: se qualquer conferência falhar, aparece "Nada foi alterado." e nada muda.
--
-- O que este script faz:
--   1) cria a tabela pedidos_pocamarket JÁ FECHADA, como as demais lojas: sem nenhuma regra aberta ao público, sem acesso do visitante;
--      só a administradora (tudo) e a própria pessoa (ler as suas solicitações, pelo e-mail da conta);
--   2) acrescenta 'pedidos_pocamarket' à lista de lojas da função pedido_loja_criar(). A função é reescrita A PARTIR DA DEFINIÇÃO QUE ESTÁ NO BANCO
--      (só entra o nome da tabela no começo da lista), então a versão atual da função — com a pedidos_personal_shop e as outras lojas — é preservada;
--      se a função for diferente do esperado, o script recusa rodar.
-- Sem esse passo 2 o site responderia "Não foi possível registrar o pedido" (a função só aceita as tabelas da lista dela).
-- Nenhuma linha de nenhuma outra tabela é alterada ou apagada. O bucket de fotos (comprovantes) não é tocado: os prints/fotos vão para a pasta pocamarket/ (pelo mesmo envio autorizado dos comprovantes).
-- Cada solicitação guarda os photocards em `itens` (jsonb): [{ n, foto_url, artista, membro, album, vendedor, link, preco_krw, qtd, info }]. O id é gerado pelo formulário (uuid).
begin;

create temp table pm_antes on commit drop as
  select p.proacl::text as acl, p.prosecdef as definer, p.proconfig::text as config, pg_get_functiondef(p.oid) as def
    from pg_proc p where p.oid = to_regprocedure('public.pedido_loja_criar(text,jsonb)');

do $g$
declare v_def text;
begin
  if to_regprocedure('public.pedido_loja_criar(text,jsonb)') is null then raise exception 'A função pedido_loja_criar não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'A função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regclass('public.pedidos_pocamarket') is not null then raise exception 'A tabela pedidos_pocamarket já existe (este script já foi aplicado?). Nada foi alterado.'; end if;
  select m.def into v_def from pm_antes m;
  if position('pedidos_pocamarket' in v_def) > 0 then raise exception 'A função já tem a pedidos_pocamarket. Nada foi alterado.'; end if;
  if position($q$v_lojas text[] := array['$q$ in v_def) = 0 or position('login_necessario' in v_def) = 0 then
    raise exception 'A função pedido_loja_criar no banco não tem o formato esperado (lista v_lojas). Nada foi alterado.';
  end if;
end $g$;

-- 1) a tabela, fechada desde o nascimento
create table public.pedidos_pocamarket (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null,
  email           text not null,
  social          text,
  itens           jsonb not null default '[]'::jsonb,
  qtd_total       int not null default 0,
  aceite          boolean not null default false,          -- marcou as duas declarações de ciência
  status          text not null default 'recebido',        -- recebido | em_analise | confirmado | cancelado (a administradora muda depois)
  created_at      timestamptz not null default now()
);

alter table public.pedidos_pocamarket enable row level security;
revoke all on table public.pedidos_pocamarket from anon, public;
grant select, insert, update, delete on table public.pedidos_pocamarket to authenticated;
create policy admin_tudo on public.pedidos_pocamarket for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy le_proprios_por_email on public.pedidos_pocamarket for select to authenticated
  using (lower(trim(email)) = lower(trim(coalesce((select auth.jwt()) ->> 'email', ''))));

-- 2) a função: a definição atual do banco, com a tabela nova no começo da lista
do $g$
declare v_def text; v_novo text;
begin
  select m.def into v_def from pm_antes m;
  v_novo := replace(v_def, $q$v_lojas text[] := array['$q$, $q$v_lojas text[] := array['pedidos_pocamarket','$q$);
  if v_novo = v_def then raise exception 'Não consegui acrescentar a tabela à função. Nada foi alterado.'; end if;
  execute v_novo;
end $g$;

-- 3) conferência: qualquer falha desfaz tudo
do $g$
declare a record; depois text;
begin
  select * into a from pm_antes;
  depois := pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure);
  -- a função nova é a antiga + o nome da tabela, e mais nada
  if replace(depois, $q$'pedidos_pocamarket',$q$, '') is distinct from a.def or position($q$array['pedidos_pocamarket','$q$ in depois) = 0 then
    raise exception 'A função não ficou como esperado. Nada foi alterado.';
  end if;
  if (select p.proacl::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.acl
     or (select p.prosecdef from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.definer
     or (select p.proconfig::text from pg_proc p where p.oid = 'public.pedido_loja_criar(text,jsonb)'::regprocedure) is distinct from a.config then
    raise exception 'As permissões ou a configuração da função mudaram. Nada foi alterado.';
  end if;
  if has_table_privilege('anon', 'public.pedidos_pocamarket', 'SELECT') or has_table_privilege('anon', 'public.pedidos_pocamarket', 'INSERT')
     or has_table_privilege('anon', 'public.pedidos_pocamarket', 'UPDATE') or has_table_privilege('anon', 'public.pedidos_pocamarket', 'DELETE') then
    raise exception 'O visitante tem permissão na tabela. Nada foi alterado.';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.pedidos_pocamarket'::regclass) then raise exception 'A segurança por linha não ficou ligada. Nada foi alterado.'; end if;
  if (select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_pocamarket') <> 2
     or (select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_pocamarket' and policyname in ('admin_tudo', 'le_proprios_por_email')) <> 2 then
    raise exception 'As regras da tabela não ficaram como esperado. Nada foi alterado.';
  end if;
end $g$;

commit;

-- resultado (somente leitura): o esperado é 4 linhas "true" e 0 solicitações
select 'função aceita pedidos_pocamarket' as conferencia, (position('pedidos_pocamarket' in pg_get_functiondef('public.pedido_loja_criar(text,jsonb)'::regprocedure)) > 0)::text as resultado
union all select 'visitante sem acesso à tabela', (not has_table_privilege('anon', 'public.pedidos_pocamarket', 'SELECT') and not has_table_privilege('anon', 'public.pedidos_pocamarket', 'INSERT'))::text
union all select 'regras da tabela (admin_tudo + le_proprios_por_email)', ((select count(*) from pg_policies where schemaname = 'public' and tablename = 'pedidos_pocamarket') = 2)::text
union all select 'pasta das fotos livre (nenhum @ pocamarket)', (not exists (select 1 from public.joiners where lower(trim(cog)) = 'pocamarket'))::text
union all select 'solicitações na tabela (esperado 0)', (select count(*) from public.pedidos_pocamarket)::text;
