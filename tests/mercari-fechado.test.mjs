// Caixinha Mercari pausada até o início de janeiro. Uso: node --test tests/mercari-fechado.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MERCARI_FECHADO, MERCARI_VOLTA_EM, mercariFechado, MERCARI_AVISO_TEXTO, MERCARI_BOTAO_FECHADO, MERCARI_CARD_TAGS_FECHADO, MERCARI_CARD_INFO_FECHADO } from "../src/mercariAbertura.js";

test("está fechada, e só um teste de navegador consegue abrir (variável que não existe no site)", () => {
  assert.equal(MERCARI_FECHADO, true);
  assert.equal(mercariFechado({}), true);
  assert.equal(mercariFechado(undefined), true);
  assert.equal(mercariFechado({ VITE_MERCARI_TESTE_ABERTO: "false" }), true);
  assert.equal(mercariFechado({ VITE_MERCARI_TESTE_ABERTO: "true" }), false);
});

test("todos os avisos dizem que volta no início de janeiro", () => {
  assert.equal(MERCARI_VOLTA_EM, "início de janeiro");
  for (const t of [MERCARI_AVISO_TEXTO, MERCARI_BOTAO_FECHADO, MERCARI_CARD_INFO_FECHADO, MERCARI_CARD_TAGS_FECHADO.join(" ")]) assert.match(t, /início de janeiro/i, t);
  assert.match(MERCARI_AVISO_TEXTO, /Meu Storage/);
});

test("o App usa a regra única: botão travado, envio recusado na própria função e card marcado como fechado", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /const FECHADO = mercariFechado\(import\.meta\.env\);/);
  assert.match(app, /const enviar = async \(\) => \{\s*if\(FECHADO\) return;/);
  assert.match(app, /disabled=\{FECHADO\|\|!formOk\|\|sending\}/);
  assert.match(app, /key: "mercari",\s*ativo: true,\s*fechado: mercariFechado\(import\.meta\.env\),/);
  assert.equal((app.match(/const FECHADO = false;/g) || []).length, 0, "nenhum FECHADO = false solto");
});

test("o antiSETS também espera: botão de enviar o set para a GOM travado e recusado na própria função", () => {
  const as = readFileSync(new URL("../src/AntiSets.jsx", import.meta.url), "utf8");
  assert.match(as, /const CAIXINHA_FECHADA = mercariFechado\(import\.meta\.env\);/);
  assert.match(as, /function fazerPedido\(\) \{\s*if \(CAIXINHA_FECHADA\) return;/);
  assert.match(as, /disabled=\{CAIXINHA_FECHADA\} data-testid="as-enviar-gom"/);
});
