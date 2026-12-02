// Busca da aba PAGAMENTOS do Admin (src/pagamentosBusca.js): por @ da joiner e por item. Dados fictícios. Rodar: node --test tests/pagamentos-busca.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { semAcento, termosDaBusca, casa, textoDoItem, demandaCasa, itemCasaSozinho, buscaTemItem } from "../src/pagamentosBusca.js";

const T = q => termosDaBusca(q);

test("termos: sem acento, sem diferença de maiúsculas, '@' sozinho e espaços sobrando são ignorados", () => {
  assert.deepEqual(T("  Ação   LUCKY "), [{ txt: "acao", arroba: false }, { txt: "lucky", arroba: false }]);
  assert.deepEqual(T("@"), []); assert.deepEqual(T("   "), []); assert.deepEqual(T(""), []); assert.deepEqual(T(null), []);
  assert.deepEqual(T("@ana lucky"), [{ txt: "ana", arroba: true }, { txt: "lucky", arroba: false }]);
  assert.equal(semAcento("DICON × D'FESTA — Seungmin"), "dicon × d'festa — seungmin");
});

test("sem palavras = tudo casa (a busca vazia não filtra nada)", () => {
  assert.equal(casa([], { cog: "ana", item: "x" }), true); assert.equal(casa(T(""), {}), true); assert.equal(casa(undefined, {}), true);
});

test("@ procura só o começo do @ da joiner: '@ana' acha 'ana_x' mas NÃO a joiner 'diana' nem um item com 'ana' no nome", () => {
  assert.equal(casa(T("@ana"), { cog: "ana_x", nome: "Maria", item: "Item" }), true);
  assert.equal(casa(T("@ana"), { cog: "diana", nome: "Maria", item: "Item" }), false);
  assert.equal(casa(T("@ana"), { cog: "bia", nome: "Ana", item: "Banana Pack" }), false);
  assert.equal(casa(T("@_doolsunet"), { cog: "_doolsunet" }), true, "@ com sublinhado no começo");
});

test("palavra sem @ procura em tudo: @, nome da joiner, nome do item, CEG e código", () => {
  const linha = { cog: "bia", nome: "Beatriz Souza", item: "Lucky Draw Week 02 SW THIS & THAT THIS-ITE-4619" };
  for (const q of ["bia", "beatriz", "SOUZA", "lucky", "week 02", "this & that", "this-ite-4619", "4619"]) assert.equal(casa(T(q), linha), true, q);
  assert.equal(casa(T("outra coisa"), linha), false);
});

test("todas as palavras precisam aparecer (E): '@bia lucky' casa; '@bia photocard' não", () => {
  const linha = { cog: "bia", nome: "Bia", item: "Lucky Draw" };
  assert.equal(casa(T("@bia lucky"), linha), true);
  assert.equal(casa(T("@bia photocard"), linha), false);
  assert.equal(casa(T("@ana lucky"), linha), false);
});

test("demanda: casa pelo @, pelo nome, pelo número (#id) ou por QUALQUER item dela; o texto do item inclui nome, CEG e código", () => {
  const d = { id: 77, joiner_cog: "carla", itens: [{ nome_do_item: "Han Photocard", ceg: "WAVE MAKER", id_linha: "WAVE-ITE-1" }, { nome_do_item: "Felix ID HOLDER", ceg: "WAVE MAKER", id_linha: "WAVE-ITE-2" }] };
  assert.equal(demandaCasa(T("@carla"), d, "Carla Dias"), true);
  assert.equal(demandaCasa(T("dias"), d, "Carla Dias"), true);
  assert.equal(demandaCasa(T("#77"), d, "Carla Dias"), true);
  assert.equal(demandaCasa(T("id holder"), d, "Carla Dias"), true, "o segundo item");
  assert.equal(demandaCasa(T("wave-ite-2"), d, "Carla Dias"), true, "o código");
  assert.equal(demandaCasa(T("@carla felix"), d, "Carla Dias"), true);
  assert.equal(demandaCasa(T("@carla seungmin"), d, "Carla Dias"), false);
  assert.equal(demandaCasa(T("album"), d, "Carla Dias"), false);
  assert.equal(textoDoItem({ nome_do_item: "A", ceg: "B", id_linha: null }), "A B");
});

test("destaque do item: só conta palavra que não é @, e o item casa SOZINHO (a casa do @ não faz todos os itens parecerem encontrados)", () => {
  const a = { nome_do_item: "Han Photocard", ceg: "WM" }, b = { nome_do_item: "Felix ID HOLDER", ceg: "WM" };
  assert.equal(buscaTemItem(T("@carla")), false); assert.equal(buscaTemItem(T("@carla holder")), true);
  assert.equal(itemCasaSozinho(T("@carla"), a), false, "só @: nenhum item é destacado");
  assert.equal(itemCasaSozinho(T("@carla holder"), b), true); assert.equal(itemCasaSozinho(T("@carla holder"), a), false);
});

test("a busca não olha e-mail: o texto da joiner é só @ e nome", () => {
  assert.equal(casa(T("exemplo.test"), { cog: "ana", nome: "Ana", item: "Item" }), false);
});

test("ligação na tela: App.jsx usa o módulo, o campo fica na aba Pagamentos e as 4 sub-abas recebem as palavras; a busca não troca nenhuma ação de pagamento", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /from "\.\/pagamentosBusca\.js"/);
  assert.match(app, /const \[pagBusca, setPagBusca\] = useState\(""\)/, "o estado fica no topo do componente (nunca dentro de função interna)");
  assert.match(app, /placeholder="Buscar por @ da joiner ou nome do item/);
  assert.match(app, /<AdminPagamentos [^>]*termos=\{termosBusca\}/);
  assert.match(app, /<AdminStatusItens [^>]*termos=\{termosBusca\}/);
  assert.match(app, /<AdminCardDemanda [^>]*termos=\{termosBusca\}/);
  for (const acao of ["admin_definir_status_pagamento", "admin_marcar_pago"]) assert.ok(app.includes(acao), acao + " continua sendo usada como antes");
});
