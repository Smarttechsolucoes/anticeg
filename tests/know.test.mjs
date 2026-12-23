// Catálogo e configuração do formulário KNOW (src/knowDados.js). Uso: node --test tests/know.test.mjs
// Enquanto os preços estiverem EM BREVE (null), a página só informa e nenhum pedido abre. Assim que algum preço for definido, o último teste
// ("pronto para abrir pedidos") FALHA DE PROPÓSITO se ainda houver decisão pendente da dona em KNOW_PENDENCIAS.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { KNOW_PRODUTOS as P, KNOW_CFG as CFG, KNOW_COMPARAR as COMP, KNOW_PENDENCIAS, KNOW_CAMINHO, EM_BREVE } from "../src/knowDados.js";
import { FORMS_PREVENDA } from "../src/historicoPreVenda.js";

const ids = ["know-set", "know-you-nothing", "know-lofi", "know-love-fight", "know-playback"];
const opcao = p => p.opcoes[0];
const arq = nome => new URL(`../public/know/${nome}`, import.meta.url);

test("5 produtos na ordem da loja, ids únicos (o id vai gravado no pedido), cada um com uma opção; preço inteiro em R$ ou EM BREVE (null, travado)", () => {
  assert.deepEqual(P.map(p => p.id), ids);
  assert.equal(new Set(P.flatMap(p => p.opcoes.map(o => o.id))).size, 5);
  for (const p of P) {
    assert.equal(p.opcoes.length, 1, p.id);
    const o = opcao(p);
    if (o.preco == null) { if (!p.esgotado) { assert.equal(o.trava, "EM BREVE", p.id); assert.equal(o.emBreve, true, p.id); } }
    else assert.ok(Number.isInteger(o.preco) && o.preco > 0, `${p.id} sem preço inteiro em R$`);
  }
});

test("EM BREVE: a página só informa (pedido bloqueado, sem prazo nem pagamento na tela e sem dado inventado)", () => {
  if (!EM_BREVE) return;
  assert.equal(CFG.bloqueado, true);
  assert.equal(CFG.pedidosAte, undefined);
  assert.ok(P.filter(p => !p.esgotado).every(p => opcao(p).trava === "EM BREVE" && opcao(p).preco == null));
  const t = CFG.avisos.join(" ");
  assert.match(t, /preços e a abertura dos pedidos.*saem \*\*em breve/);
  assert.doesNotMatch(t, /11 de janeiro|12 de janeiro|23h59|PIX|cobrados depois/);
});

test("só o PLAYBACK está esgotado: trava, carimbo e etiqueta; os outros 4 só estão travados se faltar preço", () => {
  for (const p of P) {
    const esgotado = p.id === "know-playback";
    assert.equal(p.esgotado, esgotado, p.id);
    assert.equal(!!p.selo, esgotado, p.id);
    if (!esgotado) assert.equal(!!opcao(p).trava, opcao(p).preco == null, p.id);
  }
  assert.equal(opcao(P[4]).trava, "ESGOTADO");
});

test("fotos no projeto (nenhum link da loja), leves; cada álbum tem ficha, e o YOU/NOTHING tem as duas", () => {
  for (const p of P) {
    assert.ok(fs.existsSync(arq(p.foto)), `falta ${p.foto}`);
    assert.ok(fs.statSync(arq(p.foto)).size < 150 * 1024, `${p.foto} pesada`);
    assert.ok(p.fichas.length >= 1, `${p.id} sem ficha`);
    for (const f of p.fichas) { assert.ok(fs.existsSync(arq(f.foto)), `falta ${f.foto}`); assert.ok(fs.statSync(arq(f.foto)).size < 1000 * 1024, `${f.foto} pesada`); }
  }
  assert.deepEqual(P[0].fichas.map(f => f.foto), ["ficha-you.jpg", "ficha-nothing.jpg"]);
  assert.deepEqual(P[1].fichas.map(f => f.foto), ["ficha-you.jpg", "ficha-nothing.jpg"]);
  assert.ok(fs.existsSync(arq(CFG.capa)) && fs.statSync(arq(CFG.capa)).size < 100 * 1024);
});

test("cada card tem itens inclusos, medidas e brinde de pré-venda (do pedido da dona)", () => {
  const n = { "know-set": 8, "know-you-nothing": 8, "know-lofi": 6, "know-love-fight": 7, "know-playback": 6 };
  for (const p of P) { assert.equal(p.inclusos.length, n[p.id], p.id); assert.match(p.medidas, /^Medidas: \d/, p.id); assert.ok(p.brinde.length > 10, p.id); }
  assert.match(P[0].brinde, /2 sets de fotos impressas.*89×102/);
  assert.match(P[2].brinde, /polaroid aleatória de 2 \(72×86/);
  assert.match(P[3].brinde, /2 mini pôsteres \(110×170/);
  assert.match(P[4].brinde, /photocard holográfico/);
});

test("avisos obrigatórios por produto estão no card, antes de pedir", () => {
  assert.match(P[1].alertas.join(" "), /aleatória.*não dá para escolher.*repetidas.*SET/);
  assert.match(P[3].alertas.join(" "), /NÃO vem CD.*app FANS.*QR code.*não pode ser transferido/);
  assert.match(P[4].alertas.join(" "), /Esgotado na loja em 23\/12\/2026/);
  assert.match(P[0].avisos.join(" "), /2 versões/);
});

test("informações gerais da página (datas da loja, envio, artes provisórias, reprint, probabilidade, mudanças)", () => {
  const t = CFG.avisos.join(" ");
  for (const re of [/23\/12\/2026 a 18\/01\/2027/, /após 19\/01\/2027/, /15 dias úteis ou mais/, /provisórias/, /tracklist/i, /Estoque \*\*limitado/, /reprint\*\*, sem os itens iniciais/, /mesma probabilidade/, /composição pode mudar/]) assert.match(t, re);
});

test("o comparativo tem uma coluna por produto, na mesma ordem, e todas as linhas completas", () => {
  assert.deepEqual(COMP.colunas.map(c => c.id), ids);
  assert.ok(COMP.linhas.length >= 8);
  for (const l of COMP.linhas) assert.equal(l.valores.length, 5, l.rotulo);
  assert.equal(CFG.comparar, COMP);
  const cd = COMP.linhas.find(l => l.rotulo === "CD");
  assert.match(cd.valores[3], /NÃO vem CD/); assert.deepEqual(cd.alerta, [3]);
});

test("o arquivo que vai para o navegador não tem valor de origem, conta de preço nem link da loja", () => {
  const src = fs.readFileSync(new URL("../src/knowDados.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\busd\b|US\$|d[óo]lar|cota[çc][ãa]o|margem|imposto|taxa de compra|app\.fans/i);
  assert.doesNotMatch(src, /\bDAS\b/);
  assert.doesNotMatch(JSON.stringify([P, CFG]), /usd|dólar|cotação|margem|app\.fans/i);
});

test("formulário: tabela, fechamento no clique, aceite obrigatório, resumo, pagar agora ou depois", () => {
  assert.equal(CFG.tabela, "pedidos_know"); assert.equal(CFG.pasta, "know"); assert.equal(KNOW_CAMINHO, "/know");
  assert.equal(CFG.fechaNoClique, true); assert.equal(CFG.pagamentoAgora, true); assert.equal(CFG.cartaoComprovante, true);
  assert.match(CFG.confirmacao, /aleatória.*LOVE FIGHT não vem CD.*PLAYBACK está esgotado/);
  assert.ok(CFG.deadline instanceof Date && !Number.isNaN(CFG.deadline.getTime()));
});

test("entra em 'Meus forms' só quando a tabela existe (sem EM BREVE) e o SQL tem a mesma tabela e o mesmo prazo", () => {
  assert.equal(FORMS_PREVENDA.some(f => f.tabela === CFG.tabela), !EM_BREVE);
  const sql = fs.readFileSync(new URL("../supabase/sql/pedidos_know.sql", import.meta.url), "utf8");
  assert.ok(sql.includes(CFG.tabela));
  const [, d, h] = /timestamptz '(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})-03'/.exec(sql);
  assert.equal(CFG.deadline.getTime(), Date.parse(`${d}T${h}-03:00`));
});

test("pronto para abrir pedidos: com algum preço definido, nenhuma decisão pendente da dona (FALHA DE PROPÓSITO se houver)", () => {
  const algumPreco = P.some(p => opcao(p).preco != null);
  if (algumPreco) assert.deepEqual(KNOW_PENDENCIAS, [], "ainda pendente: " + KNOW_PENDENCIAS.join(" | "));
  else assert.ok(KNOW_PENDENCIAS.length > 0, "sem preço definido as pendências devem continuar listadas");
});
