// Fundos animados do Wrapped: todos os temas devem deixar o texto legível. Rodar: node --test tests/wrapped-temas.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { INK, TEMAS, TEMA_DA_STORY, contraste, luminancia } from "../src/wrappedTemas.js";

test("contraste: preto no branco = 21, mesma cor = 1", () => {
  assert.ok(Math.abs(contraste("#000000", "#ffffff") - 21) < 0.01);
  assert.ok(Math.abs(contraste("#f0864a", "#f0864a") - 1) < 0.001);
  assert.ok(luminancia("#ffffff") > luminancia("#808080"));
});

test("toda cor de todo tema tem contraste >= 4,5:1 com a cor do texto (as manchas se misturam entre si, então ficam entre estas cores)", () => {
  for (const [nome, t] of Object.entries(TEMAS)) {
    for (const cor of [t.base, ...t.manchas.map(m => m.cor)]) {
      assert.ok(contraste(INK, cor) >= 4.5, `${nome}: ${cor} só tem ${contraste(INK, cor).toFixed(2)}:1 com ${INK}`);
    }
  }
});

test("cada tema tem manchas válidas (posição, tamanho e movimento)", () => {
  for (const [nome, t] of Object.entries(TEMAS)) {
    assert.match(t.base, /^#[0-9a-f]{6}$/i, nome);
    assert.ok(t.manchas.length >= 4 && t.manchas.length <= 6, `${nome}: manchas demais ou de menos`);
    for (const m of t.manchas) {
      assert.match(m.cor, /^#[0-9a-f]{6}$/i, nome);
      for (const k of ["x", "y", "w", "h", "dur", "dx", "dy"]) assert.ok(Number.isFinite(m[k]), `${nome}: ${k}`);
      assert.ok(m.w >= 60 && m.h >= 20, `${nome}: mancha pequena demais, deixaria buraco`);
      assert.ok(m.dur >= 20, `${nome}: movimento rápido demais`);
    }
  }
});

test("toda story aponta para um tema que existe", () => {
  for (const [story, tema] of Object.entries(TEMA_DA_STORY)) assert.ok(TEMAS[tema], `${story} -> ${tema}`);
  assert.deepEqual(Object.keys(TEMA_DA_STORY), ["abertura", "cegs", "recibo", "tops", "ship", "twins", "itens", "relevo", "skzoo", "status"]);
});

test("cada story tem o seu fundo: nenhum tema é usado por duas stories", () => {
  const porTema = {};
  for (const [story, tema] of Object.entries(TEMA_DA_STORY)) (porTema[tema] ||= []).push(story);
  const repetidos = Object.entries(porTema).filter(([, s]) => s.length > 1).map(([t, s]) => `${t}: ${s.join("+")}`);
  assert.deepEqual(repetidos, []);
});

test("o ship deixou o fundo de formas chapadas: usa um fundo macio, como as outras stories", () => {
  assert.equal(TEMA_DA_STORY.ship, "rosa");
  assert.ok(!TEMAS.ship, "o tema de formas chapadas foi removido");
  assert.ok(Object.values(TEMAS).every(t => !t.formas && t.manchas.length >= 4));
});

test("nenhum tema fica sobrando: todo fundo criado é usado por alguma story", () => {
  const usados = new Set(Object.values(TEMA_DA_STORY));
  for (const nome of Object.keys(TEMAS)) assert.ok(usados.has(nome), `o tema ${nome} não é usado por nenhuma story`);
  assert.equal(Object.keys(TEMAS).length, 10);
});

test("os fundos novos são distintos entre si: cor-base e manchas não se repetem", () => {
  const novos = ["aquarela", "nuvem", "rosa", "magenta", "aurora"];
  assert.equal(new Set(novos.map(n => TEMAS[n].base)).size, 5);
  const assinatura = n => TEMAS[n].manchas.map(m => m.cor).join(",");
  assert.equal(new Set(Object.keys(TEMAS).map(assinatura)).size, 10);   // 10 temas, 10 paletas diferentes
});
