import test from "node:test";
import { casadorDeDemandas } from "./demandaItem.js";
import assert from "node:assert/strict";
import { lerConfigAviso, pendenciasDoAviso, totaisAviso, pendenciasFicticias, validarReporte, montarDemandaJaPaguei } from "./avisoPendenciasPuro.js";
import { montarAvisoPendencias, limiteAposRecusa } from "../supabase/functions/_shared/aviso_pendencias.ts";
import { prepararEmail } from "../supabase/functions/_shared/notificacoes.ts";

const AGORA = new Date("2026-12-05T15:00:00Z");
const cfg = itens => lerConfigAviso(JSON.stringify({ ativo: true, prazo: "2026-12-10", ate: "2026-11-15", itens }));
const item = (id, extra = {}) => ({ id, cog: "ana", ceg: "CEG", nome_do_item: "Card", valor_item: 40, frete_inter: 10, taxa_rf: 0, pago_item: false, pago_frete: false, pago_rf: false, venc_item: "2026-10-31", venc_frete: "2026-11-10", venc_rf: null, ...extra });

test("config ausente, desligada ou malformada não mostra nada", () => {
  for (const t of [undefined, "", "x", "{}", JSON.stringify({ ativo: false, prazo: "2026-12-10", ate: "2026-11-15", itens: ["1:item"] }), JSON.stringify({ ativo: true, prazo: "2026-12-10", ate: "2026-11-15", itens: [] })]) assert.equal(lerConfigAviso(t), null);
  assert.deepEqual(pendenciasDoAviso({ itens: [item(1)], config: null, agora: AGORA }), []);
});

test("só aparece o que está na lista aprovada e continua em aberto", () => {
  const l = pendenciasDoAviso({ itens: [item(1), item(2)], config: cfg(["1:item", "1:frete"]), agora: AGORA });
  assert.deepEqual(l.map(x => [x.id, x.parte]), [[1, "Item"], [1, "Frete"]]);
  assert.equal(pendenciasDoAviso({ itens: [item(1, { pago_item: true })], config: cfg(["1:item"]), agora: AGORA }).length, 0);
  assert.equal(pendenciasDoAviso({ itens: [item(1, { venc_item: "2026-12-20" })], config: cfg(["1:item"]), agora: AGORA }).length, 0, "prazo prorrogado sai do aviso");
});

test("comprovante em análise ou aprovado para a própria linha tira a cobrança; de item igual em outra linha, não", () => {
  const dem = (status, id) => [{ status, itens: [{ id, ceg: "CEG", nome_do_item: "Card", valor_item: 40 }] }];
  const base = { itens: [item(1)], config: cfg(["1:item"]), agora: AGORA };
  assert.equal(pendenciasDoAviso({ ...base, demandas: dem("em_analise", 1) }).length, 0);
  assert.equal(pendenciasDoAviso({ ...base, demandas: dem("em_analise", 999) }).length, 0, "id antigo: na dúvida não cobra");
  assert.deepEqual(pendenciasDoAviso({ itens: [item(1), item(2)], demandas: dem("em_analise", 1), config: cfg(["1:item", "2:item"]), agora: AGORA }).map(l => l.id), [2], "unidade igual em outra linha continua");
  assert.equal(pendenciasDoAviso({ ...base, demandas: dem("pago", 1) }).length, 0);
  assert.equal(pendenciasDoAviso({ ...base, demandas: dem("pago", 99) }).length, 1);
  assert.equal(pendenciasDoAviso({ ...base, demandas: dem("rejeitado", 1) }).length, 1);
});

test("depois do prazo o aviso some; no dia do prazo ainda aparece", () => {
  const base = { itens: [item(1)], config: cfg(["1:item"]) };
  assert.equal(pendenciasDoAviso({ ...base, agora: new Date("2026-12-11T02:00:00Z") }).length, 1);   // ainda dia 10 em Brasília
  assert.equal(pendenciasDoAviso({ ...base, agora: new Date("2026-12-11T04:00:00Z") }).length, 0);
});

test("totais somam em centavos", () => {
  assert.deepEqual(totaisAviso([{ valor: 0.1, multa: 0.2 }, { valor: 0.2, multa: 0 }]), { base: 0.3, multa: 0.2, multaCheia: 0.2, total: 0.5, quantidade: 2 });
  assert.ok(pendenciasFicticias(AGORA).every(l => l.id < 0), "dados de teste nunca usam id real");
});

test("e-mail traz itens, prazo, comprovante e repasse, com texto escapado", () => {
  const m = montarAvisoPendencias({ nome: "<b>Ana</b>", arroba: "ana", prazo: "2026-12-10", calculadoEm: "2026-12-05", urlPagamento: "https://exemplo.test/p", linhas: [{ ceg: "CEG", item: "Card <x>", parte: "Frete", venc: "2026-11-10", valor: 10, multa: 6 }] });
  for (const t of ["10/12/2026", "apresentar o comprovante", "sem possibilidade de recompra", "R$"]) { assert.ok(m.html.includes(t), t); assert.ok(m.texto.includes(t), t); }
  assert.ok(m.html.includes("Card &lt;x&gt;") && !m.html.includes("<b>Ana</b>"));
  for (const t of ["staff Nath", "WhatsApp +55 11 94506-4480", "wa.me/5511945064480", "Reportar erro"]) assert.ok(m.html.includes(t), t);
});

test("desconto de 50%: aviso e e-mail mostram o valor com desconto e o valor cheio", () => {
  const l = pendenciasDoAviso({ itens: [item(1)], config: cfg(["1:item", "1:frete"]), agora: AGORA });
  assert.ok(l.every(x => x.multa * 2 === x.multaCheia && x.multa > 0));
  const t = totaisAviso(l);
  assert.equal(t.multaCheia, t.multa * 2);
  const m = montarAvisoPendencias({ nome: "Ana", arroba: "ana", prazo: "2026-12-10", calculadoEm: "2026-12-05", urlPagamento: "https://exemplo.test/p", linhas: l });
  for (const x of ["50% de desconto", "abandonados", "sem possibilidade de recompra", "sem devolução do que já foi pago", "mantém o item", "48 horas após a recusa"]) { assert.ok(m.html.includes(x), x); assert.ok(m.texto.includes(x), x); }
  assert.ok(m.html.includes("<s "));
  const semDesconto = montarAvisoPendencias({ nome: "Ana", arroba: "ana", prazo: "2026-12-10", calculadoEm: "2026-12-05", urlPagamento: "https://exemplo.test/p", linhas: [{ ceg: "CEG", item: "Card", parte: "Item", venc: "2026-07-01", valor: 10, multa: 6 }] });
  assert.ok(!semDesconto.html.includes("50% de desconto"));
});

test("e-mail de teste: só a administradora, dados fictícios, vai para o cadastro do @ informado", async () => {
  const registros = [];
  const db = { joinersPorCog: async () => [{ cog: "adm", nome: "Adm", email: "adm@exemplo.test" }], contarEnvios: async () => 0, registrarEnvio: async e => (registros.push(e), true) };
  const pedido = { evento: "aviso_pendencias_teste", joiner_cog: "adm" };
  assert.equal((await prepararEmail(pedido, "anonimo", db, AGORA)).status, 401);
  assert.equal((await prepararEmail(pedido, "joiner", db, AGORA)).status, 403);
  const r = await prepararEmail(pedido, "admin", db, AGORA);
  assert.equal(r.para, "adm@exemplo.test");
  assert.ok(r.assunto.startsWith("[TESTE]") && r.html.includes("dados fictícios"));
  assert.equal(registros.length, 1);
});

test("reportar erro: exige item marcado e comprovante ou código", () => {
  const l = [{ id: 1, p: "item" }];
  assert.match(validarReporte({ selecionadas: [], arquivo: { size: 10 } }), /Marque/);
  assert.match(validarReporte({ selecionadas: l, codigo: "  " }), /comprovante ou/);
  assert.match(validarReporte({ selecionadas: l, arquivo: { size: 16 * 1024 * 1024 } }), /muito grande/);
  assert.equal(validarReporte({ selecionadas: l, codigo: "E123" }), "");
  assert.equal(validarReporte({ selecionadas: l, arquivo: { size: 10 } }), "");
});

test("reportar erro: vira comprovante em análise só com as partes marcadas, sem multa e sem status", () => {
  const itens = [item(1, { id_linha: "ABC-1" }), item(2)];
  const todas = pendenciasDoAviso({ itens, config: cfg(["1:item", "1:frete", "2:item"]), agora: AGORA });
  const d = montarDemandaJaPaguei({ cog: "ana", selecionadas: todas.filter(l => l.id === 1 && l.p === "frete"), itens, dataPagamento: "2026-11-09", codigo: "E123", comprovanteUrl: null });
  assert.deepEqual(d.itens, [{ id: 1, id_linha: "ABC-1", ceg: "CEG", nome_do_item: "Card", valor_item: 0, frete_inter: 10, taxa_rf: 0, multa: 0 }]);
  assert.equal(d.valor_total, 10);
  assert.ok(!("status" in d) && d.joiner_cog === "ana");
  for (const t of ["JÁ PAGUEI", "09/11/2026", "E123", "[Frete]"]) assert.ok(d.obs.includes(t), t);
  // enquanto está em análise, só a parte reportada sai do aviso; o que não foi marcado continua, sem multa (igual ao formulário de pagamento)
  const depois = pendenciasDoAviso({ itens, demandas: [{ status: "em_analise", itens: d.itens }], config: cfg(["1:item", "1:frete", "2:item"]), agora: AGORA });
  assert.deepEqual(depois.map(l => [l.id, l.p]), [[1, "item"], [2, "item"]]);
  assert.equal(depois[0].multa, 0);
  assert.ok(depois[1].multa > 0);
});

const CONFIG_RECUSA = JSON.stringify({ ativo: true, prazo: "2026-12-10", ate: "2026-11-15", itens: ["1:item", "1:frete"] });
const recusada = (extra = {}) => ({ id: 7, joiner_cog: "ana", status: "rejeitado", created_at: "2026-12-09T15:00:00Z", valor_total: 40, motivo_rejeicao: null, itens: [{ id: 1, nome_do_item: "Card", valor_item: 40, frete_inter: 0, taxa_rf: 0 }], ...extra });

test("comprovante recusado: 48 horas ou o fim do prazo, o que terminar depois; só para item da lista e enviado até o prazo", () => {
  assert.equal(limiteAposRecusa(CONFIG_RECUSA, recusada(), new Date("2026-12-12T17:30:00Z")).texto, "14/12/2026 às 14:30");
  assert.equal(limiteAposRecusa(CONFIG_RECUSA, recusada(), new Date("2026-12-05T12:00:00Z")).texto, "10/12/2026 às 23:59");
  const agora = new Date("2026-12-12T17:30:00Z");
  assert.equal(limiteAposRecusa(CONFIG_RECUSA, recusada({ created_at: "2026-12-11T04:00:00Z" }), agora), null, "enviado depois do prazo não ganha prazo extra");
  assert.equal(limiteAposRecusa(CONFIG_RECUSA, recusada({ itens: [{ id: 2, valor_item: 40 }] }), agora), null, "item fora da lista");
  assert.equal(limiteAposRecusa(CONFIG_RECUSA, recusada({ itens: [{ id: 1, valor_item: 0, taxa_rf: 5 }] }), agora), null, "parte fora da lista");
  for (const t of [null, undefined, "x", JSON.stringify({ ativo: false, prazo: "2026-12-10", itens: ["1:item"] })]) assert.equal(limiteAposRecusa(t, recusada(), agora), null);
});

test("e-mail de recusa traz o prazo extra quando é item do aviso, e continua igual quando não é", async () => {
  const db = config => ({ demanda: async () => recusada(), configAviso: async () => config, joinersPorCog: async () => [{ cog: "ana", nome: "Ana", email: "ana@exemplo.test" }], contarEnvios: async () => 0, registrarEnvio: async () => true });
  const pedido = { evento: "comprovante_recusado", demanda_id: 7 }, agora = new Date("2026-12-12T17:30:00Z");
  const com = await prepararEmail(pedido, "admin", db(CONFIG_RECUSA), agora);
  assert.ok(com.ok && com.html.includes("14/12/2026 às 14:30") && com.html.includes("sem devolução do que já foi pago"));
  const sem = await prepararEmail(pedido, "admin", db(null), agora);
  assert.ok(sem.ok && !sem.html.includes("abandonado"));
});

test("pagar uma unidade não esconde a outra igual; id que sumiu ou virou outra peça vale por CEG + nome", () => {
  const linhas = [item(1), item(2), item(3, { nome_do_item: "Outro" })];
  const casa = casadorDeDemandas(linhas), dem = id => ({ id, ceg: "CEG", nome_do_item: "Card" });
  assert.deepEqual(linhas.map(l => casa(l, dem(1))), [true, false, false], "id da própria peça: só aquela linha");
  assert.deepEqual(linhas.map(l => casa(l, dem(999))), [true, true, false], "id que não existe mais");
  assert.deepEqual(linhas.map(l => casa(l, dem(3))), [true, true, true], "id que passou a ser outra peça: não cobra nenhuma das possíveis");
  assert.equal(casa(linhas[0], { id: 1 }), true, "demanda antiga sem CEG e nome continua valendo pelo id");
  assert.equal(casa(linhas[1], { id: 999 }), false);
});
