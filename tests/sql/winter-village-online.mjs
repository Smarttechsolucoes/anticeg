// Teste do SQL do formulário WINTER VILLAGE POP-UP ONLINE (supabase/sql/pedidos_winter_village_online.sql) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Prova: a tabela nasce fechada (visitante e conta comum não leem nem gravam; a pessoa lê só os próprios pedidos pelo e-mail; admin faz tudo),
// a função pedido_loja_criar passa a aceitar a tabela sem perder as lojas que já tinha nem mudar permissões, rodar duas vezes é recusado,
// e uma função diferente do esperado faz o script recusar (nada muda).
// Uso: node tests/sql/winter-village-online.mjs   (precisa de @electric-sql/pglite instalado)
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const SQL = readFileSync(new URL("../../supabase/sql/pedidos_winter_village_online.sql", import.meta.url), "utf8");
let falhas = 0;
const ok = (c, m) => { console.log((c ? "OK    " : "FALHOU ") + m); if (!c) falhas++; };
const erroDe = async fn => { try { await fn(); return null; } catch (e) { return String(e.message || e); } };

// o "banco de produção" de mentira: papéis, auth.jwt(), is_admin() e uma pedido_loja_criar com a lista v_lojas
const PREPARO = lista => `
  create role anon nologin; create role authenticated nologin;
  create schema if not exists auth;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  create function public.is_admin() returns boolean language sql stable as $$ select coalesce((auth.jwt() ->> 'role') = 'admin_teste', false) $$;
  grant usage on schema auth, public to anon, authenticated; grant execute on all functions in schema auth, public to anon, authenticated;
  create table public.pedidos_winter_village (id uuid primary key default gen_random_uuid(), nome text);
  create table public.pedidos_wmag (id bigserial primary key, nome text);
  create function public.pedido_loja_criar(p_tabela text, p_dados jsonb) returns jsonb language plpgsql security definer set search_path = '' as $f$
  declare v_lojas text[] := array[${lista}];
  begin
    if auth.jwt() ->> 'email' is null then raise exception 'login_necessario'; end if;
    if not (p_tabela = any (v_lojas)) then raise exception 'loja_invalida'; end if;
    return jsonb_build_object('ok', true);
  end $f$;
  revoke all on function public.pedido_loja_criar(text, jsonb) from public, anon;
  grant execute on function public.pedido_loja_criar(text, jsonb) to authenticated;
`;
const como = async (db, papel, claims, sql, params) => {
  await db.exec(`set role ${papel}`); await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
  try { return await db.query(sql, params); } finally { await db.exec(`reset role`); }
};

// ── 1) o caminho normal ──
{
  const db = new PGlite();
  await db.exec(PREPARO(`'pedidos_winter_village','pedidos_wmag'`));
  const aclAntes = (await db.query(`select p.proacl::text a, p.prosecdef d, p.proconfig::text c from pg_proc p where p.proname='pedido_loja_criar'`)).rows[0];
  const r = (await db.exec(SQL)).flatMap(x => x.rows || []);
  const ultimo = (await db.exec(SQL.slice(SQL.lastIndexOf("select 'função aceita")))).at(-1).rows;
  ok(ultimo.length === 4 && ultimo.slice(0, 3).every(l => l.resultado === "true") && ultimo[3].resultado === "0", "as 4 conferências do final: 3 'true' e 0 pedidos");
  const def = (await db.query(`select pg_get_functiondef(p.oid) d from pg_proc p where p.proname='pedido_loja_criar'`)).rows[0].d;
  ok(/array\['pedidos_winter_village_online','pedidos_winter_village','pedidos_wmag'\]/.test(def), "a função agora lista a tabela nova e mantém as lojas que já tinha (inclusive a do Offline)");
  const aclDepois = (await db.query(`select p.proacl::text a, p.prosecdef d, p.proconfig::text c from pg_proc p where p.proname='pedido_loja_criar'`)).rows[0];
  ok(JSON.stringify(aclAntes) === JSON.stringify(aclDepois), "permissões, security definer e search_path da função ficaram iguais");

  const cols = (await db.query(`select column_name from information_schema.columns where table_name='pedidos_winter_village_online' order by ordinal_position`)).rows.map(x => x.column_name);
  ok(cols.join(",") === "id,nome,email,social,itens,qtd_total,valor_total,forma_pagamento,comprovante_url,observacoes,status,created_at", "colunas: nome, e-mail, @, itens (jsonb), totais, pagamento, observações, status");

  ok(await erroDe(() => como(db, "anon", {}, `select * from public.pedidos_winter_village_online`)) !== null, "visitante não lê a tabela");
  ok(await erroDe(() => como(db, "anon", {}, `insert into public.pedidos_winter_village_online (nome, email) values ('x','y@z')`)) !== null, "visitante não grava na tabela");
  const ana = { role: "authenticated", email: "ana@exemplo.com" }, bia = { role: "authenticated", email: "bia@exemplo.com" }, adm = { role: "admin_teste", email: "adm@exemplo.com" };
  ok((await erroDe(() => como(db, "authenticated", ana, `insert into public.pedidos_winter_village_online (nome, email) values ('Ana','ana@exemplo.com')`))) !== null, "conta comum não grava direto na tabela (só pela função)");
  await como(db, "authenticated", adm, `insert into public.pedidos_winter_village_online (nome, email, itens, qtd_total, valor_total) values ('Ana','ana@exemplo.com','[{"produto":"SKZOO Mug","qtd":2}]'::jsonb,2,126), ('Bia','Bia@Exemplo.com ','[]'::jsonb,1,65)`);
  ok((await como(db, "authenticated", adm, `select count(*)::int n from public.pedidos_winter_village_online`)).rows[0].n === 2, "admin lê e grava tudo");
  ok((await como(db, "authenticated", ana, `select count(*)::int n from public.pedidos_winter_village_online`)).rows[0].n === 1, "a pessoa lê só o próprio pedido (por e-mail)");
  ok((await como(db, "authenticated", bia, `select count(*)::int n from public.pedidos_winter_village_online`)).rows[0].n === 1, "e-mail com maiúscula/espaço também acha o pedido da dona");
  ok((await como(db, "authenticated", ana, `select public.pedido_loja_criar('pedidos_winter_village_online', '{}'::jsonb) r`)).rows[0].r.ok === true, "a função aceita a tabela nova para quem está logada");
  ok(await erroDe(() => como(db, "anon", {}, `select public.pedido_loja_criar('pedidos_winter_village_online', '{}'::jsonb)`)) !== null, "visitante não chama a função");
  const dois = await erroDe(() => db.exec(SQL));
  await db.exec("rollback");   // o Editor do Supabase desfaz sozinho quando o script falha; aqui desfazemos à mão
  ok(/já existe/.test(dois || ""), "rodar de novo é recusado ('já existe')");
  ok((await db.query(`select count(*)::int n from public.pedidos_winter_village_online`)).rows[0].n === 2, "e a recusa não mexeu nos pedidos");
}

// ── 2) função diferente do esperado: o script recusa e nada muda ──
{
  const db = new PGlite();
  await db.exec(PREPARO(`'pedidos_wmag'`).replace("declare v_lojas text[] := array['pedidos_wmag'];", "declare v_outra text[] := array['pedidos_wmag'];").replace("= any (v_lojas)", "= any (v_outra)"));
  const e = await erroDe(() => db.exec(SQL));
  await db.exec("rollback");
  ok(/formato esperado/.test(e || ""), "função sem a lista v_lojas: recusa ('formato esperado')");
  ok((await db.query(`select to_regclass('public.pedidos_winter_village_online') is null as sem from (select 1) x`)).rows[0].sem === true, "e nenhuma tabela foi criada (tudo desfeito)");
}

console.log(falhas ? `${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
