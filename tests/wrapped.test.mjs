// ANTICEG Wrapped: regras dos dados (só da própria joiner). Rodar: node --test tests/wrapped.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { montarWrapped, linhasDoAno, cegsDoAno, itensMaisPedidos, emAberto, pagamentosDoAno, melhorBadge, status, resumoParaCopiar, brl } from "../src/wrappedDados.js";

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

test("pagamentos: só status 'pago' e só do ano (data da análise, ou a do envio)", () => {
  const p = pagamentosDoAno([
    { status: "pago", valor_total: 100, analisado_em: "2026-03-01T10:00:00Z" },
    { status: "pago", valor_total: 50, created_at: "2026-04-01T10:00:00Z" },
    { status: "pago", valor_total: 70, analisado_em: "2025-12-31T10:00:00Z" },
    { status: "rejeitado", valor_total: 999, analisado_em: "2026-05-01T10:00:00Z" },
  ], 2026);
  assert.deepEqual(p, { qtd: 2, total: 150 });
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
    pagamentos: [{ status: "pago", valor_total: 120, analisado_em: "2026-07-11T00:00:00Z" }],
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
  assert.deepEqual(d.pagamentos, { qtd: 1, total: 120 });
  assert.equal(d.badge.label, "Wolfchan");
  assert.equal(d.status.titulo, "Colecionadora Estratégica");
});

test("sem nada no ano: vazio, e nada quebra", () => {
  const d = montarWrapped({ joiner: { cog: "zoe" }, itens: [L("Velha", "x", 10, "2025-01-01")], ano: 2026 });
  assert.equal(d.vazio, true);
  assert.equal(d.nome, "zoe");
  assert.deepEqual(d.cegs, []);
  assert.equal(d.pagamentos, null);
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
  assert.match(r, /Carta nº 1: SKZOO PLUSH MINI Ver\./);
  assert.match(brl(1234), /R\$\s?1\.234/);
});
