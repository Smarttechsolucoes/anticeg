// Catálogo e configuração do formulário WAVE MAKER coleção (src/popUpWaveMakerDados.js). Uso: node --test tests/pop-up-wave-maker.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { POP_UP_WAVE_MAKER_PRODUTOS as P, POP_UP_WAVE_MAKER_CFG as CFG, POP_UP_WAVE_MAKER_FAIXA as FAIXA } from "../src/popUpWaveMakerDados.js";
import { FORMS_PREVENDA } from "../src/historicoPreVenda.js";

const opcoes = P.flatMap(p => p.opcoes.map(o => ({ ...o, nome: p.nome, secao: p.secao })));
const preco = (nome) => [...new Set(opcoes.filter(o => o.nome === nome).map(o => o.preco))];

test("39 produtos em 5 categorias, ids únicos (o id vai gravado no pedido)", () => {
  assert.equal(P.length, 39);
  assert.equal(new Set(opcoes.map(o => o.id)).size, 39);
  const porSecao = {}; P.forEach(p => { porSecao[p.secao] = (porSecao[p.secao] || 0) + 1; });
  assert.deepEqual(porSecao, { "Geral": 7, "Key Holder SKZOO": 8, "Acrylic Stand": 8, "Poster": 8, "Photo Badge": 8 });
  assert.deepEqual(P.map(p => p.secao), [...P.map(p => p.secao)].sort((a, b) => Object.keys(porSecao).indexOf(a) - Object.keys(porSecao).indexOf(b)), "cada categoria fica junta");
});

test("preços decididos pela dona em 21/12 (sempre múltiplos de 5)", () => {
  for (const [nome, valor] of [["Jacket", 490], ["PC Bag", 260], ["Cap", 135], ["Sticker", 70], ["Key Holder", 70], ["Acrylic Stand", 40], ["Poster", 40], ["Random Key Holder (8 tipos)", 35], ["Photo Badge", 25], ["Random Trading Card (50 tipos)", 25]]) {
    assert.deepEqual(preco(nome), [valor], nome);
  }
  assert.ok(opcoes.every(o => o.preco % 5 === 0));
  assert.deepEqual(FAIXA, { min: 25, max: 490 });
});

test("fotos no projeto (nenhum link da loja), leves, e medidas em todos", () => {
  for (const p of P) {
    const arq = new URL(`../public/pop-up-wave-maker/${p.foto}`, import.meta.url);
    assert.ok(fs.existsSync(arq), `falta ${p.foto}`);
    assert.ok(fs.statSync(arq).size < 200 * 1024, `${p.foto} pesada`);
    assert.match(p.medidas, /^Medidas: \S/, p.foto);
  }
  assert.equal(new Set(P.map(p => p.foto)).size, 39);
});

test("o arquivo que vai para o navegador não tem preço de origem, câmbio, margem nem link da loja", () => {
  const src = fs.readFileSync(new URL("../src/popUpWaveMakerDados.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /jpy|¥|\biene|\byen\b|c[âa]mbio|margem|shopify|jypj-store/i);
});

test("prazos, aceite obrigatório e regras; sem brinde/POB na página", () => {
  assert.equal(CFG.deadline.getTime(), Date.parse("2027-01-13T00:00:00-03:00"));
  assert.equal(CFG.pedidosAte, "12/01 às 23h59");
  assert.equal(CFG.pagarAte, "13 de janeiro");
  assert.equal(CFG.fechaNoClique, true);
  assert.equal(CFG.grupoWhatsapp, "https://chat.whatsapp.com/LoJCNp8htV31x9oeYvPqyc", "grupo WAVE MAKER, não o geral");
  assert.match(CFG.confirmacao, /random não têm escolha.*estoque.*meados de abril de 2027/);
  const texto = [CFG.sub, ...CFG.avisos].join(" ");
  assert.doesNotMatch(texto, /brinde|\bPOB\b|photocard/i);
  assert.match(texto, /Frete internacional, taxa da Receita Federal e frete nacional não estão incluídos e serão cobrados depois\./);
});

test("filtro: 8 membros, cada um com o seu chaveiro SKZOO, acrylic, pôster e badge", () => {
  assert.equal(CFG.filtroMembro.length, 8);
  for (const f of CFG.filtroMembro) assert.deepEqual(P.filter(p => p.membro === f.id).map(p => p.secao), ["Key Holder SKZOO", "Acrylic Stand", "Poster", "Photo Badge"], f.id);
});

test("aparece em 'Meus forms' e no SQL com a mesma tabela", () => {
  assert.ok(FORMS_PREVENDA.some(f => f.tabela === CFG.tabela));
  assert.ok(fs.readFileSync(new URL("../supabase/sql/pedidos_pop_up_wave_maker.sql", import.meta.url), "utf8").includes(CFG.tabela));
});
