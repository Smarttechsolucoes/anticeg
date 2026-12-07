// Teste do ANTIRESGATE (supabase/sql/antiresgate.sql e antiresgate_reverter.sql) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Reproduz as regras de claims que estão no ar (J4c-2: a joiner lê e cria só a própria claim, sempre 'pendente'; a administradora faz tudo)
// e uma masterlist que NÃO deixa a joiner ler os itens fora da vitrine (pior caso): a lista tem de vir mesmo assim, pela função.
// Uso: npm i --no-save @electric-sql/pglite && node tests/sql/antiresgate.mjs [arquivo-sql-alternativo]
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const RAIZ = new URL("../../supabase/sql/", import.meta.url);
const SQL = readFileSync(process.argv[2] || new URL("antiresgate.sql", RAIZ), "utf8");
const REVERTER = readFileSync(new URL("antiresgate_reverter.sql", RAIZ), "utf8");
let falhas = 0;
const ok = (c, m) => { console.log((c ? "OK    " : "FALHOU ") + m); if (!c) falhas++; };
const erroDe = async fn => { try { await fn(); return null; } catch (e) { return String(e.message || e); } };

const UID = { ana: "11111111-1111-1111-1111-111111111111", bia: "22222222-2222-2222-2222-222222222222", cami: "33333333-3333-3333-3333-333333333333", semcad: "44444444-4444-4444-4444-444444444444", admin: "55555555-5555-5555-5555-555555555555" };

async function banco({ semOculto = false, pagoTexto = false } = {}) {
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
      info_adicionais text, status text, na_loja boolean default false, ${semOculto ? "" : "oculto_joiner boolean not null default false,"}
      pago_item ${pagoTexto ? "text" : "boolean"}, pago_frete boolean, pago_rf boolean, id_linha text);
    create table public.claims (id bigint generated always as identity primary key, joiner_cog text, joiner_nome text, joiner_email text, masterlist_id bigint, ceg text,
      nome_do_item text, valor numeric, vencimento date, status text default 'pendente', created_at timestamptz default now());
    -- claims como no ar (J4c-2)
    alter table public.claims enable row level security;
    revoke all on table public.claims from anon, public;
    grant select, insert, update, delete on table public.claims to authenticated;
    create policy admin_tudo on public.claims for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
    create policy joiner_le_proprios on public.claims for select to authenticated using (public.cog_e_da_conta(joiner_cog));
    create policy joiner_cria_proprio on public.claims for insert to authenticated with check (public.cog_e_da_conta(joiner_cog) and status = 'pendente');
    create policy joiner_desfaz_proprio on public.claims for update to authenticated using (public.cog_e_da_conta(joiner_cog) and status = 'pendente') with check (public.cog_e_da_conta(joiner_cog) and status = 'rejeitado');
    -- masterlist no pior caso: a joiner só lê o que é dela e a vitrine da ANTICEG
    alter table public.masterlist enable row level security;
    grant select on public.masterlist to authenticated;
    grant update on public.masterlist to authenticated;
    create policy le on public.masterlist for select to authenticated using ((select public.is_admin()) or na_loja is true or public.cog_e_da_conta(cog));
    create policy admin_edita on public.masterlist for update to authenticated using ((select public.is_admin()));
    grant usage on all sequences in schema public to authenticated;

    insert into public.joiners (cog, nome, bloqueado) values ('ana', 'Ana', false), ('bia', 'Bia', false), ('cami', 'Cami', true);
    insert into public.contas_joiner values ('${UID.ana}', 1), ('${UID.bia}', 2), ('${UID.cami}', 3);
    insert into public.admin_roles values ('${UID.admin}');
  `);
  if (!semOculto && !pagoTexto) {
    await db.exec(`
      insert into public.masterlist (id, cog, nome, ceg, nome_do_item, valor_item, frete_inter, taxa_rf, info_adicionais, status, na_loja, oculto_joiner, pago_item, pago_frete, pago_rf) values
        ( 1, 'disponivel', 'disponivel', 'CEG A',  'FELIX PHOTOCARD A',     40, 5, 2, 'sem POB', 'No Brasil', false, false, false, false, false),
        ( 2, 'disponível', 'Disponível', 'CEG B',  'HAN PHOTOCARD B',       30, 0, 0, null,      'Comprado',  null,  false, null,  null,  null),
        ( 3, 'disponivel', 'disponivel', 'CEG A',  'ITEM NA VITRINE',       50, 0, 0, null,      null,        true,  false, false, false, false),
        ( 4, 'disponivel', 'disponivel', 'CEG C',  'ITEM COM ITEM PAGO',    60, 0, 0, null,      null,        false, false, true,  false, false),
        ( 5, 'disponivel', 'disponivel', 'CEG C',  'ITEM COM TAXA PAGA',    60, 0, 0, null,      null,        false, false, false, false, true),
        ( 6, 'disponivel', 'disponivel', 'CEG C',  'ITEM OCULTADO',         60, 0, 0, null,      null,        false, true,  false, false, false),
        ( 7, 'disponivel', 'disponivel', 'CLAIM',  'ITEM DE SET',           60, 0, 0, null,      null,        false, false, false, false, false),
        ( 8, 'disponivel', 'disponivel', 'CEG D',  'ITEM COM CLAIM PENDENTE', 20, 0, 0, null,    null,        false, false, false, false, false),
        ( 9, 'disponivel', 'disponivel', 'CEG D',  'ITEM COM CLAIM APROVADA', 20, 0, 0, null,    null,        false, false, false, false, false),
        (10, 'disponivel', 'disponivel', 'CEG D',  'ITEM COM CLAIM REJEITADA', 25, 1, 0, null,   null,        false, false, false, false, false),
        (11, 'ana',        'Ana',        'CEG A',  'ITEM DA ANA',           70, 0, 0, null,      null,        false, false, false, false, false),
        (12, 'disponivel', 'disponivel', null,     'ITEM SEM CEG',          10, 0, 0, null,      null,        false, false, false, false, false),
        (13, 'disponivel', 'disponivel', 'CEG E',  'ITEM COM FRETE PAGO',   10, 3, 0, null,      null,        false, false, false, true,  false);
      select setval('public.masterlist_id_seq', 100);
      insert into public.claims (joiner_cog, joiner_nome, masterlist_id, ceg, nome_do_item, valor, status) values
        ('bia', 'Bia', 8,  'CEG D', 'ITEM COM CLAIM PENDENTE', 20, 'pendente'),
        ('bia', 'Bia', 9,  'CEG D', 'ITEM COM CLAIM APROVADA', 20, 'aprovado'),
        ('bia', 'Bia', 10, 'CEG D', 'ITEM COM CLAIM REJEITADA', 26, 'rejeitado');
    `);
  }
  return db;
}

const como = async (db, quem, fn) => {
  await db.exec(quem === "anon" ? "set role anon" : `set role authenticated; select set_config('request.jwt.claim.sub', '${UID[quem] || ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
};
const lista = async (db, quem) => como(db, quem, async () => (await db.query("select * from public.antiresgate_itens()")).rows);
const darClaim = (db, quem, id, extra = {}) => como(db, quem, () => db.query(
  `insert into public.claims (joiner_cog, joiner_nome, masterlist_id, ceg, nome_do_item, valor, vencimento, status, origem) values ($1, $2, $3, $4, $5, $6, current_date + 20, 'pendente', $7) returning id, ceg, nome_do_item, valor, status, origem`,
  [extra.cog || quem, quem, id, extra.ceg ?? "CEG FALSO", extra.nome ?? "NOME FALSO", extra.valor ?? 1, extra.origem === undefined ? "antiresgate" : extra.origem]));
const assinatura = async (db, tabela) => (await db.query(`select md5(coalesce(string_agg(t::text, '|' order by id), '')) as h from public.${tabela} t`)).rows[0].h;
const ids = rows => rows.map(r => Number(r.id)).join(",");

// ── 1) aplicar ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const db = await banco();
const mlAntes = await assinatura(db, "masterlist");
const claimsAntes = await assinatura(db, "claims");
{ const eAp = await erroDe(() => db.exec(SQL)); if (eAp) { await erroDe(() => db.exec("rollback")); } ok(eAp === null, "o arquivo SQL aplica sem erro" + (eAp ? " — " + eAp : "")); }
ok(await erroDe(() => db.exec(SQL)) === null, "aplicar de novo também não dá erro (pode rodar duas vezes)");
ok(await assinatura(db, "masterlist") === mlAntes, "aplicar não muda nenhum item da masterlist");
const semOrigem = (await db.query("select md5(coalesce(string_agg((id, joiner_cog, joiner_nome, joiner_email, masterlist_id, ceg, nome_do_item, valor, vencimento, status, created_at)::text, '|' order by id), '')) as h, count(*) filter (where origem is not null)::int as n from public.claims")).rows[0];
ok(semOrigem.h === claimsAntes && semOrigem.n === 0, "as claims que já existiam continuam iguais e com origem vazia");

// ── 2) quem entra na lista ──────────────────────────────────────────────────────────────────────────────────────────────
const doAna = await lista(db, "ana");
ok(ids(doAna) === "1,2,10", `joiner logada vê só os 3 itens certos (veio ${ids(doAna)}): fora da vitrine, sem pagamento, não ocultado, sem claim ativa; a rejeitada não conta`);
ok(Object.keys(doAna[0]).sort().join(",") === "ceg,frete_inter,id,info_adicionais,nome_do_item,status,taxa_rf,valor_item", `só as colunas da vitrine saem (${Object.keys(doAna[0]).sort().join(",")})`);
const um = doAna.find(r => Number(r.id) === 1);
ok(um.ceg === "CEG A" && um.nome_do_item === "FELIX PHOTOCARD A" && Number(um.valor_item) === 40 && Number(um.frete_inter) === 5 && Number(um.taxa_rf) === 2 && um.info_adicionais === "sem POB" && um.status === "No Brasil", "os dados do item vêm certos");
ok(await como(db, "ana", async () => (await db.query("select count(*)::int as n from public.masterlist where na_loja is not true and cog <> 'ana'")).rows[0].n) === 0, "(pior caso confirmado: pela tabela a joiner não enxerga nenhum item fora da vitrine; a lista vem pela função)");
ok(ids(await lista(db, "admin")) === "1,2,10", "a administradora vê a mesma lista");
ok(/entre na sua conta/.test(await erroDe(() => lista(db, "semcad")) || ""), "conta sem cadastro: recusa com 'entre na sua conta'");
ok(/permission denied/i.test(await erroDe(() => como(db, "anon", () => db.query("select * from public.antiresgate_itens()"))) || ""), "visitante (anon): permission denied");
ok(/permission denied/i.test(await erroDe(() => como(db, "ana", () => db.query("select * from public.antiresgate_elegiveis()"))) || ""), "a função interna (sem a checagem de conta) não pode ser chamada por joiner");
ok(/permission denied/i.test(await erroDe(() => como(db, "anon", () => db.query("select * from public.antiresgate_elegiveis()"))) || ""), "nem por visitante");

// ── 3) dar claim ────────────────────────────────────────────────────────────────────────────────────────────────────────
const r1 = (await darClaim(db, "ana", 1)).rows[0];
ok(r1.ceg === "CEG A" && r1.nome_do_item === "FELIX PHOTOCARD A" && Number(r1.valor) === 47 && r1.status === "pendente" && r1.origem === "antiresgate", `a claim grava CEG, item e valor (40+5+2=47) da masterlist, não o que a tela mandou (${r1.ceg} / ${r1.nome_do_item} / ${r1.valor})`);
ok(ids(await lista(db, "bia")) === "2,10", "o item com claim em análise sai da lista na hora (para todo mundo)");
let e = await erroDe(() => darClaim(db, "bia", 1));
ok(/ANTIRESGATE_INDISPONIVEL/.test(e || ""), "outra joiner tentando o mesmo item: recusado ('não está mais no ANTIRESGATE')");
for (const [id, motivo] of [[3, "item da vitrine ANTICEG"], [4, "item com o item pago"], [5, "item com a taxa paga"], [13, "item com o frete pago"], [6, "item ocultado"], [7, "item de set (CLAIM)"], [8, "item com claim pendente"], [9, "item com claim aprovada"], [11, "item com dono"], [12, "item sem CEG"], [999, "item que não existe"]]) {
  e = await erroDe(() => darClaim(db, "bia", id));
  ok(/ANTIRESGATE_INDISPONIVEL/.test(e || ""), `claim do ANTIRESGATE recusada: ${motivo}`);
}
e = await erroDe(() => darClaim(db, "cami", 2));
ok(/ANTIRESGATE_BLOQUEADA/.test(e || ""), "joiner bloqueada: recusada");
e = await erroDe(() => darClaim(db, "bia", 2, { cog: "ana" }));
ok(/row-level security|violates/i.test(e || ""), "claim em nome de outra joiner: as regras de hoje continuam recusando");
e = await erroDe(() => darClaim(db, "bia", 2, { origem: "qualquer" }));
ok(/claims_origem_valida|check constraint/i.test(e || ""), "origem fora do combinado é recusada");

// trava do banco quando duas chegam juntas (o gatilho não vê a outra ainda): o índice único segura
await db.exec("begin; alter table public.claims disable trigger antiresgate_antes_da_claim;");
await db.exec("insert into public.claims (joiner_cog, masterlist_id, status, origem) values ('bia', 2, 'pendente', 'antiresgate')");
e = await erroDe(() => db.exec("insert into public.claims (joiner_cog, masterlist_id, status, origem) values ('ana', 2, 'pendente', 'antiresgate')"));
await db.exec("rollback");
ok(/claims_antiresgate_um_por_item|duplicate key|unique/i.test(e || ""), "duas claims ativas do ANTIRESGATE no mesmo item, ao mesmo tempo: a segunda é recusada pela trava (duplicate key)");
ok((await db.query("select count(*)::int as n from pg_trigger where tgname = 'antiresgate_antes_da_claim' and tgenabled = 'O'")).rows[0].n === 1, "(o gatilho voltou ligado depois do teste da trava)");

// a ANTICEG e as claims de sets continuam iguais (o gatilho não toca nelas)
const anticeg = (await darClaim(db, "bia", 3, { ceg: "CEG A", nome: "ITEM NA VITRINE", valor: 50, origem: null })).rows[0];
ok(anticeg.origem === null && Number(anticeg.valor) === 50 && anticeg.ceg === "CEG A", "claim da ANTICEG (sem origem) é gravada exatamente como a tela manda, como hoje");
const setClaim = (await darClaim(db, "bia", 7, { ceg: "CLAIM", nome: "ITEM DE SET", valor: 60, origem: null })).rows[0];
ok(setClaim.origem === null && setClaim.ceg === "CLAIM", "claim de set (CEG CLAIM) também continua igual");

ok(await assinatura(db, "masterlist") === mlAntes, "nenhuma claim mexeu em item da masterlist");

// ── 4) desfazer, rejeitar e aprovar ─────────────────────────────────────────────────────────────────────────────────────
const r2 = (await darClaim(db, "bia", 2)).rows[0];
ok(Number(r2.valor) === 30 && ids(await lista(db, "ana")) === "10", "segunda claim (Bia no item 2) e a lista fica só com o item 10");
await como(db, "bia", () => db.query("update public.claims set status = 'rejeitado' where id = $1", [r2.id]));
ok(ids(await lista(db, "ana")) === "2,10", "a joiner desfez a própria claim: o item volta sozinho para o ANTIRESGATE");
const r3 = (await darClaim(db, "ana", 2)).rows[0];
ok(Number(r3.valor) === 30, "e outra pessoa consegue dar claim nele (a rejeitada não trava)");
await como(db, "admin", () => db.query("update public.claims set status = 'rejeitado' where id = $1", [r3.id]));
ok(ids(await lista(db, "ana")) === "2,10", "a administradora rejeitou: o item volta para o ANTIRESGATE e continua fora da vitrine (na_loja não muda)");
ok((await db.query("select na_loja from public.masterlist where id = 2")).rows[0].na_loja === null, "(na_loja do item 2 continua como estava)");
await como(db, "admin", async () => {
  await db.query("update public.masterlist set cog = 'ana', nome = 'Ana' where id = 1");
  await db.query("update public.claims set status = 'aprovado' where id = $1", [r1.id]);
});
ok(ids(await lista(db, "bia")) === "2,10", "a administradora aprovou a claim da Ana no item 1: ele continua fora da lista (agora tem dona)");
ok(ids(await como(db, "ana", async () => (await db.query("select * from public.claims where origem = 'antiresgate' order by id")).rows)) === [r1.id, r3.id].map(Number).join(","), "a joiner continua vendo só as próprias claims");

// ── 5) reverter ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const claimsAntesReverter = await assinatura(db, "claims"), mlAntesReverter = await assinatura(db, "masterlist");
ok(await erroDe(() => db.exec(REVERTER)) === null, "o reverter roda sem erro");
const sobra = (await db.query(`select (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'antiresgate%') as funcoes,
  (select count(*)::int from pg_trigger where tgname = 'antiresgate_antes_da_claim') as gatilhos, to_regclass('public.claims_antiresgate_um_por_item') is null as sem_indice,
  (select count(*)::int from information_schema.columns where table_name = 'claims' and column_name = 'origem') as coluna`)).rows[0];
ok(sobra.funcoes === 0 && sobra.gatilhos === 0 && sobra.sem_indice === true, "depois do reverter não sobra função, gatilho nem trava");
ok(sobra.coluna === 1 && await assinatura(db, "claims") === claimsAntesReverter && await assinatura(db, "masterlist") === mlAntesReverter, "a coluna origem fica (as claims do ANTIRESGATE continuam marcadas) e nenhuma claim ou item muda");
ok(/does not exist|não existe/i.test(await erroDe(() => lista(db, "ana")) || ""), "a função some (a tela trata isso como 'ANTIRESGATE fechado')");
ok(await erroDe(() => db.exec(SQL)) === null && ids(await lista(db, "ana")) === "2,10", "dá para aplicar de novo depois do reverter, e a lista volta igual");
await db.close();

// ── 6) as conferências do começo param tudo quando o banco não é o esperado ───────────────────────────────────────────
for (const [opc, motivo, re] of [[{ semOculto: true }, "masterlist sem oculto_joiner", /14 colunas/], [{ pagoTexto: true }, "pago_item como texto", /verdadeiro\/falso/]]) {
  const d = await banco(opc);
  const err = await erroDe(() => d.exec(SQL));
  await erroDe(() => d.exec("rollback"));
  const col = (await d.query("select count(*)::int as n from information_schema.columns where table_name = 'claims' and column_name = 'origem'")).rows[0].n;
  ok(re.test(err || "") && col === 0, `${motivo}: o arquivo para com mensagem clara e NADA muda (${(err || "sem erro").slice(0, 90)})`);
  await d.close();
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DO SQL DO ANTIRESGATE PASSARAM");
process.exit(falhas ? 1 : 0);
