// Teste do SQL do formulário KNOW (supabase/sql/pedidos_know.sql) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Prova: a tabela nasce fechada, a função das lojas passa a aceitá-la sem perder nada, o gatilho REFAZ preço/nome/quantidade/total (o valor do navegador é ignorado),
// recusa item desconhecido, repetido, quantidade inválida, item sem preço ou marcado esgotado e pedido depois do prazo; e o catálogo do servidor é igual ao da tela.
// Uso: node tests/sql/know.mjs   (precisa de @electric-sql/pglite instalado)
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { KNOW_PRODUTOS, KNOW_CFG } from "../../src/knowDados.js";

const SQL = readFileSync(new URL("../../supabase/sql/pedidos_know.sql", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const T = "pedidos_know";
// o catálogo do SQL tem os preços finais da dona (os mesmos da tela); a cópia SQL_NULOS tem todos EM BREVE (null) só para provar que o servidor recusa
const TESTE = Object.fromEntries(KNOW_PRODUTOS.flatMap(p => p.opcoes.map(o => [o.id, o.preco])));
const SQL_PRECOS = SQL;
const SQL_NULOS = SQL.replace(/("preco":)\d+/g, "$1null");
let falhas = 0;
const ok = (c, m) => { console.log((c ? "OK    " : "FALHOU ") + m); if (!c) falhas++; };
const erroDe = async fn => { try { await fn(); return null; } catch (e) { return String(e.message || e); } };

const PREPARO = `
  create role anon nologin; create role authenticated nologin;
  create schema if not exists auth;
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
  create function public.is_admin() returns boolean language sql stable as $$ select coalesce((auth.jwt() ->> 'role') = 'admin_teste', false) $$;
  grant usage on schema auth, public to anon, authenticated; grant execute on all functions in schema auth, public to anon, authenticated;
  create table public.pedidos_wmag (id bigserial primary key, nome text);
  create function public.pedido_loja_criar(p_tabela text, p_dados jsonb) returns jsonb language plpgsql security definer set search_path = '' as $f$
  declare v_lojas text[] := array['pedidos_wmag']; v_id text;
  begin
    if auth.jwt() ->> 'email' is null then return jsonb_build_object('ok', false, 'motivo', 'login_necessario'); end if;
    if not (p_tabela = any (v_lojas)) then return jsonb_build_object('ok', false, 'motivo', 'loja_invalida'); end if;
    execute format('insert into public.%I (id, nome, email, itens, qtd_total, valor_total, status) select id, nome, email, itens, qtd_total, valor_total, status from jsonb_populate_record(null::public.%I, $1) returning id::text', p_tabela, p_tabela) using p_dados into v_id;
    return jsonb_build_object('ok', true, 'id', v_id);
  exception when others then return jsonb_build_object('ok', false, 'motivo', 'dados_invalidos');
  end $f$;
  revoke all on function public.pedido_loja_criar(text, jsonb) from public, anon;
  grant execute on function public.pedido_loja_criar(text, jsonb) to authenticated;
`;
const como = async (db, papel, claims, sql, params) => {
  await db.exec(`set role ${papel}`); await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
  try { return await db.query(sql, params); } finally { await db.exec(`reset role`); }
};
const ana = { role: "authenticated", email: "ana@exemplo.com" }, bia = { role: "authenticated", email: "bia@exemplo.com" }, adm = { role: "admin_teste", email: "adm@exemplo.com" };
let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const pedir = async (db, itens, extra = {}, quem = ana) => {
  const id = uuid();
  const r = (await como(db, "authenticated", quem, `select public.pedido_loja_criar($1, $2::jsonb) r`, [T, JSON.stringify({ id, nome: "Ana Teste", email: quem.email, itens, qtd_total: 999, valor_total: 0.01, status: "aguardando", ...extra })])).rows[0].r;
  const linha = r.ok ? (await como(db, "authenticated", adm, `select * from public.${T} where id = $1`, [id])).rows[0] : null;
  return { r, linha };
};

// prazo: o SQL usa a hora do banco; para testar "depois do prazo" basta um segundo banco com a data trocada para o passado
const PRAZO = "2027-01-18 00:00:00-03";
ok(SQL.includes(`timestamptz '${PRAZO}'`), "o SQL fecha em 18/01/2027 00:00 (depois de 17/01 às 23h59)");
ok(KNOW_CFG.deadline.getTime() === Date.parse("2027-01-18T00:00:00-03:00"), "e a tela fecha no mesmo instante");

ok(!/"preco":null/.test(SQL) && Object.keys(TESTE).length === 6, "o SQL de verdade não tem preço null (os 6 têm valor)");
ok(Object.entries(TESTE).every(([id, v]) => new RegExp(`"${id}": \\{[^}]*"preco":${v}\\}`).test(SQL)), "e cada preço do SQL é igual ao da tela (6 opções)");
ok(/"preco":/.test(SQL_NULOS) && !/"preco":\d/.test(SQL_NULOS), "cópia de teste com os 6 preços EM BREVE (null)");

// ── 0) preço EM BREVE: o servidor recusa qualquer pedido ──
{
  const db = new PGlite();
  await db.exec(PREPARO);
  await db.exec(SQL_NULOS);
  ok((await pedir(db, [{ id: "know-lofi", qtd: 1 }])).r.ok === false, "sem preço definido: a função recusa o pedido de qualquer álbum");
  const direto = await erroDe(() => como(db, "authenticated", adm, `insert into public.${T} (nome, email, itens) values ('Adm','adm@exemplo.com','[{"id":"know-set","qtd":1}]')`));
  ok(/item_sem_preco/.test(direto || ""), "e o gatilho recusa pelo motivo certo (item_sem_preco), até para a administradora");
  ok((await como(db, "authenticated", adm, `select count(*)::int n from public.${T}`)).rows[0].n === 0, "nenhum pedido foi gravado");
}

// ── 1) o caminho normal ──
{
  const db = new PGlite();
  await db.exec(PREPARO);
  await db.exec(SQL_PRECOS);
  const fim = (await db.exec(SQL_PRECOS.slice(SQL_PRECOS.lastIndexOf("select 'função aceita")))).at(-1).rows;
  ok(fim.length === 5 && fim.slice(0, 4).every(l => l.resultado === "true") && fim[4].resultado === "0", "as 5 conferências do final: 4 'true' e 0 pedidos");
  ok(await erroDe(() => como(db, "anon", {}, `select * from public.${T}`)) !== null, "visitante não lê a tabela");
  ok(await erroDe(() => como(db, "anon", {}, `insert into public.${T} (nome, email) values ('x','y@z')`)) !== null, "visitante não grava na tabela");
  ok(await erroDe(() => como(db, "authenticated", ana, `insert into public.${T} (nome, email, itens) values ('Ana','ana@exemplo.com','[{"id":"know-set","qtd":1}]')`)) !== null, "conta comum não grava direto (só pela função)");

  const catalogo = Object.fromEntries(KNOW_PRODUTOS.flatMap(p => p.opcoes.map(o => [o.id, { produto: p.nome, opcao: o.label, preco: TESTE[o.id] }])));
  const aVenda = Object.keys(catalogo);
  ok(aVenda.length === 6, "a tela tem 6 opções à venda (SET, YOU, NOTHING, LO-FI, LOVE FIGHT, PLAYBACK)");
  const todos = await pedir(db, aVenda.map(id => ({ id, qtd: 1 })));
  ok(todos.r.ok && todos.linha.itens.length === 6 && todos.linha.itens.every(i => i.preco === catalogo[i.id].preco && i.produto === catalogo[i.id].produto && i.opcao === catalogo[i.id].opcao),
    "as 6 opções: preço, nome e opção do servidor iguais aos da tela");
  ok(Number(todos.linha.valor_total) === aVenda.reduce((a, id) => a + catalogo[id].preco, 0) && todos.linha.qtd_total === 6, `total recalculado (R$ ${todos.linha.valor_total}, 6 un)`);
  const yn = await pedir(db, [{ id: "know-you", qtd: 1 }, { id: "know-nothing", qtd: 2 }]);
  ok(yn.r.ok && yn.linha.itens.map(i => i.opcao).join("|") === "YOU VER.|NOTHING VER." && yn.linha.itens.every(i => i.produto === "KNOW · YOU VER. / NOTHING VER.") && Number(yn.linha.valor_total) === 3 * TESTE["know-you"], "YOU e NOTHING pedidos juntos: duas linhas, nome da versão certo, total de 3 álbuns");

  const preco = catalogo["know-set"].preco;
  const fraude = await pedir(db, [{ id: "know-set", qtd: 2, preco: 1, produto: "Barato", opcao: "x" }]);
  ok(fraude.r.ok && Number(fraude.linha.valor_total) === 2 * preco && fraude.linha.qtd_total === 2 && fraude.linha.itens[0].preco === preco && fraude.linha.itens[0].produto === catalogo["know-set"].produto && fraude.linha.itens[0].opcao === catalogo["know-set"].opcao,
    `preço/total/nome inventados pelo navegador são ignorados (2 SETs = R$ ${2 * preco})`);

  // o PLAYBACK é um álbum como os outros: pedido direto (administradora) passa
  ok(!(await erroDe(() => como(db, "authenticated", adm, `insert into public.${T} (nome, email, itens) values ('Adm','adm@exemplo.com','[{"id":"know-playback","qtd":1}]')`))), "PLAYBACK aceita pedido como os outros álbuns");
  await como(db, "authenticated", adm, `delete from public.${T} where nome = 'Adm'`);

  for (const [rotulo, itens] of [["item que não existe", [{ id: "know-xyz", qtd: 1 }]], ["o mesmo item duas vezes", [{ id: "know-lofi", qtd: 1 }, { id: "know-lofi", qtd: 1 }]],
    ["quantidade zero", [{ id: "know-lofi", qtd: 0 }]], ["quantidade negativa", [{ id: "know-lofi", qtd: -3 }]], ["quantidade quebrada", [{ id: "know-lofi", qtd: 1.5 }]],
    ["quantidade acima de 20", [{ id: "know-lofi", qtd: 21 }]], ["pedido vazio", []], ["itens que não são lista", { id: "know-lofi" }]]) {
    ok((await pedir(db, itens)).r.ok === false, `recusa ${rotulo}`);
  }
  ok((await como(db, "authenticated", adm, `select count(*)::int n from public.${T}`)).rows[0].n === 3, "nenhuma das recusas gravou pedido");
  ok((await como(db, "authenticated", ana, `select count(*)::int n from public.${T}`)).rows[0].n === 3 && (await como(db, "authenticated", bia, `select count(*)::int n from public.${T}`)).rows[0].n === 0, "cada pessoa lê só os próprios pedidos");
  ok(!(await erroDe(() => como(db, "authenticated", adm, `update public.${T} set status = 'confirmado'`))), "a administradora confirma o pedido (o gatilho só age ao criar)");
  const dois = await erroDe(() => db.exec(SQL_PRECOS));
  await db.exec("rollback");
  ok(/já existe/.test(dois || ""), "rodar de novo é recusado");
}

// ── 1b) o mecanismo de esgotado continua valendo: nenhum álbum está esgotado hoje, mas se o catálogo marcar um, o servidor recusa ──
{
  const db = new PGlite();
  await db.exec(PREPARO);
  await db.exec(SQL_PRECOS.replace(`"opcao":"Unidade","preco":${TESTE["know-playback"]}}`, `"opcao":"Unidade","preco":${TESTE["know-playback"]},"esgotado":true}`));
  ok((await pedir(db, [{ id: "know-playback", qtd: 1 }])).r.ok === false, "item marcado esgotado: o servidor recusa o pedido");
  ok((await pedir(db, [{ id: "know-lofi", qtd: 1 }, { id: "know-playback", qtd: 1 }])).r.ok === false, "esgotado escondido no meio de um pedido válido também é recusado (nada é gravado)");
  const direto = await erroDe(() => como(db, "authenticated", adm, `insert into public.${T} (nome, email, itens) values ('Adm','adm@exemplo.com','[{"id":"know-playback","qtd":1}]')`));
  ok(/item_esgotado/.test(direto || ""), "o gatilho recusa pelo motivo certo (item_esgotado), até para a administradora");
  ok((await pedir(db, [{ id: "know-lofi", qtd: 1 }])).r.ok === true, "e um álbum não esgotado continua passando");
}

// ── 2) depois do prazo ──
{
  const db = new PGlite();
  await db.exec(PREPARO);
  await db.exec(SQL_PRECOS.replace(`timestamptz '${PRAZO}'`, "timestamptz '2020-01-01 00:00:00-03'"));
  ok((await pedir(db, [{ id: "know-lofi", qtd: 1 }])).r.ok === false, "depois do prazo o servidor recusa o pedido, mesmo com a tela aberta");
}

// ── 3) função diferente do esperado: o script recusa e nada muda ──
{
  const db = new PGlite();
  await db.exec(PREPARO.replace("declare v_lojas text[] := array['pedidos_wmag'];", "declare v_outra text[] := array['pedidos_wmag'];").replace("= any (v_lojas)", "= any (v_outra)"));
  const e = await erroDe(() => db.exec(SQL));
  await db.exec("rollback");
  ok(/formato esperado/.test(e || ""), "função sem a lista v_lojas: recusa");
  ok((await db.query(`select to_regclass('public.${T}') is null as sem`)).rows[0].sem === true, "e nenhuma tabela foi criada");
}

console.log(falhas ? `${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
