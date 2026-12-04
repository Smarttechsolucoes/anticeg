import test from "node:test";
import assert from "node:assert/strict";
import { lerConfigAviso, destinatariosDoAviso, pedidoDeEnvio } from "./avisoPendenciasPuro.js";
import { lerPedidoDeLinhas, conferirLinhasAviso } from "../supabase/functions/_shared/aviso_pendencias.ts";
import { prepararEmail } from "../supabase/functions/_shared/notificacoes.ts";

const AGORA = new Date("2026-12-05T15:00:00Z");
const CONFIG = JSON.stringify({ ativo: true, prazo: "2026-12-10", ate: "2026-11-15", itens: ["1:item", "1:frete", "2:item", "3:item"] });
const item = (id, cog, extra = {}) => ({ id, cog, ceg: "CEG", nome_do_item: `Card ${id}`, valor_item: 40, frete_inter: 10, taxa_rf: 0, pago_item: false, pago_frete: false, pago_rf: false, venc_item: "2026-10-31", venc_frete: "2026-11-10", venc_rf: null, oculto_joiner: false, ...extra });
const ITENS = [item(1, "ana"), item(2, "bia", { frete_inter: 0 }), item(3, "caio", { frete_inter: 0 }), item(4, "ana")];
const JOINERS = [{ cog: "ana", nome: "Ana", email: "ana@exemplo.test" }, { cog: "bia", nome: "Bia", email: "" }, { cog: "caio", nome: "Caio", email: "Repetido@exemplo.test" }, { cog: "duda", nome: "Duda", email: "repetido@exemplo.test" }];

test("destinatários: só quem está na lista, com a conta do aviso; sem e-mail e e-mail repetido ficam marcados", () => {
  const p = destinatariosDoAviso({ itens: ITENS, joiners: JOINERS, config: lerConfigAviso(CONFIG), agora: AGORA });
  assert.deepEqual(p.map(x => [x.cog, x.linhas.length, x.problema, x.repetido]), [["ana", 2, "", false], ["bia", 1, "sem e-mail", false], ["caio", 1, "", true]]);
  const semAna = destinatariosDoAviso({ itens: ITENS.map(i => (i.id === 1 ? { ...i, pago_item: true, pago_frete: true } : i)), joiners: JOINERS, config: lerConfigAviso(CONFIG), agora: AGORA });
  assert.ok(!semAna.some(x => x.cog === "ana"), "quem pagou sai da lista");
  const pedido = pedidoDeEnvio(p[0]);
  assert.deepEqual(Object.keys(pedido), ["evento", "joiner_cog", "linhas"]);
  assert.deepEqual(Object.keys(pedido.linhas[0]), ["id", "p", "multa", "multaCheia"]);
});

test("pedido de linhas: recusa formato estranho, repetição e campo a mais", () => {
  const ok = { id: 1, p: "item", multa: 5, multaCheia: 10 };
  assert.equal(lerPedidoDeLinhas([ok]).length, 1);
  for (const x of [null, [], [ok, ok], [{ ...ok, p: "outra" }], [{ ...ok, p: "toString" }], [{ ...ok, id: "1" }], [{ ...ok, multa: -1 }], [{ ...ok, multa: 11 }], [{ ...ok, valor: 1 }], Array.from({ length: 81 }, (_, i) => ({ ...ok, id: i + 1 }))]) assert.equal(lerPedidoDeLinhas(x), null);
});

test("servidor: só aceita linha da lista, da própria pessoa, ainda em atraso e com multa plausível; o resto vem do banco", () => {
  const l = (extra = {}) => [{ id: 1, p: "item", multa: 40.5, multaCheia: 81, ...extra }];
  const r = conferirLinhasAviso(CONFIG, "ana", l(), ITENS, AGORA);
  assert.deepEqual(r.linhas, [{ ceg: "CEG", item: "Card 1", parte: "Item", venc: "2026-10-31", valor: 40, multa: 40.5, multaCheia: 81 }]);
  const erro = (cog, pedidas, banco = ITENS, config = CONFIG, agora = AGORA) => conferirLinhasAviso(config, cog, pedidas, banco, agora).erro;
  assert.match(erro("bia", l()), /fora da lista/, "linha de outra pessoa");
  assert.match(erro("ana", l({ id: 4 })), /fora da lista/, "linha que não foi aprovada");
  assert.match(erro("ana", l(), [item(1, "ana", { pago_item: true })]), /já não está/);
  assert.match(erro("ana", l(), [item(1, "ana", { venc_item: "2026-12-20" })]), /já não está/);
  assert.match(erro("ana", l(), [item(1, "ana", { oculto_joiner: true })]), /fora da lista/);
  assert.match(erro("ana", l({ multa: 500, multaCheia: 500 })), /acima/);
  assert.match(erro("ana", l({ multa: 1 })), /abaixo/);
  assert.match(erro("ana", l(), ITENS, null), /desligado/);
  assert.match(erro("ana", l(), ITENS, CONFIG, new Date("2026-12-11T12:00:00Z")), /prazo encerrado/);
  assert.deepEqual(conferirLinhasAviso(CONFIG, "ana", l({ multa: 0, multaCheia: 0 }), ITENS, AGORA).linhas[0].multa, 0, "cobrança sem multa (dispensada ou isenta) é aceita");
});

test("evento aviso_pendencias: só a administradora, vai para o e-mail do cadastro e não repete", async () => {
  const registros = new Set();
  const db = {
    configAviso: async () => CONFIG, linhasMasterlist: async ids => ITENS.filter(i => ids.includes(i.id)),
    joinersPorCog: async cog => JOINERS.filter(j => j.cog === cog), contarEnvios: async () => 0,
    registrarEnvio: async e => (registros.has(e.referencia) ? false : (registros.add(e.referencia), true)),
  };
  const pedido = pedidoDeEnvio(destinatariosDoAviso({ itens: ITENS, joiners: JOINERS, config: lerConfigAviso(CONFIG), agora: AGORA })[0]);
  assert.equal((await prepararEmail(pedido, "anonimo", db, AGORA)).status, 401);
  assert.equal((await prepararEmail(pedido, "joiner", db, AGORA)).status, 403);
  assert.equal((await prepararEmail({ ...pedido, to_email: "x@y.test" }, "admin", db, AGORA)).status, 400);
  assert.equal(registros.size, 0);
  const r = await prepararEmail(pedido, "admin", db, AGORA);
  assert.equal(r.para, "ana@exemplo.test");
  assert.ok(r.assunto.startsWith("Pagamento em atraso") && !r.html.includes("TESTE") && r.html.includes("Card 1") && r.html.includes("10/12/2026") && r.html.includes("48 horas"));
  assert.deepEqual([...registros], ["aviso_pendencias:ana:2026-12-10"]);
  assert.equal((await prepararEmail(pedido, "admin", db, AGORA)).erro, "já enviado");
  assert.equal((await prepararEmail({ ...pedido, joiner_cog: "bia" }, "admin", db, AGORA)).status, 409, "linhas de uma pessoa não podem ir para outra");
});
