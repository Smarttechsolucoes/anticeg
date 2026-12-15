// Uso: node src/exportEnvioLinhas.test.mjs  (sem rede)
import assert from "node:assert/strict";
import test from "node:test";
import { registroDaMasterlist, agruparPorCog, carregarLinhasDosSolicitantes } from "./exportEnvioLinhas.js";

const base = { id: 1, id_linha: "ABC-1", cog: "ana", status: "A Caminho", ceg: "CEG1", nome_do_item: "Item A", venc_item: "2026-12-20", pago_item: true,
  valor_item: 1234.5, venc_frete: null, pago_frete: false, frete_inter: 0, venc_rf: null, pago_rf: false, taxa_rf: null, oculto_joiner: false };

test("converte uma linha do banco para as colunas da planilha", () => {
  const r = registroDaMasterlist(base);
  assert.equal(r["ID"], "ABC-1"); assert.equal(r["STATUS"], "A Caminho"); assert.equal(r["ABA / CEG"], "CEG1");
  assert.equal(r["ITEM DATA"], "20/12/2026"); assert.equal(r["ITEM"], "TRUE"); assert.equal(r["FRETE"], "FALSE");
  assert.match(r["PREÇO ITEM"].replace(/ /g, " "), /^R\$ 1\.234,50$/);
  assert.equal(r["PREÇO FRETE"].replace(/ /g, " "), "R$ 0,00");
  assert.equal(r["PREÇO RF"], ""); assert.equal(r["FRETE DATA"], "");
  assert.equal(r["NACIONAL"], "FALSE"); assert.equal(r["CHEGOU?"], "FALSE");
});

test("NACIONAL e CHEGOU? seguem o status, como o sync", () => {
  assert.deepEqual([registroDaMasterlist({ ...base, status: "Envio Liberado" })["NACIONAL"], registroDaMasterlist({ ...base, status: "Envio Liberado" })["CHEGOU?"]], ["FALSE", "TRUE"]);
  assert.deepEqual([registroDaMasterlist({ ...base, status: "Enviado Nacional" })["NACIONAL"], registroDaMasterlist({ ...base, status: "Enviado Nacional" })["CHEGOU?"]], ["TRUE", "TRUE"]);
});

test("agrupa por @ em minúsculas, na ordem do banco, e ignora linhas ocultas", () => {
  const g = agruparPorCog([{ ...base, id: 3, cog: "Ana", nome_do_item: "C" }, { ...base, id: 2, oculto_joiner: true, nome_do_item: "B" }, { ...base, id: 1, nome_do_item: "A" }, { ...base, id: 4, cog: "bia" }]);
  assert.deepEqual(g.ana.map(x => x["NOME DO ITEM"]), ["A", "C"]);
  assert.equal(g.bia.length, 1);
});

test("busca em blocos de 40, pagina de 1000 em 1000 e entrega agrupado", async () => {
  const chamadas = [];
  const fake = { from: () => ({ select() { return this; }, order() { return this; }, in(_, nomes) { this.nomes = nomes; return this; },
    range(de, ate) { chamadas.push({ n: this.nomes.length, de, ate }); const total = de === 0 ? 1000 : 3; return Promise.resolve({ data: Array.from({ length: total }, (_, i) => ({ ...base, id: de + i + 1, cog: "ana" })), error: null }); } }) };
  const cogs = Array.from({ length: 25 }, (_, i) => "Pessoa" + i); // maiúscula: entram as duas grafias, 50 nomes
  const g = await carregarLinhasDosSolicitantes(fake, cogs);
  assert.deepEqual(chamadas.map(c => [c.n, c.de]), [[40, 0], [40, 1000], [10, 0], [10, 1000]]);
  assert.equal(g.ana.length, 2 * 1003);
});

test("erro do banco vira mensagem clara e nada é exportado", async () => {
  const fake = { from: () => ({ select() { return this; }, order() { return this; }, in() { return this; }, range: () => Promise.resolve({ data: null, error: { message: "permission denied" } }) }) };
  await assert.rejects(() => carregarLinhasDosSolicitantes(fake, ["ana"]), /não consegui ler a MASTERLIST do banco \(permission denied\)/);
});
