// ANTICEG Wrapped: tipo do item pelo nome, top 3 por tipo e item de destaque de cada CEG. Rodar: node --test tests/wrapped-categorias.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { tipoDoItem, membrosDoItem, skzooDoItem, ehProduto } from "../src/wrappedCategorias.js";
import { cegsDoAno, topPorTipo, montarWrapped } from "../src/wrappedDados.js";

const L = (ceg, item, valor, venc = "2026-03-10", extra = {}) => ({ ceg, nome: "Ana", nome_do_item: item, valor_item: valor, frete_inter: 0, taxa_rf: 0, venc_item: venc, pago_item: true, ...extra });

test("tipo do item pelo nome (nomes no padrão da masterlist)", () => {
  const casos = {
    "FELIX PHOTOCARD DO IT CARDS": "photocard",
    "BANG CHAN UNIT CARD 6TH FAN MEETING CARD": "photocard",
    "Photo Card Set": "photocard",
    "Standard Album Photocard HOP": "photocard",
    "SKZOO PLUSH MINI Ver.": "pelucia",
    "Leebit SKZOO Plush": "pelucia",
    "Pelúcia Dwaekki": "pelucia",
    "SKZOO FLEECE HOOD ZIP-UP - RUN IT - Leebit": "roupa",
    "Moletom SKZOO": "roupa",
    "Camiseta Stray Kids": "roupa",
    "Keyring": "chaveiro",
    "SKZOO PLUSH KEYRING Felix": "chaveiro",     // pelúcia de chaveiro é chaveiro
    "Chaveiro acrílico Han": "chaveiro",
    "SKZOO CITY MUG": null,
    "TRADICIONAL POPCORN 56×87 (100 un)": null,  // "pc" dentro de POPCORN não é photocard
    "Vynil Her": null,
    "HAN POSTCARD DOMINATE JAPAN": null,         // postal não é photocard
    "Photocard holder": null,                    // acessório
    "Fleece blanket": null,                      // cobertor não é roupa
    "": null,
  };
  for (const [nome, tipo] of Object.entries(casos)) assert.equal(tipoDoItem(nome), tipo, nome);
});

test("membros no nome: apelidos, SKZOO que representam cada um, unit com dois membros, e Han não confunde com Changbin/Chan", () => {
  assert.deepEqual(membrosDoItem("FELIX PHOTOCARD DO IT CARDS"), ["Felix"]);
  assert.deepEqual(membrosDoItem("BANG CHAN UNIT CARD 6TH FAN MEETING CARD"), ["Bang Chan"]);
  assert.deepEqual(membrosDoItem("LEE KNOW UNIT CARD"), ["Lee Know"]);
  assert.deepEqual(membrosDoItem("Photocard Changbin"), ["Changbin"]);
  assert.deepEqual(membrosDoItem("Photocard HAN"), ["Han"]);
  assert.deepEqual(membrosDoItem("Photocard Jisung"), ["Han"]);
  assert.deepEqual(membrosDoItem("Photocard Minho"), ["Lee Know"]);
  assert.deepEqual(membrosDoItem("Photocard I.N"), ["I.N"]);
  assert.deepEqual(membrosDoItem("Photocard Jeongin"), ["I.N"]);
  assert.deepEqual(membrosDoItem("IN PHOTOCARD SKZOO"), ["I.N"]);
  assert.deepEqual(membrosDoItem("Photocard Leebit"), ["Lee Know"]);
  assert.deepEqual(membrosDoItem("Photocard Wolf Chan"), ["Bang Chan"]);
  assert.deepEqual(membrosDoItem("Unit Card Bang Chan + Changbin"), ["Bang Chan", "Changbin"]);
  assert.deepEqual(membrosDoItem("Photo Card Set"), []);
});

test("SKZOO no nome", () => {
  assert.equal(skzooDoItem("Leebit SKZOO Plush"), "Leebit");
  assert.equal(skzooDoItem("SKZOO PLUSH Wolf Chan"), "Wolf Chan");
  assert.equal(skzooDoItem("Plush Han Quokka"), "Han Quokka");
  assert.equal(skzooDoItem("Plush FoxI.Ny"), "FoxI.Ny");
  assert.equal(skzooDoItem("Plush PuppyM"), "PuppyM");
  assert.equal(skzooDoItem("SKZOO PLUSH MINI Ver."), null);
});

test("frete, taxa e afins não são produto", () => {
  assert.equal(ehProduto("Frete Internacional"), false);
  assert.equal(ehProduto("Taxa de envio"), false);
  assert.equal(ehProduto("Embalagem extra"), false);
  assert.equal(ehProduto(""), false);
  assert.equal(ehProduto("SKZOO PLUSH MINI Ver."), true);
});

test("top 3 por tipo: photocard por membro, pelúcia por SKZOO, roupa e chaveiro pelo nome; só entram os tipos que ela tem", () => {
  const linhas = [
    L("A", "FELIX PHOTOCARD DO IT CARDS", 20), L("A", "FELIX PHOTOCARD SKZOO", 20), L("A", "FELIX PHOTOCARD SKZOO", 20),
    L("A", "HYUNJIN PHOTOCARD SKZOO", 25), L("A", "HYUNJIN PHOTOCARD DO IT CARDS", 25),
    L("A", "BANG CHAN UNIT CARD 6TH FAN MEETING CARD", 15),
    L("A", "LEE KNOW UNIT CARD 6TH FAN MEETING CARD", 15),
    L("A", "Photo Card Set", 15),                                   // sem membro: fica fora do ranking de membros
    L("B", "Leebit SKZOO Plush", 90), L("B", "Leebit SKZOO Plush", 90), L("B", "SKZOO PLUSH Dwaekki", 90), L("B", "SKZOO PLUSH MINI Ver.", 50),
    L("B", "SKZOO FLEECE HOOD ZIP-UP - RUN IT - Leebit", 300),
    L("B", "SKZOO CITY MUG", 60),                                   // sem tipo: fica fora
  ];
  const r = topPorTipo(linhas);
  assert.deepEqual(r.map(x => x.tipo), ["photocard", "pelucia", "roupa"]);   // sem chaveiro
  const [pc, pel, rou] = r;
  assert.deepEqual(pc.top, [{ nome: "Felix", qtd: 3 }, { nome: "Hyunjin", qtd: 2 }, { nome: "Bang Chan", qtd: 1 }]);   // empate em 1 (Bang Chan e Lee Know valem o mesmo): vai por nome
  assert.equal(pc.qtdTotal, 7);   // o "Photo Card Set" sem membro não conta
  assert.deepEqual(pel.top, [{ nome: "Leebit", qtd: 2 }, { nome: "Dwaekki", qtd: 1 }, { nome: "SKZOO PLUSH MINI Ver.", qtd: 1 }]);
  assert.equal(pel.qtdTotal, 4);
  assert.deepEqual(rou.top, [{ nome: "SKZOO FLEECE HOOD ZIP-UP - RUN IT - Leebit", qtd: 1 }]);
  assert.ok(r.every(x => x.top.every(l => Object.keys(l).sort().join() === "nome,qtd")), "cada linha do top só tem nome e quantidade (nada de valores)");
});

test("card de unit com dois membros conta para os dois", () => {
  const r = topPorTipo([L("A", "Unit Card Bang Chan + Changbin", 15)]);
  assert.deepEqual(r[0].top.map(x => x.nome).sort(), ["Bang Chan", "Changbin"]);
  assert.equal(r[0].qtdTotal, 1);
});

test("sem nenhum item classificável: nenhum tipo (a tela cai no top 3 geral)", () => {
  assert.deepEqual(topPorTipo([L("A", "SKZOO CITY MUG", 60), L("A", "Vynil Her", 100)]), []);
  assert.deepEqual(topPorTipo([]), []);
  assert.deepEqual(topPorTipo([L("A", "Photo Card Set", 10)]), []);   // photocard sem membro não vira ranking
});

test("destaque de cada CEG: o item mais caro, sem frete/taxa; empate vai pelo total e depois pelo nome; sem valores no destaque", () => {
  const cegs = cegsDoAno([
    L("Japan", "Keyring", 40), L("Japan", "SKZOO PLUSH MINI Ver.", 120), L("Japan", "Frete Internacional", 500), L("Japan", "Photocard Han", 20),
    L("Cinema", "Popcorn", 30), L("Cinema", "Vynil Her", 30, "2026-05-01", { frete_inter: 10 }),
    L("Pop-up", "B item", 50, "2026-06-01"), L("Pop-up", "A item", 50, "2026-06-01"),
    L("So frete", "Frete Internacional", 80, "2026-07-01"),
  ]);
  const por = Object.fromEntries(cegs.map(c => [c.nome, c.destaque]));
  assert.equal(por["Japan"], "SKZOO PLUSH MINI Ver.");
  assert.equal(por["Cinema"], "Vynil Her");        // empate no item: o que tem frete soma mais
  assert.equal(por["Pop-up"], "A item");           // empate total: ordem alfabética
  assert.equal(por["So frete"], "");               // só tinha frete: sem destaque
  assert.ok(cegs.every(c => !("_v" in c) && !("_t" in c)), "campos de trabalho não vazam");
});

test("montarWrapped traz o destaque das CEGs e as categorias", () => {
  const d = montarWrapped({ joiner: { cog: "ana" }, itens: [L("A", "FELIX PHOTOCARD SKZOO", 20), L("A", "Keyring", 40)] });
  assert.equal(d.cegs[0].destaque, "Keyring");
  assert.deepEqual(d.categorias.map(c => c.tipo), ["photocard", "chaveiro"]);
});
