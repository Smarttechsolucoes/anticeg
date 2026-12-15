// Caixinha Mercari: cancelar/reativar um item, totais e fotos. Uso: node --test tests/mercari.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { CAMBIO_IENES_POR_REAL, itensAtivos, totaisCancelados, marcarItem, fotosDosPedidos, filtrarFotos, caminhoDaFoto, linhasDaCompra, planoDeSeparacao, copiasRepetidas, itensDoStorage, faltaFoto, comFoto, caminhoDaFotoInterna, idDoAnuncio, enderecoDaFoto, baixarFotoDoAnuncio } from "../src/mercariPuro.js";

test("reconhece o anúncio no link do Mercari Japão e recusa o resto", () => {
  for (const link of ["https://jp.mercari.com/item/m15169238126", "https://jp.mercari.com/item/m15169238126?afid=1", "https://jp.mercari.com/en/item/m15169238126",
    "jp.mercari.com/item/m15169238126/", "https://item.mercari.com/jp/m15169238126/", "https://www.mercari.com/jp/items/m15169238126", "Photocard Felix https://jp.mercari.com/item/m15169238126"])
    assert.equal(idDoAnuncio(link), "m15169238126", link);
  for (const link of ["", null, "https://jp.mercari.com/item/m1516923812", "https://jp.mercari.com/item/m151692381269", "https://jp.mercari.com/shops/product/abc123",
    "https://www.mercari.com/us/item/m15169238126", "https://notmercari.com/jp/m15169238126", "https://exemplo.com/?u=jp.mercari.com/item/m15169238126", "https://merc.li/AbC12"])
    assert.equal(idDoAnuncio(link), null, String(link));
  assert.equal(enderecoDaFoto("m15169238126"), "https://static.mercdn.net/item/detail/orig/photos/m15169238126_1.jpg");
});

test("baixar a foto do anúncio devolve a imagem, ou null em qualquer problema", async () => {
  const resposta = (ok, tipo, bytes = "abc") => async () => ({ ok, blob: async () => new Blob([bytes], { type: tipo }) });
  assert.equal((await baixarFotoDoAnuncio("m15169238126", { buscar: resposta(true, "image/jpeg") })).size, 3);
  assert.equal(await baixarFotoDoAnuncio("m1", { buscar: resposta(false, "text/plain") }), null, "anúncio que não existe");
  assert.equal(await baixarFotoDoAnuncio("m1", { buscar: resposta(true, "text/html") }), null, "resposta que não é imagem");
  assert.equal(await baixarFotoDoAnuncio("m1", { buscar: resposta(true, "image/jpeg", "") }), null, "imagem vazia");
  assert.equal(await baixarFotoDoAnuncio("m1", { buscar: async () => { throw new Error("sem internet"); } }), null);
  const lenta = (url, { signal }) => new Promise((_, falha) => signal.addEventListener("abort", () => falha(new Error("abortado"))));
  assert.equal(await baixarFotoDoAnuncio("m1", { buscar: lenta, prazo: 20 }), null, "demora demais");
});

// o exemplo do print: 5 itens, ¥15.644 = R$ 595,55
const ITENS = [[900, 36.88], [300, 14.77], [13500, 501.68], [444, 20.08], [500, 22.14]]
  .map(([valor_jpy, valor_brl], i) => ({ nome: `item ${i + 1}`, link: `https://jp.mercari.com/item/m${i}`, valor_jpy, valor_brl }));

test("cancelar um item tira só ele dos totais e mantém o resto", () => {
  const r = marcarItem(ITENS, 2, true, "2026-12-12T00:00:00Z");
  assert.equal(r.itens.length, 5);
  assert.deepEqual([r.itens[2].cancelado, r.itens[2].cancelado_em], [true, "2026-12-12T00:00:00Z"]);
  assert.deepEqual([r.valor_jpy_total, r.valor_brl_total, r.todosCancelados], [2144, 93.87, false]);
  assert.deepEqual(totaisCancelados(r.itens), { valor_jpy_total: 13500, valor_brl_total: 501.68 });
  assert.equal(ITENS[2].cancelado, undefined, "não altera a lista original");
});

test("reativar volta ao total do pedido e não deixa sobra de campo", () => {
  const r = marcarItem(marcarItem(ITENS, 2, true).itens, 2, false);
  assert.deepEqual([r.valor_jpy_total, r.valor_brl_total], [15644, 595.55]);
  assert.deepEqual(r.itens[2], ITENS[2]);
});

test("último item: avisa que o pedido inteiro ficou cancelado", () => {
  const r = marcarItem([ITENS[0]], 0, true);
  assert.deepEqual([r.todosCancelados, r.valor_jpy_total, r.valor_brl_total], [true, 0, 0]);
});

test("índice inexistente ou item já no estado pedido: nada a fazer", () => {
  assert.equal(marcarItem(ITENS, 9, true), null);
  assert.equal(marcarItem(ITENS, 0, false), null);
  assert.equal(marcarItem(marcarItem(ITENS, 0, true).itens, 0, true), null);
  assert.equal(marcarItem(null, 0, true), null);
  assert.deepEqual(itensAtivos(undefined), []);
});

test("Storage Mercari: só itens com foto, mais novos primeiro, com busca e cancelados marcados", () => {
  const pedidos = [
    { id: 1, joiner_cog: "ana", joiner_nome: "Ana", status: "pago", created_at: "2026-12-01T10:00:00Z", itens: [{ nome: "Antigo sem foto", link: "a" }, { nome: "Hyunjin", link: "b", foto: "f1", valor_brl: "10,50" }] },
    { id: 2, joiner_cog: "bia", joiner_nome: "Bia", status: "recusado", created_at: "2026-12-05T10:00:00Z", itens: [{ nome: "Felix", link: "c", foto: "f2" }] },
  ];
  const fotos = fotosDosPedidos(pedidos);
  assert.deepEqual(fotos.map(f => [f.foto, f.joiner_cog, f.cancelado]), [["f2", "bia", true], ["f1", "ana", false]]);
  assert.equal(fotos[1].valor_brl, 10.5);
  assert.deepEqual(filtrarFotos(fotos, "@ANA").map(f => f.foto), ["f1"]);
  assert.deepEqual(filtrarFotos(fotos, "felix").map(f => f.foto), ["f2"]);
  assert.equal(filtrarFotos(fotos, "").length, 2);
});

test("pedido novo: uma linha por link, com o total do conjunto guardado", () => {
  const linhas = linhasDaCompra({ joiner_cog: "ana", status: "pendente" }, ITENS, "ana-1");
  assert.equal(linhas.length, 5);
  assert.ok(linhas.every(l => l.itens.length === 1 && l.joiner_cog === "ana" && l.status === "pendente"));
  assert.deepEqual([linhas[2].valor_jpy_total, linhas[2].valor_brl_total], [13500, 501.68]);
  assert.deepEqual([linhas[2].itens[0].compra, linhas[2].itens[0].compra_qtd, linhas[2].itens[0].compra_total_brl], ["ana-1", 5, 595.55]);
  assert.equal(linhasDaCompra({}, [ITENS[0]], "x")[0].itens[0].compra, undefined, "um link só não precisa de marca");
});

test("separar um pedido agrupado: nada se perde e as colunas do banco não são copiadas", () => {
  const pedido = { id: 7, tem_comprovante: true, joiner_cog: "ana", status: "aprovado", created_at: "2026-12-11T21:15:00Z", comprovante_url: "c", id_transacao: null, itens: marcarItem(ITENS, 1, true).itens };
  const plano = planoDeSeparacao(pedido);
  const todos = [plano.original, ...plano.novos];
  assert.equal(todos.length, 5);
  assert.ok(plano.novos.every(n => !("id" in n) && !("tem_comprovante" in n) && n.comprovante_url === "c" && n.created_at === pedido.created_at && n.joiner_cog === "ana"));
  assert.deepEqual(todos.map(t => t.status), ["aprovado", "recusado", "aprovado", "aprovado", "aprovado"], "o que já estava cancelado continua cancelado");
  assert.ok(todos.every(t => t.itens[0].separado_de === 7 && t.itens[0].cancelado === undefined && t.itens[0].compra_total_brl === 595.55));
  assert.equal(Math.round(todos.reduce((s, t) => s + t.valor_brl_total, 0) * 100) / 100, 595.55);
  assert.equal(planoDeSeparacao({ id: 1, itens: [ITENS[0]] }), null);
});

test("pedido antigo: a foto entra só no item escolhido, sem mexer no resto", () => {
  assert.equal(faltaFoto({ itens: ITENS }), true);
  const itens = comFoto(ITENS, 1, "f");
  assert.deepEqual(itens[1], { ...ITENS[1], foto: "f" });
  assert.deepEqual([itens[0], itens.length, ITENS[1].foto], [ITENS[0], 5, undefined]);
  assert.equal(comFoto(ITENS, 9, "f"), null);
  assert.equal(faltaFoto({ itens: [{ foto: "a" }] }), false);
  assert.equal(caminhoDaFotoInterna(41, 0, 5, "z"), "mercari-anuncios/41-1-5-z.jpg");
});

test("duas telas separando juntas: sobra uma linha por link, a de menor id, e o original não é tocado", () => {
  const filho = (id, k, de = 7) => ({ id, itens: [{ separado_de: de, separado_item: k, link: "l" + k }] });
  const linhas = [filho(7, 0), filho(12, 1), filho(10, 1), filho(11, 2), filho(13, 2), filho(14, 1, 8), { id: 15, itens: [{ separado_de: 7 }, {}] }];
  assert.deepEqual(copiasRepetidas(linhas, 7).sort(), [12, 13]);
  assert.deepEqual(copiasRepetidas([filho(7, 0), filho(10, 1)], 7), []);
  assert.deepEqual(copiasRepetidas(null, 7), []);
});

test("Meu Storage: sem cancelados, com os itens ainda sem foto, mais novos primeiro", () => {
  const itens = itensDoStorage([
    { id: 1, status: "finalizado", created_at: "2026-11-01", itens: [{ nome: "antigo sem foto" }, { nome: "cancelado", cancelado: true }] },
    { id: 2, status: "recusado", created_at: "2026-12-09", itens: [{ nome: "pedido cancelado", foto: "x" }] },
    { id: 3, status: "aprovado", created_at: "2026-12-05", itens: [{ nome: "novo", foto: "f", valor_brl: "10,50" }] },
  ]);
  assert.deepEqual(itens.map(i => [i.nome, i.foto, i.status]), [["novo", "f", "aprovado"], ["antigo sem foto", "", "finalizado"]]);
  assert.equal(itens[0].valor_brl, 10.5);
  assert.deepEqual(itensDoStorage(null), []);
});

test("caminho da foto fica na pasta do próprio @", () => {
  assert.equal(caminhoDaFoto("ana.skz_", 0, 1765500000000, "abc123"), "ana.skz_/anuncios/1765500000000-1-abc123.jpg");
  for (const estranho of ["joão", "ana silva", "..x", ""]) assert.equal(caminhoDaFoto(estranho, 1, 5, "z"), "mercari-anuncios/5-2-z.jpg");
});

// ── Câmbio fixo (15/12/2026): R$ 1 = ¥ 30,75, para o item médio (¥ 1.814) custar cerca de R$ 2 a mais ──
test("câmbio fixo do Mercari é R$ 1 = ¥ 30,75 e acrescenta cerca de R$ 2 no item médio", () => {
  assert.equal(CAMBIO_IENES_POR_REAL, 30.75);
  const totalIenes = x => { const s = x + 100, f = Math.round(s * .08), c = s + f, p = Math.round(c * .08); return c + p; };   // mesma conta do site: +¥100, +8%, +8%
  const antes = totalIenes(1814) / 31.62, depois = totalIenes(1814) / CAMBIO_IENES_POR_REAL;
  assert.ok(Math.abs((depois - antes) - 2) < 0.05, "item médio: +R$ " + (depois - antes).toFixed(2));
  assert.ok(Math.abs(antes - 70.59) < 0.05 && Math.abs(depois - 72.59) < 0.05, "R$ " + antes.toFixed(2) + " → R$ " + depois.toFixed(2));
  assert.ok(Math.abs((totalIenes(1000) / CAMBIO_IENES_POR_REAL - totalIenes(1000) / 31.62) - 1.15) < 0.05, "item de ¥1.000: +R$ 1,15");
});

test("o site usa o câmbio nomeado (não sobrou 31,62 escrito à mão) nos três pontos da conta", async () => {
  const { readFileSync } = await import("node:fs");
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.ok(!/31[.,]62/.test(app), "sobrou o câmbio antigo no App.jsx");
  assert.ok(app.includes("const fxVal = 1/CAMBIO_IENES_POR_REAL") && app.includes("useRef(1/CAMBIO_IENES_POR_REAL)"), "o câmbio deve vir da constante");
  assert.equal((app.match(/\(c\+p\)\*fxRef\.current|\(c\+p\)\*fxVal/g) || []).length, 2, "pedido novo e lista usam o câmbio (a calculadora usa t*fxVal)");
});
