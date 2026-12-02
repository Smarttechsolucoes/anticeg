// Regras puras da reconciliação de linhas sem dono (scripts/reconciliar-dono.js): quando adotar, quando mandar para revisão manual. Rodar: node --test tests/reconciliar-dono.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { reconciliarSemDono, classeDaRetida, semDono, donoVazio, ehMarcador } from "../scripts/reconciliar-dono.js";

const linha = (extra = {}) => ({ indice: 0, idLinha: "A-1", ceg: "CEG", item: "Item", cog: "ana", via: "twitter", conflito: false, email: "", preco: 10, ...extra });
const banco = (extra = {}) => ({ id: 1, id_linha: "A-1", ceg: "CEG", nome_do_item: "Item", cog: null, valor_item: 10, ...extra });
const rodar = (l, b, opcoes = {}) => reconciliarSemDono(Array.isArray(l) ? l : [l], Array.isArray(b) ? b : [b], { codigosPlanilha: new Map([["A-1", 1]]), ...opcoes });

test("semDono: nulo, vazio, erro de fórmula e os marcadores da planilha são 'sem dono'; um @ qualquer não é", () => {
  for (const v of [null, undefined, "", "  ", "#N/A", "#REF!"]) { assert.equal(semDono(v), true, String(v)); assert.equal(donoVazio(v), true, String(v)); }
  for (const v of ["disponivel", "disponível", "Disponível ", "sem dono", "Claim com erro"]) { assert.equal(semDono(v), true, v); assert.equal(ehMarcador(v), true, v); assert.equal(donoVazio(v), false, v); }
  for (const v of ["ana", "_outraconta", "disponivel_ana", "arrobavelho"]) { assert.equal(semDono(v), false, v); assert.equal(ehMarcador(v), false, v); }
});

test("marcador ('disponível') como dono no BANCO conta como sem comprador: a linha é adotada pelo código único (caso da Dani, DICO-ITE-9101)", () => {
  const r = rodar(linha({ cog: "compradora" }), banco({ cog: "disponível" }));
  assert.equal(r.adocoes.size, 1); assert.equal(r.adocoes.get(0).id, 1); assert.equal(r.revisao.length, 0);
  assert.equal(r.totalMarcador, 1); assert.equal(r.totalSemDono, 0);
});

test("marcador no banco com código repetido, item ou preço diferentes NÃO é adotado (mesmas regras do dono vazio)", () => {
  assert.equal(rodar(linha(), [banco({ cog: "disponivel" }), banco({ id: 2, cog: "disponivel" })]).adocoes.size, 0);
  assert.equal(rodar(linha({ item: "Outro" }), banco({ cog: "disponivel" })).revisao[0].motivo, "item_diferente");
  assert.equal(rodar(linha({ preco: 99 }), banco({ cog: "disponivel" })).revisao[0].motivo, "preco_diferente");
});

test("marcador como dono na PLANILHA ('disponível', 'sem dono', 'claim com erro') nunca vira dono: revisão manual", () => {
  for (const m of ["disponível", "sem dono", "claim com erro"]) {
    const r = rodar(linha({ cog: m, via: "twitter" }), banco());
    assert.equal(r.adocoes.size, 0, m); assert.equal(r.revisao[0].motivo, "dono_marcador_na_planilha", m);
  }
});

test("@ 'novo' (twitter do cadastro escrito diferente do @ da planilha) vale quando já existe cadastro com esse cog; sem cadastro continua em revisão", () => {
  assert.equal(rodar(linha({ via: "novo", cadastroExiste: true }), banco()).adocoes.size, 1);
  assert.equal(rodar(linha({ via: "novo", cadastroExiste: false }), banco()).revisao[0].motivo, "dono_sem_cadastro");
});

test("levantamento de TROCAS DE DONO: mesmo código, dono real diferente na planilha — nada é adotado e o par é contado (troca de @ feita direto na planilha)", () => {
  const ls = [1, 2, 3].map(i => linha({ indice: i, idLinha: "S-" + i, cog: "_arrobanovo" }));
  const bs = [1, 2, 3].map(i => banco({ id: 10 + i, id_linha: "S-" + i, cog: "arrobavelho" }));
  const r = reconciliarSemDono(ls, bs, { codigosPlanilha: new Map([["S-1", 1], ["S-2", 1], ["S-3", 1]]) });
  assert.equal(r.adocoes.size, 0); assert.equal(r.revisao.length, 0);
  assert.equal(r.trocasDeDono.length, 1);
  assert.deepEqual([r.trocasDeDono[0].de, r.trocasDeDono[0].para, r.trocasDeDono[0].ids], ["arrobavelho", "_arrobanovo", [11, 12, 13]]);
  // código repetido na planilha, planilha com marcador ou mesmo dono (só maiúsculas) não entram no levantamento
  assert.equal(reconciliarSemDono([linha({ cog: "bia" })], [banco({ cog: "ana" })], { codigosPlanilha: new Map([["A-1", 2]]) }).trocasDeDono.length, 0);
  assert.equal(reconciliarSemDono([linha({ cog: "disponível" })], [banco({ cog: "ana" })], { codigosPlanilha: new Map([["A-1", 1]]) }).trocasDeDono.length, 0);
  assert.equal(reconciliarSemDono([linha({ cog: "ana" })], [banco({ cog: "Ana" })], { codigosPlanilha: new Map([["A-1", 1]]) }).trocasDeDono.length, 0);
});

test("adota quando todas as evidências batem (código único, cadastro existente, mesmo item, preço e e-mail coerentes)", () => {
  const r = rodar(linha({ email: "ana@x.com" }), banco(), { emailDoCog: new Map([["ana", "ANA@x.com"]]) });
  assert.equal(r.adocoes.size, 1); assert.equal(r.adocoes.get(0).id, 1); assert.ok(r.reivindicados.has(1)); assert.equal(r.revisao.length, 0);
});

test("preencher dono VAZIO só; linha do banco que já tem dono NUNCA é adotada (nem vai para revisão por esta etapa)", () => {
  const r = rodar(linha(), banco({ cog: "bia" }));
  assert.equal(r.adocoes.size, 0); assert.equal(r.revisao.length, 0); assert.equal(r.totalSemDono, 0);
});

test("nome do banco '#N/A' não impede a adoção, e preço zero no banco só passa quando a planilha NÃO traz valor (adotar não pode mudar o que é cobrado)", () => {
  assert.equal(rodar(linha({ preco: 0 }), banco({ nome: "#N/A", cog: "#N/A", valor_item: 0 })).adocoes.size, 1, "banco 0 e planilha sem valor: nada muda no valor");
  assert.equal(rodar(linha(), banco({ nome: "#N/A", cog: "#N/A", valor_item: 10 })).adocoes.size, 1, "mesmo valor dos dois lados");
  const r = rodar(linha(), banco({ nome: "#N/A", cog: "#N/A", valor_item: 0 }));
  assert.equal(r.adocoes.size, 0); assert.deepEqual(r.revisao.map(x => x.motivo), ["valor_mudaria"], "banco 0/desconhecido e planilha com preço: a adoção mudaria o valor");
});

test("REGRA: adoção que também mudaria o CEG ou um valor (item, frete, RF) vai para revisão manual, sem adotar nada", () => {
  for (const [nome, l, b, motivo] of [
    ["CEG diferente", linha({ ceg: "SUIATSU ALBUM" }), banco({ ceg: "Marie Claire Felix" }), "ceg_mudaria"],
    ["CEG só com maiúsculas diferentes (o sync trocaria o texto)", linha({ ceg: "CEG" }), banco({ ceg: "ceg" }), "ceg_mudaria"],
    ["CEG vazio no banco e preenchido na planilha", linha({ ceg: "CEG" }), banco({ ceg: null }), "ceg_mudaria"],
    ["item: banco 0 e planilha com preço", linha({ preco: 250 }), banco({ valor_item: 0 }), "valor_mudaria"],
    ["item: banco sem valor (null) e planilha com preço", linha({ preco: 6 }), banco({ valor_item: null }), "valor_mudaria"],
    ["item: os dois conhecem e diferem", linha({ preco: 99 }), banco({ valor_item: 10 }), "preco_diferente"],
    ["frete: banco 0 e planilha com frete", linha({ frete: 30 }), banco({ frete_inter: 0 }), "valor_mudaria"],
    ["frete: os dois conhecem e diferem", linha({ frete: 30 }), banco({ frete_inter: 25 }), "valor_mudaria"],
    ["RF: banco 0 e planilha com RF", linha({ rf: 12.5 }), banco({ taxa_rf: 0 }), "valor_mudaria"],
  ]) {
    const r = rodar(l, b);
    assert.equal(r.adocoes.size, 0, nome); assert.equal(r.reivindicados.size, 0, nome); assert.deepEqual(r.revisao.map(x => x.motivo), [motivo], nome);
  }
});

test("REGRA: sem mudança de CEG nem de valor a adoção segue (inclusive com frete/RF iguais, planilha sem frete/RF, marcador como dono)", () => {
  assert.equal(rodar(linha({ frete: 30, rf: 12.5 }), banco({ frete_inter: 30, taxa_rf: 12.5 })).adocoes.size, 1, "frete e RF iguais");
  assert.equal(rodar(linha({ frete: 0, rf: 0 }), banco({ frete_inter: 30, taxa_rf: 12.5 })).adocoes.size, 1, "planilha sem frete/RF não apaga nem muda");
  assert.equal(rodar(linha({ preco: 15.004 }), banco({ valor_item: 15 })).adocoes.size, 1, "diferença menor que 1 centavo não conta");
  assert.equal(rodar(linha({ cog: "compradora" }), banco({ cog: "disponível" })).adocoes.size, 1, "caso da Dani: marcador como dono, mesmo CEG e valor");
  assert.equal(rodar(linha({ ceg: "  CEG " }), banco({ ceg: "CEG" })).adocoes.size, 1, "espaços nas pontas não contam como CEG diferente");
});

for (const [nome, l, b, opcoes, motivo] of [
  ["código repetido na planilha", linha(), banco(), { codigosPlanilha: new Map([["A-1", 2]]) }, "codigo_repetido_na_planilha"],
  ["código repetido no banco (todas sem dono)", linha(), [banco(), banco({ id: 2 })], {}, "codigo_repetido_no_banco"],
  ["código também em linha com dono", linha(), [banco(), banco({ id: 2, cog: "dona" })], {}, "codigo_tambem_em_linha_com_dono"],
  ["@ em conflito entre cadastros", linha({ conflito: true, cog: null }), banco(), {}, "arroba_em_conflito"],
  ["planilha também sem dono", linha({ cog: "" }), banco(), {}, "planilha_sem_dono"],
  ["@ sem cadastro (pessoa nova que ainda não existe no site)", linha({ cog: "pessoa_sem_cadastro", via: "novo" }), banco(), {}, "dono_sem_cadastro"],
  ["item diferente", linha({ item: "Outro" }), banco(), {}, "item_diferente"],
  ["preço diferente", linha({ preco: 99 }), banco(), {}, "preco_diferente"],
  ["e-mail contradiz o cadastro", linha({ email: "outro@x.com" }), banco(), { emailDoCog: new Map([["ana", "ana@x.com"]]) }, "email_diferente_do_cadastro"],
]) test(`revisão manual, sem adotar: ${nome}`, () => {
  const r = rodar(l, b, opcoes);
  assert.equal(r.adocoes.size, 0); assert.equal(r.reivindicados.size, 0);
  assert.deepEqual(r.revisao.map(x => x.motivo), [motivo]);
});

test("a ORDEM das linhas não decide nada: cada linha é adotada pelo seu código", () => {
  const ls = [linha({ indice: 0, idLinha: "A-3" }), linha({ indice: 1, idLinha: "A-1" }), linha({ indice: 2, idLinha: "A-2" })];
  const bs = [banco({ id: 1, id_linha: "A-1" }), banco({ id: 2, id_linha: "A-2" }), banco({ id: 3, id_linha: "A-3" })];
  const r = reconciliarSemDono(ls, bs, { codigosPlanilha: new Map([["A-1", 1], ["A-2", 1], ["A-3", 1]]) });
  assert.deepEqual([...r.adocoes].map(([i, e]) => [i, e.id]), [[0, 3], [1, 1], [2, 2]]);
});

test("linha sem dono que ninguém adota aparece como 'sem correspondência' com o motivo", () => {
  const r = reconciliarSemDono([], [banco({ id: 10, id_linha: null }), banco({ id: 11, id_linha: "Z-9" }), banco({ id: 12, id_linha: "A-1" })], { codigosPlanilha: new Map([["A-1", 1]]) });
  assert.deepEqual(r.semCorrespondencia.map(x => [x.id, x.motivo]), [[10, "sem_codigo"], [11, "codigo_nao_esta_na_planilha"], [12, "sem_correspondencia"]]);
});

test("classe das retidas: código repetido, dono vazio não adotado, dono diferente, compra nova", () => {
  const c = e => classeDaRetida({ codigo: "A-1", qtdCodigoNaPlanilha: 1, relacionadas: [], donoDaLinha: "ana", ...e });
  assert.match(c({ qtdCodigoNaPlanilha: 2 }), /código repetido na planilha/);
  assert.match(c({ relacionadas: [banco({ id: 1 }), banco({ id: 2 })] }), /código repetido no banco/);
  assert.match(c({ relacionadas: [banco()] }), /sem dono não adotada/);
  assert.match(c({ relacionadas: [banco({ cog: "bia" })] }), /OUTRO dono/);
  assert.match(c({ codigo: null, relacionadas: [banco({ cog: "bia", id_linha: null })] }), /compra nova ou troca de dono/);
});
