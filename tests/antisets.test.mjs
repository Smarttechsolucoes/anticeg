// Testes da lógica do antiSETS (src/antisetsDados.js): valores em centavos, divisão do OT8, conferência do formulário, filtros e mensagens.
import test from "node:test";
import assert from "node:assert/strict";
import {
  centavosDoTexto, dividirIgual, linkDoMercari, conferirSet, filtrarSets, ofertaDoSet, situacaoDoSet, somaDasVagas, mensagemDoErro, reais, quandoFoi, listaDeSets, MEMBROS, ICONES,
} from "../src/antisetsDados.js";

test("centavosDoTexto entende o jeito brasileiro de digitar", () => {
  assert.equal(centavosDoTexto("320"), 32000);
  assert.equal(centavosDoTexto("320,5"), 32050);
  assert.equal(centavosDoTexto("320,50"), 32050);
  assert.equal(centavosDoTexto("1.234,56"), 123456);
  assert.equal(centavosDoTexto("R$ 1.234,56"), 123456);
  assert.equal(centavosDoTexto("320.50"), 32050);
  assert.equal(centavosDoTexto("1.234"), 123400);
  assert.equal(centavosDoTexto("0,01"), 1);
  for (const ruim of ["", " ", "abc", "0", "0,00", "-5", "1,234", "12,3,4", null, undefined]) assert.equal(centavosDoTexto(ruim), null, `"${ruim}" não é valor`);
});

test("dividirIgual não perde nem inventa centavo e põe a sobra nas primeiras vagas", () => {
  for (const total of [800, 801, 807, 32001, 32007, 123457]) {
    for (const n of [2, 3, 8, 16]) {
      const p = dividirIgual(total, n);
      assert.equal(p.length, n);
      assert.equal(p.reduce((a, b) => a + b, 0), total, `${total} ÷ ${n}`);
      assert.ok(Math.max(...p) - Math.min(...p) <= 1);
      assert.deepEqual(p, [...p].sort((a, b) => b - a), "as maiores vêm primeiro");
    }
  }
  assert.deepEqual(dividirIgual(32001, 8), [4001, 4000, 4000, 4000, 4000, 4000, 4000, 4000]);
});

test("os 8 membros e os 8 ícones batem", () => {
  assert.equal(MEMBROS.length, 8);
  assert.equal(ICONES.length, 8);
});

test("linkDoMercari só aceita anúncio do Mercari JP e devolve o endereço padrão", () => {
  assert.deepEqual(linkDoMercari("https://jp.mercari.com/item/m12345678901"), { id: "m12345678901", link: "https://jp.mercari.com/item/m12345678901" });
  assert.equal(linkDoMercari("  https://jp.mercari.com/item/M12345678901?afid=1&x=2 ").id, "m12345678901");
  assert.equal(linkDoMercari("https://jp.mercari.com/en/item/m12345678901").id, "m12345678901");
  for (const ruim of ["", "https://exemplo.com/item/m12345678901", "https://jp.mercari.com/item/12345678901", "https://jp.mercari.com/item/m123", "mercari"]) assert.equal(linkDoMercari(ruim), null, ruim);
});

const LINK = "https://jp.mercari.com/item/m12345678901";
const ot8 = (extra = {}) => ({ tipo: "ot8", nome: "HOP · Soundwave", link: LINK, total: "320,00", meuMembro: 1, ...extra });
const linhas = (...a) => a.map(([nome, valor, meu]) => ({ nome, valor, meu: !!meu }));

test("conferirSet (OT8)", () => {
  const ok = conferirSet(ot8());
  assert.equal(ok.erro, ""); assert.equal(ok.total, 32000); assert.equal(ok.anuncio, "m12345678901"); assert.deepEqual(ok.minhas, [1]);
  assert.match(conferirSet(ot8({ link: "" })).erro, /Cole o link/);
  assert.match(conferirSet(ot8({ link: "https://google.com" })).erro, /Mercari JP/);
  assert.match(conferirSet(ot8({ nome: "   " })).erro, /nome/i);
  assert.match(conferirSet(ot8({ nome: "x".repeat(49) })).erro, /48/);
  assert.match(conferirSet(ot8({ total: "" })).erro, /total/i);
  assert.match(conferirSet(ot8({ total: "7,99" })).erro, /mínimo/);
  assert.equal(conferirSet(ot8({ total: "8,00" })).erro, "");
  assert.match(conferirSet(ot8({ total: "60.000,00" })).erro, /até/);
  assert.match(conferirSet(ot8({ meuMembro: "" })).erro, /membro/i);
  assert.match(conferirSet(ot8({ meuMembro: 9 })).erro, /membro/i);
});

test("conferirSet (variado): soma, vaga própria e vaga livre", () => {
  const v = (l, extra = {}) => ({ tipo: "variado", nome: "Variado", link: LINK, total: "200,00", linhas: l, ...extra });
  const certo = conferirSet(v(linhas(["Han + Felix", "100", true], ["Lee Know A", "50,50"], ["Lote", "49,50"])));
  assert.equal(certo.erro, ""); assert.deepEqual(certo.minhas, [0]); assert.deepEqual(certo.vagas.map(x => x.valor_centavos), [10000, 5050, 4950]);
  assert.match(conferirSet(v(linhas(["a", "100", true], ["b", "50"]))).erro, /Falta distribuir R\$\s50,00/);
  assert.match(conferirSet(v(linhas(["a", "150", true], ["b", "70"]))).erro, /Passou do total em R\$\s20,00/);
  assert.match(conferirSet(v(linhas(["a", "100", true]))).erro, /ao menos 2/);
  assert.match(conferirSet(v(linhas(["a", "100"], ["b", "100"]))).erro, /Marque ao menos uma/);
  assert.match(conferirSet(v(linhas(["a", "100", true], ["b", "100", true]))).erro, /vaga livre/);
  assert.match(conferirSet(v(linhas(["", "100", true], ["b", "100"]))).erro, /nome/i);
  assert.match(conferirSet(v(linhas(["a", "", true], ["b", "200"]))).erro, /valor/i);
  assert.match(conferirSet(v(linhas(["a", "0,50", true], ["b", "199,50"]))).erro, /ao menos R\$\s1,00/);
  assert.match(conferirSet(v(Array.from({ length: 17 }, (_, i) => ["x" + i, "1", i === 0]).map(([nome, valor, meu]) => ({ nome, valor, meu })), { total: "17,00" })).erro, /até 16/);
});

const set = (id, nome, vagas, extra = {}) => ({ id, nome, responsavel: "ana", tipo: "ot8", status: "aberto", total: 32000, favorito: false, meu: false, tema: 0,
  vagas: vagas.map(([n, res, minha], i) => ({ ordem: i, nome: n, valor: 4000, reservada: !!res, minha: !!minha, quem: null })), ...extra });
const oito = (livres) => MEMBROS.map((m, i) => [m, !livres.includes(i)]);

test("filtrarSets: abas, busca, membro e últimas vagas", () => {
  const a = set("a", "HOP · Soundwave", oito([1, 2]));
  const b = set("b", "ATE · Makestar", oito([0, 4, 5, 7]), { favorito: true });
  const c = set("c", "KARMA", oito([]), { status: "completo" });
  const d = set("d", "DO IT", oito([2, 4, 6]), { meu: true, responsavel: "bia" });
  const e = set("e", "MAXIDENT", MEMBROS.map((m, i) => [m, i !== 3, i === 0]), { responsavel: "duda" });
  const todos = [a, b, c, d, e];
  const ids = l => l.map(s => s.id).join("");
  assert.equal(ids(filtrarSets(todos, {})), "abcde");
  assert.equal(ids(filtrarSets(todos, { aba: "favoritos" })), "b");
  assert.equal(ids(filtrarSets(todos, { aba: "meus" })), "de", "meus = responsável ou com vaga minha");
  assert.equal(ids(filtrarSets(todos, { ultimas: true })), "ae", "últimas vagas: de 1 a 2 vagas livres (completo e com 3+ livres ficam de fora)");
  assert.equal(ids(filtrarSets(todos, { membro: "Felix" })), "b", "membro: precisa estar livre no set");
  assert.equal(ids(filtrarSets(todos, { membro: "lee know" })), "a");
  assert.equal(ids(filtrarSets(todos, { busca: "soundwave" })), "a");
  assert.equal(ids(filtrarSets(todos, { busca: "DUDA" })), "e", "busca também o @ do responsável");
  assert.equal(ids(filtrarSets(todos, { busca: "hyunjin" })), "e", "busca nas vagas livres");
  assert.equal(ids(filtrarSets(todos, { busca: "xyz" })), "");
  assert.equal(ids(filtrarSets(todos, { busca: "  " })), "abcde");
});

test("ofertaDoSet e situacaoDoSet", () => {
  const a = set("a", "x", oito([1, 2]));
  assert.equal(ofertaDoSet(a).replace(/\s/g, " "), "R$ 40,00");
  const b = set("b", "x", oito([1, 2])); b.vagas[2].valor = 5000;
  assert.match(ofertaDoSet(b), /^Desde R\$\s40,00$/);
  assert.equal(ofertaDoSet(set("c", "x", oito([]))), "Fechado");
  assert.deepEqual(situacaoDoSet(a), { id: "ultimas", rotulo: "Restam 2" });
  assert.equal(situacaoDoSet(set("d", "x", oito([0, 1, 2]))).id, "aberto");
  assert.equal(situacaoDoSet(set("e", "x", oito([]), { status: "completo" })).rotulo, "Completo");
  assert.equal(situacaoDoSet(set("f", "x", oito([0]), { status: "encerrado" })).id, "encerrado");
});

test("somaDasVagas soma só as vagas escolhidas", () => {
  const a = set("a", "x", oito([1, 2, 3])); a.vagas[3].valor = 4500;
  assert.equal(somaDasVagas(a, [1, 3]), 8500);
  assert.equal(somaDasVagas(a, []), 0);
});

test("mensagemDoErro traduz o que o banco devolve", () => {
  assert.match(mensagemDoErro({ message: "vaga_ocupada" }), /reservou essa vaga antes/);
  assert.match(mensagemDoErro({ message: "link_repetido" }), /já está no mural/);
  assert.match(mensagemDoErro({ message: "limite_diario" }), /24 horas/);
  assert.match(mensagemDoErro({ message: "sem_permissao" }), /Só quem criou/);
  assert.match(mensagemDoErro({ message: "travado_por_claims" }), /reserva/);
  assert.match(mensagemDoErro({ message: "algo estranho" }), /Atualize a página/);
  assert.match(mensagemDoErro(null), /Atualize a página/);
});

test("pequenos ajudantes", () => {
  assert.match(reais(32001).replace(/\s/g, " "), /^R\$ 320,01$/);
  const agora = new Date("2026-12-15T12:00:00Z");
  assert.equal(quandoFoi("2026-12-15T11:59:40Z", agora), "agora");
  assert.equal(quandoFoi("2026-12-15T11:30:00Z", agora), "há 30 min");
  assert.equal(quandoFoi("2026-12-15T07:00:00Z", agora), "há 5 h");
  assert.equal(quandoFoi("2026-12-14T11:00:00Z", agora), "ontem");
  assert.equal(quandoFoi("2026-12-10T12:00:00Z", agora), "há 5 dias");
  assert.equal(quandoFoi("lixo", agora), "");
  assert.deepEqual(listaDeSets(null), []);
  assert.deepEqual(listaDeSets([{ id: 1 }, { vagas: [] }, null]).length, 1);
});
