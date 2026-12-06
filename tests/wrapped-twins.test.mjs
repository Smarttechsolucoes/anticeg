// Claim Twins do Wrapped: as regras da dona do produto, com dados FICTÍCIOS (nenhuma joiner real).
import test from "node:test";
import assert from "node:assert/strict";
import { versaoDoItem, perfilDe, claimsDoAno, twinDe, comparar, participantesDeLinhas, textoDoCard, MIN_ITENS, PESOS } from "../src/wrappedTwins.js";

const L = (ceg, nome, extra = {}) => ({ ceg, nome_do_item: nome, venc_item: "2026-03-10", ...extra });
const P = (id, linhas, arroba = id) => ({ id, arroba, linhas });
// "item N": sempre o Lee Know, na CEG X, com a versão VERSAO<N>. Dois participantes com o mesmo N têm o MESMO item.
const N = (n, ceg = "X") => L(ceg, `LEE KNOW PHOTOCARD VERSAO${n}`);
const itensN = (...ns) => ns.map(n => N(n));

test("versão do item: ignora o membro, a palavra photocard e o SET (o mesmo POB em sets diferentes é a mesma versão)", () => {
  assert.equal(versaoDoItem("LEE KNOW PHOTOCARD SOUNDWAVE POB SET A"), "soundwave pob");
  assert.equal(versaoDoItem("Lee Know photocard Soundwave POB (Set B)"), "soundwave pob");
  assert.equal(versaoDoItem("Lee Know photocard Soundwave POB set 2"), "soundwave pob");
  assert.equal(versaoDoItem("HAN PHOTOCARD SOUNDWAVE POB"), "soundwave pob");
  assert.notEqual(versaoDoItem("LEE KNOW PHOTOCARD SOUNDWAVE POB"), versaoDoItem("LEE KNOW PHOTOCARD LUCKY DRAW POB"));
  assert.equal(versaoDoItem("SETUP PHOTOCARD"), "setup");        // "set" dentro de outra palavra não é set
});

test("só entra claim confirmado do ano: cancelado, 'Disponível', linha sem produto e outro ano ficam de fora", () => {
  const linhas = [
    N(1), N(2),
    L("X", "LEE KNOW PHOTOCARD CANCELADO", { status: "Cancelado" }),
    L("X", "LEE KNOW PHOTOCARD LIVRE", { nome: "Disponível" }),     // a marca "Disponível" fica na coluna nome (quem pediu)
    L("X", "Frete internacional"),
    { ...N(3), venc_item: "2025-12-20" },
  ];
  assert.deepEqual(claimsDoAno(linhas).map(l => l.nome_do_item), ["LEE KNOW PHOTOCARD VERSAO1", "LEE KNOW PHOTOCARD VERSAO2"]);
});

test("cada item conta uma vez: sets diferentes e linhas repetidas viram um item só", () => {
  const p = perfilDe(P("a", [
    L("SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB SET A"),
    L("SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB SET B"),
    L("SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB SET A"),
  ]));
  assert.equal(p.itens.size, 1);
  assert.equal(p.topMembro, "Lee Know");
});

test("mais peso: item igual > mesmo membro na mesma CEG > só o estilo (que sozinho não basta)", () => {
  const eu = P("eu", itensN(1, 2, 3));
  const igual = P("igual", itensN(1, 2, 3));
  const mesmoMembroNaCeg = P("mesmoMembro", itensN(7, 8, 9));                        // Lee Know na CEG X, mas outros itens
  const soEstilo = P("soEstilo", [1, 2, 3].map(n => L("OUTRA", `LEE KNOW PHOTOCARD V${n}`)));   // mesmo estilo, outra CEG: nenhuma coincidência real
  assert.equal(twinDe([eu, igual, mesmoMembroNaCeg, soEstilo], "eu").twin.arroba, "igual");
  assert.equal(twinDe([eu, mesmoMembroNaCeg, soEstilo], "eu").twin.arroba, "mesmoMembro");
  assert.deepEqual(twinDe([eu, soEstilo], "eu"), { estado: "misterio" });
});

test("proporção: quem dá claim em tudo não vira twin de todo mundo", () => {
  const eu = P("eu", itensN(1, 2, 3, 4));
  const parecida = P("parecida", itensN(1, 2, 3, 4));
  // o id "0tudo" ganharia qualquer desempate: se a proporção não valesse, ela seria escolhida (4 itens em comum com as duas)
  const tudo = P("0tudo", itensN(...Array.from({ length: 60 }, (_, i) => i + 1)), "tudo");   // tem os 4 itens, mas dentro de 60
  assert.equal(twinDe([eu, tudo, parecida], "eu").twin.arroba, "parecida");
  // e a "claim de tudo" também não leva as outras duas: cada uma continua com a sua parecida
  const s1 = P("s1", itensN(1, 2, 3)), t1 = P("t1", itensN(1, 2, 3, 100));
  const s2 = P("s2", itensN(20, 21, 22)), t2 = P("t2", itensN(20, 21, 22, 200));
  const todos = [s1, t1, s2, t2, tudo];
  assert.equal(twinDe(todos, "s1").twin.arroba, "t1");
  assert.equal(twinDe(todos, "s2").twin.arroba, "t2");
});

test("a nota cresce com as coincidências e usa os pesos combinados", () => {
  assert.equal(PESOS.item + PESOS.membroNaCeg + PESOS.estilo, 1);
  assert.ok(PESOS.item > PESOS.membroNaCeg && PESOS.membroNaCeg > PESOS.estilo);
  const a = perfilDe(P("a", itensN(1, 2, 3, 4)));
  const nota = ns => comparar(a, perfilDe(P("b", itensN(...ns)))).score;
  assert.ok(nota([1, 2, 3, 4]) > nota([1, 2, 3, 9]) && nota([1, 2, 3, 9]) > nota([1, 2, 8, 9]) && nota([1, 2, 8, 9]) > nota([1, 7, 8, 9]));
});

test("Twins de verdade só quando a escolha é recíproca", () => {
  // A→B; B→C; C→B (nenhum item compartilhado entre A e C)
  const A = P("A", itensN(1, 2, 3, 4)), B = P("B", itensN(1, 2, 5, 6, 7, 8)), C = P("C", itensN(5, 6, 7, 8));
  const a = twinDe([A, B, C], "A"), b = twinDe([A, B, C], "B"), c = twinDe([A, B, C], "C");
  assert.equal(a.twin.arroba, "B"); assert.equal(a.selo, null);
  assert.equal(b.twin.arroba, "C"); assert.equal(b.selo, "verdadeira");
  assert.equal(c.twin.arroba, "B"); assert.equal(c.selo, "verdadeira");
});

test("pouca informação vira mistério: sozinha, com poucos itens ou sem nenhuma coincidência real", () => {
  const muitos = P("muitos", itensN(1, 2, 3, 4));
  assert.deepEqual(twinDe([muitos], "muitos"), { estado: "misterio" });                         // ninguém para comparar
  assert.equal(MIN_ITENS, 3);
  assert.deepEqual(twinDe([muitos, P("poucos", itensN(1, 2))], "poucos"), { estado: "misterio" });   // ela tem 2 itens
  assert.deepEqual(twinDe([muitos, P("poucos", itensN(1, 2))], "muitos"), { estado: "misterio" });   // a outra tem 2 itens: fora da comparação
  const han = P("han", [1, 2, 3].map(n => L("Z", `HAN PHOTOCARD H${n}`)));
  assert.deepEqual(twinDe([muitos, han], "muitos"), { estado: "misterio" });                    // nenhuma coincidência real
  assert.deepEqual(twinDe([muitos], "nao-existe"), { estado: "misterio" });
});

test("coincidências reais: 7 photocards iguais, o membro com mais claim das duas e a mesma POB com o nome de verdade", () => {
  const membros = ["LEE KNOW", "HAN", "FELIX", "CHANGBIN", "HYUNJIN", "SEUNGMIN", "BANG CHAN"];
  const delas = (setLK) => [...membros.map(m => L("SOUNDWAVE", `${m} PHOTOCARD SOUNDWAVE POB SET A`)), L("SOUNDWAVE", `LEE KNOW PHOTOCARD SOUNDWAVE POB SET ${setLK}`)];
  const r = twinDe([P("eu", delas("B"), "@eu"), P("ela", delas("C"), "@exemplo"), P("outra", itensN(1, 2, 3), "@outra")], "eu");
  assert.equal(r.estado, "twin");
  assert.equal(r.twin.arroba, "exemplo");
  assert.deepEqual(r.coincidencias, [
    "Vocês deram claim em 7 photocards iguais.",
    "Lee Know foi o membro com mais claim das duas.",
    "E vocês ainda pegaram a mesma POB: Soundwave.",
  ]);
  assert.deepEqual(r.membros, { voce: "Lee Know", twin: "Lee Know" });
  assert.equal(r.selo, "verdadeira");
});

test("membros diferentes: a frase mostra os dois; sem item igual, usa o mesmo membro na mesma CEG (sem inventar POB)", () => {
  const eu = P("eu", [1, 2, 3].map(n => L("SOUNDWAVE", `LEE KNOW PHOTOCARD A${n}`)));
  const ela = P("ela", [...[1, 2].map(n => L("SOUNDWAVE", `HAN PHOTOCARD B${n}`)), ...[3, 4, 5].map(n => L("SOUNDWAVE", `LEE KNOW PHOTOCARD B${n}`))]);
  const r = twinDe([eu, ela], "eu");
  assert.deepEqual(r.coincidencias, ["Vocês pegaram Lee Know na mesma CEG: SOUNDWAVE.", "Lee Know foi o membro com mais claim das duas."]);
  const ele = P("ele", [1, 2, 3, 4].map(n => L("SOUNDWAVE", `HAN PHOTOCARD C${n}`)).concat(L("SOUNDWAVE", "LEE KNOW PHOTOCARD C9")));
  const r2 = twinDe([eu, ele], "eu");
  assert.ok(r2.coincidencias.includes("Seu membro com mais claim é Lee Know; o da sua twin é Han."));
  assert.ok(r2.coincidencias.every(f => !/POB/.test(f)));
});

test("card de unit com dois membros é um item só na conta dos photocards iguais", () => {
  const base = n => [L("X", "HAN & FELIX UNIT CARD VERSAO7"), L("X", "LEE KNOW PHOTOCARD VERSAO1"), L("X", "LEE KNOW PHOTOCARD VERSAO2")];
  const r = twinDe([P("a", base()), P("b", base())], "a");
  assert.equal(r.coincidencias[0], "Vocês deram claim em 3 photocards iguais.");
});

test("a resposta só leva o que a tela precisa: sem nota, sem tamanho da coleção da outra e sem as outras candidatas", () => {
  const eu = P("eu", itensN(1, 2, 3, 4), "@eu"), ela = P("ela", itensN(1, 2, 3, 5), "@ela"), terceira = P("terceira", itensN(1, 8, 9, 10), "@terceira");
  const r = twinDe([eu, ela, terceira], "eu");
  assert.deepEqual(Object.keys(r).sort(), ["coincidencias", "estado", "membros", "selo", "twin"]);
  assert.deepEqual(Object.keys(r.twin), ["arroba"]);
  const json = JSON.stringify(r);
  assert.ok(!/terceira/.test(json) && !/score|nota|itens|qtd/i.test(json));
});

test("o resultado não depende da ordem em que os participantes chegam (empate decidido pelo id)", () => {
  const eu = P("eu", itensN(1, 2, 3)), x = P("x", itensN(1, 2, 3)), y = P("y", itensN(1, 2, 3));
  const a = twinDe([eu, x, y], "eu"), b = twinDe([y, x, eu], "eu"), c = twinDe([x, eu, y], "eu");
  assert.deepEqual(a, b); assert.deepEqual(a, c);
  assert.equal(a.twin.arroba, "x");
});

test("o @ vem do cadastro atual: sem @ no começo, e a coleção é a do mesmo id mesmo se as linhas vieram de @ antigos", () => {
  // quem junta as linhas pelo cadastro (id) é o chamador; aqui as linhas de dois @ antigos já chegam no mesmo participante
  const antes = itensN(1, 2), depois = itensN(3, 4);
  const eu = P("cad-1", [...antes, ...depois], "@arroba_novo");
  const ela = P("cad-2", itensN(1, 2, 3, 4), "@exemplo");
  const r = twinDe([eu, ela], "cad-1");
  assert.equal(r.twin.arroba, "exemplo");
  assert.equal(r.coincidencias[0], "Vocês deram claim em 4 photocards iguais.");
});

test("linhas do servidor viram um participante por cadastro (caixa do cadastro não divide; @ de hoje; sem cadastro é ignorada)", () => {
  const r = (cadastro, arroba, n) => ({ cadastro, arroba, ceg: "X", nome_do_item: `LEE KNOW PHOTOCARD VERSAO${n}`, venc_item: "2026-03-10", venc_frete: null, venc_rf: null, status: null });
  const ps = participantesDeLinhas([r("ana", "@ana_nova", 1), r("ana", "@ana_nova", 2), r("ANA", "", 3), r("bia", "", 1), r("", "@fantasma", 1), null]);
  assert.deepEqual(ps.map(p => [p.id, p.arroba, p.linhas.length]), [["ana", "@ana_nova", 3], ["bia", "bia", 1]]);   // sem @ cai para o id
  assert.deepEqual(participantesDeLinhas(null), []);
  // ponta a ponta com o formato do servidor: duas pessoas com os mesmos 3 itens são twins uma da outra
  const todos = participantesDeLinhas([...[1, 2, 3].map(n => r("ana", "@ana", n)), ...[1, 2, 3].map(n => r("bia", "@bia", n))]);
  const t = twinDe(todos, "ana");
  assert.equal(t.twin.arroba, "bia"); assert.equal(t.selo, "verdadeira");
});

test("card compartilhável: o @ sai OCULTO por padrão (sempre do mesmo tamanho) e só aparece se pedido; sem twin não há card", () => {
  const twin = { estado: "twin", selo: "verdadeira", twin: { arroba: "exemplo_bem_comprido" }, membros: { voce: "Lee Know", twin: "Lee Know" },
    coincidencias: ["Vocês deram claim em 7 photocards iguais.", "Lee Know foi o membro com mais claim das duas."] };
  const oculto = textoDoCard(twin, 2026);
  assert.equal(oculto, "CLAIM TWINS · antiCEG Wrapped 2026\nMinha claim twin é @••••••\nTwins de verdade ✦\n\nVocês deram claim em 7 photocards iguais.\nLee Know foi o membro com mais claim das duas.");
  assert.ok(!/exemplo/.test(oculto));
  assert.equal(textoDoCard({ ...twin, twin: { arroba: "x" } }, 2026).split("\n")[1], oculto.split("\n")[1]);   // o tamanho do @ não dá pista
  const aberto = textoDoCard(twin, 2026, true);
  assert.ok(/Minha claim twin é @exemplo_bem_comprido\n/.test(aberto));
  assert.ok(!/Twins de verdade/.test(textoDoCard({ ...twin, selo: null }, 2026)));
  assert.equal(textoDoCard({ estado: "misterio" }, 2026), "");
  assert.equal(textoDoCard(null, 2026), "");
});
