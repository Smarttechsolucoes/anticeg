// Testes do aviso de pedido repetido (sem rede, sem Supabase). Rodar:  node --test tests/pedido-repetido.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { assinaturaItens, acharPedidoRepetido, avisoPedidoRepetido, erroEhPedidoRepetido, pedidoFeitoAgora, MSG_PEDIDO_REPETIDO_SERVIDOR } from "../src/pedidoRepetido.js";

const I = (id, qtd = 1) => ({ id, produto: "x", opcao: "y", preco: 1, qtd });
const P = (id, status, itens, created_at = "2026-01-10T10:00:00Z", valor_total = 100) => ({ id, status, itens, created_at, valor_total });

test("a assinatura não depende da ordem dos itens", () => {
  assert.equal(assinaturaItens([I("know-you", 2), I("know-set")]), assinaturaItens([I("know-set"), I("know-you", 2)]));
});

test("quantidade diferente ou item diferente = assinatura diferente", () => {
  assert.notEqual(assinaturaItens([I("know-you", 1)]), assinaturaItens([I("know-you", 2)]));
  assert.notEqual(assinaturaItens([I("know-you")]), assinaturaItens([I("know-nothing")]));
});

test("qtd ausente conta como 1; itens vazios/lixo não geram assinatura", () => {
  assert.equal(assinaturaItens([{ id: "a" }]), "a:1");
  assert.equal(assinaturaItens([]), "");
  assert.equal(assinaturaItens(null), "");
  assert.equal(assinaturaItens([null, {}, { qtd: 2 }]), "");
});

test("acha o pedido igual mais recente (3 pedidos idênticos do mesmo item)", () => {
  const meus = [
    P("aaaaaaaa-1", "pendente", [I("know-playback")], "2026-01-10T10:00:00Z"),
    P("bbbbbbbb-2", "pendente", [I("know-playback")], "2026-01-10T10:05:00Z"),
    P("cccccccc-3", "pendente", [I("know-playback")], "2026-01-10T14:30:00Z"),
  ];
  assert.equal(acharPedidoRepetido(meus, [I("know-playback")]).id, "cccccccc-3");
});

test("pedido cancelado não conta como repetido; sem itens iguais devolve null", () => {
  assert.equal(acharPedidoRepetido([P("a", "cancelado", [I("know-set")])], [I("know-set")]), null);
  assert.equal(acharPedidoRepetido([P("a", "pendente", [I("know-set")])], [I("know-you")]), null);
  assert.equal(acharPedidoRepetido([], [I("know-set")]), null);
  assert.equal(acharPedidoRepetido(null, [I("know-set")]), null);
  assert.equal(acharPedidoRepetido([P("a", "pendente", [I("know-set")])], []), null);
});

test("pedido com os mesmos itens mas outra quantidade NÃO é repetido (a pessoa pode querer 2)", () => {
  assert.equal(acharPedidoRepetido([P("a", "pendente", [I("know-set", 1)])], [I("know-set", 2)]), null);
});

test("o aviso diz número, data, valor e situação, e deixa claro que o primeiro pedido continua valendo", () => {
  const t = avisoPedidoRepetido(P("abcdef12-0000", "pendente", [I("know-playback")], "2026-01-10T10:00:00Z", 100));
  assert.match(t, /nº ABCDEF12/);
  assert.match(t, /R\$ 100,00/);
  assert.match(t, /sem pagamento ainda/);
  assert.match(t, /primeiro pedido continua valendo/);
});

test("o aviso não quebra com pedido sem data ou com situação desconhecida", () => {
  const t = avisoPedidoRepetido({ id: "z", valor_total: 10, status: "novo", created_at: null });
  assert.match(t, /nº Z/);
  assert.match(t, /\(novo\)/);
});

test("reconhece o erro do servidor, por texto simples ou objeto", () => {
  assert.equal(erroEhPedidoRepetido({ message: "pedido_repetido" }), true);
  assert.equal(erroEhPedidoRepetido(new Error("P0001: pedido_repetido")), true);
  assert.equal(erroEhPedidoRepetido({ message: "pedidos_encerrados" }), false);
  assert.equal(erroEhPedidoRepetido(null), false);
  assert.ok(MSG_PEDIDO_REPETIDO_SERVIDOR.length > 20);
});

test("pedidoFeitoAgora: vale dentro dos 3 minutos da trava (+1 de folga) e não depois; data inválida ou do futuro distante não vale", () => {
  const agora = Date.parse("2026-01-10T10:10:00Z");
  assert.equal(pedidoFeitoAgora({ created_at: "2026-01-10T10:08:00Z" }, agora), true, "2 min atrás");
  assert.equal(pedidoFeitoAgora({ created_at: "2026-01-10T10:06:30Z" }, agora), true, "3 min 30 s: ainda na folga");
  assert.equal(pedidoFeitoAgora({ created_at: "2026-01-10T10:05:00Z" }, agora), false, "5 min atrás: a trava já não pega");
  assert.equal(pedidoFeitoAgora({ created_at: "2026-01-10T14:30:00Z" }, agora), false, "relógio muito adiantado");
  assert.equal(pedidoFeitoAgora({ created_at: "lixo" }, agora), false);
  assert.equal(pedidoFeitoAgora(null, agora), false);
});
