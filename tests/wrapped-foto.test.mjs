// Imagem das stories do Wrapped (src/wrappedFoto.js): nome do arquivo, o que entra na cópia e o ajuste de cada elemento copiado.
// Rodar: node --test tests/wrapped-foto.test.mjs   (o PNG de verdade é testado no navegador: tests/wrapped.e2e.mjs, parte 9)
import test from "node:test";
import assert from "node:assert/strict";
import { LARGURA_FOTO, ajustarCopia, entraNaFoto, escalaPara, nomeDoArquivo, podeCompartilhar } from "../src/wrappedFoto.js";

// elemento falso com o mínimo que o módulo usa: classList, dataset, style, tagName e textContent
const el = ({ classes = [], dados = {}, tag = "DIV", texto = "" } = {}) => ({
  tagName: tag, dataset: { ...dados }, style: {}, textContent: texto,
  classList: { contains: c => classes.includes(c) },
});

test("nome do arquivo: ano, número com 2 dígitos e o rótulo da story sem acento", () => {
  assert.equal(nomeDoArquivo(2026, 3, "Seu recibo"), "anticeg-wrapped-2026-03-seu-recibo.png");
  assert.equal(nomeDoArquivo(2026, 10, "Claim Twins"), "anticeg-wrapped-2026-10-claim-twins.png");
  assert.equal(nomeDoArquivo(2026, 1, "Ação & Coração!"), "anticeg-wrapped-2026-01-acao-coracao.png");
  assert.equal(nomeDoArquivo(2026, 2, "  "), "anticeg-wrapped-2026-02-story.png");
  assert.equal(nomeDoArquivo(2026, 2, undefined), "anticeg-wrapped-2026-02-story.png");
});

test("escala: a imagem sai com 1080 px exatos mesmo quando a conta não fecha (a biblioteca arredonda para baixo)", () => {
  for (const largura of [320, 360, 375, 390, 393, 412, 414, 428, 430, 389.33, 431.5]) {
    assert.equal(Math.floor(largura * escalaPara(LARGURA_FOTO, largura)), 1080, `tela de ${largura}px`);
  }
});

test("o que entra na cópia: fora as marcadas, as stories e os fundos que não estão na tela", () => {
  assert.equal(entraNaFoto(el({ dados: { foto: "fora" } })), false, "data-foto=fora (barras, botões do topo)");
  assert.equal(entraNaFoto(el({ classes: ["wr-slide"] })), false, "story que não está na tela");
  assert.equal(entraNaFoto(el({ classes: ["wr-slide", "on"] })), true, "a story da tela");
  assert.equal(entraNaFoto(el({ classes: ["wr-tema"] })), false, "fundo de outra story");
  assert.equal(entraNaFoto(el({ classes: ["wr-tema", "on"] })), true, "o fundo da story da tela");
  assert.equal(entraNaFoto(el({ dados: { foto: "oculto" } })), true, "oculto entra (invisível, guardando o espaço)");
  assert.equal(entraNaFoto(el({ classes: ["wr-big", "in"] })), true, "texto comum");
  assert.equal(entraNaFoto({ nodeType: 3, textContent: "texto solto" }), true, "nó de texto (sem classList nem dataset)");
});

test("cada elemento copiado: sem animação nem transição, botões e textos de tela invisíveis", () => {
  const texto = el({ classes: ["wr-big", "in"], texto: "3 CEGs" });
  ajustarCopia(texto);
  assert.deepEqual([texto.style.animation, texto.style.transition, texto.style.visibility, texto.textContent], ["none", "none", undefined, "3 CEGs"]);
  const botao = el({ tag: "BUTTON", texto: "Copiar card" });
  ajustarCopia(botao);
  assert.equal(botao.style.visibility, "hidden", "botões (copiar, revelar, mostrar @) não aparecem na imagem");
  const aviso = el({ dados: { foto: "oculto" }, texto: "No card e na imagem, o @ fica oculto." });
  ajustarCopia(aviso);
  assert.equal(aviso.style.visibility, "hidden");
  assert.doesNotThrow(() => ajustarCopia({ nodeType: 3 }), "nó de texto: nada a fazer");
  assert.doesNotThrow(() => ajustarCopia(null));
});

test("o @ da twin: na imagem vira @•••••• quando ela escolheu esconder; com o @ ligado (sem o atributo), sai o @ de verdade", () => {
  const oculto = el({ dados: { fotoTexto: "@••••••" }, texto: "@bia_stay" });
  ajustarCopia(oculto);
  assert.equal(oculto.textContent, "@••••••");
  const visivel = el({ texto: "@bia_stay" });
  ajustarCopia(visivel);
  assert.equal(visivel.textContent, "@bia_stay");
});

test("compartilhar: só em aparelho de toque que aceite arquivos; no computador, só baixar", () => {
  const antes = { matchMedia: globalThis.matchMedia, navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator") };
  const arquivos = [{ name: "a.png" }];
  const montar = ({ toque, share, canShare }) => {
    globalThis.matchMedia = () => ({ matches: toque });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { share, canShare } });
  };
  try {
    montar({ toque: true, share: async () => {}, canShare: () => true });
    assert.equal(podeCompartilhar(arquivos), true, "celular com compartilhar de arquivos");
    montar({ toque: false, share: async () => {}, canShare: () => true });
    assert.equal(podeCompartilhar(arquivos), false, "computador (mouse) com compartilhar: mesmo assim só baixar");
    montar({ toque: true, share: undefined, canShare: undefined });
    assert.equal(podeCompartilhar(arquivos), false, "celular sem compartilhar");
    montar({ toque: true, share: async () => {}, canShare: () => false });
    assert.equal(podeCompartilhar(arquivos), false, "celular que não compartilha arquivos");
    montar({ toque: true, share: async () => {}, canShare: () => { throw new Error("x"); } });
    assert.equal(podeCompartilhar(arquivos), false, "erro do navegador: só baixar");
  } finally {
    globalThis.matchMedia = antes.matchMedia;
    if (antes.navigator) Object.defineProperty(globalThis, "navigator", antes.navigator);
  }
});
