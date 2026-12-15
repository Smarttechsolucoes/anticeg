// Teste do antiSETS (supabase/sql/antisets.sql, antisets_ienes_foto.sql e antisets_reverter.sql) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Prova: tabelas fechadas (visitante e conta logada não leem nem gravam direto), só o responsável edita, vaga nunca vai para duas pessoas,
// OT8 divide em centavos sem perder nenhum, variado confere a soma, link do Mercari único, limites, valor em ienes igual ao da calculadora do Mercari,
// foto só da própria pasta no bucket, enviar o pedido para a GOM, e o desfazer.
// Uso: node tests/sql/antisets.mjs [arquivo-sql-alternativo]   (precisa de @electric-sql/pglite instalado)
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const RAIZ = new URL("../../supabase/sql/", import.meta.url);
const SQL = readFileSync(process.argv[2] || new URL("antisets.sql", RAIZ), "utf8");
const MIGRACAO = readFileSync(new URL("antisets_ienes_foto.sql", RAIZ), "utf8");
const MIGRACAO2 = readFileSync(new URL("antisets_enviar_gom.sql", RAIZ), "utf8");
const MIGRACAO3 = readFileSync(new URL("antisets_aviso.sql", RAIZ), "utf8");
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
  -- o Storage do Supabase (só o que a migração usa): buckets, objetos com segurança por linha e storage.foldername
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, owner uuid default auth.uid(), unique (bucket_id, name));
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language plpgsql as $$ declare _parts text[]; begin select string_to_array(name, '/') into _parts; return _parts[1:array_length(_parts, 1) - 1]; end $$;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
  insert into public.joiners (cog, nome, bloqueado) values ('ana', 'Ana', false), ('bia', 'Bia', false), ('cami', 'Cami', true), ('duda', 'Duda', false);
  insert into public.contas_joiner values ('${UID.ana}', 1), ('${UID.bia}', 2), ('${UID.cami}', 3), ('${UID.duda}', 4);
  insert into public.admin_roles values ('${UID.admin}');
`);

const como = async (quem, fn) => {
  await db.exec(quem === "anon" ? "set role anon" : `set role authenticated; select set_config('request.jwt.claim.sub', '${UID[quem] || ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
};
// A conta da calculadora do Mercari (src/App.jsx): reais em centavos = (ienes + taxas) ÷ câmbio.
const CAMBIO = 29.25;
const totalEmIenes = j => { const s = j + 100, c = s + Math.round(s * 0.08); return c + Math.round(c * 0.08); };
const centavosDeIenes = j => Math.round(totalEmIenes(j) * 100 / CAMBIO);
// Os testes antigos falam em reais; aqui cada total vira um preço em ienes que o banco confere (câmbio guardado com 5 casas) e a foto da própria pessoa.
function ienesDoTotal(total) {
  let melhor = null;
  const alvo = Math.max(300, Math.round(total * CAMBIO / 100 / 1.1664) - 100);
  for (let j = Math.max(300, alvo - 3); j <= alvo + 3; j++) { const c = Number((totalEmIenes(j) * 100 / total).toFixed(5)); const d = Math.abs(c - CAMBIO); if (!melhor || d < melhor.d) melhor = { j, c, d }; }
  return melhor;
}
const FOTO = quem => `${UID[quem]}/foto.jpg`;
const rpc = (quem, nome, ...args) => {
  if (nome === "antisets_criar" && args.length === 7) { const m = ienesDoTotal(args[3]); args = [...args, m.j, m.c, FOTO(quem)]; }
  else if (nome === "antisets_editar" && args.length === 6) { const m = ienesDoTotal(args[4]); args = [...args, m.j, m.c, null]; }
  return rpcBruto(quem, nome, ...args);
};
const rpcBruto = (quem, nome, ...args) => como(quem, async () => {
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
{ const e = await erroDe(() => db.exec(MIGRACAO)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "a migração de ienes e foto aplica sem erro" + (e ? " — " + e : "")); }
ok(/já foi aplicado/i.test(await erroDe(() => db.exec(MIGRACAO)) || ""), "aplicar a migração de novo é recusado (nada é duplicado)");
await erroDe(() => db.exec("rollback"));
{ const e = await erroDe(() => db.exec(MIGRACAO2)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "a migração 'enviar pedido para a GOM' aplica sem erro" + (e ? " — " + e : "")); }
ok(/já foi aplicado/i.test(await erroDe(() => db.exec(MIGRACAO2)) || ""), "aplicar de novo é recusado (nada é duplicado)");
await erroDe(() => db.exec("rollback"));
{ const e = await erroDe(() => db.exec(MIGRACAO3)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "a migração 'avisar quem deu claim' aplica sem erro" + (e ? " — " + e : "")); }
ok(/já tem colunas de aviso/i.test(await erroDe(() => db.exec(MIGRACAO3)) || ""), "aplicar de novo é recusado (nada é duplicado)");
await erroDe(() => db.exec("rollback"));
for (const q of Object.keys(UID)) await db.query("insert into storage.objects (bucket_id, name) values ('antisets-fotos', $1)", [FOTO(q)]);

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

// ── 12b) valor em ienes (igual à calculadora do Mercari) e foto ─────────────────────────────────────────────────────────
{
  const conf = (j, c, t) => db.query("select public.antisets_total_confere($1, $2, $3) as r", [j, c, t]).then(x => x.rows[0].r);
  ok(centavosDeIenes(1000) === 4386 && centavosDeIenes(1814) === 7631, "a conta do teste dá o mesmo da calculadora: ¥ 1.000 = R$ 43,86 e ¥ 1.814 = R$ 76,31");
  ok(await conf(1000, 29.25, 4386) && await conf(1814, 29.25, 7631), "o banco confere a mesma conta: ¥ 1.000 → R$ 43,86 e ¥ 1.814 → R$ 76,31");
  ok(await conf(1000, 29.25, 4385) && await conf(1000, 29.25, 4387) && !(await conf(1000, 29.25, 4384)) && !(await conf(1000, 29.25, 4388)), "aceita só ±1 centavo de arredondamento");
  ok(!(await conf(1000, 0, 4386)) && !(await conf(null, 29.25, 4386)) && !(await conf(1000, 29.25, null)), "câmbio zero ou valor ausente: não confere");
  let tudoIgual = true;
  for (const j of [300, 301, 999, 1000, 1500, 1814, 2999, 5000, 12345, 99999, 250000]) if (!(await conf(j, 29.25, centavosDeIenes(j)))) tudoIgual = false;
  ok(tudoIgual, "11 preços em ienes (de ¥ 300 a ¥ 250.000) batem com a conta da calculadora");
  ok(/permission denied/i.test(await codigo(() => como("ana", () => db.query("select public.antisets_total_confere(1000, 29.25, 4386)"))) || ""), "a conta logada não chama a função ajudante direto");
  ok(/permission denied/i.test(await codigo(() => como("ana", () => db.query("select public.antisets_foto_ok('x')"))) || ""), "nem a que confere a foto");

  // bucket e regras de envio
  const bk = (await db.query("select public, file_size_limit::int as l, allowed_mime_types as m from storage.buckets where id = 'antisets-fotos'")).rows[0];
  ok(bk.public === true && bk.l === 3145728 && bk.m.join() === "image/jpeg", "bucket de fotos: público para ler, até 3 MB, só JPEG");
  const envia = (quem, bucket, nome) => codigo(() => como(quem, () => db.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, nome])));
  ok((await envia("ana", "antisets-fotos", `${UID.ana}/a1.jpg`)) === null, "joiner com cadastro envia foto para a PRÓPRIA pasta");
  ok(/row-level security/i.test(await envia("ana", "antisets-fotos", `${UID.bia}/a2.jpg`) || ""), "…mas não para a pasta de outra pessoa");
  ok(/row-level security/i.test(await envia("ana", "antisets-fotos", "a3.jpg") || ""), "nem na raiz do bucket");
  ok(/row-level security/i.test(await envia("ana", "avatars", `${UID.ana}/a4.jpg`) || ""), "nem em outro bucket por esta regra");
  ok(/row-level security|permission denied/i.test(await envia("anon", "antisets-fotos", `${UID.ana}/a5.jpg`) || ""), "visitante não envia");
  ok(/row-level security/i.test(await envia("semcad", "antisets-fotos", `${UID.semcad}/a6.jpg`) || ""), "login sem cadastro ativo não envia");
  ok(/row-level security/i.test(await envia("cami", "antisets-fotos", `${UID.cami}/a7.jpg`) || ""), "cadastro bloqueado não envia");
  const vistos = await como("ana", async () => (await db.query("select name from storage.objects where bucket_id = 'antisets-fotos'")).rows.map(r => r.name));
  ok(vistos.length > 0 && vistos.every(n => n.startsWith(UID.ana + "/")), "pela API a pessoa só enxerga a listagem da própria pasta");
  await como("ana", () => db.query("update storage.objects set name = 'x/y.jpg' where bucket_id = 'antisets-fotos'"));
  await como("ana", () => db.query("delete from storage.objects where bucket_id = 'antisets-fotos'"));
  ok((await db.query("select count(*)::int n from storage.objects where bucket_id = 'antisets-fotos' and name like $1", [UID.ana + "/%"])).rows[0].n === 2, "ninguém renomeia nem apaga foto pela tela (sem regra de alterar/apagar)");

  // criar com ienes e foto
  const c2 = (quem, ...a) => codigo(() => rpcBruto(quem, "antisets_criar", ...a));
  const base = (j, tot, cam = 29.25, foto = FOTO("bia")) => ["Set em ienes", M(210), "ot8", tot, null, [0], 1, j, cam, foto];
  const com = (arr, i, v) => arr.map((x, k) => (k === i ? v : x));
  ok(/valor_ienes_invalido/.test(await c2("bia", ...com(base(1000, 4386), 7, 299)) || ""), "ienes abaixo de ¥ 300: recusado");
  ok(/valor_ienes_invalido/.test(await c2("bia", ...com(base(1000, 4386), 7, null)) || ""), "sem ienes: recusado (set novo precisa do valor em ienes)");
  ok(/valor_ienes_invalido/.test(await c2("bia", ...com(base(1000, 4386), 7, 3000001)) || ""), "ienes acima do teto: recusado");
  ok(/cambio_invalido/.test(await c2("bia", ...com(base(1000, 4386), 8, 9.99)) || ""), "câmbio abaixo de 10: recusado");
  ok(/cambio_invalido/.test(await c2("bia", ...com(base(1000, 4386), 8, null)) || ""), "sem câmbio: recusado");
  ok(/total_nao_confere/.test(await c2("bia", ...base(1000, 4000)) || ""), "total em reais que não bate com ¥ 1.000: recusado ('total_nao_confere')");
  ok(/total_nao_confere/.test(await c2("bia", ...base(1000, 4388)) || ""), "1 centavo a mais além da tolerância: recusado");
  ok(/total_nao_confere/.test(await c2("bia", ...base(1000, 4386, 30.75)) || ""), "câmbio informado diferente do usado no total: recusado");
  ok(/foto_invalida/.test(await c2("bia", ...com(base(1000, 4386), 9, null)) || ""), "sem foto: recusado ('foto_invalida')");
  ok(/foto_invalida/.test(await c2("bia", ...com(base(1000, 4386), 9, FOTO("ana"))) || ""), "foto da pasta de OUTRA pessoa: recusada");
  ok(/foto_invalida/.test(await c2("bia", ...com(base(1000, 4386), 9, `${UID.bia}/nao-existe.jpg`)) || ""), "foto que nunca foi enviada ao bucket: recusada");
  ok(/foto_invalida/.test(await c2("bia", ...com(base(1000, 4386), 9, `${UID.bia}/foto.png`)) || ""), "arquivo que não é .jpg: recusado");
  ok(/foto_invalida/.test(await c2("bia", ...com(base(1000, 4386), 9, `${UID.bia}/../${UID.ana}/foto.jpg`)) || ""), "caminho com '..': recusado");
  ok((await sets("bia")).every(x => x.anuncio !== M(210)), "nenhuma tentativa recusada deixou set no mural");

  const idI = await rpcBruto("bia", "antisets_criar", "Set em ienes", M(210), "ot8", 4386, null, [0], 1, 1000, 29.25, FOTO("bia"));
  let w = (await sets("duda")).find(x => x.id === idI);
  ok(w && w.valor_jpy === 1000 && Number(w.cambio) === 29.25 && w.foto === FOTO("bia") && w.total === 4386, "set criado: o mural devolve ¥ 1.000, câmbio 29,25, a foto e R$ 43,86");
  ok(soma(w.vagas) === 4386 && w.vagas[0].valor === 549 && w.vagas[2].valor === 548, "o OT8 divide os R$ 43,86 sem perder centavo (2 × 5,49 + 6 × 5,48)");
  const idJ = await rpcBruto("bia", "antisets_criar", "Variado em ienes", M(211), "variado", 7631, [{ nome: "Han", valor_centavos: 4000 }, { nome: "Felix", valor_centavos: 2631 }, { nome: "Lote", valor_centavos: 1000 }], [0], 2, 1814, 29.25, FOTO("bia"));
  w = (await sets("bia")).find(x => x.id === idJ);
  ok(w && w.valor_jpy === 1814 && w.total === 7631 && soma(w.vagas) === 7631, "variado em ienes: ¥ 1.814 vira R$ 76,31 e as linhas somam o total");

  // editar
  const ed = (quem, id, ...a) => codigo(() => rpcBruto(quem, "antisets_editar", id, ...a));
  ok(/valor_ienes_invalido/.test(await ed("bia", idI, "Set em ienes", M(210), 1, 5000, null, null, null, null) || ""), "mudar o total sem informar os ienes: recusado");
  ok(/total_nao_confere/.test(await ed("bia", idI, "Set em ienes", M(210), 1, 5000, null, 1000, 29.25, null) || ""), "ienes que não batem com o novo total: recusado");
  ok(/foto_invalida/.test(await ed("bia", idI, "Set em ienes", M(210), 1, 4386, null, 1000, 29.25, FOTO("ana")) || ""), "trocar a foto por uma de outra pessoa: recusado");
  ok((await ed("bia", idI, "Só o nome", M(210), 1, 4386, null, null, null, null)) === null, "editar só o nome, sem ienes nem foto, mantém o que já tinha");
  w = (await sets("bia")).find(x => x.id === idI);
  ok(w.nome === "Só o nome" && w.valor_jpy === 1000 && w.foto === FOTO("bia") && w.total === 4386, "…e ienes, total e foto continuam iguais");
  await db.query("insert into storage.objects (bucket_id, name) values ('antisets-fotos', $1)", [`${UID.bia}/nova.jpg`]);
  ok((await ed("bia", idI, "Só o nome", M(210), 1, 4386, null, null, null, `${UID.bia}/nova.jpg`)) === null, "trocar a foto por outra da própria pasta funciona");
  ok((await sets("bia")).find(x => x.id === idI).foto === `${UID.bia}/nova.jpg`, "…e o mural passa a mostrar a nova");
  const novo = centavosDeIenes(2000);
  ok((await ed("bia", idI, "Só o nome", M(210), 1, novo, null, 2000, 29.25, null)) === null, "sem ninguém mais no set: trocar o valor em ienes refaz o total");
  w = (await sets("bia")).find(x => x.id === idI);
  ok(w.valor_jpy === 2000 && w.total === novo && soma(w.vagas) === novo, "…e as 8 vagas somam o novo total (¥ 2.000 = " + novo + " centavos)");
  await rpc("duda", "antisets_reservar", idI, [3]);
  ok(/travado_por_claims|total_nao_confere/.test(await ed("bia", idI, "Só o nome", M(210), 1, novo, null, 2001, 29.25, null) || ""), "depois que alguém reserva, mudar os ienes é recusado");
  ok(/travado_por_claims/.test(await ed("bia", idI, "Só o nome", M(210), 1, novo, null, 2000, 29.2501, null) || ""), "mesmo com uma mudança mínima no câmbio (a conta ainda bateria), o valor guardado é travado");
  ok((await ed("bia", idI, "Nome novo", M(210), 0, novo, null, 2000, 29.25, null)) === null, "mas nome e tema ainda mudam, repetindo os mesmos ienes");
  ok(/sem_permissao/.test(await ed("duda", idI, "Duda", M(210), 0, novo, null, 2000, 29.25, `${UID.duda}/foto.jpg`) || ""), "outra joiner continua sem poder editar (nem a foto)");

  // set antigo (criado antes desta migração): sem ienes e sem foto, continua funcionando
  const velho = (await db.query("insert into public.antisets (cog, nome, anuncio, tipo, total_centavos) values ('ana', 'Set antigo', $1, 'ot8', 4386) returning id", [M(300)])).rows[0].id;
  for (let i = 0; i < 8; i++) await db.query("insert into public.antisets_vagas (set_id, ordem, nome, valor_centavos) values ($1, $2, $3, 548)", [velho, i, `Vaga ${i}`]);
  w = (await sets("bia")).find(x => x.id === velho);
  ok(w && w.valor_jpy === null && w.cambio === null && w.foto === null, "set antigo aparece no mural sem ienes e sem foto");
  ok((await ed("ana", velho, "Set antigo 2", M(300), 3, 4386, null, null, null, null)) === null, "o responsável edita o nome do set antigo sem informar ienes");
  ok(/valor_ienes_invalido/.test(await ed("ana", velho, "Set antigo 2", M(300), 3, 5000, null, null, null, null) || ""), "mas para mudar o total do set antigo precisa informar os ienes");
  ok((await ed("ana", velho, "Set antigo 2", M(300), 3, 4386, null, 1000, 29.25, null)) === null, "e pode registrar os ienes dele (se a conta bater com o total)");
  ok((await sets("ana")).find(x => x.id === velho).valor_jpy === 1000, "…ficando guardado");
  await rpc("bia", "antisets_reservar", velho, [2]);
  ok((await sets("bia")).find(x => x.id === velho).vagas[2].minha === true, "o set antigo ainda aceita reserva");
  ok(/permission denied/i.test(await codigo(() => como("ana", () => db.query("update public.antisets set foto = 'x' where id = $1", [velho]))) || ""), "e a coluna da foto também não se grava direto pela tela");
}

// ── 12c) enviar o pedido para a GOM ─────────────────────────────────────────────────────────────────────────────────────
{
  const tenta = (quem, nome, ...a) => codigo(() => rpc(quem, nome, ...a));
  const visto = async (quem, id) => (await sets(quem)).find(x => x.id === id);
  // idA é um set COMPLETO da ana (todas as vagas reservadas)
  const antes = await visto("ana", idA);
  ok(antes.status === "completo" && antes.enviado_gom_em === null, "o set completo começa sem pedido enviado (enviado_gom_em vazio)");
  ok(/sem_permissao/.test(await tenta("bia", "antisets_enviar_gom", idA) || ""), "outra joiner (mesmo com vaga no set) NÃO envia o pedido do set da ana");
  ok(/sem_permissao/.test(await tenta("duda", "antisets_enviar_gom", idA) || ""), "nem a duda");
  ok(/sem_permissao|conta_inativa/.test(await tenta("admin", "antisets_enviar_gom", idA) || ""), "nem a administradora envia em nome do responsável");
  ok(/conta_inativa/.test(await tenta("semcad", "antisets_enviar_gom", idA) || "") && /conta_inativa/.test(await tenta("cami", "antisets_enviar_gom", idA) || ""), "conta sem cadastro ou bloqueada não envia");
  ok(/permission denied/i.test(await codigo(() => como("anon", () => db.query("select public.antisets_enviar_gom(null)"))) || ""), "visitante não executa a função");
  ok((await visto("ana", idA)).enviado_gom_em === null, "…e nada mudou depois das tentativas");
  const aberto = await rpc("ana", "antisets_criar", "Ainda aberto", M(400), "ot8", 16000, null, [0], 0);
  ok(/nao_esta_completo/.test(await tenta("ana", "antisets_enviar_gom", aberto) || ""), "set ainda ABERTO (com vaga livre): o responsável não envia ('nao_esta_completo')");
  ok(/sem_permissao/.test(await tenta("ana", "antisets_enviar_gom", "00000000-0000-0000-0000-000000000000") || ""), "set que não existe: recusado");

  await rpc("ana", "antisets_enviar_gom", idA);
  const dep = await visto("bia", idA);
  ok(!!dep.enviado_gom_em && dep.status === "completo", "o responsável enviou: o set segue 'completo' e todas as joiners veem a data do envio");
  ok(/ja_enviado/.test(await tenta("ana", "antisets_enviar_gom", idA) || ""), "enviar duas vezes: recusado ('ja_enviado')");
  ok(/ja_enviado/.test(await tenta("ana", "antisets_cancelar", idA) || ""), "depois de enviado, o responsável não cancela mais o set");
  ok(/set_fechado/.test(await tenta("ana", "antisets_editar", idA, "Mudei", M(1), 1, 32001, null) || ""), "nem edita (set completo já era fechado para edição)");
  ok(/set_fechado/.test(await tenta("duda", "antisets_liberar", idA, 7) || ""), "nem alguém desiste de vaga");

  // a administradora devolve o pedido
  ok(/sem_permissao/.test(await tenta("ana", "antisets_desfazer_envio", idA) || "") && /sem_permissao/.test(await tenta("bia", "antisets_desfazer_envio", idA) || ""), "só a administradora devolve o pedido (o responsável e as outras joiners não)");
  ok(/permission denied/i.test(await codigo(() => como("anon", () => db.query("select public.antisets_desfazer_envio(null)"))) || ""), "visitante não executa a devolução");
  ok(/nao_enviado/.test(await tenta("admin", "antisets_desfazer_envio", aberto) || ""), "devolver um pedido que não foi enviado: recusado");
  await rpc("admin", "antisets_desfazer_envio", idA);
  ok((await visto("ana", idA)).enviado_gom_em === null && (await visto("ana", idA)).status === "completo", "devolvido: some da fila e o set segue completo");
  await rpc("ana", "antisets_enviar_gom", idA);
  ok(!!(await visto("ana", idA)).enviado_gom_em, "o responsável pode enviar de novo");

  // a administradora encerra (compra feita): o envio fica no histórico
  await rpc("admin", "antisets_admin_status", idA, "encerrado");
  ok((await visto("admin", idA)).status === "encerrado" && !!(await visto("admin", idA)).enviado_gom_em, "encerrar mantém a data do envio");
  ok(/nao_esta_completo/.test(await tenta("ana", "antisets_enviar_gom", idA) || ""), "set encerrado não aceita novo envio");
  await rpc("admin", "antisets_admin_status", idA, "completo");

  // reabrir o set limpa o envio (e o banco não deixa um set 'aberto' ficar com pedido enviado)
  ok(/violates check constraint/i.test(await codigo(() => db.query("update public.antisets set enviado_gom_em = now() where id = $1 and status = 'aberto'", [aberto])) || ""), "trava do banco: set 'aberto' não pode ter pedido enviado");
  await db.query("update public.antisets_vagas set cog = null, reservado_em = null where set_id = $1 and ordem = 7", [idA]);
  ok(/violates check constraint/i.test(await codigo(() => db.query("update public.antisets set status = 'aberto' where id = $1", [idA])) || ""), "…nem um set com pedido enviado volta para 'aberto' sem passar pela função da administradora");
  await rpc("admin", "antisets_admin_status", idA, "aberto");
  const w2 = await visto("ana", idA);
  ok(w2.status === "aberto" && w2.enviado_gom_em === null, "a administradora reabre o set (sobrou uma vaga livre) e o envio é limpo");
  ok(/nao_esta_completo/.test(await tenta("ana", "antisets_enviar_gom", idA) || ""), "reaberto (com vaga livre) não dá para enviar");
  await rpc("duda", "antisets_reservar", idA, [7]);
  ok((await visto("ana", idA)).status === "completo", "reservou a última vaga de novo: completo outra vez");
  // contagem de funções
  const nf = (await db.query("select count(*)::int n, count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE'))::int a, count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE'))::int v from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname like 'antisets\\_%'")).rows[0];
  ok(nf.n === 13 && nf.a === 11 && nf.v === 0, `13 funções antisets_*: a conta logada usa 11, o visitante nenhuma (${nf.n}/${nf.a}/${nf.v})`);
}

// ── 12d) avisar quem deu claim ──────────────────────────────────────────────────────────────────────────────────────────
{
  const tenta = (quem, nome, ...a) => codigo(() => rpc(quem, nome, ...a));
  const visto = async (quem, id) => (await sets(quem)).find(x => x.id === id);
  // idA é um set COMPLETO da ana; ela tem 1 vaga, a duda e outras joiners têm as demais (a bia também tem vaga)
  const vagasDe = async (quem, id) => (await visto(quem, id)).vagas.filter(v => v.minha).length;
  await db.query("update public.antisets set created_at = created_at - interval '2 days'");   // o limite diário (5 sets por dia) não é o assunto aqui
  ok((await visto("ana", idA)).aviso === null, "o set completo começa sem aviso (aviso vazio)");
  ok(/sem_permissao/.test(await tenta("bia", "antisets_avisar", idA, "Bia", "24999998888") || ""), "outra joiner (mesmo com vaga no set) NÃO avisa em nome da responsável");
  ok(/sem_permissao|conta_inativa/.test(await tenta("admin", "antisets_avisar", idA, "Adm", "24999998888") || ""), "nem a administradora avisa em nome do responsável");
  ok(/conta_inativa/.test(await tenta("semcad", "antisets_avisar", idA, "X", "24999998888") || "") && /conta_inativa/.test(await tenta("cami", "antisets_avisar", idA, "X", "24999998888") || ""), "conta sem cadastro ou bloqueada não avisa");
  ok(/permission denied/i.test(await codigo(() => como("anon", () => db.query("select public.antisets_avisar(null, 'a', '24999998888')"))) || ""), "visitante não executa a função");
  const aberto = await rpc("ana", "antisets_criar", "Aberto para avisar", M(410), "ot8", 16000, null, [0], 0);
  ok(/nao_esta_completo/.test(await tenta("ana", "antisets_avisar", aberto, "Ana", "24999998888") || ""), "set ainda ABERTO: não dá para avisar ('nao_esta_completo')");
  ok(/sem_permissao/.test(await tenta("ana", "antisets_avisar", "00000000-0000-0000-0000-000000000000", "Ana", "24999998888") || ""), "set que não existe: recusado");
  ok((await visto("ana", idA)).aviso === null, "…e nada mudou depois das tentativas");

  // validações do nome e do número
  for (const [nome, fone, cod] of [
    ["", "24999998888", "nome_invalido"], ["   ", "24999998888", "nome_invalido"], [null, "24999998888", "nome_invalido"], ["A".repeat(61), "24999998888", "nome_invalido"],
    ["Ana @ana", "24999998888", "nome_invalido"], ["ana/http://golpe", "24999998888", "nome_invalido"], ["<b>Ana</b>", "24999998888", "nome_invalido"],
    ["Ana", "", "whatsapp_invalido"], ["Ana", null, "whatsapp_invalido"], ["Ana", "12345", "whatsapp_invalido"], ["Ana", "abc", "whatsapp_invalido"], ["Ana", "9".repeat(16), "whatsapp_invalido"],
    ["Ana", "249999988", "whatsapp_invalido"],
  ]) ok(new RegExp(cod).test(await tenta("ana", "antisets_avisar", idA, nome, fone) || ""), `aviso com nome ${JSON.stringify(nome)} e número ${JSON.stringify(fone)}: recusado ('${cod}')`);
  ok((await visto("ana", idA)).aviso === null, "…nenhuma tentativa inválida gravou aviso");

  // sem claim de outra pessoa não há a quem avisar
  const so = await rpc("ana", "antisets_criar", "So da ana", M(411), "ot8", 16000, null, [0], 0);
  await db.query("update public.antisets_vagas set cog = 'ana', reservado_em = now() where set_id = $1", [so]);   // (a tela não deixa; o banco precisa responder certo mesmo assim)
  await db.query("update public.antisets set status = 'completo' where id = $1", [so]);
  ok(/sem_claims/.test(await tenta("ana", "antisets_avisar", so, "Ana", "24999998888") || ""), "set completo em que só a responsável tem vaga: ninguém para avisar ('sem_claims')");

  // aviso válido: o número com DDD ganha o 55; os espaços e símbolos saem
  await rpc("ana", "antisets_avisar", idA, "  Ana   Souza ", "(24) 99999-8888");
  const a1 = await visto("bia", idA);
  ok(!!a1.aviso && a1.aviso.nome === "Ana Souza" && a1.aviso.whatsapp === "5524999998888" && !!a1.aviso.em, "a bia (que tem vaga no set) vê o aviso: nome sem espaços sobrando e número com 55");
  ok(!!(await visto("duda", idA)).aviso && !!(await visto("ana", idA)).aviso && !!(await visto("admin", idA)).aviso, "a duda (com vaga), a responsável e a administradora também veem");
  // quem NÃO tem vaga no set não vê o número (o mural é aberto a toda conta logada; o número não)
  await rpc("ana", "antisets_criar", "Outro com aviso", M(412), "ot8", 16000, null, [0], 0);
  const idB = (await sets("ana")).find(s => s.nome === "Outro com aviso").id;
  await db.query("update public.antisets_vagas set cog = 'bia', reservado_em = now() where set_id = $1 and ordem > 0", [idB]);   // a bia completa o set da ana
  await db.query("update public.antisets set status = 'completo' where id = $1", [idB]);
  await rpc("ana", "antisets_avisar", idB, "Ana", "24999998888");
  ok(!!(await visto("bia", idB)).aviso && (await visto("duda", idB)) !== undefined && (await visto("duda", idB)).aviso === null, "a duda, SEM vaga no set da ana, enxerga o set mas NÃO o nome nem o número do aviso");
  ok(!!(await visto("admin", idB)).aviso, "a administradora vê (moderação)");
  // reenviar corrige o número
  await rpc("ana", "antisets_avisar", idA, "Ana S.", "+55 24 98888-7777");
  const a2 = await visto("bia", idA);
  ok(a2.aviso.whatsapp === "5524988887777" && a2.aviso.nome === "Ana S.", "o responsável pode avisar de novo para corrigir o número (aceita +55)");
  ok((await vagasDe("bia", idA)) >= 1, "o aviso não mexe nas vagas de ninguém");
  // com número de fora do Brasil (já com o código do país)
  await rpc("ana", "antisets_avisar", idA, "Ana S.", "351912345678");
  ok((await visto("ana", idA)).aviso.whatsapp === "351912345678", "número com código de outro país (12 a 15 dígitos) é aceito como está");

  // travas do banco
  ok(/violates check constraint/i.test(await codigo(() => db.query("update public.antisets set aviso_em = now(), aviso_nome = 'X', aviso_whatsapp = '5524999998888' where id = $1", [aberto])) || ""), "trava do banco: set 'aberto' não pode ter aviso");
  ok(/violates check constraint/i.test(await codigo(() => db.query("update public.antisets set aviso_nome = null where id = $1", [idA])) || ""), "trava do banco: nome, número e data do aviso vêm juntos");
  ok(/violates check constraint/i.test(await codigo(() => db.query("update public.antisets set aviso_whatsapp = '123' where id = $1", [idA])) || ""), "trava do banco: o número só tem dígitos (12 a 15)");
  ok(/violates check constraint/i.test(await codigo(() => db.query("update public.antisets set aviso_nome = 'a@b' where id = $1", [idA])) || ""), "trava do banco: o nome não aceita @ / \\ < >");

  // reabrir o set limpa o aviso (e o banco não deixa um set aberto ficar com aviso)
  await db.query("update public.antisets_vagas set cog = null, reservado_em = null where set_id = $1 and ordem = 7", [idA]);
  ok(/violates check constraint/i.test(await codigo(() => db.query("update public.antisets set status = 'aberto' where id = $1", [idA])) || ""), "…nem um set com aviso volta para 'aberto' sem passar pela função da administradora");
  await rpc("admin", "antisets_admin_status", idA, "aberto");
  const w = await visto("ana", idA);
  ok(w.status === "aberto" && w.aviso === null, "a administradora reabre o set e o aviso é limpo");
  ok(/nao_esta_completo/.test(await tenta("ana", "antisets_avisar", idA, "Ana", "24999998888") || ""), "reaberto (com vaga livre) não dá para avisar");
  await rpc("duda", "antisets_reservar", idA, [7]);
  ok((await visto("ana", idA)).status === "completo" && (await visto("ana", idA)).aviso === null, "reservou a última vaga de novo: completo outra vez, ainda sem aviso (a responsável avisa de novo)");
  const nf = (await db.query("select count(*)::int n, count(*) filter (where has_function_privilege('authenticated', p.oid, 'EXECUTE'))::int a, count(*) filter (where has_function_privilege('anon', p.oid, 'EXECUTE'))::int v from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname like 'antisets\\_%'")).rows[0];
  ok(nf.n === 13 && nf.a === 11 && nf.v === 0, `13 funções antisets_*: a conta logada usa 11, o visitante nenhuma (${nf.n}/${nf.a}/${nf.v})`);
}

// ── 13) desfazer ────────────────────────────────────────────────────────────────────────────────────────────────────
{ const e = await erroDe(() => db.exec(REVERTER)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "o arquivo de desfazer roda sem erro" + (e ? " — " + e : "")); }
ok((await db.query("select to_regclass('public.antisets') is null as a, to_regclass('public.antisets_vagas') is null as b, to_regclass('public.antisets_favoritos') is null as c")).rows[0].a === true, "as 3 tabelas somem");
ok((await db.query("select count(*)::int n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and p.proname like 'antisets\\_%'")).rows[0].n === 0, "todas as funções (as 10 da tela e as 2 ajudantes) somem");
ok((await db.query("select count(*)::int n from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'antisets\\_fotos\\_%'")).rows[0].n === 0, "as 2 regras do bucket somem");
ok((await db.query("select count(*)::int n from public.joiners")).rows[0].n === 4, "o desfazer não mexe em nenhuma outra tabela (joiners intacta)");
{ const e = await erroDe(() => db.exec(SQL)); if (e) await erroDe(() => db.exec("rollback")); ok(e === null, "depois de desfazer, dá para aplicar de novo" + (e ? " — " + e : "")); }
// o bucket e as fotos já enviadas ficam (o painel do Supabase é que apaga bucket com arquivo): a migração precisa recusar isso com clareza, não duplicar
ok(/bucket antisets-fotos já existe/i.test(await erroDe(() => db.exec(MIGRACAO)) || ""), "depois de desfazer, a migração avisa que o bucket já existe (o desfazer não apaga fotos)");
await erroDe(() => db.exec("rollback"));

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
