// Regras do formulário PERSONAL SHOPPER · COREIA (src/personalShopDados.js): janela de envio, validação e o pedido que vai ao banco. Rodar:  node --test tests/personal-shop.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { FORMS_PREVENDA, normalizarPedido, filtroDoDono } from "../src/historicoPreVenda.js";
import { NA_COREIA_ITENS, CAMINHO_NA_COREIA, ehCaminho, linkCompleto, situacaoDoItem, periodoCurto, PASSAPORTE, ACOMPANHE, AGENDA, FAQ } from "../src/naCoreia.js";
import { PERSONAL_SHOP_CFG as CFG, janelaDeEnvio, linkSeguro, validarProduto, itemParaPedido, montarPedido, tamanhoEmBytes, produtoVazio, tituloDoProduto, LIMITES } from "../src/personalShopDados.js";

const prod = campos => ({ ...produtoVazio(1), foto: {}, ...campos });

test("janela: em breve até 14/12 23:59 (Brasília), aberta de 15/12 00:00 a 03/01 23:59:59, encerrada depois", () => {
  const j = iso => janelaDeEnvio(new Date(iso), CFG);
  assert.equal(j("2026-12-06T12:00:00-03:00"), "embreve");
  assert.equal(j("2026-12-14T23:59:59-03:00"), "embreve");
  assert.equal(j("2026-12-15T00:00:00-03:00"), "aberto");
  assert.equal(j("2027-01-03T23:59:59-03:00"), "aberto");
  assert.equal(j("2027-01-04T00:00:00-03:00"), "encerrado");
  assert.equal(CFG.periodo, "15/12/2026 — 03/01/2027");
});

test("link: só http e https; o resto (javascript:, data:, texto solto) é recusado", () => {
  assert.equal(linkSeguro("https://global.oliveyoung.com/goods?x=1"), "https://global.oliveyoung.com/goods?x=1");
  assert.equal(linkSeguro("  http://daisomall.co.kr "), "http://daisomall.co.kr/");
  assert.equal(linkSeguro(""), null);
  for (const ruim of ["javascript:alert(1)", "data:text/html,x", "ftp://x.com", "olive young", "www.daiso.com"]) assert.equal(linkSeguro(ruim), null, ruim);
});

test("produto: só a foto é obrigatória; quantidade inteira de 1 a 99; link http(s); orçamento >= 0", () => {
  assert.equal(validarProduto(prod({})), null);
  assert.match(validarProduto(prod({ foto: null })), /foto/i);
  for (const q of ["0", "100", "1.5", "", "abc", "-2"]) assert.match(validarProduto(prod({ qtd: q })), /quantidade/i, `qtd ${q}`);
  assert.equal(validarProduto(prod({ qtd: "99" })), null);
  assert.match(validarProduto(prod({ link: "javascript:alert(1)" })), /http/);
  assert.equal(validarProduto(prod({ link: "https://x.com/a" })), null);
  assert.match(validarProduto(prod({ orcamento: "-1" })), /orçamento/i);
  assert.match(validarProduto(prod({ orcamento: "abc" })), /orçamento/i);
  assert.equal(validarProduto(prod({ orcamento: "0" })), null);
  assert.equal(validarProduto(prod({ orcamento: "12,90" })), null, "vírgula decimal (padrão brasileiro) é aceita");
  assert.match(validarProduto(prod({ info: "x".repeat(LIMITES.info + 1) })), /caracteres/);
});

test("item do pedido: textos aparados, vazios viram null, orçamento vira número, link é normalizado", () => {
  const i = itemParaPedido(prod({ produto: "  Máscara de argila ", marca: "", categoria: "Skincare", qtd: "2", loja: " Olive Young ", link: "https://a.com/x", orcamento: "45,50", info: "  " }), 3, "https://s/f.jpg");
  assert.deepEqual(i, { n: 3, foto_url: "https://s/f.jpg", produto: "Máscara de argila", marca: null, categoria: "Skincare", qtd: 2, loja: "Olive Young", link: "https://a.com/x", orcamento_max: 45.5, info: null });
  const v = itemParaPedido(prod({}), 1, "u");
  assert.equal(v.produto, null); assert.equal(v.orcamento_max, null); assert.equal(v.link, null); assert.equal(v.qtd, 1);
});

test("pedido: soma as quantidades, grava a ciência e nasce 'recebido' (status que a função do banco aceita)", () => {
  const itens = [itemParaPedido(prod({ qtd: "2" }), 1, "a"), itemParaPedido(prod({ qtd: "3" }), 2, "b")];
  const p = montarPedido({ id: "uuid-1", nome: " Ana Souza ", email: " ana@exemplo.com ", social: " @ana ", itens });
  assert.deepEqual({ ...p, itens: p.itens.length }, { id: "uuid-1", nome: "Ana Souza", email: "ana@exemplo.com", social: "@ana", itens: 2, qtd_total: 5, aceite: true, status: "recebido" });
  assert.ok(!["confirmado", "cancelado", "pago", "enviado", "entregue", "recusado", "rejeitado"].includes(p.status));
  assert.equal(montarPedido({ id: "x", nome: "a", email: "b", social: "", itens: [] }).social, null);
});

test("tamanho: texto típico de 30 produtos cabe no limite do formulário, que fica abaixo dos 30.000 bytes do servidor", () => {
  assert.ok(CFG.maxBytes < 30000);
  const foto = "https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/comprovantes/personal-shop/7c9e6679-7425-40de-944b-e07fc1f90ae7/7c9e6679-7425-40de-944b-e07fc1f90ae7.jpg";
  const itens = Array.from({ length: CFG.maxItens }, (_, n) => itemParaPedido(prod({ produto: "Máscara de argila verde", marca: "Innisfree", categoria: "Skincare", loja: "Olive Young", link: "https://global.oliveyoung.com/goods/detail?goodsNo=A000000123456", info: "versão verde, tamanho grande" }), n + 1, foto));
  assert.ok(tamanhoEmBytes(montarPedido({ id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", nome: "Ana", email: "a@b.com", social: "@a", itens })) < CFG.maxBytes);
  assert.equal(tamanhoEmBytes({ a: "é" }), JSON.stringify({ a: "é" }).length + 1, "acentos contam 2 bytes");
});

test("título do produto no resumo", () => {
  assert.equal(tituloDoProduto(prod({ produto: "Tint", qtd: "2" })), "Tint · 2 un.");
  assert.equal(tituloDoProduto(prod({ produto: "  " })), "Produto de referência · 1 un.");
});

test("Meus forms: a wishlist aparece com os produtos (nome, marca, quantidade), sem valor nem pagamento", () => {
  const f = FORMS_PREVENDA.find(x => x.chave === "personal-shop");
  assert.equal(f.tabela, "pedidos_personal_shop");
  assert.deepEqual([...f.dono].sort(), ["email", "social"]);
  const r = normalizarPedido(f, { id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", created_at: "2026-12-20T15:00:00Z", status: "recebido", qtd_total: 3,
    itens: [{ produto: "Máscara de argila", marca: "Innisfree", qtd: 2 }, { produto: null, marca: null, qtd: 1 }] });
  assert.deepEqual(r.linhas, ["2× Máscara de argila · Innisfree", "1× Produto de referência"]);
  assert.equal(r.status.chave, "pendente");
  assert.equal(r.valor, 0); assert.equal(r.pagamento, null);
  assert.equal(filtroDoDono(f, { email: "ana@exemplo.com", cog: "ana", arroba: "ana" }), 'email.ilike."ana@exemplo.com",social.ilike."@ana",social.ilike."ana"');
});

test("Na Coreia: endereços, barra no fim e situação de cada item (em breve / aberto / encerrado)", () => {
  assert.equal(CAMINHO_NA_COREIA, "/na-coreia");
  assert.ok(ehCaminho("/na-coreia", "/na-coreia") && ehCaminho("/na-coreia/", "/na-coreia") && ehCaminho("/na-coreia/personal-shop/", "/na-coreia/personal-shop"));
  assert.ok(!ehCaminho("/na-coreia/personal-shop", "/na-coreia") && !ehCaminho("/na-coreiax", "/na-coreia") && !ehCaminho("/", "/na-coreia"));
  assert.equal(linkCompleto("/na-coreia/personal-shop"), "https://anticeg.vercel.app/na-coreia/personal-shop");
  const ps = NA_COREIA_ITENS.find(i => i.id === "personal-shop");
  assert.equal(ps.caminho, "/na-coreia/personal-shop"); assert.equal(ps.abaAdmin, "coreia-personal-shop");
  assert.deepEqual(situacaoDoItem(ps, new Date("2026-12-10T12:00:00-03:00")), { chave: "embreve", rotulo: "EM BREVE · abre 15/12" });
  assert.deepEqual(situacaoDoItem(ps, new Date("2026-12-20T12:00:00-03:00")), { chave: "aberto", rotulo: "ABERTO · até 03/01" });
  assert.deepEqual(situacaoDoItem(ps, new Date("2027-01-05T12:00:00-03:00")), { chave: "encerrado", rotulo: "ENCERRADO" });
  assert.equal(new Set(NA_COREIA_ITENS.map(i => i.id)).size, NA_COREIA_ITENS.length, "ids únicos");
});

test("Na Coreia: conteúdo da página dos joiners (período curto, cartões do passaporte, agenda e perguntas)", () => {
  const ps = NA_COREIA_ITENS.find(i => i.id === "personal-shop");
  assert.equal(periodoCurto(ps.cfg), "15 dez a 3 jan");
  // todo cartão do passaporte que aponta para um item precisa apontar para um item que existe (senão viraria "em breve" sem querer)
  for (const p of PASSAPORTE) { if (p.item) assert.ok(NA_COREIA_ITENS.some(i => i.id === p.item), `item inexistente: ${p.item}`); else assert.ok(p.quando, `cartão sem data/situação: ${p.titulo}`); }
  assert.ok(NA_COREIA_ITENS.every(i => PASSAPORTE.some(p => p.item === i.id)), "todo item aberto aparece no passaporte");
  assert.equal(PASSAPORTE.length, 4); assert.equal(new Set(PASSAPORTE.map(p => p.titulo)).size, PASSAPORTE.length, "títulos únicos (são a chave do React)");
  assert.ok(ACOMPANHE.length && AGENDA.length && FAQ.length === 4);
  assert.ok(AGENDA.every(a => a.quando && a.titulo) && FAQ.every(f => f.p && f.r) && new Set(FAQ.map(f => f.p)).size === FAQ.length);
});
