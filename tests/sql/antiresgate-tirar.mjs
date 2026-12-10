// Teste de supabase/sql/antiresgate_tirar_da_lista.sql (e do _reverter) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Reproduz o erro que a administradora viu em 10/12/2026 ("permission denied for table masterlist"): a conta logada NÃO pode gravar nem ler a coluna
// oculto_joiner direto (permissão por coluna). O teste mostra que, pelas funções, só a administração consegue tirar/devolver, e só item "disponível".
// Uso: npm i --no-save @electric-sql/pglite && node tests/sql/antiresgate-tirar.mjs [arquivo-sql-alternativo]
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const RAIZ = new URL("../../supabase/sql/", import.meta.url);
const BASE_SQL = readFileSync(new URL("antiresgate.sql", RAIZ), "utf8");
const SQL = readFileSync(process.argv[2] || new URL("antiresgate_tirar_da_lista.sql", RAIZ), "utf8");   // arquivo alternativo = para testar mutações
const REVERTER = readFileSync(new URL("antiresgate_tirar_da_lista_reverter.sql", RAIZ), "utf8");
let falhas = 0;
const ok = (c, m) => { console.log((c ? "OK    " : "FALHOU ") + m); if (!c) falhas++; };
const erroDe = async fn => { try { await fn(); return null; } catch (e) { return String(e.message || e); } };
const UID = { ana: "11111111-1111-1111-1111-111111111111", bia: "22222222-2222-2222-2222-222222222222", admin: "55555555-5555-5555-5555-555555555555" };

async function banco() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated;
    create table public.joiners (id serial primary key, cog text unique, nome text, bloqueado boolean default false);
    create table public.contas_joiner (user_id uuid primary key, joiner_id int);
    create table public.admin_roles (user_id uuid primary key);
    create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.admin_roles a where a.user_id = auth.uid()) $$;
    create function public.meu_cog() returns text language sql stable security definer set search_path = '' as $$ select j.cog from public.contas_joiner c join public.joiners j on j.id = c.joiner_id where c.user_id = auth.uid() $$;
    create function public.cog_e_da_conta(p_cog text) returns boolean language sql stable security definer set search_path = '' as $$ select p_cog is not null and lower(btrim(p_cog)) = lower(btrim(public.meu_cog())) $$;
    grant execute on function public.is_admin(), public.meu_cog(), public.cog_e_da_conta(text) to authenticated;
    create table public.masterlist (id bigserial primary key, cog text, nome text, ceg text, nome_do_item text, valor_item numeric default 0, frete_inter numeric default 0, taxa_rf numeric default 0,
      info_adicionais text, status text, na_loja boolean default false, oculto_joiner boolean not null default false,
      pago_item boolean, pago_frete boolean, pago_rf boolean, id_linha text);
    create table public.claims (id bigint generated always as identity primary key, joiner_cog text, joiner_nome text, joiner_email text, masterlist_id bigint, ceg text,
      nome_do_item text, valor numeric, vencimento date, status text default 'pendente', created_at timestamptz default now());
    alter table public.claims enable row level security;
    revoke all on table public.claims from anon, public;
    grant select, insert, update, delete on table public.claims to authenticated;
    create policy admin_tudo on public.claims for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
    -- masterlist COMO NO AR (o erro de 10/12): permissão POR COLUNA; oculto_joiner fica de fora para a conta logada (nem ler, nem gravar)
    alter table public.masterlist enable row level security;
    grant select (id, cog, nome, ceg, nome_do_item, valor_item, frete_inter, taxa_rf, info_adicionais, status, na_loja, pago_item, pago_frete, pago_rf, id_linha) on public.masterlist to authenticated;
    grant update (cog, nome, na_loja) on public.masterlist to authenticated;
    create policy le on public.masterlist for select to authenticated using (true);
    create policy admin_edita on public.masterlist for update to authenticated using ((select public.is_admin()));
    grant usage on all sequences in schema public to authenticated;

    insert into public.joiners (cog, nome, bloqueado) values ('ana', 'Ana', false), ('bia', 'Bia', false);
    insert into public.contas_joiner values ('${UID.ana}', 1), ('${UID.bia}', 2);
    insert into public.admin_roles values ('${UID.admin}');
    insert into public.masterlist (id, cog, nome, ceg, nome_do_item, valor_item, frete_inter, taxa_rf, status, na_loja, oculto_joiner, pago_item, pago_frete, pago_rf) values
      ( 1, 'disponivel', 'disponivel', 'CEG A', 'FELIX PHOTOCARD A',   40, 5, 2, 'No Brasil', false, false, false, false, false),
      ( 2, 'disponível', 'Disponível', 'CEG B', 'HAN PHOTOCARD B',     30, 0, 0, 'Comprado',  null,  false, null,  null,  null),
      ( 3, 'disponivel', 'disponivel', 'CLAIM', 'ITEM DE SET',         60, 0, 0, null,        false, false, false, false, false),
      ( 4, 'disponivel', 'disponivel', null,    'ITEM SEM CEG',        10, 0, 0, null,        false, false, false, false, false),
      ( 5, 'ana',        'Ana',        'CEG A', 'ITEM QUE TEM DONA',   70, 0, 0, null,        false, false, false, false, false),
      ( 6, 'bia',        'Bia',        'CEG A', 'ITEM DA BIA OCULTO',  70, 0, 0, null,        false, true,  false, false, false),
      ( 7, 'disponivel', 'disponivel', 'CEG C', 'ITEM JA TIRADO',      20, 0, 0, null,        false, true,  false, false, false);
    select setval('public.masterlist_id_seq', 100);
  `);
  return db;
}
const como = async (db, quem, fn) => {
  await db.exec(quem === "anon" ? "set role anon" : `set role authenticated; select set_config('request.jwt.claim.sub', '${UID[quem] || ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
};
const tirar = (db, quem, id, tirarFlag = true) => como(db, quem, () => db.query("select public.antiresgate_tirar($1, $2) as r", [id, tirarFlag]));
const tirados = (db, quem) => como(db, quem, async () => (await db.query("select * from public.antiresgate_tirados()")).rows);
const lista = (db, quem) => como(db, quem, async () => (await db.query("select * from public.antiresgate_itens()")).rows);
const ids = rows => rows.map(r => Number(r.id)).join(",");
const oculto = async (db, id) => (await db.query("select oculto_joiner from public.masterlist where id = $1", [id])).rows[0]?.oculto_joiner;
const assinatura = async db => (await db.query("select md5(coalesce(string_agg(t::text, '|' order by id), '')) as h from public.masterlist t")).rows[0].h;

const db = await banco();

// ── 0) o problema original: sem a função, nem a administradora consegue ───────────────────────────────────────────────
ok(/permission denied/i.test(await erroDe(() => como(db, "admin", () => db.query("update public.masterlist set oculto_joiner = true where id = 1"))) || ""), "ANTES: a administradora gravando oculto_joiner direto recebe 'permission denied for table masterlist' (o erro de 10/12)");

// ── 1) aplicar (precisa do antiresgate.sql já aplicado, como no ar) ───────────────────────────────────────────────────
ok(/antiresgate_elegiveis/.test(await erroDe(() => db.exec(SQL)) || "") && (await erroDe(() => db.exec("rollback")), true), "sem o antiresgate.sql aplicado antes, o arquivo PARA e avisa (nada é alterado)");
{ const e0 = await erroDe(() => db.exec(BASE_SQL)); if (e0) await erroDe(() => db.exec("rollback")); ok(e0 === null, "antiresgate.sql (base) aplica sem erro" + (e0 ? " — " + e0 : "")); }
const antes = await assinatura(db);
{ const e1 = await erroDe(() => db.exec(SQL)); if (e1) await erroDe(() => db.exec("rollback")); ok(e1 === null, "antiresgate_tirar_da_lista.sql aplica sem erro" + (e1 ? " — " + e1 : "")); }
ok(await erroDe(() => db.exec(SQL)) === null, "aplicar de novo também não dá erro (pode rodar duas vezes)");
ok(await assinatura(db) === antes, "aplicar não muda nenhum item da masterlist");

// ── 2) quem pode ────────────────────────────────────────────────────────────────────────────────────────────────────
ok(/somente a administração/.test(await erroDe(() => tirar(db, "ana", 1)) || "") && await oculto(db, 1) === false, "joiner comum chamando tirar: 'somente a administração' e nada muda");
ok(/somente a administração/.test(await erroDe(() => tirados(db, "ana")) || ""), "joiner comum chamando a lista de tirados: recusada");
ok(/permission denied/i.test(await erroDe(() => tirar(db, "anon", 1)) || "") && /permission denied/i.test(await erroDe(() => tirados(db, "anon")) || ""), "visitante (anon): permission denied nas duas funções");

// ── 3) tirar e devolver (administradora) ─────────────────────────────────────────────────────────────────────────────
ok(ids(await lista(db, "ana")) === "1,2", `antes: a lista do ANTIRESGATE tem os itens 1 e 2 (veio ${ids(await lista(db, "ana"))})`);
ok((await tirar(db, "admin", 1)).rows[0].r === true && await oculto(db, 1) === true, "administradora tira o item 1: oculto_joiner = true");
ok(ids(await lista(db, "ana")) === "2", "o item 1 sai da lista do ANTIRESGATE para as joiners na hora");
ok(ids(await lista(db, "admin")) === "2", "e também para a administradora");
ok(ids(await tirados(db, "admin")) === "1,7", `'Tirados da lista' mostra o item 1 e o 7 (que já estava tirado), e só 'disponível' (veio ${ids(await tirados(db, "admin"))})`);
const t1 = (await tirados(db, "admin")).find(r => Number(r.id) === 1);
ok(t1.ceg === "CEG A" && t1.nome_do_item === "FELIX PHOTOCARD A" && Number(t1.valor_item) === 40 && Number(t1.frete_inter) === 5 && Number(t1.taxa_rf) === 2 && Object.keys(t1).sort().join() === "ceg,frete_inter,id,nome_do_item,taxa_rf,valor_item", "a lista de tirados traz só id, CEG, item, valor, frete e taxa");
ok((await tirar(db, "admin", 1, false)).rows[0].r === true && await oculto(db, 1) === false, "administradora devolve o item 1: oculto_joiner = false");
ok(ids(await lista(db, "ana")) === "1,2", "o item 1 volta para a lista do ANTIRESGATE");
ok((await tirar(db, "admin", 1)).rows[0].r === true && (await tirar(db, "admin", 1)).rows[0].r === true && await oculto(db, 1) === true, "tirar duas vezes o mesmo item é inofensivo");
await tirar(db, "admin", 1, false);

// ── 4) o que NÃO pode ser tirado ────────────────────────────────────────────────────────────────────────────────────
const h0 = await assinatura(db);
for (const [id, motivo] of [[5, "item que tem dona"], [6, "item de outra pessoa já oculto (duplicado)"], [3, "item de set (CEG = CLAIM)"], [4, "item sem CEG"], [9999, "item que não existe"]]) {
  const e = await erroDe(() => tirar(db, "admin", id));
  ok(/item não encontrado ou não é um item "disponível"/.test(e || ""), `recusa: ${motivo}`);
}
for (const [id, motivo] of [[5, "item que tem dona"], [6, "item oculto que tem dona"], [3, "item de set"]]) {
  const e = await erroDe(() => tirar(db, "admin", id, false));
  ok(/não é um item "disponível"/.test(e || ""), `recusa ao DEVOLVER: ${motivo}`);
}
ok(await assinatura(db) === h0, "as recusas não alteraram nenhum item");
ok(await oculto(db, 6) === true, "o item oculto que tem dono (6) continua oculto");
ok(/informe o item/.test(await erroDe(() => como(db, "admin", () => db.query("select public.antiresgate_tirar(null, true)"))) || "") && /informe o item/.test(await erroDe(() => como(db, "admin", () => db.query("select public.antiresgate_tirar(1, null)"))) || ""), "id ou flag vazios: recusados");

// ── 5) tirar não apaga nada ─────────────────────────────────────────────────────────────────────────────────────────
const n0 = Number((await db.query("select count(*)::int as n from public.masterlist")).rows[0].n);
await tirar(db, "admin", 1); await tirar(db, "admin", 2);
ok(Number((await db.query("select count(*)::int as n from public.masterlist")).rows[0].n) === n0, "tirar não apaga linha nenhuma");
ok(ids(await lista(db, "ana")) === "", "com os itens 1 e 2 tirados, a lista do ANTIRESGATE fica vazia");
await tirar(db, "admin", 1, false); await tirar(db, "admin", 2, false);

// ── 6) permissões ───────────────────────────────────────────────────────────────────────────────────────────────────
ok((await db.query("select has_function_privilege('anon', 'public.antiresgate_tirar(bigint, boolean)', 'execute') as a, has_function_privilege('authenticated', 'public.antiresgate_tirar(bigint, boolean)', 'execute') as b, has_function_privilege('anon', 'public.antiresgate_tirados()', 'execute') as c, has_function_privilege('authenticated', 'public.antiresgate_tirados()', 'execute') as d")).rows[0]
  .toString() !== "", "(permissões consultadas)");
{ const p = (await db.query("select has_function_privilege('anon', 'public.antiresgate_tirar(bigint, boolean)', 'execute') as a, has_function_privilege('authenticated', 'public.antiresgate_tirar(bigint, boolean)', 'execute') as b, has_function_privilege('anon', 'public.antiresgate_tirados()', 'execute') as c, has_function_privilege('authenticated', 'public.antiresgate_tirados()', 'execute') as d")).rows[0];
  ok(p.a === false && p.b === true && p.c === false && p.d === true, "permissões: visitante não executa; conta logada executa (e a função confere se é administração)"); }

// ── 7) desfazer ─────────────────────────────────────────────────────────────────────────────────────────────────────
await tirar(db, "admin", 1);
const h1 = await assinatura(db);
{ const er = await erroDe(() => db.exec(REVERTER)); if (er) await erroDe(() => db.exec("rollback")); ok(er === null, "o arquivo de desfazer roda sem erro" + (er ? " — " + er : "")); }
ok((await db.query("select count(*)::int as n from pg_proc where proname in ('antiresgate_tirar', 'antiresgate_tirados')")).rows[0].n === 0, "as duas funções somem");
ok(await assinatura(db) === h1 && await oculto(db, 1) === true, "desfazer não altera nenhum item (o item já tirado continua tirado, como avisado no arquivo)");
ok(ids(await lista(db, "ana")) === "2", "e a lista do ANTIRESGATE continua funcionando (a base não é desfeita)");
ok(await erroDe(() => db.exec(REVERTER)) === null, "desfazer duas vezes também não dá erro");

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DE TIRAR DA LISTA (SQL) PASSARAM");
process.exit(falhas ? 1 : 0);
