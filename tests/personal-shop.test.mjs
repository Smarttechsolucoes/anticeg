// Regras do formulário PERSONAL SHOPPER · COREIA (src/personalShopDados.js): janela de envio, validação e o pedido que vai ao banco. Rodar:  node --test tests/personal-shop.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { FORMS_PREVENDA, normalizarPedido, filtroDoDono } from "../src/historicoPreVenda.js";
import { FAQ_GRUPOS } from "../src/naCoreiaFaq.js";
import { NA_COREIA_ITENS, CAMINHO_NA_COREIA, ehCaminho, linkCompleto, situacaoDoItem, periodoCurto, EXPLORAR, LINHA_DO_TEMPO, linhaDoTempo, rotuloDias, rotuloCurtoDoItem, ACOMPANHE } from "../src/naCoreia.js";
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
  assert.ok(ehCaminho("/ANTIRESGATE", "/antiresgate") && ehCaminho("/Antiresgate/", "/antiresgate") && ehCaminho("/Na-Coreia/Personal-Shop/", "/na-coreia/personal-shop") && !ehCaminho("/ANTIRESGATEX", "/antiresgate"), "maiúsculas/minúsculas no endereço não importam");
  assert.equal(linkCompleto("/na-coreia/personal-shop"), "https://anticeg.vercel.app/na-coreia/personal-shop");
  const ps = NA_COREIA_ITENS.find(i => i.id === "personal-shop");
  assert.equal(ps.caminho, "/na-coreia/personal-shop"); assert.equal(ps.abaAdmin, "coreia-personal-shop");
  assert.deepEqual(situacaoDoItem(ps, new Date("2026-12-10T12:00:00-03:00")), { chave: "embreve", rotulo: "EM BREVE · abre 15/12" });
  assert.deepEqual(situacaoDoItem(ps, new Date("2026-12-20T12:00:00-03:00")), { chave: "aberto", rotulo: "ABERTO · até 03/01" });
  assert.deepEqual(situacaoDoItem(ps, new Date("2027-01-05T12:00:00-03:00")), { chave: "encerrado", rotulo: "ENCERRADO" });
  assert.equal(new Set(NA_COREIA_ITENS.map(i => i.id)).size, NA_COREIA_ITENS.length, "ids únicos");
});

test("Na Coreia: abas de 'O que vem por aí' (iguais às modalidades da FAQ, textos e vínculo com os itens abertos)", () => {
  const ps = NA_COREIA_ITENS.find(i => i.id === "personal-shop");
  assert.equal(periodoCurto(ps.cfg), "15 dez a 3 jan");
  assert.deepEqual(EXPLORAR.map(e => e.titulo), ["Personal Shopper", "Merch & Events", "Claims ao vivo", "Pocamarket", "Seoul Coolhunting"]);
  // as abas têm os mesmos nomes, na mesma ordem, da lista "Quais serão as modalidades do projeto?" da FAQ
  const modalidades = FAQ_GRUPOS.find(g => g.id === "sobre").perguntas.find(q => q.p.startsWith("Quais serão as modalidades")).r[0];
  assert.deepEqual(EXPLORAR.map(e => e.titulo), modalidades, "abas e FAQ falam das mesmas modalidades");
  assert.equal(new Set(EXPLORAR.map(e => e.id)).size, EXPLORAR.length, "ids únicos (são a chave do React e do foco do teclado)");
  // toda aba que aponta para um item precisa apontar para um item que existe (senão viraria "em breve" sem querer); e todo item aberto tem aba
  for (const e of EXPLORAR) { if (e.item) assert.ok(NA_COREIA_ITENS.some(i => i.id === e.item), `item inexistente: ${e.item}`); else assert.ok(e.quando, `aba sem situação: ${e.titulo}`); }
  assert.ok(NA_COREIA_ITENS.every(i => EXPLORAR.some(e => e.item === i.id)), "todo item aberto aparece nas abas");
  const por = id => EXPLORAR.find(e => e.id === id);
  assert.match(por("merch-events").resumo, /Encomendas antecipadas de merchs e produtos de shows, eventos, pop-ups e lançamentos/);
  assert.deepEqual(por("merch-events").paradas, { titulo: "Primeira parada:", itens: [
    { nome: "Winter Village Pop-up Offline", quando: "31/12", obs: "pedidos encerrados", href: "/na-coreia/winter-village-offline" },
    { nome: "RUN IT TOUR Offline", quando: "01/01 e 02/01", obs: "formulário em breve" },
  ] }, "Merch & Events: primeira parada (texto dela, 08/12)");
  assert.equal(por("merch-events").quando, "Em breve", "continua 'em breve' (ainda sem formulário)");
  assert.match(por("claims").resumo, /Achadinhos diretamente das lojas/);
  assert.match(por("pocamarket").resumo, /vendedores participantes dos eventos presenciais do Pocamarket/);
  assert.match(por("coolhunting").resumo, /lugares para ir, lojas para visitar e lugares para gastar em Seoul/);
  assert.match(por("coolhunting").resumo, /descobertas da anticomu na Coreia!$/);
  assert.equal(por("coolhunting").tags, undefined, "a aba do Seoul Coolhunting não tem etiquetas");
  assert.ok(!EXPLORAR.some(e => /Cool Hunting|Poca Market Shop|Photocards especiais/.test(e.titulo)), "nomes antigos das abas saíram");
  // card do Personal Shopper (texto dela, 08/12): período e limite vêm da configuração; compra em janeiro, pagamento em 24h após a cotação
  assert.equal(por("personal-shop").resumo, "Monte sua wishlist de K-\u2060beauty, K-\u2060pop e coisinhas variadas. Sem pagamento nesta etapa.");
  const passos = por("personal-shop").passos(ps.cfg);
  assert.deepEqual(passos, [
    "Monte a wishlist: cada produto com foto, quantidade e, se tiver, o link.",
    `Envie de 15 dez a 3 jan, com até ${ps.cfg.maxItens} produtos por pessoa.`,
    "A compra será realizada apenas em JANEIRO de 2027.",
    "O pagamento dos itens solicitados deve ser feito APÓS o envio da cotação, em até 24h. Caso contrário, será cancelado.",
    "Seu pedido pode ter taxa da Receita Federal e frete internacional.",
    "Não serão aceitos itens com bateria.",
  ]);
  assert.ok(!/início de janeiro/.test(passos.join(" ")), "o painel não diz 'início de janeiro'");
  assert.ok(ACOMPANHE.length);
});

test("Na Coreia: linha do tempo (passado / agora / próximo / futuro) e rótulos de dias", () => {
  const est = d => linhaDoTempo(new Date(d)).map(m => m.estado).join();
  assert.equal(LINHA_DO_TEMPO.length, 4);
  assert.deepEqual(LINHA_DO_TEMPO.map(m => m.quando), ["15 DEZ", "31 DEZ", "01–02 JAN", "3 JAN"]);
  assert.deepEqual(LINHA_DO_TEMPO.map(m => m.titulo), ["Personal Shopper abre", "Winter Village Pop-up", "RUN IT TOUR — SEOUL 🇰🇷", "Personal Shopper fecha"]);
  assert.equal(LINHA_DO_TEMPO[1].texto, "Compra presencial.");
  assert.ok(LINHA_DO_TEMPO.every((m, i) => i === 0 || LINHA_DO_TEMPO[i - 1].de < m.de), "marcos em ordem de data");
  assert.equal(est("2026-12-10T12:00:00-03:00"), "proximo,futuro,futuro,futuro");
  assert.equal(est("2026-12-20T12:00:00-03:00"), "passado,proximo,futuro,futuro");
  assert.equal(est("2026-12-31T12:00:00-03:00"), "passado,agora,proximo,futuro", "no dia 31/12: o Winter Village acontece e o RUN IT TOUR é o próximo");
  assert.equal(est("2027-01-01T12:00:00-03:00"), "passado,passado,agora,proximo", "durante o RUN IT TOUR: o tour acontece e o fechamento é o próximo");
  assert.equal(est("2027-01-03T12:00:00-03:00"), "passado,passado,passado,proximo");
  assert.equal(est("2027-01-05T12:00:00-03:00"), "passado,passado,passado,passado");
  assert.equal(linhaDoTempo(new Date("2026-12-10T12:00:00-03:00"))[0].faltam, "EM 5 DIAS");
  assert.equal(linhaDoTempo(new Date("2026-12-20T12:00:00-03:00"))[1].faltam, "EM 11 DIAS");
  // pelos dias do calendário de Brasília, não pelas horas
  const alvo = new Date("2026-12-15T00:00:00-03:00");
  assert.equal(rotuloDias(alvo, new Date("2026-12-14T23:30:00-03:00")), "AMANHÃ");
  assert.equal(rotuloDias(alvo, new Date("2026-12-15T08:00:00-03:00")), "HOJE");
  assert.equal(rotuloDias(alvo, new Date("2026-12-10T12:00:00-03:00")), "EM 5 DIAS");
});

test("Na Coreia: rótulo curto da situação na aba (abre / aberto / encerrado)", () => {
  const ps = NA_COREIA_ITENS.find(i => i.id === "personal-shop");
  const antes = new Date("2026-12-10T12:00:00-03:00"), durante = new Date("2026-12-20T12:00:00-03:00"), depois = new Date("2027-01-05T12:00:00-03:00");
  assert.deepEqual([antes, durante, depois].map(d => rotuloCurtoDoItem(ps, d)), ["Abre 15/12", "Aberto", "Encerrado"]);
});
