import test from "node:test";
import assert from "node:assert/strict";
import { FAQ_GRUPOS, buscarNaFaq, normalizaBusca } from "../src/naCoreiaFaq.js";
import { REGRAS_PS } from "../src/personalShopDados.js";

const todas = FAQ_GRUPOS.flatMap(g => g.perguntas.map(q => ({ ...q, grupo: g.id })));
const resposta = q => q.r.map(b => (Array.isArray(b) ? b.join(" ") : b)).join(" ");
const achar = trecho => todas.filter(q => q.p.includes(trecho));

test("FAQ: 7 categorias, na ordem do documento, com todas as perguntas (7+22+7+7+9+9+8 = 69)", () => {
  assert.deepEqual(FAQ_GRUPOS.map(g => g.titulo), ["Sobre o projeto", "Personal Shopper", "Merch & Events", "Claims ao vivo", "Pocamarket", "Seoul Coolhunting", "Valores, pagamentos e logística"]);
  assert.deepEqual(FAQ_GRUPOS.map(g => g.perguntas.length), [7, 22, 7, 7, 9, 9, 8]);
  assert.equal(todas.length, 69);
});

test("FAQ: estrutura (ids únicos, toda pergunta com resposta, sem texto vazio nem espaço sobrando)", () => {
  assert.equal(new Set(FAQ_GRUPOS.map(g => g.id)).size, FAQ_GRUPOS.length);
  assert.equal(new Set(todas.map(q => q.id)).size, todas.length, "ids únicos (são a chave do React)");
  for (const q of todas) {
    assert.ok(q.p.endsWith("?"), `pergunta sem ponto de interrogação: ${q.p}`);
    assert.ok(Array.isArray(q.r) && q.r.length > 0, `sem resposta: ${q.p}`);
    for (const b of q.r) { const itens = Array.isArray(b) ? b : [b]; assert.ok(itens.length && itens.every(t => typeof t === "string" && t.trim() && t === t.trim()), `bloco vazio ou com espaço sobrando em: ${q.p}`); }
  }
  // a mesma pergunta pode existir em categorias diferentes (ex.: "Quando precisarei realizar o pagamento?"), mas nunca repetida dentro da mesma
  for (const g of FAQ_GRUPOS) assert.equal(new Set(g.perguntas.map(q => q.p)).size, g.perguntas.length, `pergunta repetida em ${g.titulo}`);
});

test("FAQ: datas, regras e nomes que não podem se perder na transcrição", () => {
  assert.match(resposta(achar("período de envio da wishlist")[0]), /^De 15 de dezembro de 2026 a 3 de janeiro de 2027\.$/);
  assert.match(resposta(achar("desistir de uma solicitação")[0]), /até 2 de janeiro de 2027/);
  assert.match(resposta(achar("desistir de uma solicitação")[0]), /exclusiva do Personal Shopper/);
  assert.match(resposta(achar("Quando acontecerão as compras da RUN IT TOUR")[0]), /1 e 2 de janeiro de 2027, em Seul/);
  const pagamentoPS = todas.find(q => q.grupo === "personal-shopper" && q.p.startsWith("Quando precisarei realizar o pagamento"));
  assert.match(resposta(pagamentoPS), /antes da visita à loja correspondente/);
  assert.ok(resposta(pagamentoPS).startsWith(REGRAS_PS.pagamento) && !/ainda em dezembro/.test(resposta(pagamentoPS)), "pagamento: em até 24h após a cotação (regra de 08/12)");
  // regras do Personal Shopper de 08/12: as mesmas frases do card da /na-coreia e do formulário
  assert.equal(resposta(achar("Quando a compra será realizada?")[0]), "A compra será realizada apenas em JANEIRO de 2027.");
  assert.equal(resposta(achar("itens com bateria")[0]), "Não serão aceitos itens com bateria.");
  assert.equal(resposta(achar("Meu pedido pode ter outras taxas?")[0]), "Sim. Seu pedido pode ter taxa da Receita Federal e frete internacional.");
  assert.ok(!todas.some(q => /ainda em dezembro/.test(resposta(q))), "nenhuma resposta fala mais em 'ainda em dezembro'");
  assert.match(resposta(achar("já tiver realizado o pagamento")[0]), /ressalvados os direitos legais do consumidor/);
  assert.match(resposta(achar("Haverá taxa de serviço")[0]), /As taxas serão informadas antes da confirmação dos pedidos/);
  assert.match(resposta(achar("O que é o Seoul Coolhunting")[0]), /Você indica, a gente explora!/);
  // as modalidades viram uma lista de 5 itens
  const modalidades = achar("Quais serão as modalidades")[0].r[0];
  assert.deepEqual(modalidades, ["Personal Shopper", "Merch & Events", "Claims ao vivo", "Pocamarket", "Seoul Coolhunting"]);
  // respostas em mais de um parágrafo
  assert.equal(achar("Posso desistir de uma solicitação")[0].r.length, 2);
  assert.equal(achar("Qual é a diferença entre o Coolhunting")[0].r.length, 2);
});

test("FAQ: busca sem acento, sem maiúsculas, com todas as palavras, em todas as categorias", () => {
  assert.equal(normalizaBusca("DESISTÊNCIA Ção"), "desistencia cao");
  const reembolso = buscarNaFaq("reembolso");
  assert.ok(reembolso.length >= 3 && new Set(reembolso.map(q => q.grupoId)).size >= 2, "acha em mais de uma categoria");
  assert.ok(reembolso.every(q => q.grupoTitulo && q.id));
  assert.ok(reembolso.some(q => q.p.includes("nem online")), "'reembolso' também acha a resposta que diz 'reembolsado'");
  assert.ok(buscarNaFaq("desistencia").some(q => q.p.includes("desistir de uma solicitação")), "sem acento acha 'desistências'");
  assert.ok(buscarNaFaq("PHOTOCARD").every(q => /photocard/i.test(`${q.p} ${resposta(q)}`)));
  const duas = buscarNaFaq("wishlist garante");
  assert.ok(duas.length >= 1 && duas.some(q => q.p === "Enviar minha wishlist garante a compra?") && duas.every(q => /wishlist/i.test(`${q.p} ${resposta(q)}`) && /garant/i.test(`${q.p} ${resposta(q)}`)), "exige todas as palavras (aceitando variações)");
  assert.ok(buscarNaFaq("wishlist zzzxxx").length === 0, "uma palavra que não existe zera o resultado");
  assert.deepEqual(buscarNaFaq("zzzxxx"), []);
  assert.deepEqual(buscarNaFaq("   "), []);
  assert.ok(buscarNaFaq("mala").some(q => q.p.includes("mala da ANTIGOM")), "olha a pergunta");
  assert.ok(buscarNaFaq("Instagram").some(q => q.p === "O que posso indicar?"), "olha a resposta");
});
