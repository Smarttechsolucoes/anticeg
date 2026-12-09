// Estado do pagamento de cada linha (selo "✓ pago" / "◉ em análise" na tabela de itens). Caso real de 09/12: item pago depois de um pedido rejeitado aparecia "em análise".
import test from "node:test";
import assert from "node:assert/strict";
import { estadoDosPagamentos } from "../src/demandaItem.js";

const linha = (id, ceg, nome) => ({ id, ceg, nome_do_item: nome });
const it = (id, ceg, nome, extra = {}) => ({ id, ceg, nome_do_item: nome, valor_item: 25, frete_inter: 0, taxa_rf: 0, ...extra });
const dem = (status, ...itens) => ({ status, itens });

const WM = linha(6760, "WAVE MAKER", "Bang Chan Photocard + ID Wave Maker REGULAR");
const itemWM = it(6760, "WAVE MAKER", "Bang Chan Photocard + ID Wave Maker REGULAR");

test("pedido REJEITADO e depois PAGO do mesmo item: fica pago, em qualquer ordem em que o banco devolva as demandas", () => {
  for (const ordem of [[dem("rejeitado", itemWM), dem("pago", itemWM)], [dem("pago", itemWM), dem("rejeitado", itemWM)]]) {
    const { map, confirm } = estadoDosPagamentos(ordem, [WM]);
    assert.equal(map[6760], "pago", "selo: ✓ pago (e não 'em análise')");
    assert.deepEqual(confirm[6760], { item: true });
  }
});

test("pedido só REJEITADO não marca a linha (sem selo)", () => {
  const { map, confirm } = estadoDosPagamentos([dem("rejeitado", itemWM)], [WM]);
  assert.equal(map[6760], undefined);
  assert.equal(confirm[6760], undefined);
});

test("em análise e pago: pago vale mais, em qualquer ordem; só em análise continua em análise", () => {
  for (const ordem of [[dem("em_analise", itemWM), dem("pago", itemWM)], [dem("pago", itemWM), dem("em_analise", itemWM)]]) {
    assert.equal(estadoDosPagamentos(ordem, [WM]).map[6760], "pago");
  }
  assert.equal(estadoDosPagamentos([dem("em_analise", itemWM)], [WM]).map[6760], "em_analise");
});

test("confirmação por parte: item, frete e taxa RF só entram quando têm valor", () => {
  const i = it(7, "CEG", "Item", { valor_item: 10, frete_inter: 2, taxa_rf: 0 });
  const { confirm } = estadoDosPagamentos([dem("pago", i)], [linha(7, "CEG", "Item")]);
  assert.deepEqual(confirm[7], { item: true, frete: true });
});

test("o id mudou no sync mas a peça é a mesma (CEG + nome): vale para a linha atual; se a CEG mudou, não adivinha", () => {
  const velho = it(3737, "RUN IT", "Bang Chan ID CASE SET");
  assert.equal(estadoDosPagamentos([dem("pago", velho)], [linha(56, "RUN IT", "Bang Chan ID CASE SET")]).map[56], "pago", "mesma CEG e nome: casa");
  assert.equal(estadoDosPagamentos([dem("pago", velho)], [linha(56, "RUN IT JAPAO", "Bang Chan ID CASE SET")]).map[56], undefined, "CEG diferente: não casa");
});

test("sem demandas: mapas vazios", () => {
  assert.deepEqual(estadoDosPagamentos([], [WM]), { map: {}, confirm: {} });
  assert.deepEqual(estadoDosPagamentos(undefined, undefined), { map: {}, confirm: {} });
});
