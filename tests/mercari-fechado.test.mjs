// Caixinha Mercari: aberta até o fim de 22/12 (Brasília), depois fechada até o início de janeiro. Uso: node --test tests/mercari-fechado.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MERCARI_FECHA_EM, MERCARI_VOLTA_EM, mercariFechado, MERCARI_ABERTO_TEXTO, MERCARI_AVISO_TEXTO, MERCARI_BOTAO_FECHADO, MERCARI_CARD_TAGS_FECHADO, MERCARI_CARD_INFO_FECHADO } from "../src/mercariAbertura.js";

test("aberta até 22/12 23h59 de Brasília e fechada sozinha a partir da meia-noite", () => {
  const em = iso => mercariFechado({}, Date.parse(iso));
  assert.equal(MERCARI_FECHA_EM, "2026-12-23T00:00:00-03:00");
  assert.equal(em("2026-12-21T08:00:00-03:00"), false);
  assert.equal(em("2026-12-22T23:59:59-03:00"), false);
  assert.equal(em("2026-12-23T02:59:59Z"), false);
  assert.equal(em("2026-12-23T00:00:00-03:00"), true);
  assert.equal(em("2027-01-02T12:00:00-03:00"), true);
  assert.equal(mercariFechado({ VITE_MERCARI_TESTE_ABERTO: "true" }, Date.parse("2027-01-02T12:00:00-03:00")), false);
  assert.match(MERCARI_ABERTO_TEXTO, /22\/12 às 23h59/);
});

test("todos os avisos dizem que volta no início de janeiro", () => {
  assert.equal(MERCARI_VOLTA_EM, "início de janeiro");
  for (const t of [MERCARI_AVISO_TEXTO, MERCARI_BOTAO_FECHADO, MERCARI_CARD_INFO_FECHADO, MERCARI_CARD_TAGS_FECHADO.join(" ")]) assert.match(t, /início de janeiro/i, t);
  assert.match(MERCARI_AVISO_TEXTO, /Meu Storage/);
});

test("o App usa a regra única: botão travado, envio recusado na própria função e card marcado como fechado", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /const FECHADO = mercariFechado\(import\.meta\.env\);/);
  assert.match(app, /const enviar = async \(\) => \{\s*if\(mercariFechado\(import\.meta\.env\)\) \{/);
  assert.match(app, /disabled=\{FECHADO\|\|!formOk\|\|sending\}/);
  assert.match(app, /key: "mercari",\s*ativo: true,\s*fechado: mercariFechado\(import\.meta\.env\),/);
  assert.equal((app.match(/const FECHADO = false;/g) || []).length, 0, "nenhum FECHADO = false solto");
});

test("o antiSETS também espera: botão de enviar o set para a GOM travado e recusado na própria função", () => {
  const as = readFileSync(new URL("../src/AntiSets.jsx", import.meta.url), "utf8");
  assert.match(as, /const CAIXINHA_FECHADA = mercariFechado\(import\.meta\.env\);/);
  assert.match(as, /function fazerPedido\(\) \{\s*if \(mercariFechado\(import\.meta\.env\)\) \{/);
  assert.match(as, /disabled=\{CAIXINHA_FECHADA\} data-testid="as-enviar-gom"/);
});
