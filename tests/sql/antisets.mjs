// Teste do antiSETS (supabase/sql/antisets.sql e antisets_reverter.sql) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Prova: tabelas fechadas (visitante e conta logada não leem nem gravam direto), só o responsável edita, vaga nunca vai para duas pessoas,
// OT8 divide em centavos sem perder nenhum, variado confere a soma, link do Mercari único, limites, e o desfazer.
// Uso: node tests/sql/antisets.mjs [arquivo-sql-alternativo]   (precisa de @electric-sql/pglite instalado)
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const RAIZ = new URL("../../supabase/sql/", import.meta.url);
const SQL = readFileSync(process.argv[2] || new URL("antisets.sql", RAIZ), "utf8");
const REVERTER = readFileSync(new URL("antisets_reverter.sql", RAIZ), "utf8");
let falhas = 0;
const ok = (c, m) => { console.log((c ? "OK    " : "FALHOU ") + m); if (!c) falhas++; };
const erroDe = async fn => { try { await fn(); return null; } catch (e) { return String(e.message || e); } };

const UID = { ana: "11111111-1111-1111-1111-111111111111", bia: "22222222-2222-2222-2222-222222222222", cami: "33333333-3333-3333-3333-333333333333",
  semcad: "44444444-4444-4444-4444-444444444444", admin: "55555555-5555-5555-5555-555555555555", duda: "66666666-6666-6666-6666-666666666666" };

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
  create function public.meu_cog() returns text language sql stable security definer set search_path = '' as $$
    select j.cog from public.contas_joiner c join public.joiners j on j.id = c.joiner_id where c.user_id = auth.uid() and not coalesce(j.bloqueado, false) $$;
  grant execute on function public.is_admin(), public.meu_cog() to authenticated;
  insert into public.joiners (cog, nome, bloqueado) values ('ana', 'Ana', false), ('bia', 'Bia', false), ('cami', 'Cami', true), ('duda', 'Duda', false);
  insert into public.contas_joiner values ('${UID.ana}', 1), ('${UID.bia}', 2), ('${UID.cami}', 3), ('${UID.duda}', 4);
  insert into public.admin_roles values ('${UID.admin}');
`);

const como = async (quem, fn) => {
  await db.exec(quem === "anon" ? "set role anon" : `set role authenticated; select set_config('request.jwt.claim.sub', '${UID[quem] || ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
};
const rpc = (quem, nome, ...args) => como(quem, async () => {
  const marcas = args.map((_, i) => `$${i + 1}`).join(", ");
  const { rows } = await db.query(`select public.${nome}(${marcas}) as r`, args.map(a => (a !== null && typeof a === "object" && !Array.isArray(a)) || (Array.isArray(a) && a.some(x => x && typeof x === "object")) ? JSON.stringify(a) : a));
  return rows[0].r;
});
const mural = async quem => rpc(quem, "antisets_mural");
const codigo = async fn => { const m = await erroDe(fn); return m; };
const M = n => `m${String(n).padStart(11, "0")}`;
const sets = async quem => (await mural(quem));
const soma = v => v.reduce((a, x) => a + x.valor, 0);

// ── 1) aplicar ──────────────────────────────────────────────────────────────────────────────────────────────────────
{ const e = await erroDe(() => db.exec(SQL)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "o arquivo SQL aplica sem erro" + (e ? " — " + e : "")); }
ok(/já existe|ja existe/i.test(await erroDe(() => db.exec(SQL)) || ""), "aplicar de novo é recusado com 'já existe' (nada é duplicado)");
await erroDe(() => db.exec("rollback"));

// ── 2) tabelas fechadas ─────────────────────────────────────────────────────────────────────────────────────────────
for (const t of ["antisets", "antisets_vagas", "antisets_favoritos"]) {
  ok(/permission denied/i.test(await codigo(() => como("anon", () => db.query(`select * from public.${t}`))) || ""), `visitante não lê ${t}`);
  ok(/permission denied/i.test(await codigo(() => como("ana", () => db.query(`select * from public.${t}`))) || ""), `conta logada não lê ${t} direto`);
  ok(/permission denied/i.test(await codigo(() => como("ana", () => db.query(`delete from public.${t}`))) || ""), `conta logada não apaga ${t} direto`);
}
ok(/permission denied/i.test(await codigo(() => como("ana", () => db.query("insert into public.antisets (cog, nome, anuncio, tipo, total_centavos) values ('ana', 'x', 'm00000000001', 'ot8', 800)"))) || ""), "conta logada não cria set direto");
ok(/permission denied/i.test(await codigo(() => como("admin", () => db.query("select * from public.antisets"))) || ""), "nem a administradora lê a tabela direto (só pelas funções)");
for (const f of ["antisets_mural()", "antisets_reservar(null, null)"]) {
  ok(/permission denied/i.test(await codigo(() => como("anon", () => db.query(`select public.${f}`))) || ""), `visitante não executa ${f.split("(")[0]}`);
}
ok(/conta_inativa/.test(await codigo(() => rpc("semcad", "antisets_mural")) || ""), "conta sem cadastro: recusada ('conta_inativa')");
ok(/conta_inativa/.test(await codigo(() => rpc("cami", "antisets_mural")) || ""), "cadastro bloqueado: recusado");
ok((await sets("ana")).length === 0, "mural começa vazio");

// ── 3) criar OT8 ────────────────────────────────────────────────────────────────────────────────────────────────────
const idA = await rpc("ana", "antisets_criar", "  HOP · Soundwave  LD ", `  ${M(1).toUpperCase()}  `, "ot8", 32001, null, [1], 0);
let v = await sets("bia");
ok(v.length === 1 && v[0].nome === "HOP · Soundwave LD", "OT8 criado; espaços repetidos do nome somem");
ok(v[0].vagas.length === 8 && soma(v[0].vagas) === 32001, "8 vagas e a soma é exatamente o total (nenhum centavo perdido)");
ok(v[0].vagas.filter(x => x.valor === 4001).length === 1 && v[0].vagas.filter(x => x.valor === 4000).length === 7 && v[0].vagas[0].valor === 4001, "R$ 320,01: a sobra de 1 centavo vai para a 1ª vaga (4001 + 7×4000)");
ok(v[0].vagas.map(x => x.nome).join(",") === "Bang Chan,Lee Know,Changbin,Hyunjin,Han,Felix,Seungmin,I.N", "as 8 vagas do OT8 são os 8 membros, em ordem");
ok(v[0].anuncio === M(1) && v[0].responsavel === "ana" && v[0].status === "aberto", "link guardado normalizado; responsável vem do login (ana)");
ok(v[0].vagas[1].reservada && !v[0].vagas[0].reservada, "a vaga do responsável (Lee Know) já nasce reservada");
ok(v[0].vagas[1].quem === null && v[0].vagas[1].minha === false, "para outra pessoa (bia), o @ de quem reservou NÃO aparece");
v = await sets("ana");
ok(v[0].vagas[1].quem === "ana" && v[0].vagas[1].minha === true && v[0].meu === true, "para o responsável, a vaga dele aparece com o @ e como dele");

// ── 4) validações da criação ────────────────────────────────────────────────────────────────────────────────────────
const tenta = (quem, ...a) => codigo(() => rpc(quem, "antisets_criar", ...a));
ok(/link_repetido/.test(await tenta("bia", "Outro nome", M(1), "ot8", 32000, null, [0], 0) || ""), "mesmo link do Mercari em set vivo: recusado ('link_repetido')");
ok(/link_invalido/.test(await tenta("bia", "Nome", "https://jp.mercari.com/item/m1", "ot8", 32000, null, [0], 0) || ""), "link que não é só o código do anúncio: recusado");
ok(/nome_invalido/.test(await tenta("bia", "   ", M(2), "ot8", 32000, null, [0], 0) || ""), "nome vazio: recusado");
ok(/nome_invalido/.test(await tenta("bia", "x".repeat(49), M(2), "ot8", 32000, null, [0], 0) || ""), "nome com 49 letras: recusado");
ok(/tipo_invalido/.test(await tenta("bia", "N", M(2), "outro", 32000, null, [0], 0) || ""), "tipo desconhecido: recusado");
ok(/total_invalido/.test(await tenta("bia", "N", M(2), "ot8", 799, null, [0], 0) || ""), "OT8 abaixo de R$ 8,00 (menos de R$ 1,00 por vaga): recusado");
ok(/total_invalido/.test(await tenta("bia", "N", M(2), "ot8", 5000001, null, [0], 0) || ""), "total acima do teto: recusado");
ok(/sem_vaga_do_responsavel/.test(await tenta("bia", "N", M(2), "ot8", 32000, null, [], 0) || ""), "sem nenhuma vaga para o responsável: recusado");
ok(/sem_vaga_do_responsavel/.test(await tenta("bia", "N", M(2), "ot8", 32000, null, [8], 0) || ""), "vaga do responsável fora das 8: recusado");
ok(/sem_vaga_do_responsavel/.test(await tenta("bia", "N", M(2), "ot8", 32000, null, [0, 1], 0) || ""), "OT8 com 2 vagas para o responsável: recusado");
ok(/tema_invalido/.test(await tenta("bia", "N", M(2), "ot8", 32000, null, [0], 9) || ""), "tema fora de 0 a 3: recusado");
ok(/conta_inativa/.test(await tenta("semcad", "N", M(2), "ot8", 32000, null, [0], 0) || ""), "conta sem cadastro não cria");
const lin = [{ nome: "Han + Felix", valor_centavos: 10000 }, { nome: "Lee Know A", valor_centavos: 5050 }, { nome: "Lote extra", valor_centavos: 3000 }, { nome: "Pelúcia", valor_centavos: 1950 }];
ok(/soma_diferente/.test(await tenta("bia", "Var", M(3), "variado", 20001, lin, [0], 1) || ""), "variado com soma diferente do total: recusado");
ok(/valor_minimo/.test(await tenta("bia", "Var", M(3), "variado", 10099, [{ nome: "a", valor_centavos: 99 }, { nome: "b", valor_centavos: 10000 }], [1], 1) || ""), "vaga abaixo de R$ 1,00: recusada");
ok(/vagas_invalidas/.test(await tenta("bia", "Var", M(3), "variado", 10000, [{ nome: "a", valor_centavos: 10000 }], [0], 1) || ""), "variado com 1 vaga só: recusado");
ok(/vagas_invalidas/.test(await tenta("bia", "Var", M(3), "variado", 10000, null, [0], 1) || ""), "variado sem vagas: recusado");
ok(/vagas_invalidas/.test(await tenta("bia", "Var", M(3), "variado", 10000, [{ nome: "", valor_centavos: 5000 }, { nome: "b", valor_centavos: 5000 }], [0], 1) || ""), "vaga sem nome: recusada");
ok(/vagas_invalidas/.test(await tenta("bia", "Var", M(3), "variado", 10000, [{ nome: "a", valor_centavos: "12.5" }, { nome: "b", valor_centavos: 5000 }], [0], 1) || ""), "valor que não é número inteiro de centavos: recusado");
ok(/sem_vaga_livre/.test(await tenta("bia", "Var", M(3), "variado", 10000, [{ nome: "a", valor_centavos: 5000 }, { nome: "b", valor_centavos: 5000 }], [0, 1], 1) || ""), "responsável ocupando TODAS as vagas: recusado (precisa sobrar 1 para a comunidade)");
ok(/sem_vaga_do_responsavel/.test(await tenta("bia", "Var", M(3), "variado", 10000, [{ nome: "a", valor_centavos: 5000 }, { nome: "b", valor_centavos: 5000 }], [], 1) || ""), "variado sem vaga do responsável: recusado");
ok((await sets("bia")).length === 1, "nenhuma tentativa recusada deixou lixo no mural");

// ── 5) criar variado ────────────────────────────────────────────────────────────────────────────────────────────────
const idV = await rpc("bia", "antisets_criar", "Variado", M(3), "variado", 20000, lin.map(x => ({ ...x })), [1, 0], 2);
v = (await sets("bia")).find(s => s.id === idV);
ok(v && v.tipo === "variado" && v.vagas.length === 4 && soma(v.vagas) === 20000 && v.tema === 2, "variado criado com as 4 linhas e a soma conferida");
ok(v.vagas[0].reservada && v.vagas[1].reservada && !v.vagas[2].reservada && !v.vagas[3].reservada, "as duas vagas marcadas pela responsável nascem reservadas e as outras 2 ficam livres");

// ── 6) reservar ─────────────────────────────────────────────────────────────────────────────────────────────────────
ok(/escolha_vagas/.test(await codigo(() => rpc("duda", "antisets_reservar", idA, [])) || ""), "reservar sem escolher vaga: recusado");
ok(/vaga_ocupada/.test(await codigo(() => rpc("duda", "antisets_reservar", idA, [1])) || ""), "vaga que já tem dona: recusada ('vaga_ocupada')");
ok(/vaga_ocupada/.test(await codigo(() => rpc("duda", "antisets_reservar", idA, [2, 1])) || ""), "pedir 2 vagas com 1 ocupada: nenhuma é reservada (tudo ou nada)");
v = (await sets("duda")).find(s => s.id === idA);
ok(!v.vagas[2].reservada, "…e a vaga livre desse pedido continua livre");
await rpc("duda", "antisets_reservar", idA, [2, 5]);
v = (await sets("duda")).find(s => s.id === idA);
ok(v.vagas[2].minha && v.vagas[5].minha && v.vagas[2].quem === "duda" && !v.vagas[1].minha && v.vagas[1].quem === null, "duda reservou 2 vagas; vê as dela, mas não o @ da outra");
v = (await sets("bia")).find(s => s.id === idA);
ok(v.vagas[2].reservada && v.vagas[2].quem === null, "para a bia, a vaga da duda aparece só como reservada");
v = (await sets("ana")).find(s => s.id === idA);
ok(v.vagas[2].quem === "duda" && v.vagas[5].quem === "duda", "o responsável (ana) vê quem reservou cada vaga");
v = (await sets("admin")).find(s => s.id === idA);
ok(v.vagas[2].quem === "duda", "a administradora também vê");
ok(/vaga_ocupada/.test(await codigo(() => rpc("bia", "antisets_reservar", idA, [2])) || ""), "a bia não leva a vaga que a duda já levou");
ok(/conta_inativa/.test(await codigo(() => rpc("cami", "antisets_reservar", idA, [0])) || ""), "cadastro bloqueado não reserva");

// dois pedidos da MESMA vaga, um depois do outro (o PGlite tem uma conexão só: a corrida simultânea fica a cargo do "for update" na linha do set)
const pedidos = [];
for (const quem of ["bia", "duda"]) pedidos.push(await codigo(() => rpc(quem, "antisets_reservar", idA, [0])));
ok(pedidos[0] === null && /vaga_ocupada/.test(pedidos[1] || ""), "dois pedidos da mesma vaga: o 1º ganha e o 2º recebe 'vaga_ocupada'");
v = (await sets("ana")).find(s => s.id === idA);
ok(v.vagas[0].reservada && v.vagas[0].quem === "bia", "a vaga ficou com quem pediu primeiro (bia)");

// ── 7) completar o set ──────────────────────────────────────────────────────────────────────────────────────────────
await rpc("bia", "antisets_reservar", idA, [3, 4, 6]);
v = (await sets("ana")).find(s => s.id === idA);
ok(v.vagas.filter(x => !x.reservada).length === 1 && v.status === "aberto", "faltando 1 vaga, o set segue aberto");
await rpc("duda", "antisets_reservar", idA, [7]);
v = (await sets("ana")).find(s => s.id === idA);
ok(v.status === "completo" && v.vagas.every(x => x.reservada), "reservou a última vaga: o set vira 'completo'");
ok(/set_fechado/.test(await codigo(() => rpc("bia", "antisets_reservar", idA, [0])) || ""), "set completo não aceita mais reserva");
ok(/set_fechado/.test(await codigo(() => rpc("duda", "antisets_liberar", idA, 7)) || ""), "nem desistência (a administradora resolve)");
ok(/set_fechado/.test(await codigo(() => rpc("ana", "antisets_editar", idA, "Outro", M(1), 1, 32001, null)) || ""), "nem edição do responsável");

// ── 8) liberar ──────────────────────────────────────────────────────────────────────────────────────────────────────
ok(/sem_vaga_livre/.test(await codigo(() => rpc("admin", "antisets_admin_status", idA, "aberto")) || ""), "reabrir set sem nenhuma vaga livre: recusado");
const idB = await rpc("ana", "antisets_criar", "Segundo", M(4), "ot8", 16000, null, [0], 3);
await rpc("duda", "antisets_reservar", idB, [3]);
ok(/vaga_nao_e_sua/.test(await codigo(() => rpc("bia", "antisets_liberar", idB, 3)) || ""), "bia não larga a vaga da duda");
ok(/vaga_nao_e_sua/.test(await codigo(() => rpc("bia", "antisets_liberar", idB, 5)) || ""), "nem uma vaga livre");
ok(/vaga_nao_e_sua/.test(await codigo(() => rpc("ana", "antisets_liberar", idB, 3)) || ""), "nem o responsável larga a vaga de outra pessoa");
await rpc("duda", "antisets_liberar", idB, 3);
v = (await sets("ana")).find(s => s.id === idB);
ok(!v.vagas[3].reservada && v.vagas[3].quem === null, "duda desistiu da vaga: volta a ficar livre");
ok(/ultima_vaga_do_responsavel/.test(await codigo(() => rpc("ana", "antisets_liberar", idB, 0)) || ""), "o responsável não larga a última vaga dele");
await rpc("ana", "antisets_reservar", idB, [1]);
await rpc("ana", "antisets_liberar", idB, 1);
ok((await sets("ana")).find(s => s.id === idB).vagas.filter(x => x.minha).length === 1, "mas larga uma extra (ficando com ao menos 1)");

// ── 9) editar: SÓ o responsável ─────────────────────────────────────────────────────────────────────────────────────
const edit = (quem, id, ...r) => codigo(() => rpc(quem, "antisets_editar", id, ...r));
ok(/sem_permissao/.test(await edit("bia", idB, "Sequestrei", M(4), 0, 16000, null) || ""), "outra joiner NÃO edita o set da ana");
ok(/sem_permissao|conta_inativa/.test(await edit("admin", idB, "Admin mexeu", M(4), 0, 16000, null) || ""), "nem a administradora edita o conteúdo (só cancela/encerra)");
ok(/sem_permissao/.test(await edit("duda", idB, "Duda mexeu", M(4), 0, 16000, null) || ""), "nem quem reservou vaga nele");
v = (await sets("ana")).find(s => s.id === idB);
ok(v.nome === "Segundo" && v.tema === 3, "nada mudou depois das tentativas");
// a duda vai reservar de novo para testar o travamento
await rpc("duda", "antisets_reservar", idB, [3]);
await rpc("ana", "antisets_editar", idB, "  Segundo   editado ", M(4), 1, 16000, null);
v = (await sets("ana")).find(s => s.id === idB);
ok(v.nome === "Segundo editado" && v.tema === 1, "o responsável muda nome e tema mesmo com vaga reservada");
ok(/travado_por_claims/.test(await edit("ana", idB, "Segundo", M(4), 1, 20000, null) || ""), "mas não muda o total depois que alguém reservou");
ok(/travado_por_claims/.test(await edit("ana", idB, "Segundo", M(5), 1, 16000, null) || ""), "nem troca o link");
ok(/travado_por_claims/.test(await codigo(() => rpc("ana", "antisets_cancelar", idB)) || ""), "o responsável não cancela set com vaga de outra pessoa");
await rpc("duda", "antisets_liberar", idB, 3);
await rpc("ana", "antisets_editar", idB, "Segundo", M(6), 1, 17000, null);
v = (await sets("ana")).find(s => s.id === idB);
ok(v.anuncio === M(6) && soma(v.vagas) === 17000 && v.vagas.map(x => x.valor).join(",") === "2125,2125,2125,2125,2125,2125,2125,2125", "sem ninguém mais no set: troca link e total (OT8 redivide: 8 × R$ 21,25)");
ok(/link_repetido/.test(await edit("ana", idB, "Segundo", M(3), 1, 17000, null) || ""), "editar para o link de outro set vivo: recusado");

// variado: vaga de outra pessoa não muda
await rpc("duda", "antisets_reservar", idV, [2]);
const L = (a, b, c, d) => [{ nome: "Han + Felix", valor_centavos: a }, { nome: "Lee Know A", valor_centavos: b }, { nome: "Lote extra", valor_centavos: c }, { nome: "Pelúcia", valor_centavos: d }];
ok((await sets("bia")).find(s => s.id === idV).status === "aberto", "(1 vaga livre sobrando: o variado segue aberto)");
ok(/travado_por_claims/.test(await edit("bia", idV, "Variado", M(3), 2, 20000, L(10000, 5050, 3500, 1450)) || ""), "variado: mudar o valor da vaga que a duda reservou é recusado");
ok(/travado_por_claims/.test(await edit("bia", idV, "Variado", M(3), 2, 20000, [{ nome: "Han + Felix", valor_centavos: 10000 }, { nome: "Lee Know A", valor_centavos: 5050 }, { nome: "OUTRO NOME", valor_centavos: 3000 }, { nome: "Pelúcia", valor_centavos: 1950 }]) || ""), "variado: mudar o nome da vaga da duda também");
await rpc("bia", "antisets_editar", idV, "Variado 2", M(3), 0, 20000, L(9000, 6050, 3000, 1950));
v = (await sets("bia")).find(s => s.id === idV);
ok(v.nome === "Variado 2" && v.vagas.map(x => x.valor).join(",") === "9000,6050,3000,1950" && soma(v.vagas) === 20000, "variado: o responsável muda as vagas DELE e a livre, e a soma continua igual ao total");
ok(/soma_diferente/.test(await edit("bia", idV, "Variado 2", M(3), 0, 20000, L(9000, 6050, 3000, 1951)) || ""), "variado: soma diferente do total na edição: recusada");
ok(/vagas_invalidas/.test(await edit("bia", idV, "Variado 2", M(3), 0, 20000, L(9000, 6050, 3000, 1950).slice(0, 3)) || ""), "variado: não dá para apagar linha na edição");
ok(/travado_por_claims|soma_diferente/.test(await edit("bia", idV, "Variado 2", M(3), 0, 20500, null) || ""), "variado: mudar o total sem refazer as vagas: recusado");
ok(/travado_por_claims/.test(await edit("bia", idV, "Variado 2", M(3), 0, 20500, L(9500, 6050, 3000, 1950)) || ""), "variado: mudar o total depois que a duda reservou: recusado");

// ── 10) favoritos ───────────────────────────────────────────────────────────────────────────────────────────────────
await rpc("bia", "antisets_favoritar", idA, true);
await rpc("bia", "antisets_favoritar", idA, true);
ok((await sets("bia")).find(s => s.id === idA).favorito === true && (await sets("ana")).find(s => s.id === idA).favorito === false, "♡ é por pessoa (duas vezes seguidas não duplica nem dá erro)");
await rpc("bia", "antisets_favoritar", idA, false);
ok((await sets("bia")).find(s => s.id === idA).favorito === false, "tirar o ♡");
ok((await db.query("select count(*)::int n from public.antisets_favoritos")).rows[0].n === 0, "nenhum ♡ sobrando na tabela");

// ── 11) cancelar e encerrar ─────────────────────────────────────────────────────────────────────────────────────────
ok(/sem_permissao/.test(await codigo(() => rpc("bia", "antisets_cancelar", idB)) || ""), "outra joiner não cancela set alheio");
ok(/sem_permissao/.test(await codigo(() => rpc("bia", "antisets_admin_status", idB, "encerrado")) || ""), "joiner comum não usa a função da administradora");
await rpc("ana", "antisets_cancelar", idB);
ok(!(await sets("ana")).some(s => s.id === idB), "set cancelado some do mural");
const idB2 = await rpc("ana", "antisets_criar", "Mesmo link", M(6), "ot8", 16000, null, [0], 0);
ok(!!idB2, "o link de um set cancelado pode ser usado de novo");
await rpc("admin", "antisets_cancelar", idB2);
ok(!(await sets("ana")).some(s => s.id === idB2), "a administradora cancela set de qualquer pessoa, mesmo com reservas");
await rpc("admin", "antisets_admin_status", idA, "encerrado");
ok((await sets("ana")).some(s => s.id === idA) && (await sets("duda")).some(s => s.id === idA), "set encerrado continua aparecendo para o responsável e para quem reservou");
const bia = await sets("bia");
ok(bia.some(s => s.id === idA), "set encerrado continua aparecendo para quem participou (bia reservou nele)");
await rpc("admin", "antisets_admin_status", idA, "completo");
ok(/ainda_tem_vaga_livre/.test(await codigo(() => rpc("admin", "antisets_admin_status", idV, "completo")) || ""), "marcar 'completo' com vaga livre: recusado");
ok(/status_invalido/.test(await codigo(() => rpc("admin", "antisets_admin_status", idA, "qualquer")) || ""), "status inventado: recusado");

// ── 12) limites ─────────────────────────────────────────────────────────────────────────────────────────────────────
{
  let n = 100;
  const vistos = [];
  for (let i = 0; i < 6; i++) { const e = await tenta("duda", `Set ${i}`, M(n++), "ot8", 16000, null, [0], 0); vistos.push(e); }
  ok(vistos.filter(x => x === null).length >= 1, "a duda consegue criar sets");
  ok(vistos.some(x => /limite_diario/.test(x || "")), "o 6º set criado em 24 horas é recusado ('limite_diario')");
  const nCriados = (await db.query("select count(*)::int n from public.antisets where cog = 'duda' and status <> 'cancelado'")).rows[0].n;
  ok(nCriados === 5, `a duda ficou com exatamente 5 sets (${nCriados})`);
}

// ── 13) desfazer ────────────────────────────────────────────────────────────────────────────────────────────────────
{ const e = await erroDe(() => db.exec(REVERTER)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "o arquivo de desfazer roda sem erro" + (e ? " — " + e : "")); }
ok((await db.query("select to_regclass('public.antisets') is null as a, to_regclass('public.antisets_vagas') is null as b, to_regclass('public.antisets_favoritos') is null as c")).rows[0].a === true, "as 3 tabelas somem");
ok((await db.query("select count(*)::int n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname like 'antisets\\_%'")).rows[0].n === 0, "as 8 funções somem");
ok((await db.query("select count(*)::int n from public.joiners")).rows[0].n === 4, "o desfazer não mexe em nenhuma outra tabela (joiners intacta)");
{ const e = await erroDe(() => db.exec(SQL)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "depois de desfazer, dá para aplicar de novo" + (e ? " — " + e : "")); }

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
