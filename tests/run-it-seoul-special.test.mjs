// Catálogo e configuração do formulário RUN IT SEOUL SPECIAL (src/runItSeoulSpecialDados.js). Uso: node --test tests/run-it-seoul-special.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { RUN_IT_SEOUL_PRODUTOS as P, RUN_IT_SEOUL_CFG as CFG, RUN_IT_SEOUL_FAIXA as FAIXA, TIPOS } from "../src/runItSeoulSpecialDados.js";
import { FORMS_PREVENDA } from "../src/historicoPreVenda.js";

const opcoes = P.flatMap(p => p.opcoes.map(o => ({ ...o, nome: p.nome })));
const doProduto = nome => P.find(p => p.nome === nome);

test("6 produtos e 35 opções, ids únicos (o id vai gravado no pedido)", () => {
  assert.equal(P.length, 6);
  assert.equal(opcoes.length, 35);
  assert.equal(new Set(opcoes.map(o => o.id)).size, 35);
  assert.deepEqual(P.map(p => p.opcoes.length), [2, 1, 8, 8, 8, 8]);
  assert.equal(TIPOS.length, 8);
});

test("preços decididos pela dona em 26/12 (só reais)", () => {
  const preco = nome => [...new Set(doProduto(nome).opcoes.map(o => o.preco))];
  assert.deepEqual(preco("LONG SLEEVE"), [260]);
  assert.deepEqual(doProduto("LONG SLEEVE").opcoes.map(o => o.label), ["Branca", "Preta"]);
  assert.deepEqual(preco("SECRET ACRYLIC KEYRING"), [60]);
  assert.deepEqual(preco("IMAGE PICKET"), [55]);
  assert.deepEqual(preco("CARD HOLDER KEYRING"), [130]);
  assert.deepEqual(preco("PHOTOCARD (sem o holder keyring)"), [80]);
  assert.deepEqual(preco("HOLDER KEYRING (sem o photocard)"), [50]);
  assert.equal(80 + 50, 130, "o set custa o mesmo que o photocard e o holder avulsos");
  assert.deepEqual(FAIXA, { min: 50, max: 260 });
});

test("os 8 tipos aparecem nos 4 produtos de 8 opções, na mesma ordem", () => {
  for (const nome of ["IMAGE PICKET", "CARD HOLDER KEYRING", "PHOTOCARD (sem o holder keyring)", "HOLDER KEYRING (sem o photocard)"]) {
    assert.deepEqual(doProduto(nome).opcoes.map(o => o.label), TIPOS, nome);
  }
});

test("quantidades limitadas só nos avulsos; o secret é aleatório", () => {
  assert.match(doProduto("PHOTOCARD (sem o holder keyring)").avisos.join(" "), /limitadas/);
  assert.match(doProduto("HOLDER KEYRING (sem o photocard)").avisos.join(" "), /limitadas/);
  assert.match(doProduto("SECRET ACRYLIC KEYRING").avisos.join(" "), /Aleatório: 1 de 16/);
  assert.equal(doProduto("IMAGE PICKET").avisos, undefined);
});

test("fotos no projeto (nenhum link da loja) e leves", () => {
  for (const p of P) {
    const arq = new URL(`../public/run-it-seoul-special/${p.foto}`, import.meta.url);
    assert.ok(fs.existsSync(arq), `falta ${p.foto}`);
    assert.ok(fs.statSync(arq).size < 200 * 1024, `${p.foto} pesada`);
  }
  assert.deepEqual([...new Set(P.map(p => p.foto))].sort(), ["holder-set.jpg", "image-picket.jpg", "long-sleeve.jpg", "secret-acrylic-keyring.jpg"]);
});

test("o arquivo que vai para o navegador não tem preço de origem, câmbio, margem nem link da loja", () => {
  const src = fs.readFileSync(new URL("../src/runItSeoulSpecialDados.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /krw|₩|\bwon\b|c[âa]mbio|margem|cota[çc][ãa]o/i);
  assert.doesNotMatch(src, /https?:\/\/(?!chat\.whatsapp\.com)/i, "nenhum link de loja");
});

test("prazos, avisos da dona e aceite; sem POB", () => {
  assert.equal(CFG.deadline.getTime(), Date.parse("2027-01-01T00:00:00-03:00"));
  assert.equal(CFG.pedidosAte, "31/12 às 23h59");
  assert.equal(CFG.pagarAte, "01 de janeiro");
  assert.equal(CFG.fechaNoClique, true);
  assert.equal(CFG.pagamentoAgora, true);
  assert.equal(CFG.grupoWhatsapp, "https://chat.whatsapp.com/Icmz2dqOODyCTeDKPdSocL", "grupo do evento, não o geral");
  assert.equal(CFG.cartaoComprovante, true);
  const texto = CFG.avisos.join(" ");
  assert.match(texto, /Compra \*\*presencial\*\* na RUN IT SEOUL/);
  assert.match(texto, /Pagamento \*\*agora\*\* \(PIX ou cartão, com comprovante\) ou \*\*depois\*\*, até \*\*01 de janeiro\*\*/);
  assert.match(texto, /\*\*NÃO\*\* acompanha POB benefit!/);
  assert.match(texto, /Envio internacional previsto para \*\*fevereiro\*\*/);
  assert.equal(CFG.confirmacao, "Estou ciente que:");
  assert.deepEqual(CFG.confirmacaoItens, [
    "a compra é presencial na RUN IT SEOUL.",
    "não acompanha POB benefit.",
    "o item secret é aleatório (não dá para escolher).",
    "photocard e holder keyring avulsos têm quantidades limitadas.",
  ]);
  assert.match(texto, /Envio internacional previsto/, "o envio em fevereiro segue nos avisos do topo");
});

test("dois produtos por linha e os avulsos sob o título ITENS SOLTOS", () => {
  assert.equal(CFG.colunas, 2);
  assert.equal(CFG.secoesEmTitulos, true);
  const comTitulo = P.filter(p => p.secao).map(p => [p.nome, p.secao]);
  assert.deepEqual(comTitulo, [["PHOTOCARD (sem o holder keyring)", "ITENS SOLTOS"], ["HOLDER KEYRING (sem o photocard)", "ITENS SOLTOS"]]);
  // os avulsos ficam juntos no fim: o título aparece uma vez só, antes deles
  assert.deepEqual(P.map(p => !!p.secao), [false, false, false, false, true, true]);
});

test("aparece em 'Meus forms' e no SQL com a mesma tabela", () => {
  assert.ok(FORMS_PREVENDA.some(f => f.tabela === CFG.tabela));
  assert.ok(fs.readFileSync(new URL("../supabase/sql/pedidos_run_it_seoul_special.sql", import.meta.url), "utf8").includes(CFG.tabela));
});
