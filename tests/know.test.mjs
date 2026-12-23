// Catálogo e configuração do formulário KNOW (src/knowDados.js). Uso: node --test tests/know.test.mjs
// Preços finais da dona (23/12): a página abre pedidos de 23/12 a 17/01. Se algum preço voltar a null, a página volta ao EM BREVE (só informa, nenhum pedido abre).
// O último teste ("pronto para abrir pedidos") FALHA DE PROPÓSITO se ainda houver decisão pendente da dona em KNOW_PENDENCIAS (hoje nenhuma).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { KNOW_PRODUTOS as P, KNOW_CFG as CFG, KNOW_COMPARAR as COMP, KNOW_PENDENCIAS, KNOW_CAMINHO, EM_BREVE } from "../src/knowDados.js";
import { FORMS_PREVENDA } from "../src/historicoPreVenda.js";

const ids = ["know-set", "know-you-nothing", "know-lofi", "know-love-fight", "know-playback"];
const opcao = p => p.opcoes[0];
const arq = nome => new URL(`../public/know/${nome}`, import.meta.url);

test("5 álbuns na ordem da loja, ids de opção únicos (o id vai gravado no pedido); o YOU/NOTHING tem 2 opções e as outras 1; preço inteiro em R$ ou EM BREVE (null, travado)", () => {
  assert.deepEqual(P.map(p => p.id), ids);
  assert.deepEqual(P.flatMap(p => p.opcoes.map(o => o.id)), ["know-set", "know-you", "know-nothing", "know-lofi", "know-love-fight", "know-playback"]);
  assert.deepEqual(P.map(p => p.opcoes.length), [1, 2, 1, 1, 1]);
  assert.deepEqual(P[1].opcoes.map(o => o.label), ["YOU VER.", "NOTHING VER."]);
  for (const p of P) for (const o of p.opcoes) {
    if (o.preco == null) { assert.equal(o.trava, "EM BREVE", o.id); assert.equal(o.emBreve, true, o.id); }
    else assert.ok(Number.isInteger(o.preco) && o.preco > 0, `${o.id} sem preço inteiro em R$`);
  }
  assert.equal(P[1].opcoes[0].preco, P[1].opcoes[1].preco, "YOU e NOTHING custam o mesmo");
});

test("YOU/NOTHING: a pessoa escolhe a versão (nada de versão aleatória no card, na confirmação nem no comparativo)", () => {
  assert.match(P[1].avisos.join(" "), /escolhe a versão: YOU, NOTHING ou 1 de cada/);
  assert.equal(P[1].botao, "ESCOLHER A VERSÃO →");
  assert.doesNotMatch(JSON.stringify([P[1].etiqueta, P[1].alertas, P[1].avisos, CFG.confirmacao, COMP.linhas.find(l => l.rotulo === "Versão")]), /versão aleatória|aleatória \(YOU/i);
  assert.match(COMP.linhas.find(l => l.rotulo === "Versão").valores[1], /escolhe/i);
});

test("preços finais em R$ (os da dona em 23/12) e pedidos abertos de 23/12 a 17/01", () => {
  const preco = Object.fromEntries(P.flatMap(p => p.opcoes.map(o => [o.id, o.preco])));
  assert.deepEqual(preco, { "know-set": 110, "know-you": 55, "know-nothing": 55, "know-lofi": 25, "know-love-fight": 110, "know-playback": 165 });
  assert.equal(EM_BREVE, false); assert.equal(CFG.bloqueado, false);
  assert.equal(CFG.deadline.getTime(), Date.parse("2027-01-18T00:00:00-03:00"), "fecha às 00h de 18/01 = depois de 17/01 às 23h59");
  assert.equal(CFG.pedidosAte, "17/01 às 23h59"); assert.equal(CFG.pagarAte, "17 de janeiro");
  assert.match(CFG.textoDepois, /até \*\*17 de janeiro\*\*/); assert.match(CFG.sucessoDepois, /até 17 de janeiro/);
  const t = CFG.avisos.join(" ");
  assert.match(t, /23 de dezembro a 17 de janeiro/); assert.match(t, /depois\*\*, até \*\*17 de janeiro/);
  assert.match(t, /Álbuns \*\*sem POB de loja\*\*\./);
  assert.match(t, /Todos são \*\*lacrados e completos\*\*\./);
  assert.doesNotMatch(t, /lacrados e completos\*\*\.\s*$|POB de loja\*\*, \*\*lacrados/, "sem POB e lacrados/completos são 2 avisos separados");
  assert.match(t, /frete \+ taxa da Receita Federal\*\*.*cobrados depois/);
  assert.doesNotMatch(t + CFG.textoDepois + CFG.sucessoDepois, /11 de janeiro|12 de janeiro|11\/01|12\/01/);
});

test("EM BREVE: a página só informa (pedido bloqueado, sem prazo nem pagamento na tela e sem dado inventado)", () => {
  if (!EM_BREVE) return;
  assert.equal(CFG.bloqueado, true);
  assert.equal(CFG.pedidosAte, undefined);
  assert.ok(P.every(p => p.opcoes.every(o => o.trava === "EM BREVE" && o.preco == null)));
  const t = CFG.avisos.join(" ");
  assert.match(t, /preços e a abertura dos pedidos.*saem \*\*em breve/);
  assert.doesNotMatch(t, /11 de janeiro|12 de janeiro|23h59|PIX|cobrados depois/);
});

test("nenhum álbum está esgotado (PLAYBACK é um álbum normal): só fica travado se faltar preço", () => {
  for (const p of P) {
    for (const o of p.opcoes) assert.equal(!!o.trava, o.preco == null, o.id);
    assert.ok(!p.selo && !p.esgotado && !/esgotad/i.test(JSON.stringify(p)), p.id);
  }
  assert.doesNotMatch(JSON.stringify(CFG), /esgotad/i);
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
  assert.match(P[3].alertas.join(" "), /NÃO vem CD.*app FANS.*QR code.*não pode ser transferido/);
  assert.match(P[0].avisos.join(" "), /2 versões/);
});

test("informações gerais da página: datas, sem POB, lacrados e completos, frete + taxa; os avisos que a dona mandou tirar (23/12) não voltam", () => {
  const t = CFG.avisos.join(" ");
  for (const re of [EM_BREVE ? /23\/12\/2026 a 18\/01\/2027/ : /23 de dezembro a 17 de janeiro/, /sem POB de loja/, /lacrados e completos/]) assert.match(t, re);
  assert.doesNotMatch(t, /após 19\/01\/2027|15 dias úteis|data de envio internacional|provisórias|tracklist|Estoque|reprint|mesma probabilidade|composição pode mudar/i);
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
  assert.match(CFG.confirmacao, /LOVE FIGHT não vem CD.*aleatórios/);
  assert.equal(CFG.colunas, 2, "os álbuns ficam lado a lado, em 2 colunas");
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
  const algumPreco = P.some(p => p.opcoes.some(o => o.preco != null));
  if (algumPreco) assert.deepEqual(KNOW_PENDENCIAS, [], "ainda pendente: " + KNOW_PENDENCIAS.join(" | "));
  else assert.ok(KNOW_PENDENCIAS.length > 0, "sem preço definido as pendências devem continuar listadas");
});
