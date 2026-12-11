// Teste de supabase/p0-02/V7_multa_congelada_aplicar.sql (e do _reverter) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Monta a função como está no ar (V4 → V5 → V6, rodando os scripts do repositório), aplica o V7 e confere: só o @_doolsunet para de contar em 10/12/2026; os outros seguem até a data de referência.
// Uso: npm i --no-save @electric-sql/pglite && node tests/sql/multa-congelada.mjs
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const RAIZ = new URL("../../supabase/p0-02/", import.meta.url);
const ler = n => readFileSync(new URL(n, RAIZ), "utf8");
const V4 = ler("V4_multa_unica_aplicar.sql"), V5 = ler("V5_multa_3_reais_aplicar.sql"), V6 = ler("V6_sem_multa_ifelixcollector_aplicar.sql");
const V7 = ler("V7_multa_congelada_aplicar.sql"), V7R = ler("V7_multa_congelada_reverter.sql");
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHOU ") + m); if (!c) falhas++; };
// o script abre "begin"; ao abortar, a transação fica aberta e anulada (no psql o "commit" final vira rollback): aqui o teste faz o rollback
let _db = null;
const erroDe = async fn => { try { await fn(); return null; } catch (e) { try { await _db?.exec("rollback"); } catch {} return String(e.message || e); } };

// o "hoje" do banco é o de Brasília; o teste calcula o mesmo
const hojeBR = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const dia = iso => Date.parse(iso + "T00:00:00Z") / 86400000;

async function banco({ comV6 = true } = {}) {
  const db = _db = new PGlite();
  await db.exec(`
    create schema emergencia;
    create table emergencia.p0_02_v2_backup_funcoes (id serial primary key, nome text, definicao text, hash text, lote text, criado_em timestamptz default now());
    create table emergencia.multa_data_referencia (masterlist_id bigint, campo text, data_referencia date);
    create table public.masterlist (id bigserial primary key, id_linha text, cog text, ceg text default 'CEG TESTE', pago_item boolean default false, pago_frete boolean default false, pago_rf boolean default false,
      venc_item date, venc_frete date, venc_rf date);
    create table public.multas_pagas (id serial primary key, joiner_cog text, masterlist_id bigint, campo text, dias_atraso int, valor_multa numeric);
    create table public.pagamento_demandas (id serial primary key, status text, itens jsonb, created_at timestamptz default now());
  `);
  // a função "como no ar": o CREATE OR REPLACE do V4 (V3 + trava), depois o V5 (R$3) e o V6 (isenta ifelixcollector), rodando os próprios scripts
  const ini = V4.indexOf("CREATE OR REPLACE FUNCTION public.registrar_multa_paga()"), fim = V4.indexOf("$function$;", ini) + "$function$;".length;
  await db.exec(V4.slice(ini, fim));
  await db.exec("create trigger trg_registrar_multa_paga after update on public.masterlist for each row execute function public.registrar_multa_paga();");
  await db.exec(V5);
  if (comV6) await db.exec(V6);
  return db;
}
const defDe = async db => (await db.query("select pg_get_functiondef('public.registrar_multa_paga'::regproc) as d")).rows[0].d;
const md5De = async db => (await db.query("select md5(pg_get_functiondef('public.registrar_multa_paga'::regproc)) as h")).rows[0].h;
const multas = async db => (await db.query("select joiner_cog, masterlist_id, campo, dias_atraso, valor_multa::float as v from public.multas_pagas order by id")).rows;
async function pagar(db, cog, campo, venc) {
  const { rows } = await db.query(`insert into public.masterlist (cog, venc_${campo}) values ($1, $2) returning id`, [cog, venc]);
  await db.query(`update public.masterlist set pago_${campo} = true where id = $1`, [rows[0].id]);
  return rows[0].id;
}

// ── 1) antes do V7: a _doolsunet paga com multa até HOJE, como qualquer um ──────────────────────────────────────────────────────────────────────────────
{
  const db = await banco();
  ok(!(await defDe(db)).includes("_doolsunet"), "antes do V7 a função não tem o congelamento");
  await pagar(db, "_doolsunet", "item", "2026-10-05");
  const m = await multas(db);
  ok(m.length === 1 && m[0].dias_atraso === dia(hojeBR) - dia("2026-10-05"), `antes do V7: dias até hoje (${m[0]?.dias_atraso})`);
}

// ── 2) depois do V7 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const db = await banco();
  const antesMd5 = await md5De(db);
  await db.query("insert into public.masterlist (cog, venc_item) values ('antiga', '2026-09-01')");   // linha qualquer para o hash da masterlist
  await db.query("insert into public.multas_pagas (joiner_cog, masterlist_id, campo, dias_atraso, valor_multa) values ('antiga', 1, 'item', 5, 5)");
  const antesMultas = JSON.stringify(await multas(db));
  const r = await db.exec(V7);
  const def = await defDe(db);
  ok(def.includes("DATE '2026-12-10'") && def.includes("lower(NEW.cog) = '_doolsunet'"), "V7 aplicado: a função tem o limite de 10/12 só para o @_doolsunet");
  ok(def.includes("ifelixcollector") && def.includes("DATE '2026-10-01'") && def.includes("NOT EXISTS (SELECT 1 FROM public.multas_pagas mp"), "continuam as regras anteriores (isenta ifelixcollector, R$3 desde 01/10, uma multa por componente)");
  ok(JSON.stringify(await multas(db)) === antesMultas, "nenhuma multa existente foi alterada");
  ok((await db.query("select count(*)::int n from emergencia.p0_02_v2_backup_funcoes where lote = 'P0-02-V7'")).rows[0].n === 1, "o backup da função anterior foi guardado (lote P0-02-V7)");

  const limite = Math.min(dia(hojeBR), dia("2026-12-10"));
  const a = await pagar(db, "_doolsunet", "item", "2026-10-05");
  const c = await pagar(db, "_DoolSunet", "frete", "2026-10-05");     // maiúsculas
  const b = await pagar(db, "outra_pessoa", "item", "2026-10-05");
  const d = await pagar(db, "_doolsunet", "rf", "2026-12-20");        // vence depois do congelamento
  const e = await pagar(db, "ifelixcollector", "item", "2026-10-05");
  const m = Object.fromEntries((await multas(db)).filter(x => x.masterlist_id > 1).map(x => [x.masterlist_id + x.campo, x]));
  ok(m[a + "item"]?.dias_atraso === limite - dia("2026-10-05") && m[a + "item"]?.v === 3 * (limite - dia("2026-10-05")), `_doolsunet: conta só até 10/12 (${m[a + "item"]?.dias_atraso} dias, R$ ${m[a + "item"]?.v}), R$3/dia`);
  ok(m[c + "frete"]?.dias_atraso === limite - dia("2026-10-05"), "@ em maiúsculas (_DoolSunet) também congela");
  ok(m[b + "item"]?.dias_atraso === dia(hojeBR) - dia("2026-10-05"), `outra pessoa: segue contando até hoje (${m[b + "item"]?.dias_atraso} dias)`);
  ok(!m[d + "rf"], "vencimento depois de 10/12: nenhuma multa para a _doolsunet");
  ok(!m[e + "item"], "ifelixcollector continua isenta");
  if (dia(hojeBR) > dia("2026-12-10")) ok(m[a + "item"].dias_atraso < m[b + "item"].dias_atraso, "depois de 10/12 a congelada tem menos dias que a pessoa comum (o congelamento faz diferença)");

  // idempotência: rodar de novo aborta e não muda nada
  const md5Depois = await md5De(db);
  const e2 = await erroDe(() => db.exec(V7));
  ok(e2 && /já tem o congelamento/.test(e2) && (await md5De(db)) === md5Depois, "rodar o V7 duas vezes aborta sem alterar a função");

  // reverter volta EXATAMENTE a função anterior
  await db.exec(V7R);
  ok((await md5De(db)) === antesMd5 && !(await defDe(db)).includes("_doolsunet"), "V7 reverter: a função volta idêntica à de antes (mesmo md5), sem congelamento");
  await db.exec(`delete from public.multas_pagas where joiner_cog <> 'antiga'; update public.masterlist set pago_item = false`);
  await pagar(db, "_doolsunet", "item", "2026-10-05");
  const m2 = (await multas(db)).find(x => x.joiner_cog === "_doolsunet");
  ok(m2?.dias_atraso === dia(hojeBR) - dia("2026-10-05"), "depois de reverter a _doolsunet volta a contar até hoje");
}

// ── 3) proteções ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const db = await banco();
  await db.exec("drop trigger trg_registrar_multa_paga on public.masterlist; create trigger trg_registrar_multa_paga after update on public.masterlist for each row execute function public.registrar_multa_paga(); alter table public.masterlist disable trigger trg_registrar_multa_paga;");
  const h = await md5De(db);
  const e = await erroDe(() => db.exec(V7));
  ok(e && /não está ligado/.test(e) && (await md5De(db)) === h, "gatilho desligado: o V7 aborta sem alterar a função");
}
{
  const db = await banco();
  await db.exec(`create or replace function public.registrar_multa_paga() returns trigger language plpgsql security definer set search_path to '' as $$ begin return new; end $$;`);
  const h = await md5De(db);
  const e = await erroDe(() => db.exec(V7));
  ok(e && /exatamente uma linha/.test(e) && (await md5De(db)) === h, "função diferente da esperada (sem a linha da data de referência): o V7 aborta sem alterar nada");
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
