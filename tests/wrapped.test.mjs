// ANTICEG Wrapped: regras dos dados (só da própria joiner). Rodar: node --test tests/wrapped.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { montarWrapped, linhasDoAno, cegsDoAno, itensMaisPedidos, emAberto, melhorBadge, status, resumoParaCopiar, brl, reciboPorMes, ritmoDeCegs } from "../src/wrappedDados.js";

const L = (ceg, item, valor, venc, extra = {}) => ({ ceg, nome: "Ana", nome_do_item: item, valor_item: valor, frete_inter: 0, taxa_rf: 0, venc_item: venc, pago_item: true, ...extra });

const ITENS = [
  L("6th Fanmeeting", "SKZOO PLUSH MINI Ver.", 120, "2026-07-10"),
  L("6th Fanmeeting", "skzoo plush  mini ver.", 120, "2026-07-10"),
  L("6th Fanmeeting", "SKZOO ACRYLIC GEL PEN", 30, "2026-07-12"),
  L("RUN IT pop-up", "Keyring", 40, "2026-08-02", { frete_inter: 10, pago_frete: false }),
  L("Comeback", "Álbum + POB", 90, "2025-11-20"),          // 2025: fica fora
  L("Sem data", "Item sem data", 50, null),               // sem data: fica fora e é contado
  { ceg: "Qualquer", nome: "Disponivel", nome_do_item: "Item livre", valor_item: 10, venc_item: "2026-09-01" },   // linha disponível: não é da joiner
];

test("só entram linhas com data de vencimento em 2026; sem data e 'Disponivel' ficam de fora", () => {
  const r = linhasDoAno(ITENS, 2026);
  assert.equal(r.doAno.length, 4);
  assert.equal(r.semData, 1);
  assert.ok(!r.doAno.some(i => i.ceg === "Comeback" || i.ceg === "Sem data" || i.ceg === "Qualquer"));
});

test("CEGs do ano: ordem por data, mês, quantidade e total (item + frete + taxa)", () => {
  const c = cegsDoAno(linhasDoAno(ITENS).doAno);
  assert.deepEqual(c.map(x => x.nome), ["6th Fanmeeting", "RUN IT pop-up"]);
  assert.deepEqual(c.map(x => x.mes), ["jul", "ago"]);
  assert.deepEqual(c.map(x => x.qtd), [3, 1]);
  assert.deepEqual(c.map(x => x.total), [270, 50]);
});

test("itens mais pedidos: mesmo nome (sem diferença de maiúsculas/espaços) soma; empate vai pelo valor", () => {
  const t = itensMaisPedidos(linhasDoAno(ITENS).doAno, 3);
  assert.equal(t[0].nome, "SKZOO PLUSH MINI Ver.");
  assert.equal(t[0].qtd, 2);
  assert.deepEqual(t.slice(1).map(x => x.nome), ["Keyring", "SKZOO ACRYLIC GEL PEN"]);   // 1 cada: Keyring vale 50, a caneta 30
});

test("em aberto segue a regra do painel (vazio = pendente; true, 'Pago' e 'N/A' = resolvido; só conta se há valor)", () => {
  assert.equal(emAberto([L("A", "x", 10, "2026-01-01", { pago_item: null })]), 1);
  assert.equal(emAberto([L("A", "x", 10, "2026-01-01", { pago_item: "Pago" })]), 0);
  assert.equal(emAberto([L("A", "x", 10, "2026-01-01", { pago_item: "N/A" })]), 0);
  assert.equal(emAberto([L("A", "x", 0, "2026-01-01", { pago_item: null })]), 0);
  assert.equal(emAberto([L("A", "x", 10, "2026-01-01", { pago_item: true, frete_inter: 5, pago_frete: false })]), 1);
});

test("melhor badge: ouro > prata > bronze; sem badge = null", () => {
  assert.equal(melhorBadge([]), null);
  assert.equal(melhorBadge(null), null);
  assert.equal(melhorBadge([{ id: "a", tier: "bronze" }, { id: "b", tier: "ouro" }, { id: "c", tier: "prata" }]).id, "b");
  assert.equal(melhorBadge([{ id: "a", tier: "prata" }, { id: "b", tier: "prata" }]).id, "a");
});

test("status de colecionadora usa só dados da própria joiner", () => {
  assert.equal(status({ cegs: 6, itens: 8, abertos: 3 }).titulo, "Joiner de Todas");
  assert.equal(status({ cegs: 2, itens: 8, abertos: 0 }).titulo, "Em dia com a ANTICEG");
  assert.equal(status({ cegs: 2, itens: 25, abertos: 1 }).titulo, "Colecionadora de Peso");
  assert.equal(status({ cegs: 2, itens: 4, abertos: 1 }).titulo, "Colecionadora Estratégica");
});

test("montarWrapped junta tudo; handle sem @; nome do site vence o nome completo", () => {
  const d = montarWrapped({
    joiner: { cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", twitter: "@ana_skz" },
    itens: ITENS,
    badges: [{ id: "wolfchan", label: "Wolfchan", tier: "prata" }],
    ano: 2026,
  });
  assert.equal(d.nome, "Ana");
  assert.equal(d.handle, "ana_skz");
  assert.equal(d.vazio, false);
  assert.equal(d.itens, 4);
  assert.equal(d.total, 320);
  assert.equal(d.abertos, 1);                         // o frete do Keyring
  assert.equal(d.semData, 1);
  assert.deepEqual(d.relevo.map(r => [r.nome, r.pct]), [["6th Fanmeeting", 84], ["RUN IT pop-up", 16]]);
  assert.equal(d.badge.label, "Wolfchan");
  assert.equal(d.status.titulo, "Colecionadora Estratégica");
});

test("sem nada no ano: vazio, e nada quebra", () => {
  const d = montarWrapped({ joiner: { cog: "zoe" }, itens: [L("Velha", "x", 10, "2025-01-01")], ano: 2026 });
  assert.equal(d.vazio, true);
  assert.equal(d.nome, "zoe");
  assert.deepEqual(d.cegs, []);
  assert.equal(d.badge, null);
  assert.equal(montarWrapped().vazio, true);
});

test("sem valores em R$: o relevo usa a quantidade de itens", () => {
  const d = montarWrapped({ joiner: { cog: "x" }, itens: [L("A", "i1", 0, "2026-02-01"), L("A", "i2", 0, "2026-02-01"), L("B", "i3", 0, "2026-03-01")] });
  assert.deepEqual(d.relevo.map(r => [r.nome, r.pct]), [["A", 67], ["B", 33]]);
});

test("resumo para copiar e formato do real", () => {
  const d = montarWrapped({ joiner: { cog: "ana", nome_site: "Ana" }, itens: ITENS, badges: [{ id: "q", label: "Quokka", tier: "ouro" }] });
  const r = resumoParaCopiar(d);
  assert.match(r, /^Meu ANTICEG Wrapped 2026\n/);
  assert.match(r, /2 CEGs · 4 itens/);
  assert.match(r, /SKZOO: Quokka/);
  assert.match(r, /Item nº 1: SKZOO PLUSH MINI Ver\./);
  assert.match(brl(1234), /R\$\s?1\.234/);
});

// ── recibo mês a mês e frase do ritmo de CEGs ─────────────────────────────────────────────────────────────────────────────
const MES_ROT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

test("recibo por mês: sempre 12 linhas na ordem jan a dez; mês sem CEG vem vazio", () => {
  const r = reciboPorMes(cegsDoAno([L("Só de julho", "Keyring", 40, "2026-07-10")]));
  assert.deepEqual(r.map(x => x.mes), MES_ROT);
  assert.deepEqual(r.filter(x => x.ceg).map(x => [x.mes, x.ceg, x.item]), [["jul", "Só de julho", "Keyring"]]);
  assert.ok(r.filter(x => x.mes !== "jul").every(x => x.ceg === "" && x.item === ""));
  assert.equal(reciboPorMes([]).length, 12);   // sem nenhuma CEG continua com os 12 meses (e nenhum erro)
});

test("recibo por mês: com 2 CEGs no mês vale o item mais caro; empate vai pelo total da CEG e depois pelo nome", () => {
  const mes = linhas => reciboPorMes(cegsDoAno(linhas)).find(x => x.mes === "mar");
  assert.deepEqual(mes([L("Barata", "Item barato", 10, "2026-03-05"), L("Cara", "Item caro", 90, "2026-03-20")]), { mes: "mar", ceg: "Cara", item: "Item caro" });
  // o item mais caro manda, mesmo que a outra CEG some mais (total 120 contra 100)
  assert.equal(mes([L("Um item de 100", "Item de 100", 100, "2026-03-05"), L("Três de 40", "A", 40, "2026-03-05"), L("Três de 40", "B", 40, "2026-03-05"), L("Três de 40", "C", 40, "2026-03-05")]).ceg, "Um item de 100");
  // mesmo valor de item: ganha a CEG com maior total (a outra tem mais itens)
  assert.equal(mes([L("Pequena", "A", 50, "2026-03-05"), L("Grande", "B", 50, "2026-03-06"), L("Grande", "C", 20, "2026-03-06")]).ceg, "Grande");
  // empate total: o nome desempata, sempre o mesmo, em qualquer ordem de entrada
  const a = L("Beta", "X", 50, "2026-03-05"), b = L("Alfa", "Y", 50, "2026-03-05");
  assert.equal(mes([a, b]).ceg, "Alfa");
  assert.equal(mes([b, a]).ceg, "Alfa");
});

test("recibo por mês: o mês da CEG é o do vencimento mais antigo dela e nunca aparecem valores nem total", () => {
  const r = reciboPorMes(cegsDoAno([L("Atravessa", "Outro", 10, "2026-06-02"), L("Atravessa", "Keyring", 40, "2026-05-30", { venc_frete: "2026-06-15", frete_inter: 25 })]));   // a linha mais nova vem primeiro de propósito
  assert.equal(r.find(x => x.mes === "mai").ceg, "Atravessa");
  assert.equal(r.find(x => x.mes === "jun").ceg, "");
  assert.deepEqual(Object.keys(r[0]).sort(), ["ceg", "item", "mes"]);   // só texto: nada de valor, total ou quantidade
  assert.ok(!/\d{2,}/.test(JSON.stringify(r.map(x => x.item))));
});

test("CEG só de frete (sem produto) aparece no mês, sem item", () => {
  const r = reciboPorMes(cegsDoAno([L("Só frete", "Frete extra", 0, "2026-09-01")]));
  assert.deepEqual(r.find(x => x.mes === "set"), { mes: "set", ceg: "Só frete", item: "" });
});

test("montarWrapped traz o recibo dos 12 meses", () => {
  const d = montarWrapped({ joiner: { cog: "ana" }, itens: ITENS, badges: [] });
  assert.equal(d.reciboMeses.length, 12);
  assert.deepEqual(d.reciboMeses.filter(x => x.ceg).map(x => x.mes + " " + x.ceg), ["jul 6th Fanmeeting", "ago RUN IT pop-up"]);
});

test("frase do ritmo de CEGs: 12 ou mais viram 'Tipo N CEGs por mês'; com menos, 'Uma a cada X meses'", () => {
  assert.equal(ritmoDeCegs(39), "Tipo 3 CEGs por mês, mais ou menos.");
  assert.equal(ritmoDeCegs(36), "Tipo 3 CEGs por mês, mais ou menos.");
  assert.equal(ritmoDeCegs(24), "Tipo 2 CEGs por mês, mais ou menos.");
  assert.equal(ritmoDeCegs(12), "Tipo 1 CEG por mês, mais ou menos.");
  assert.equal(ritmoDeCegs(17), "Tipo 1 CEG por mês, mais ou menos.");
  assert.equal(ritmoDeCegs(1), "Uma só, mas entrou com tudo.");
  assert.equal(ritmoDeCegs(3), "Uma a cada 4 meses, mais ou menos.");
  assert.equal(ritmoDeCegs(5), "Uma a cada 2,4 meses, mais ou menos.");
  assert.equal(ritmoDeCegs(11), "Uma a cada 1,1 meses, mais ou menos.");
  assert.ok(!/0,\d meses/.test(ritmoDeCegs(39)));   // o erro do print: "Uma a cada 0,3 meses"
});
