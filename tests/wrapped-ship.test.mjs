// ANTICEG Wrapped: Ship do Ano. Rodar: node --test tests/wrapped-ship.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { ORDEM, SKZOO_DO_MEMBRO, TODOS_OS_SHIPS, shipDaDupla } from "../src/wrappedShips.js";
import { membrosMaisClaimados, shipDoAno, montarWrapped } from "../src/wrappedDados.js";
import { membrosDoItem } from "../src/wrappedCategorias.js";

const L = (item, valor = 20, extra = {}) => ({ ceg: "A", nome: "Ana", nome_do_item: item, valor_item: valor, frete_inter: 0, taxa_rf: 0, venc_item: "2026-03-10", pago_item: true, ...extra });

test("são 28 ships, um para cada dupla dos 8 membros, sem repetir dupla nem nome", () => {
  assert.equal(TODOS_OS_SHIPS.length, 28);
  assert.equal(new Set(TODOS_OS_SHIPS.map(s => s[0])).size, 28, "nomes repetidos");
  const duplas = new Set(TODOS_OS_SHIPS.map(([, a, b]) => [ORDEM.indexOf(a), ORDEM.indexOf(b)].sort().join("-")));
  assert.equal(duplas.size, 28, "dupla repetida");
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) assert.ok(duplas.has(`${i}-${j}`), `falta a dupla ${ORDEM[i]} + ${ORDEM[j]}`);
  assert.ok(TODOS_OS_SHIPS.every(([, a, b]) => ORDEM.includes(a) && ORDEM.includes(b) && a !== b));
});

test("a busca é em qualquer ordem e a dupla sai sempre na ordem da lista", () => {
  const a = shipDaDupla("Lee Know", "Han"), b = shipDaDupla("Han", "Lee Know");
  assert.equal(a.nome, "MinSung");
  assert.deepEqual(a, b);
  assert.deepEqual(a.membros, ["Lee Know", "Han"]);
  assert.deepEqual(a.skzoo, ["Leebit", "Han Quokka"]);
  for (const [nome, x, y] of TODOS_OS_SHIPS) {
    assert.equal(shipDaDupla(x, y).nome, nome);
    assert.equal(shipDaDupla(y, x).nome, nome, `${y} + ${x}`);
    assert.deepEqual(shipDaDupla(y, x).membros, shipDaDupla(x, y).membros);
  }
});

test("nomes dos ships conferidos um a um com a lista pedida", () => {
  const esperado = {
    MinChan: "Bang Chan + Lee Know", BinChan: "Bang Chan + Changbin", HyunChan: "Bang Chan + Hyunjin", ChanSung: "Bang Chan + Han", ChanLix: "Bang Chan + Felix", ChanMin: "Bang Chan + Seungmin", ChanIn: "Bang Chan + I.N",
    MinBin: "Lee Know + Changbin", HyunHo: "Lee Know + Hyunjin", MinSung: "Lee Know + Han", MinLix: "Lee Know + Felix", "2Min": "Lee Know + Seungmin", JeongHo: "Lee Know + I.N",
    ChangJin: "Changbin + Hyunjin", BinSung: "Changbin + Han", ChangLix: "Changbin + Felix", SeungBin: "Changbin + Seungmin", BinIn: "Changbin + I.N",
    HyunSung: "Hyunjin + Han", HyunLix: "Hyunjin + Felix", SeungJin: "Hyunjin + Seungmin", HyunIn: "Hyunjin + I.N",
    JiLix: "Han + Felix", HanSeung: "Han + Seungmin", HanIn: "Han + I.N", SeungLix: "Felix + Seungmin", JeongLix: "Felix + I.N", SeungIn: "Seungmin + I.N",
  };
  assert.equal(Object.keys(esperado).length, 28);
  for (const [nome, dupla] of Object.entries(esperado)) {
    const [a, b] = dupla.split(" + ");
    assert.equal(shipDaDupla(a, b).nome, nome, dupla);
    assert.equal(shipDaDupla(a, b).membros.join(" + "), dupla);
  }
});

test("qual SKZOO usar para cada membro", () => {
  assert.deepEqual(SKZOO_DO_MEMBRO, { "Bang Chan": "Wolf Chan", "Lee Know": "Leebit", "Changbin": "Dwaekki", "Hyunjin": "Jiniret", "Han": "Han Quokka", "Felix": "BbokAri", "Seungmin": "PuppyM", "I.N": "FoxI.Ny" });
  assert.deepEqual(shipDaDupla("Felix", "Seungmin").skzoo, ["BbokAri", "PuppyM"]);
});

test("dupla inválida (membro desconhecido ou o mesmo membro duas vezes) não vira ship", () => {
  assert.equal(shipDaDupla("Han", "Han"), null);
  assert.equal(shipDaDupla("Han", "Fulano"), null);
  assert.equal(shipDaDupla(undefined, "Han"), null);
});

test("Felix é o BbokAri e Seungmin é o PuppyM (nos photocards e nas pelúcias)", () => {
  assert.deepEqual(membrosDoItem("Photocard Bbokari"), ["Felix"]);
  assert.deepEqual(membrosDoItem("SKZOO PLUSH PuppyM"), ["Seungmin"]);
  assert.deepEqual(membrosDoItem("Photocard Felix"), ["Felix"]);
  assert.deepEqual(membrosDoItem("Photocard Seungmin"), ["Seungmin"]);
});

test("'IN' solto no começo só é o I.N em photocard (em outro item é a palavra 'in')", () => {
  assert.deepEqual(membrosDoItem("IN PHOTOCARD SKZOO"), ["I.N"]);
  assert.deepEqual(membrosDoItem("IN THE SOOP Photobook"), []);
});

test("membros mais claimados: conta o nome do item de qualquer tipo; unit conta para os dois; empate por valor e depois por nome", () => {
  const r = membrosMaisClaimados([
    L("FELIX PHOTOCARD SKZOO"), L("FELIX PHOTOCARD DO IT CARDS"), L("Felix plush", 90),
    L("Unit Card Bang Chan + Han"),
    L("SKZOO FLEECE HOOD ZIP-UP - RUN IT - Leebit", 300),
    L("Han Keyring", 10),
    L("SKZOO CITY MUG"),                    // sem membro
  ]);
  // Felix 3; Han 2 (unit + chaveiro); Lee Know e Bang Chan 1 cada: empate na quantidade, o moletom do Lee Know vale mais que a unit do Bang Chan
  assert.deepEqual(r, [{ nome: "Felix", qtd: 3 }, { nome: "Han", qtd: 2 }, { nome: "Lee Know", qtd: 1 }, { nome: "Bang Chan", qtd: 1 }]);
});

test("ship do ano: os dois membros mais claimados; sem dois membros não há ship", () => {
  // Felix 2; Lee Know e Han 1 cada, mesmo valor: desempata pelo nome (Han vem antes de Lee Know) => Han + Felix = JiLix
  const s = shipDoAno([L("FELIX PHOTOCARD SKZOO"), L("FELIX PHOTOCARD DO IT CARDS"), L("Leebit SKZOO Plush"), L("Han Keyring")]);
  assert.equal(s.nome, "JiLix");
  assert.deepEqual(s.membros, ["Han", "Felix"]);
  assert.deepEqual(s.skzoo, ["Han Quokka", "BbokAri"]);
  assert.equal(shipDoAno([L("FELIX PHOTOCARD SKZOO")]), null);
  assert.equal(shipDoAno([L("SKZOO CITY MUG")]), null);
  assert.equal(shipDoAno([]), null);
});

test("MinSung de exemplo: Lee Know + Han viram Leebit + Han Quokka", () => {
  const s = shipDoAno([L("Leebit SKZOO Plush"), L("Leebit SKZOO Plush"), L("HAN PHOTOCARD SKZOO"), L("Han Keyring"), L("Felix Photocard")]);
  assert.equal(s.nome, "MinSung");
  assert.deepEqual(s.membros, ["Lee Know", "Han"]);
  assert.deepEqual(s.skzoo, ["Leebit", "Han Quokka"]);
});

test("montarWrapped traz o ship e ele não carrega valores", () => {
  const d = montarWrapped({ joiner: { cog: "ana" }, itens: [L("Leebit SKZOO Plush", 200), L("HAN PHOTOCARD SKZOO", 20)] });
  assert.equal(d.ship.nome, "MinSung");
  assert.deepEqual(Object.keys(d.ship).sort(), ["membros", "nome", "skzoo"]);
  assert.equal(montarWrapped({ joiner: { cog: "ana" }, itens: [L("SKZOO CITY MUG")] }).ship, null);
});
