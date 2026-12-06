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
    for (const cor of [t.base, ...t.manchas.map(m => m.cor), ...(t.formas || []).map(f => f.cor)]) {
      assert.ok(contraste(INK, cor) >= 4.5, `${nome}: ${cor} só tem ${contraste(INK, cor).toFixed(2)}:1 com ${INK}`);
    }
  }
});

test("cada tema tem manchas válidas (posição, tamanho e movimento)", () => {
  for (const [nome, t] of Object.entries(TEMAS)) {
    assert.match(t.base, /^#[0-9a-f]{6}$/i, nome);
    // os temas macios têm de 4 a 6 manchas; o tema "ship" é de formas chapadas (sem manchas)
    if (t.formas) {
      assert.ok(t.manchas.length === 0 && t.formas.length >= 4 && t.formas.length <= 6, `${nome}: formas demais ou de menos`);
      for (const f of t.formas) {
        assert.match(f.cor, /^#[0-9a-f]{6}$/i, nome);
        assert.ok(["circulo", "meia", "pilula", "sol"].includes(f.tipo), `${nome}: tipo de forma ${f.tipo}`);
        for (const k of ["x", "y", "w", "rel", "r", "dur", "dx", "dy"]) assert.ok(Number.isFinite(f[k]), `${nome}: ${k}`);
        assert.ok(f.w >= 40 && f.rel > 0 && f.dur >= 20, `${nome}: forma pequena, rápida ou sem proporção`);
      }
      continue;
    }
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
  assert.deepEqual(Object.keys(TEMA_DA_STORY), ["abertura", "cegs", "recibo", "photocards", "ship", "twins", "pelucias", "roupas", "chaveiros", "itens", "relevo", "skzoo", "status"]);
});

test("cada story tem o seu fundo: só repetem a abertura e o status final (moldura) e o top 3 geral, que nunca aparece junto com os photocards", () => {
  const porTema = {};
  for (const [story, tema] of Object.entries(TEMA_DA_STORY)) (porTema[tema] ||= []).push(story);
  const repetidos = Object.entries(porTema).filter(([, s]) => s.length > 1).map(([t, s]) => `${t}: ${s.join("+")}`).sort();
  assert.deepEqual(repetidos, ["fogo: abertura+status", "ondas: photocards+itens"]);
});

test("nenhum tema fica sobrando: todo fundo criado é usado por alguma story", () => {
  const usados = new Set(Object.values(TEMA_DA_STORY));
  for (const nome of Object.keys(TEMAS)) assert.ok(usados.has(nome), `o tema ${nome} não é usado por nenhuma story`);
  assert.equal(Object.keys(TEMAS).length, 11);
});

test("os fundos novos são distintos entre si: cor-base e manchas não se repetem", () => {
  const novos = ["aquarela", "nuvem", "rosa", "magenta", "aurora"];
  assert.equal(new Set(novos.map(n => TEMAS[n].base)).size, 5);
  const assinatura = n => TEMAS[n].manchas.map(m => m.cor).join(",");
  assert.equal(new Set(Object.keys(TEMAS).filter(n => !TEMAS[n].formas).map(assinatura)).size, 10);   // 10 temas macios, 10 paletas diferentes
});
