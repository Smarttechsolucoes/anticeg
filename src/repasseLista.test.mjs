// Uso: node --test src/repasseLista.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { itensParaRepasse, manterSelecaoValida, mesclarRepassos, STATUS_FORA_DO_REPASSE } from "./repasseLista.js";

const it = (id, status = "Comprado", extra = {}) => ({ id, ceg: "CEG X", nome_do_item: "Item " + id, status, ...extra });

test("item oculto pela administração não aparece", () => {
  const l = itensParaRepasse([it(1), it(2, "Comprado", { oculto_joiner: true }), it(3, "A Caminho", { oculto_joiner: false })], []);
  assert.deepEqual(l.map(i => i.id), [1, 3]);
});

test("item enviado, cancelado ou repassado fica de fora; os demais status ficam", () => {
  const l = itensParaRepasse([it(1, "Enviado Nacional"), it(2, "Cancelado"), it(3, "Repassado"), it(4, "Comprado"), it(5, "Envio Liberado"), it(6, "A Caminho"), it(7, "ANTIGOM")], []);
  assert.deepEqual(l.map(i => i.id), [4, 5, 6, 7]);
  assert.deepEqual(STATUS_FORA_DO_REPASSE, ["Enviado Nacional", "Cancelado", "Repassado"]);
});

test("item com repasse pendente fica na lista, marcado em análise; aprovado/recusado/cancelado não marca", () => {
  const repassos = [
    { item_id: 1, status: "pendente" }, { item_id: 2, status: "aprovado" }, { item_id: 3, status: "recusado" },
    { item_id: 4, status: "cancelado" }, { item_id: null, status: "pendente" }, { item_id: "5", status: "pendente" },
  ];
  const l = itensParaRepasse([it(1), it(2), it(3), it(4), it(5), it(6)], repassos);
  assert.deepEqual(l.filter(i => i.repasseEmAnalise).map(i => i.id), [1, 5]);
  assert.equal(l.length, 6);
});

test("entradas vazias ou nulas não quebram", () => {
  assert.deepEqual(itensParaRepasse(null, null), []);
  assert.deepEqual(itensParaRepasse([null, undefined], [null]), []);
});

test("manterSelecaoValida tira da seleção o que saiu da lista ou entrou em análise", () => {
  const lista = itensParaRepasse([it(1), it(2), it(3)], [{ item_id: 2, status: "pendente" }]);
  const r = manterSelecaoValida(new Set([1, 2, 9]), lista);
  assert.deepEqual([...r.selecao], [1]);
  assert.equal(r.removidos, 2);
  const igual = manterSelecaoValida(new Set([1, 3]), lista);
  assert.equal(igual.removidos, 0);
  assert.deepEqual([...igual.selecao].sort(), [1, 3]);
  assert.equal(manterSelecaoValida(null, lista).removidos, 0);
});

test("mesclarRepassos preserva o endereço do comprovante que só existe na memória da sessão", () => {
  const antigos = [{ id: 10, comprovacao_url: "https://x/y.png" }, { id: 11 }];
  const novos = [{ id: 10, status: "pendente" }, { id: 11, status: "aprovado" }, { id: 12, status: "pendente" }];
  const r = mesclarRepassos(novos, antigos);
  assert.equal(r[0].comprovacao_url, "https://x/y.png");
  assert.equal(r[1].comprovacao_url, undefined);
  assert.equal(r.length, 3);
  assert.deepEqual(mesclarRepassos(null, antigos), []);
});
