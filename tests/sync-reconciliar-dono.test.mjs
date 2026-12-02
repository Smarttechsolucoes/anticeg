// Reconciliação de linhas SEM DONO pelo código + validação posterior que não confunde compra idêntica com duplicação.
// Roda o script REAL do sync (scripts/sync-masterlist.js) contra um Postgres local (PGlite) e uma planilha (CSV) fictícia, com as MESMAS proteções do workflow (SYNC_PROTEGER, SYNC_SEM_EXCLUSAO,
// SYNC_REGISTRO, SYNC_JOINERS=somente-novos). Sem rede, sem Supabase, sem dado real. Rodar: node --test tests/sync-reconciliar-dono.test.mjs
// Cenários: o caso da Cora (linhas sem dono de outras compradoras travavam a inserção dela), compras idênticas com códigos distintos, grupos de fantasmas, revisão manual, dono e pagamento
// que nunca andam para trás, simulação que não grava, duas execuções seguidas e duplicação REAL ainda detectada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RAIZ = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const dir = mkdtempSync(join(tmpdir(), "sync-reconc-"));
const ENV_WORKFLOW = { SYNC_SEM_EXCLUSAO: "1", SYNC_PROTEGER: "1", SYNC_REGISTRO: "1", SYNC_JOINERS: "somente-novos", SYNC_ENVIAR_PUSH: "" };
const CAB = "ABA / CEG,NOME,@,EMAIL,NOME DO ITEM,ID,PREÇO ITEM,PREÇO FRETE,PREÇO RF,INFORMAÇÕES,ITEM,FRETE,RF,ITEM DATA,FRETE DATA,RF DATA,Chegou?,NACIONAL";
const q = v => v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`;
const csv = linhas => [CAB, ...linhas.map(l => [l.ceg, l.nome ?? l.cog, l.tw ?? "@" + l.cog, l.email ?? "", l.item, l.id ?? "", l.preco ?? "10", l.frete ?? "", l.rf ?? "", "", l.pago ? "TRUE" : "FALSE", "FALSE", "FALSE", l.venc ?? "", "", "", "FALSE", "FALSE"].join(","))].join("\n");
const sqlBanco = b => `insert into public.masterlist (id, ceg, cog, nome, nome_do_item, id_linha, valor_item, frete_inter, taxa_rf, status, pago_item, pago_frete, pago_rf) values (${b.id}, ${q(b.ceg)}, ${q(b.cog)}, ${q(b.nome)}, ${q(b.item ?? b.nome_do_item)}, ${q(b.idl ?? b.id_linha)}, ${b.valor ?? b.valor_item ?? 10}, 0, 0, ${q(b.status ?? "Comprado")}, ${!!(b.pago ?? b.pago_item)}, ${!!b.pago_frete}, ${!!b.pago_rf});`;
const sqlJoiner = j => `insert into public.joiners (cog, nome, email, twitter, confirmado) values (${q(j.cog)}, ${q(j.nome ?? j.cog)}, ${q(j.email ?? `${j.cog}@exemplo.com`)}, ${q("@" + j.cog)}, true);`;
let n = 0;
function rodar({ planilha, banco = [], joiners = [], setupExtra = "", env = {}, simulacao = false }) {
  const arq = join(dir, `c${++n}.json`);
  writeFileSync(arq, JSON.stringify({ csv: csv(planilha), aplicarS1: true, setupSql: joiners.map(sqlJoiner).join("\n") + "\n" + banco.map(sqlBanco).join("\n") + "\n" + setupExtra }));
  // A adoção é DESLIGADA por padrão no sync; estes testes a ligam (SYNC_RECONCILIAR_SEM_DONO=1), como o workflow faz na simulação. env { SYNC_RECONCILIAR_SEM_DONO: null } = variável AUSENTE (o padrão de produção).
  const ambiente = { ...process.env, ...ENV_WORKFLOW, SYNC_RECONCILIAR_SEM_DONO: "1", ...(simulacao ? { SYNC_DRY_RUN: "1" } : {}), ...env };
  for (const k of Object.keys(ambiente)) if (ambiente[k] === null) delete ambiente[k];
  const r = spawnSync(process.execPath, ["tests/helpers/sync-filho.mjs", arq], { cwd: RAIZ, encoding: "utf8", timeout: 180000, maxBuffer: 64 * 1024 * 1024, env: ambiente });
  const i = (r.stdout || "").lastIndexOf("@@RESULTADO@@");
  assert.ok(i >= 0, "o sync não produziu resultado: " + (r.stderr || r.stdout || "sem saída").slice(0, 1500));
  const o = JSON.parse(r.stdout.slice(i + 13)); o.log = o.logs.join("\n"); return o;
}
const por = (o, id) => o.masterlist.find(x => x.id === id);
const doCodigo = (o, c) => o.masterlist.filter(x => x.id_linha === c);
const preenchimento = (prefixo, k) => Array.from({ length: k }, (_, i) => ({ id: 900 + i, ceg: "FILLER", cog: `${prefixo}${i}`, nome: `${prefixo}${i}`, item: `Item ${i}`, idl: `${prefixo.toUpperCase()}-${i}` }));
const planilhaDe = bs => bs.map(b => ({ ceg: b.ceg, cog: b.cog, nome: b.nome, item: b.item, id: b.idl }));
// reaproveita o estado deixado por uma execução como banco da seguinte (duas execuções seguidas)
const proximoBanco = o => o.masterlist.map(x => ({ ...x, idl: x.id_linha, item: x.nome_do_item, valor: x.valor_item, pago: x.pago_item, pago_frete: x.pago_frete, pago_rf: x.pago_rf }));
// invariantes de segurança: nenhum dono existente trocou, nenhum pagamento foi desmarcado, nenhuma linha sumiu
function invariantes(antes, depois, mensagem = "") {
  for (const a of antes) {
    const d = depois.masterlist.find(x => x.id === a.id);
    assert.ok(d, `a linha ${a.id} sumiu ${mensagem}`);
    if (a.cog && !String(a.cog).startsWith("#")) assert.equal(d.cog, a.cog, `o dono da linha ${a.id} mudou ${mensagem}`);
    for (const c of ["pago_item", "pago_frete", "pago_rf"]) if (a[c] === true || a.pago === true && c === "pago_item") assert.equal(d[c], true, `o pagamento ${c} da linha ${a.id} foi desmarcado ${mensagem}`);
  }
}
const fill = preenchimento("f", 12);
const joinersFill = fill.map(b => ({ cog: b.cog }));

// ───────────────────────── 1) O CASO DA CORA
const cora = {
  joiners: [{ cog: "cora_albums", email: "cora@exemplo.com" }, { cog: "_outraconta" }, { cog: "terceiraconta" }, { cog: "carla" }, ...joinersFill],
  banco: [
    { id: 18732, ceg: "SUIATSU ALBUM", cog: null, nome: "#N/A", item: "EDIÇÃO LIMITADA B", idl: "SUIA-ITE-9002", valor: 155 },
    { id: 18733, ceg: "SUIATSU ALBUM", cog: null, nome: "#N/A", item: "EDIÇÃO LIMITADA B", idl: "SUIA-ITE-9003", valor: 155 },
    { id: 18734, ceg: "SUIATSU ALBUM", cog: "carla", nome: "carla", item: "EDIÇÃO LIMITADA B", idl: "SUIA-ITE-6811", valor: 155, pago: true },
    ...fill,
  ],
  planilha: [
    { ceg: "SUIATSU ALBUM", cog: "cora_albums", nome: "Cora", item: "EDIÇÃO LIMITADA B", id: "SUIA-ITE-9001", preco: "155", pago: false, email: "cora@exemplo.com" },
    { ceg: "SUIATSU ALBUM", cog: "_outraconta", nome: "Adriana", item: "EDIÇÃO LIMITADA B", id: "SUIA-ITE-9002", preco: "155", pago: true },
    { ceg: "SUIATSU ALBUM", cog: "terceiraconta", nome: "Juh", item: "EDIÇÃO LIMITADA B", id: "SUIA-ITE-9003", preco: "155", pago: true },
    { ceg: "SUIATSU ALBUM", cog: "carla", nome: "carla", item: "EDIÇÃO LIMITADA B", id: "SUIA-ITE-6811", preco: "155", pago: true },
    ...planilhaDe(fill),
  ],
};

test("PADRÃO DE PRODUÇÃO: SEM a variável SYNC_RECONCILIAR_SEM_DONO a adoção vem DESLIGADA: nenhuma linha é adotada e o impasse de antes continua (as linhas sem dono travam a inserção da Cora)", () => {
  for (const env of [{ SYNC_RECONCILIAR_SEM_DONO: null }, { SYNC_RECONCILIAR_SEM_DONO: "" }, { SYNC_RECONCILIAR_SEM_DONO: "0" }]) {
    const o = rodar({ ...cora, env });
    assert.match(o.log, /RECONCILIAÇÃO DE LINHAS SEM DONO: desligada \(padrão; só liga com SYNC_RECONCILIAR_SEM_DONO=1\)/, JSON.stringify(env));
    assert.match(o.log, /· 0 ADOTADA\(S\)/, "zero adotadas");
    assert.doesNotMatch(o.log, /[1-9]\d* ADOTADA\(S\)/);
    assert.equal(por(o, 18732).cog, null, "a linha sem dono continua sem dono: nada foi adotado");
    assert.equal(doCodigo(o, "SUIA-ITE-9001").length, 0, "a linha da Cora continua retida");
  }
});

test("CONTROLE: com a etapa desligada o impasse de antes se reproduz: as linhas sem dono travam a inserção da Cora", () => {
  const o = rodar({ ...cora, env: { SYNC_RECONCILIAR_SEM_DONO: "0" } });
  assert.match(o.log, /desligada \(padrão/);
  assert.equal(doCodigo(o, "SUIA-ITE-9001").length, 0, "a linha da Cora fica de fora");
  assert.match(o.log, /INSERÇÕES RETIDAS \(PENDÊNCIA\): 3 linha/, "as 3 linhas da planilha ficam retidas: a da Cora e as das duas compradoras sem dono");
  assert.equal(por(o, 18732).cog, null, "e a linha sem dono continua sem dono, com o pagamento da planilha sem chegar ao banco");
  assert.equal(por(o, 18732).pago_item, false);
});

test("Cora: as 2 linhas sem dono são adotadas pelo CÓDIGO, a linha dela é inserida, nada é duplicado e o job termina verde", () => {
  const o = rodar(cora);
  assert.equal(o.exitCode, 0, o.log);
  assert.match(o.log, /2 ADOTADA\(S\) \(dono preenchido; 2 cadastro\(s\) distinto\(s\)\) · 0 para REVISÃO MANUAL/);
  const a = por(o, 18732), j = por(o, 18733);
  assert.equal(a.cog, "_outraconta"); assert.equal(a.nome, "Adriana"); assert.equal(a.pago_item, true, "o pagamento da planilha chega ao banco");
  assert.equal(j.cog, "terceiraconta"); assert.equal(j.nome, "Juh"); assert.equal(j.pago_item, true);
  const dela = doCodigo(o, "SUIA-ITE-9001");
  assert.equal(dela.length, 1, "a linha da Cora entra UMA vez"); assert.equal(dela[0].cog, "cora_albums"); assert.equal(dela[0].pago_item, false);
  assert.equal(o.masterlist.filter(x => !x.cog).length, 0, "nenhuma linha continua sem dono");
  assert.equal(por(o, 18734).cog, "carla"); assert.equal(por(o, 18734).pago_item, true, "a linha da Carla ficou como estava");
  assert.doesNotMatch(o.log, /Sync com erros|INSERÇÕES RETIDAS/);
  assert.match(o.log, /VALIDAÇÃO POSTERIOR: 2 de 2 atualizações conferidas \(divergentes: 0\) · 1 de 1 inserções aparecem UMA única vez\./);
  invariantes(cora.banco.map(b => ({ ...b, pago_item: !!b.pago })), o, "(Cora)");
  assert.ok(Object.keys(o.registros).some(k => k.endsWith("_plano.json")) && Object.keys(o.registros).some(k => k.endsWith("_resultado.json")), "plano e resultado ficam no registro privado");
});

test("Cora, 2ª execução seguida: nada é atualizado, inserido, duplicado nem trocado de dono ou pagamento", () => {
  const r1 = rodar(cora);
  const r2 = rodar({ planilha: cora.planilha, joiners: cora.joiners, banco: proximoBanco(r1) });
  assert.equal(r2.exitCode, 0, r2.log);
  assert.match(r2.log, /0 atualizados · 0 inseridos · 0 erros/);
  assert.match(r2.log, /0 ADOTADA\(S\)/);
  assert.deepEqual(r2.masterlist.map(x => [x.id, x.cog, x.pago_item, x.id_linha]), r1.masterlist.map(x => [x.id, x.cog, x.pago_item, x.id_linha]));
  assert.equal(r2.masterlist.length, r1.masterlist.length);
});

// ───────────────────────── 2) COMPRAS IDÊNTICAS COM CÓDIGOS DISTINTOS (o que derrubava o job)
test("compras idênticas (mesmo CEG, item e dono) com códigos distintos: todas entram, a validação não acusa 'repetidas' e a 2ª execução não muda nada", () => {
  const compras = [
    ...["T-1", "T-2", "T-3", "T-4", "T-5", "T-6"].map(id => ({ ceg: "ODD & FRESH", cog: "ana", nome: "Ana", item: "Leebit SKZOO TUMBLER", id, preco: "37" })),
    ...["T-7", "T-8", "T-9"].map(id => ({ ceg: "ODD & FRESH", cog: "bia", nome: "Bia", item: "Leebit SKZOO TUMBLER", id, preco: "37", pago: true })),
  ];
  const cfg = { joiners: [{ cog: "ana" }, { cog: "bia" }, ...joinersFill], banco: fill, planilha: [...compras, ...planilhaDe(fill)] };
  const r1 = rodar(cfg);
  assert.equal(r1.exitCode, 0, r1.log);
  assert.match(r1.log, /9 inseridos · 0 erros/); assert.match(r1.log, /9 de 9 inserções aparecem UMA única vez\./);
  assert.doesNotMatch(r1.log, /Sync com erros|problemas:/);
  for (const c of compras) assert.equal(doCodigo(r1, c.id).length, 1, `${c.id} entra uma vez`);
  assert.equal(r1.masterlist.filter(x => x.cog === "ana" && x.nome_do_item === "Leebit SKZOO TUMBLER").length, 6);
  assert.equal(r1.masterlist.filter(x => x.cog === "bia" && x.pago_item).length, 3);
  const r2 = rodar({ ...cfg, banco: proximoBanco(r1) });
  assert.equal(r2.exitCode, 0, r2.log); assert.match(r2.log, /0 atualizados · 0 inseridos · 0 erros/);
  assert.equal(r2.masterlist.length, r1.masterlist.length, "a 2ª execução não duplica");
  invariantes(proximoBanco(r1).map(b => ({ ...b, pago_item: !!b.pago })), r2, "(2ª execução)");
});

test("grupo de fantasmas com compras idênticas (MERCARI): cada linha é adotada pelo SEU código, não pela ordem", () => {
  const ghost = (id, idl) => ({ id, ceg: "MERCARI", cog: null, nome: "#N/A", item: "Han REGULAR SUIATSU | MERCARI", idl, valor: 6 });
  const cfg = {
    joiners: [{ cog: "latina" }, ...joinersFill],
    banco: [ghost(5001, "M-1"), ghost(5002, "M-2"), ghost(5003, "M-3"), ...fill],
    // ordem da planilha diferente da do banco, e pagamentos diferentes por linha
    planilha: [
      { ceg: "MERCARI", cog: "latina", nome: "Latina", item: "Han REGULAR SUIATSU | MERCARI", id: "M-3", preco: "6", pago: true },
      { ceg: "MERCARI", cog: "latina", nome: "Latina", item: "Han REGULAR SUIATSU | MERCARI", id: "M-1", preco: "6", pago: true },
      { ceg: "MERCARI", cog: "latina", nome: "Latina", item: "Han REGULAR SUIATSU | MERCARI", id: "M-2", preco: "6", pago: false },
      ...planilhaDe(fill),
    ],
  };
  const o = rodar(cfg);
  assert.equal(o.exitCode, 0, o.log);
  assert.match(o.log, /3 ADOTADA\(S\) \(dono preenchido; 1 cadastro\(s\) distinto\(s\)\)/);
  assert.deepEqual([5001, 5002, 5003].map(id => [por(o, id).id_linha, por(o, id).cog, por(o, id).pago_item]), [["M-1", "latina", true], ["M-2", "latina", false], ["M-3", "latina", true]]);
  assert.equal(o.masterlist.filter(x => x.nome_do_item === "Han REGULAR SUIATSU | MERCARI").length, 3, "nenhuma cópia");
});

// ───────────────────────── 3) REVISÃO MANUAL: nada é alterado
test("códigos duplicados e vínculos ambíguos vão para REVISÃO MANUAL e NENHUMA linha é alterada", () => {
  const fant = (id, idl, item = "Item X", valor = 50) => ({ id, ceg: "CEG R", cog: null, nome: "#N/A", item, idl, valor });
  const banco = [
    fant(6001, "R-DUP"),                                   // código repetido na planilha
    fant(6002, "R-BANCO"), fant(6003, "R-BANCO"),          // código repetido no banco (os dois sem dono)
    fant(6004, "R-SEMCAD"),                                // @ da planilha sem cadastro
    fant(6005, "R-ITEM", "Item ORIGINAL"),                 // item diferente
    fant(6006, "R-PRECO", "Item X", 50),                   // preço diferente
    fant(6007, "R-EMAIL"),                                 // e-mail da linha contradiz o do cadastro
    { id: 6008, ceg: "CEG R", cog: "dona", nome: "Dona", item: "Item X", idl: "R-MISTO", valor: 50, pago: true }, fant(6009, "R-MISTO"),   // código também em linha com dono
    { id: 6010, ceg: "CEG R", cog: null, nome: "#N/A", item: "Item X", idl: null, valor: 50 },                                             // sem código
    ...fill,
  ];
  const l = (id, cog, extra = {}) => ({ ceg: "CEG R", cog, nome: cog, item: "Item X", id, preco: "50", ...extra });
  const planilha = [
    l("R-DUP", "ana"), l("R-DUP", "bia"),
    l("R-BANCO", "ana"),
    l("R-SEMCAD", "ninguem_cadastrado"),
    l("R-ITEM", "ana", { item: "Item OUTRO" }),
    l("R-PRECO", "ana", { preco: "99" }),
    l("R-EMAIL", "ana", { email: "outra.pessoa@exemplo.com" }),
    l("R-MISTO", "ana"),
    ...planilhaDe(fill),
  ];
  const o = rodar({ joiners: [{ cog: "ana", email: "ana@exemplo.com" }, { cog: "bia" }, { cog: "dona" }, ...joinersFill], banco, planilha });
  assert.match(o.log, /0 ADOTADA\(S\)/);
  assert.match(o.log, /REVISÃO MANUAL por motivo: \{[^}]*codigo_repetido_na_planilha[^}]*\}/);
  for (const motivo of ["codigo_repetido_na_planilha", "codigo_repetido_no_banco", "dono_sem_cadastro", "item_diferente", "preco_diferente", "email_diferente_do_cadastro", "codigo_tambem_em_linha_com_dono"]) assert.match(o.log, new RegExp(`${motivo} \\| `), `falta o motivo ${motivo} na revisão manual`);
  assert.match(o.log, /sem correspondência na planilha.*sem_codigo/s);
  for (const id of [6001, 6002, 6003, 6004, 6005, 6006, 6007, 6009, 6010]) { assert.equal(por(o, id).cog, null, `a linha ${id} continua sem dono (não foi adotada)`); assert.equal(por(o, id).nome, "#N/A", `a linha ${id} não foi alterada`); }
  assert.equal(por(o, 6008).cog, "dona"); assert.equal(por(o, 6008).pago_item, true, "a linha com dono não foi tocada");
});

test("o dono existente nunca é trocado e o pagamento marcado nunca é desmarcado, nem em linha adotada", () => {
  const banco = [
    { id: 7001, ceg: "CEG P", cog: "ana", nome: "Ana", item: "Item P", idl: "P-1", valor: 20, pago: true },                 // dono real; a planilha diz outra pessoa e não paga
    { id: 7002, ceg: "CEG P", cog: null, nome: "#N/A", item: "Item Q", idl: "P-2", valor: 20, pago: true },                  // sem dono, mas JÁ paga no banco; a planilha diz não paga
    ...fill,
  ];
  const planilha = [
    { ceg: "CEG P", cog: "bia", nome: "Bia", item: "Item P", id: "P-1", preco: "20", pago: false },
    { ceg: "CEG P", cog: "bia", nome: "Bia", item: "Item Q", id: "P-2", preco: "20", pago: false },
    ...planilhaDe(fill),
  ];
  const o = rodar({ joiners: [{ cog: "ana" }, { cog: "bia" }, ...joinersFill], banco, planilha });
  assert.equal(por(o, 7001).cog, "ana"); assert.equal(por(o, 7001).pago_item, true, "a linha com dono real fica como estava");
  assert.equal(por(o, 7002).cog, "bia", "a linha SEM dono recebe o dono pelo código"); assert.equal(por(o, 7002).pago_item, true, "o pagamento já marcado no banco NÃO é desmarcado");
  assert.equal(o.masterlist.filter(x => x.id_linha === "P-1").length, 1);
});

// ───────────────────────── 4) SIMULAÇÃO E VALIDAÇÃO
test("SIMULAÇÃO (SYNC_DRY_RUN=1) mostra a prévia completa e NÃO grava nada: banco igual, nenhum registro", () => {
  const o = rodar({ ...cora, simulacao: true });
  assert.equal(o.exitCode, 0, o.log);
  assert.match(o.log, /SIMULAÇÃO \(SYNC_DRY_RUN=1\): NADA será gravado/);
  assert.match(o.log, /2 ADOTADA\(S\)/); assert.match(o.log, /#18732 \| SUIA-ITE-9002 \| SUIATSU ALBUM \| EDIÇÃO LIMITADA B \| h:/); assert.match(o.log, /#18733 \| SUIA-ITE-9003/);
  assert.match(o.log, /Linhas que seriam INSERIDAS[^]*SUIA-ITE-9001 \| SUIATSU ALBUM \| EDIÇÃO LIMITADA B/);
  assert.match(o.log, /PLANO DE ATUALIZAÇÕES: 2 linha\(s\)/);
  assert.equal(por(o, 18732).cog, null); assert.equal(por(o, 18733).cog, null); assert.equal(doCodigo(o, "SUIA-ITE-9001").length, 0);
  assert.equal(Object.keys(o.registros).length, 0, "a simulação não grava registro nenhum");
  assert.doesNotMatch(o.log, /cora_albums|_outraconta|terceiraconta|cora@exemplo|Adriana|Juh/, "o log público não expõe @, nome nem e-mail de ninguém");
});

test("SIMULAÇÃO: ZERO gravações no banco, nenhuma no registro privado (Storage) e nenhuma chamada de rede que não seja a leitura da planilha — com a adoção ligada, como na prévia real", () => {
  const o = rodar({ ...cora, simulacao: true });
  assert.equal(o.exitCode, 0, o.log);
  assert.match(o.log, /2 ADOTADA\(S\)/, "a adoção está sendo avaliada");
  const escritas = o.escritas.filter(e => e.op !== "rpc");
  assert.deepEqual(escritas, [], "nenhum insert/update/upsert/delete nem gravação no Storage: " + JSON.stringify(escritas));
  const rpcs = [...new Set(o.escritas.filter(e => e.op === "rpc").map(e => e.nome))];
  assert.deepEqual(rpcs.filter(n => n !== "masterlist_motivos_protecao"), [], "só a função de LEITURA das proteções pode ser chamada: " + rpcs);
  assert.deepEqual(o.push, [], "nenhuma chamada de rede além da planilha (push, funções, Apps Script)");
  assert.equal(Object.keys(o.registros).length, 0);
  assert.doesNotMatch(o.log, /REGISTRO PRIVADO do plano gravado/);
});

test("CONTROLE da auditoria: fora da simulação (grava) as gravações aparecem na auditoria — o teste acima não passa por não enxergar nada", () => {
  const o = rodar({ ...cora });
  assert.ok(o.escritas.some(e => e.op === "update" && e.tabela === "masterlist"), JSON.stringify(o.escritas).slice(0, 300));
  assert.ok(o.escritas.some(e => e.op === "insert" && e.tabela === "masterlist"));
  assert.ok(o.escritas.some(e => e.op === "storage" && e.nome === "upload"), "o registro privado é gravado quando NÃO é simulação");
});

test("a validação posterior continua pegando DUPLICAÇÃO REAL: um código que aparece 2x no banco derruba o job (código 4)", () => {
  const trigger = `create function public.dup_teste() returns trigger language plpgsql as $$ begin if new.id_linha like 'DUP-%' and new.nome <> 'copia' then insert into public.masterlist (ceg, cog, nome, nome_do_item, id_linha, valor_item, status) values (new.ceg, new.cog, 'copia', new.nome_do_item, new.id_linha, new.valor_item, new.status); end if; return new; end $$;
    create trigger t_dup after insert on public.masterlist for each row execute function public.dup_teste();`;
  const o = rodar({ joiners: [{ cog: "ana" }, ...joinersFill], banco: fill, setupExtra: trigger, planilha: [{ ceg: "CEG D", cog: "ana", nome: "Ana", item: "Item D", id: "DUP-1", preco: "10" }, ...planilhaDe(fill)] });
  assert.equal(o.exitCode, 4, o.log);
  assert.match(o.log, /DUP-1 — o código aparece 2x no banco \(duplicação\)/);
  assert.match(o.log, /A validação posterior encontrou problema\(s\)/);
  assert.doesNotMatch(o.log, /Sync com erros por linha: [1-9]/, "não é erro de gravação por linha");
});

// ───────────────────────── 5) REVERSÃO a partir dos registros privados (scripts/reverter-sync.mjs)
import { PGlite } from "@electric-sql/pglite";
const DDL = `create role anon nologin; create role authenticated nologin;
  create table public.masterlist (id bigint generated by default as identity (start with 90000) primary key, ceg text, cog text, nome text, nome_do_item text, status text, id_linha text, valor_item numeric, frete_inter numeric, taxa_rf numeric,
    pago_item boolean default false, pago_frete boolean default false, pago_rf boolean default false, venc_item date, venc_frete date, venc_rf date, info_adicionais text);
  create table public.claims (id bigint generated always as identity primary key, masterlist_id bigint);
  create table public.multas_pagas (id bigint generated always as identity primary key, masterlist_id bigint);
  create table public.pagamento_demandas (id bigint generated always as identity primary key, itens jsonb);`;
async function bancoDepois(o, extra = "") {
  const db = new PGlite(); await db.exec(DDL);
  for (const x of o.masterlist) await db.exec(sqlBanco({ ...x, idl: x.id_linha, item: x.nome_do_item, pago: x.pago_item }));
  if (extra) await db.exec(extra);
  return db;
}
function sqlDaReversao(o) {
  const chave = suf => Object.keys(o.registros).find(k => k.endsWith(suf));
  const p = join(dir, `plano${++n}.json`), r = join(dir, `resultado${n}.json`);
  writeFileSync(p, o.registros[chave("_plano.json")]); writeFileSync(r, o.registros[chave("_resultado.json")]);
  const s = spawnSync(process.execPath, ["scripts/reverter-sync.mjs", p, r], { cwd: RAIZ, encoding: "utf8" });
  assert.equal(s.status, 0, s.stderr); return s.stdout;
}
const estado = async db => (await db.query("select id, cog, nome, pago_item from public.masterlist order by id")).rows;
const doBanco = b => b.map(x => ({ id: x.id, cog: x.cog ?? null, nome: x.nome, pago_item: !!x.pago }));

// ───────────────────────── 8) DADOS REAIS DE 02/12: dono "disponível" no banco (Dani) e troca de @ feita na planilha (@_arrobanovo)
test("Dani: item com dono 'disponível' no banco e a compradora já na planilha é adotado pelo código; 2ª execução não muda nada", () => {
  const entrada = {
    joiners: [{ cog: "compradora" }, { cog: "disponível" }, { cog: "outra" }, ...joinersFill],
    banco: [
      { id: 18300, ceg: "DICON × D'FESTA", cog: "disponível", nome: "disponível", item: "Seungmin DICON REVISTA INCOMPLETA", idl: "DICO-ITE-9101", valor: 90 },
      { id: 18301, ceg: "DICON × D'FESTA", cog: "outra", nome: "outra", item: "Seungmin DICON REVISTA INCOMPLETA", idl: "DICO-ITE-7813", valor: 90, pago: true },
      ...fill,
    ],
    planilha: [
      { ceg: "DICON × D'FESTA", cog: "compradora", nome: "Dani", item: "Seungmin DICON REVISTA INCOMPLETA", id: "DICO-ITE-9101", preco: "90" },
      { ceg: "DICON × D'FESTA", cog: "outra", nome: "outra", item: "Seungmin DICON REVISTA INCOMPLETA", id: "DICO-ITE-7813", preco: "90", pago: true },
      ...planilhaDe(fill),
    ],
  };
  const o = rodar(entrada);
  assert.equal(o.exitCode, 0, o.log.slice(-1500));
  assert.equal(por(o, 18300).cog, "compradora"); assert.equal(doCodigo(o, "DICO-ITE-9101").length, 1);
  assert.equal(por(o, 18301).cog, "outra"); assert.equal(por(o, 18301).pago_item, true);
  assert.match(o.log, /1 ADOTADA\(S\)/);
  assert.doesNotMatch(o.log, /compradora|Dani/, "o log público não pode trazer @ nem nome");
  const o2 = rodar({ ...entrada, banco: proximoBanco(o) });
  assert.match(o2.log, /0 ADOTADA\(S\)/); assert.equal(por(o2, 18300).cog, "compradora"); assert.equal(o2.masterlist.length, o.masterlist.length);
});

test("REGRA: adoção que também mudaria VALOR ou CEG vai para revisão manual (nada é alterado); as demais seguem e o plano mostra os VENCIMENTOS antes -> depois", () => {
  const entrada = {
    joiners: [{ cog: "ana" }, { cog: "bia" }, { cog: "carla" }, ...joinersFill],
    banco: [
      { id: 7001, ceg: "CEG V", cog: null, nome: "#N/A", item: "Item V", idl: "VAL-1", valor: 0 },          // a planilha traz R$ 250: adotar mudaria o valor
      { id: 7002, ceg: "CEG Antigo", cog: null, nome: "#N/A", item: "Item C", idl: "CEG-1", valor: 15 },     // a planilha está em outro CEG: adotar mudaria o CEG
      { id: 7003, ceg: "CEG O", cog: null, nome: "#N/A", item: "Item O", idl: "OK-1", valor: 20 },           // igual: adota, passa a paga e ganha vencimento
      { id: 7004, ceg: "CEG O", cog: "disponível", nome: "disponível", item: "Item P", idl: "OK-2", valor: 30 },   // dono marcador, igual: adota, sem pagamento nem vencimento
      ...fill,
    ],
    planilha: [
      { ceg: "CEG V", cog: "ana", nome: "Ana", item: "Item V", id: "VAL-1", preco: "250", pago: true, venc: "20/12/2026" },
      { ceg: "CEG Novo", cog: "bia", nome: "Bia", item: "Item C", id: "CEG-1", preco: "15", pago: true },
      { ceg: "CEG O", cog: "carla", nome: "Carla", item: "Item O", id: "OK-1", preco: "20", pago: true, venc: "20/12/2026" },
      { ceg: "CEG O", cog: "ana", nome: "Ana", item: "Item P", id: "OK-2", preco: "30" },
      ...planilhaDe(fill),
    ],
  };
  const o = rodar(entrada);
  assert.equal(o.exitCode, 0, o.log);
  assert.match(o.log, /2 ADOTADA\(S\)/, "só as 2 que não mudam valor nem CEG");
  assert.match(o.log, /"valor_mudaria":1/); assert.match(o.log, /"ceg_mudaria":1/);
  assert.equal(por(o, 7001).cog, null); assert.equal(Number(por(o, 7001).valor_item), 0); assert.equal(por(o, 7001).pago_item, false, "valor: nada foi alterado");
  assert.equal(por(o, 7002).cog, null); assert.equal(por(o, 7002).ceg, "CEG Antigo", "CEG: nada foi alterado");
  assert.equal(por(o, 7003).cog, "carla"); assert.equal(por(o, 7003).pago_item, true); assert.equal(String(por(o, 7003).venc_item).slice(0, 10), "2026-12-20");
  assert.equal(por(o, 7004).cog, "ana"); assert.equal(por(o, 7004).pago_item, false);
  assert.equal(por(o, 7003).ceg, "CEG O"); assert.equal(Number(por(o, 7003).valor_item), 20, "a adotada não teve valor nem CEG mudados");
  assert.match(o.log, /linhas em que o DONO mudaria: 2 · com VENCIMENTO novo\/alterado: 1 · com VALOR alterado: 0 · com CEG alterado: 0/);
  assert.match(o.log, /atualizações \(id \| código \| campos \| pagamento \| status \| vencimento\):/);
  assert.match(o.log, /#7003 \| OK-1 \| [^|]*venc_item[^|]*\| pago_item:false->true \| - \| venc_item:vazio->2026-12-20/, "o vencimento aparece com o antes e o depois");
  assert.match(o.log, /#7004 \| OK-2 \| cog,nome \| - \| - \| -/, "sem vencimento quando a planilha não traz data");
  assert.match(o.log, /retidas por classe:[^\n]*\[valor_mudaria\]/); assert.match(o.log, /retidas por classe:[^\n]*\[ceg_mudaria\]/);
  assert.doesNotMatch(o.log, /"ana"|\bana\b.*@|bia@|carla@/i, "o log público não traz @ nem e-mail");
});

test("troca de @ feita direto na planilha (arrobavelho → _arrobanovo): NENHUM item muda de dono, o log mostra o par com contagens (origem tem os itens, destino está vazio) sem expor @", () => {
  const bs = [1, 2, 3].map(k => ({ id: 3000 + k, ceg: "LUCKYCARDS", cog: "arrobavelho", nome: "su", item: "Item " + k, idl: "LUCK-" + k, valor: 25, pago: true }));
  const entrada = {
    joiners: [{ cog: "arrobavelho", email: "su@exemplo.com" }, { cog: "_arrobanovo", email: "su@exemplo.com" }, ...joinersFill],
    banco: [...bs, ...fill],
    planilha: [...bs.map(b => ({ ceg: b.ceg, cog: "_arrobanovo", nome: "suane", item: b.item, id: b.idl, preco: "25", pago: true })), ...planilhaDe(fill)],
  };
  const o = rodar(entrada);
  invariantes(entrada.banco.map(b => ({ ...b, pago_item: b.pago })), o, "(troca de @ pela planilha)");
  for (const b of bs) assert.equal(por(o, b.id).cog, "arrobavelho");
  assert.equal(o.masterlist.length, entrada.banco.length, "nenhuma linha inserida nem apagada");
  assert.match(o.log, /TROCAS DE DONO PELO CÓDIGO .*: 3 linha\(s\) em 1 par\(es\)/);
  assert.match(o.log, /: 3 linha\(s\) \| itens que o cadastro de ORIGEM tem hoje: 3 \| itens que o de DESTINO tem hoje: 0 | mesmo e-mail nos dois cadastros: sim/);
  assert.doesNotMatch(o.log, /arrobavelho|_arrobanovo|suane/, "o log público não pode trazer @ nem nome");
});

test("CENÁRIO ATUAL x HIPOTÉTICO (120 linhas, só laboratório, dados fictícios): hoje o @ novo da planilha não casa e as 120 ficam retidas; SE a troca de @ for confirmada no cadastro antigo, pareiam normalmente", () => {
  const K = 120, email = "su@exemplo.com";
  const bs = Array.from({ length: K }, (_, i) => ({ id: 4000 + i, ceg: "LUCKYCARDS", cog: "arrobavelho", nome: "su", item: "Item " + i, idl: "LUCK-" + i, valor: 25, pago: i % 2 === 0 }));
  const planilha = [...bs.map(b => ({ ceg: b.ceg, cog: "_arrobanovo", nome: "suane", item: b.item, id: b.idl, preco: "25", pago: true })), ...planilhaDe(fill)];
  // ATUAL: dois cadastros (o antigo cheio, o novo vazio); a planilha já diz o @ novo
  const atual = rodar({ joiners: [{ cog: "arrobavelho", email }, { cog: "_arrobanovo", email }, ...joinersFill], banco: [...bs, ...fill], planilha, simulacao: true });
  assert.match(atual.log, /INSERÇÕES RETIDAS \(PENDÊNCIA\): 120 linha/, "ATUAL: as 120 linhas ficam retidas");
  assert.match(atual.log, /TROCAS DE DONO PELO CÓDIGO .*: 120 linha\(s\) em 1 par\(es\)/, "ATUAL: aparece como troca de dono (nada alterado)");
  assert.match(atual.log, /PLANO DE ATUALIZAÇÕES: 0 linha/, "ATUAL: nenhum pagamento da planilha chega ao banco");
  // HIPOTÉTICO (confirmada a troca de @): o cadastro antigo passa a ter o @ novo e o duplicado vazio deixa de existir
  const hip = rodar({ joiners: [{ cog: "arrobavelho", email }, ...joinersFill], banco: [...bs, ...fill], planilha, setupExtra: "update public.joiners set twitter = '@_arrobanovo' where cog = 'arrobavelho';", simulacao: true });
  assert.doesNotMatch(hip.log, /INSERÇÕES RETIDAS/, "HIPOTÉTICO: nada retido");
  assert.doesNotMatch(hip.log, /TROCAS DE DONO PELO CÓDIGO/, "HIPOTÉTICO: nenhuma troca de dono");
  assert.match(hip.log, /PLANO DE ATUALIZAÇÕES: 120 linha\(s\)\. Conjuntos de campos que mudam: \{"nome":60,"nome\+pago_item":60\}/, "HIPOTÉTICO: o sync passa a atualizar as 120 linhas pelo mesmo dono (o nome vem da planilha em todas; em 60 o pagamento também)");
  assert.match(hip.log, /pago_item:false->true":60/, "HIPOTÉTICO: as 60 linhas que a planilha já mostra pagas e o banco não passariam a pagas");
  assert.match(hip.log, /linhas em que o DONO mudaria: 0/);
  assert.match(hip.log, /0 SERIAM inseridas|SERIAM atualizadas e 0 SERIAM inseridas/);
  assert.equal(hip.escritas.filter(e => e.op !== "rpc").length, 0, "é simulação: nenhuma gravação");
  assert.doesNotMatch(atual.log + hip.log, /arrobavelho|_arrobanovo|suane|su@exemplo/, "sem @, nome nem e-mail no log");
  console.log(`RESUMO-LAB ATUAL: ${/INSERÇÕES RETIDAS \(PENDÊNCIA\): (\d+)/.exec(atual.log)?.[1]} retidas | HIPOTÉTICO: ${/PLANO DE ATUALIZAÇÕES: (\d+)/.exec(hip.log)?.[1]} linhas atualizadas pelo mesmo dono (${/pago_item:false->true":(\d+)/.exec(hip.log)?.[1]} com pagamento novo), ${/INSERÇÕES RETIDAS[^:]*: (\d+)/.exec(hip.log)?.[1] ?? 0} retidas`);
});

test("reverter-sync: o SQL gerado devolve o banco ao estado de ANTES (dono vazio, nome '#N/A', não paga) e remove a linha inserida", async () => {
  const o = rodar(cora);
  const sql = sqlDaReversao(o);
  assert.match(sql, /^-- REVERSÃO do sync/); assert.match(sql, /Atualizações a desfazer: 2 · linhas inseridas a remover: 1/);
  const db = await bancoDepois(o);
  assert.equal((await estado(db)).filter(x => x.cog === "_outraconta").length, 1, "antes da reversão a adoção está aplicada");
  const rs = await db.exec(sql);
  const conferencia = rs.filter(r => r.fields?.some(f => f.name === "situacao")).flatMap(r => r.rows);
  assert.deepEqual(conferencia, [], "nada ficou sem reverter");
  assert.deepEqual(await estado(db), doBanco(cora.banco).sort((a, b) => a.id - b.id), "o banco voltou exatamente ao estado inicial");
  assert.equal((await db.query("select count(*)::int n from backup_manual.masterlist_antes_reversao_" + sql.match(/masterlist_antes_reversao_(\w+)/)[1])).rows[0].n, 3, "cópia de segurança das 3 linhas afetadas");
});

test("reverter-sync: linha que mudou DEPOIS do sync não é tocada e aparece na conferência; linha inserida com referência não é apagada", async () => {
  const o = rodar(cora);
  const sql = sqlDaReversao(o);
  const novaId = doCodigo(o, "SUIA-ITE-9001")[0].id;
  const db = await bancoDepois(o, `update public.masterlist set cog = 'outra_pessoa', pago_item = true where id = 18733; insert into public.claims (masterlist_id) values (${novaId});`);
  const rs = await db.exec(sql);
  const conferencia = rs.filter(r => r.fields?.some(f => f.name === "situacao")).flatMap(r => r.rows).map(x => Number(x.id)).sort((a, b) => a - b);
  assert.deepEqual(conferencia, [18733, novaId].sort((a, b) => a - b), "as duas linhas problemáticas são listadas");
  const est = await estado(db);
  assert.equal(est.find(x => x.id === 18733).cog, "outra_pessoa", "a linha editada depois do sync ficou como a pessoa deixou");
  assert.equal(est.find(x => x.id === 18732).cog, null, "a outra linha foi revertida");
  assert.ok(est.some(x => x.id === novaId), "a linha com claim não foi apagada");
});
