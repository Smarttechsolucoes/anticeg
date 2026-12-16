// Testes da lógica do antiSETS (src/antisetsDados.js): valores em centavos, divisão do OT8, conferência do formulário, filtros e mensagens.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ienesDoTexto, contaDosIenes, ienes, ABAS, podeEnviarGom, dataCurta, itemDoPedido, linkDoSet, idDoLinkDoSet, textoDeCompartilhar, whatsappDoTexto, telefoneBonito, nomeDoAviso, podeAvisar, quemRecebe, avisoParaMim, mensagemDoAviso, linkDoWhatsapp, CHAVE_PEDIDO_DO_SET, centavosDoTexto, dividirIgual, linkDoMercari, conferirSet, filtrarSets, ofertaDoSet, situacaoDoSet, somaDasVagas, mensagemDoErro, reais, quandoFoi, listaDeSets, MEMBROS, ICONES,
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

test("ienesDoTexto: só número inteiro de ienes, com ou sem separador de milhar", () => {
  assert.equal(ienesDoTexto("1000"), 1000);
  assert.equal(ienesDoTexto("1.000"), 1000);
  assert.equal(ienesDoTexto("1,000"), 1000);
  assert.equal(ienesDoTexto("¥ 12.345"), 12345);
  assert.equal(ienesDoTexto("￥300"), 300);
  assert.equal(ienesDoTexto("  2 500 "), 2500);
  for (const ruim of ["", " ", "abc", "0", "-5", "12,5", "1.5", "1.00", "1000.50", "R$ 10", null, undefined]) assert.equal(ienesDoTexto(ruim), null, `"${ruim}" não é valor em ienes`);
  assert.equal(ienes(1283).replace(/\s/g, " "), "¥ 1.283");
});

test("contaDosIenes: a MESMA conta da calculadora do Mercari (¥ 1.000 → R$ 43,86)", () => {
  const c = contaDosIenes(1000);
  assert.deepEqual([c.base, c.servico, c.subtotal, c.taxa, c.totalIenes, c.centavos], [1100, 88, 1188, 95, 1283, 4386]);
  assert.equal(contaDosIenes(1814).centavos, 7631);
  assert.equal(contaDosIenes(1000, 30.75).centavos, 4172, "com o câmbio antigo (30,75) dava R$ 41,72");
  // a calculadora (src/App.jsx: calcBRL e fBRL) mostra o MESMO valor, centavo a centavo, para qualquer preço
  const fx = 1 / 29.25;
  const mostra = v => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  for (let j = 300; j <= 60000; j += 7) {
    const s = j + 100, f = Math.round(s * 0.08), cc = s + f, p = Math.round(cc * 0.08);
    assert.equal(mostra(contaDosIenes(j).centavos / 100), mostra((cc + p) * fx), `¥ ${j}`);
  }
});

const LINK = "https://jp.mercari.com/item/m12345678901";
const ot8 = (extra = {}) => ({ tipo: "ot8", nome: "HOP · Soundwave", link: LINK, ienes: "7000", meuMembro: 1, exigeFoto: true, foto: "ok", ...extra });
const linhas = (...a) => a.map(([nome, valor, meu]) => ({ nome, valor, meu: !!meu }));

test("conferirSet (OT8): o total sai dos ienes", () => {
  const ok = conferirSet(ot8());
  assert.equal(ok.erro, ""); assert.equal(ok.jpy, 7000); assert.equal(ok.cambio, 29.25); assert.equal(ok.total, 28311); assert.equal(ok.anuncio, "m12345678901"); assert.deepEqual(ok.minhas, [1]);
  assert.equal(ok.conta.totalIenes, 8281);
  assert.match(conferirSet(ot8({ link: "" })).erro, /Cole o link/);
  assert.match(conferirSet(ot8({ link: "https://google.com" })).erro, /Mercari JP/);
  assert.match(conferirSet(ot8({ nome: "   " })).erro, /nome/i);
  assert.match(conferirSet(ot8({ nome: "x".repeat(49) })).erro, /48/);
  assert.match(conferirSet(ot8({ ienes: "" })).erro, /em ienes/);
  assert.match(conferirSet(ot8({ ienes: "12,5" })).erro, /só números/i);
  assert.match(conferirSet(ot8({ ienes: "R$ 70" })).erro, /só números/i);
  assert.match(conferirSet(ot8({ ienes: "299" })).erro, /menor preço/);
  assert.match(conferirSet(ot8({ ienes: "3000001" })).erro, /até ¥/);
  assert.match(conferirSet(ot8({ ienes: "1500000" })).erro, /valor total pode ir até/, "o teto de R$ 50.000 também vale");
  assert.equal(conferirSet(ot8({ ienes: "300" })).erro, "", "¥ 300 (o menor preço do Mercari) já dá R$ 15,97: mais de R$ 1,00 por membro");
  assert.equal(conferirSet(ot8({ ienes: "300" })).total, 1597);
  assert.match(conferirSet(ot8({ meuMembro: "" })).erro, /membro/i);
  assert.match(conferirSet(ot8({ meuMembro: 9 })).erro, /membro/i);
});

test("conferirSet: a foto do anúncio é obrigatória em set novo", () => {
  assert.match(conferirSet(ot8({ foto: "buscando" })).erro, /Buscando a foto/);
  assert.match(conferirSet(ot8({ foto: "falhou" })).erro, /Anexe a foto/);
  assert.match(conferirSet(ot8({ foto: "" })).erro, /Anexe a foto/);
  assert.equal(conferirSet(ot8({ foto: "", exigeFoto: false })).erro, "", "editar sem trocar o link não pede foto nova");
});

test("conferirSet (editar): set com ienes e set antigo sem ienes", () => {
  // set com ienes: mesmo valor → mesmo câmbio e mesmo total do que está guardado, mesmo que o câmbio do site mude depois
  const mantem = conferirSet(ot8({ editando: true, exigeFoto: false, ienes: "1.000", jpyAtual: 1000, cambioAtual: 30.75, totalAtual: 4172 }));
  assert.equal(mantem.erro, ""); assert.equal(mantem.total, 4172); assert.equal(mantem.cambio, 30.75);
  const muda = conferirSet(ot8({ editando: true, exigeFoto: false, ienes: "2000", jpyAtual: 1000, cambioAtual: 30.75, totalAtual: 4172 }));
  assert.equal(muda.cambio, 29.25); assert.equal(muda.total, contaDosIenes(2000).centavos);
  // set antigo (sem ienes): ienes vazio mantém o total; digitando os ienes o total passa a sair deles
  const velho = conferirSet(ot8({ editando: true, exigeFoto: false, ienes: "", totalAtual: 32000 }));
  assert.equal(velho.erro, ""); assert.equal(velho.total, 32000); assert.equal(velho.jpy, null); assert.equal(velho.cambio, null);
  assert.equal(conferirSet(ot8({ editando: true, exigeFoto: false, ienes: "7000", totalAtual: 32000 })).total, 28311);
  assert.match(conferirSet(ot8({ ienes: "" })).erro, /em ienes/, "set novo nunca fica sem ienes");
});

test("conferirSet (variado): soma, vaga própria e vaga livre", () => {
  // ¥ 5.000 = R$ 203,38
  const v = (l, extra = {}) => ({ tipo: "variado", nome: "Variado", link: LINK, ienes: "5000", linhas: l, exigeFoto: true, foto: "ok", ...extra });
  assert.equal(contaDosIenes(5000).centavos, 20338);
  const certo = conferirSet(v(linhas(["Han + Felix", "100", true], ["Lee Know A", "50,50"], ["Lote", "52,88"])));
  assert.equal(certo.erro, ""); assert.equal(certo.total, 20338); assert.deepEqual(certo.minhas, [0]); assert.deepEqual(certo.vagas.map(x => x.valor_centavos), [10000, 5050, 5288]);
  assert.match(conferirSet(v(linhas(["a", "100", true], ["b", "50"]))).erro, /Falta distribuir R\$\s53,38/);
  assert.match(conferirSet(v(linhas(["a", "150", true], ["b", "70"]))).erro, /Passou do total em R\$\s16,62/);
  assert.match(conferirSet(v(linhas(["a", "100", true]))).erro, /ao menos 2/);
  assert.match(conferirSet(v(linhas(["a", "100"], ["b", "103,38"]))).erro, /Marque ao menos uma/);
  assert.match(conferirSet(v(linhas(["a", "100", true], ["b", "103,38", true]))).erro, /vaga livre/);
  assert.match(conferirSet(v(linhas(["", "100", true], ["b", "103,38"]))).erro, /nome/i);
  assert.match(conferirSet(v(linhas(["a", "", true], ["b", "203,38"]))).erro, /valor/i);
  assert.match(conferirSet(v(linhas(["a", "0,50", true], ["b", "202,88"]))).erro, /ao menos R\$\s1,00/);
  assert.match(conferirSet(v(Array.from({ length: 17 }, (_, i) => ["x" + i, "1", i === 0]).map(([nome, valor, meu]) => ({ nome, valor, meu })), { ienes: "5000" })).erro, /até 16/);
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
  assert.match(mensagemDoErro({ message: "valor_ienes_invalido" }), /¥\s300 a ¥\s3\.000\.000/);
  assert.match(mensagemDoErro({ message: "total_nao_confere" }), /conversão/);
  assert.match(mensagemDoErro({ message: "foto_invalida" }), /foto/i);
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

// ── enviar o pedido para a GOM ──────────────────────────────────────────────────────────────────────────────────────────
const fechado = (extra = {}) => set("g", "CLAIM TESTE", MEMBROS.map(m => [m, true]), { status: "completo", meu: true, responsavel: "ana", ...extra });

test("podeEnviarGom: só o responsável, só com o set completo e ainda não enviado", () => {
  assert.equal(podeEnviarGom(fechado()), true);
  assert.equal(podeEnviarGom(fechado({ meu: false })), false, "outra pessoa não");
  assert.equal(podeEnviarGom(fechado({ enviado_gom_em: "2026-12-15T21:40:00Z" })), false, "já enviado");
  assert.equal(podeEnviarGom(fechado({ status: "aberto" })), false, "set aberto");
  assert.equal(podeEnviarGom(fechado({ status: "encerrado" })), false, "set encerrado");
  assert.equal(podeEnviarGom({ ...fechado(), vagas: oito([2]).map(([n, r], i) => ({ ordem: i, nome: n, valor: 4000, reservada: !!r })) }), false, "com vaga livre (mesmo se o status vier errado)");
});

test("a situação 'Enviado à GOM' aparece depois que o pedido é feito no formulário do Mercari", () => {
  assert.deepEqual(situacaoDoSet(fechado()), { id: "completo", rotulo: "Completo" });
  assert.deepEqual(situacaoDoSet(fechado({ enviado_gom_em: "2026-12-15T21:40:00Z" })), { id: "enviado", rotulo: "Enviado à GOM" });
  assert.equal(dataCurta("lixo"), "");
});

test("sem fila da GOM dentro do antiSETS: as abas são só mural, meus sets e favoritos", () => {
  assert.deepEqual(ABAS.map(a => a[0]), ["mural", "meus", "favoritos"]);
  const a = fechado({ id: "a", enviado_gom_em: "2026-12-15T22:00:00Z" });
  const b = fechado({ id: "b" });
  assert.deepEqual(filtrarSets([a, b], { aba: "mural" }).map(x => x.id), ["a", "b"], "o mural não é reordenado");
});

test("itemDoPedido: o item que o formulário do Mercari recebe (link, valor em ienes e a etiqueta antiSETS)", () => {
  const s = fechado({ id: "11111111-1111-4111-8111-111111111111", nome: "  HOP ·  Soundwave ", anuncio: "m00000000001", valor_jpy: 8000 });
  assert.deepEqual(itemDoPedido(s), { nome: "antiSETS · HOP · Soundwave", link: "https://jp.mercari.com/item/m00000000001", anuncio: "m00000000001", jpy: 8000, jpyTravado: true, antiset: s.id });
  const antigo = itemDoPedido(fechado({ valor_jpy: null }));
  assert.equal(antigo.jpy, 0, "set antigo (sem ienes): a pessoa digita o valor");
  assert.equal(antigo.jpyTravado, false);
  assert.ok(itemDoPedido(fechado({ nome: "x".repeat(200) })).nome.length <= 120, "nome com limite");
  assert.equal(CHAVE_PEDIDO_DO_SET, "anticeg_antiset_pedido");
});

// ── aviso da responsável para quem deu claim ───────────────────────────────────────────────────────────────────────────
const comClaims = (extra = {}) => {
  const s = fechado({ meu: true, ...extra });
  s.vagas[0].minha = true; s.vagas[0].quem = "ana";                  // a responsável
  s.vagas[1].quem = "bia"; s.vagas[2].quem = "bia"; s.vagas[3].quem = "duda";
  for (let i = 4; i < 8; i++) s.vagas[i].quem = "eva";
  return s;
};
const aviso = { em: "2026-12-15T21:40:00Z", nome: "Ana", whatsapp: "5524999998888" };

test("whatsappDoTexto: DDD + número ganha o 55; aceita +55, espaços e traços; recusa o que não é número", () => {
  assert.equal(whatsappDoTexto("(24) 99999-8888"), "5524999998888");
  assert.equal(whatsappDoTexto("24 3333-4444"), "552433334444", "fixo (10 dígitos)");
  assert.equal(whatsappDoTexto("+55 24 99999-8888"), "5524999998888");
  assert.equal(whatsappDoTexto("5524999998888"), "5524999998888");
  assert.equal(whatsappDoTexto("+351 912 345 678"), "351912345678", "outro país, com o código");
  for (const ruim of ["", null, undefined, "abc", "12345", "999999999", "9".repeat(16)]) assert.equal(whatsappDoTexto(ruim), null, String(ruim));
});

test("telefoneBonito", () => {
  assert.equal(telefoneBonito("5524999998888"), "+55 (24) 99999-8888");
  assert.equal(telefoneBonito("552433334444"), "+55 (24) 3333-4444");
  assert.equal(telefoneBonito("351912345678"), "+351912345678");
  assert.equal(telefoneBonito(""), "");
  assert.equal(telefoneBonito(null), "");
});

test("nomeDoAviso: 1 a 60 letras, sem @ / \\ < > (igual ao banco)", () => {
  assert.equal(nomeDoAviso("  Ana   Souza "), "Ana Souza");
  for (const ruim of ["", "   ", null, "a@b", "http://x", "a\\b", "<b>x</b>", "A".repeat(61)]) assert.equal(nomeDoAviso(ruim), "", String(ruim));
  assert.equal(nomeDoAviso("A".repeat(60)).length, 60);
});

test("podeAvisar: só a responsável, só com o set completo e com claim de outra pessoa", () => {
  assert.equal(podeAvisar(comClaims()), true);
  assert.equal(podeAvisar(comClaims({ meu: false })), false, "outra pessoa não");
  assert.equal(podeAvisar(comClaims({ status: "aberto" })), false);
  assert.equal(podeAvisar(comClaims({ status: "encerrado" })), false);
  const sozinha = comClaims(); sozinha.vagas.forEach(v => { v.minha = true; });
  assert.equal(podeAvisar(sozinha), false, "ninguém para avisar");
  const livre = comClaims(); livre.vagas[7].reservada = false;
  assert.equal(podeAvisar(livre), false, "ainda tem vaga livre");
  assert.equal(podeEnviarGom(comClaims()), true, "e continua podendo fazer o pedido");
});

test("quemRecebe: as outras contas com vaga, sem repetir e sem a responsável", () => {
  assert.deepEqual(quemRecebe(comClaims()), ["bia", "duda", "eva"]);
  assert.deepEqual(quemRecebe(fechado()), [], "sem @ visível não há lista");
});

test("avisoParaMim: quem tem vaga num set completo com aviso (e não é a responsável)", () => {
  const meu = comClaims({ meu: false, aviso }); meu.vagas[0].minha = false; meu.vagas[3].minha = true;
  assert.equal(avisoParaMim(meu), true);
  assert.equal(avisoParaMim({ ...meu, aviso: null }), false, "sem aviso");
  assert.equal(avisoParaMim({ ...meu, status: "encerrado" }), false, "set encerrado: já pagou, o aviso sai");
  assert.equal(avisoParaMim({ ...meu, meu: true }), false, "a própria responsável não recebe");
  const semVaga = comClaims({ meu: false, aviso }); semVaga.vagas.forEach(v => { v.minha = false; });
  assert.equal(avisoParaMim(semVaga), false, "sem vaga no set");
});

test("mensagemDoAviso e o 'clique aqui' (WhatsApp da responsável com a conversa já começada)", () => {
  const s = comClaims({ meu: false, aviso, nome: "HOP · Soundwave", responsavel: "ana" }); s.vagas[0].minha = false; s.vagas[3].minha = true; s.vagas[3].valor = 4000;
  assert.equal(mensagemDoAviso(s), "Seu antiSET fechou! Entre em contato com a responsável Ana @ana no número +55 (24) 99999-8888 para fazer o pagamento da sua parte.");
  const url = new URL(linkDoWhatsapp(s));
  assert.equal(url.origin + url.pathname, "https://wa.me/5524999998888");
  const texto = url.searchParams.get("text");
  assert.match(texto, /^Oi, Ana! Sou do antiSET “HOP · Soundwave” e vim combinar o pagamento da minha parte \(R\$ 40,00\)\.$/);
  assert.ok(!texto.includes("\u00a0"), "sem espaço não separável");
});

test("mensagens do envio e do aviso", () => {
  assert.match(mensagemDoErro({ message: "nao_esta_completo" }), /todas as vagas/);
  assert.match(mensagemDoErro({ message: "ja_enviado" }), /já foi enviado para a GOM/);
  assert.match(mensagemDoErro({ message: "nao_enviado" }), /não tem pedido/);
  assert.match(mensagemDoErro({ message: "nome_invalido" }), /nome do set/, "no formulário do set");
  assert.match(mensagemDoErro({ message: "nome_invalido" }, "aviso"), /seu nome/);
  assert.match(mensagemDoErro({ message: "whatsapp_invalido" }, "aviso"), /DDD/);
  assert.match(mensagemDoErro({ message: "sem_claims" }, "aviso"), /Ninguém além de você/);
});

// ── compartilhar o set ──────────────────────────────────────────────────────────────────────────────────────────────────────
test("linkDoSet e idDoLinkDoSet: o link abre o antiSETS já no set; só aceita id de verdade", () => {
  const id = "3841a6e7-0000-4000-8000-000000000001";
  assert.equal(linkDoSet("https://anticeg.vercel.app", id), `https://anticeg.vercel.app/mercari/antisets?set=${id}`);
  assert.equal(linkDoSet("https://anticeg.vercel.app/", id), `https://anticeg.vercel.app/mercari/antisets?set=${id}`, "sem barra dupla");
  assert.equal(idDoLinkDoSet(`?set=${id}`), id);
  assert.equal(idDoLinkDoSet(`?x=1&set=${id.toUpperCase()}`), id, "ignora maiúsculas e outros parâmetros");
  for (const ruim of ["", "?set=", "?set=abc", "?set=1 or 1=1", `?set=${id}x`, "?outra=1", null, undefined]) assert.equal(idDoLinkDoSet(ruim), null, String(ruim));
});

test("textoDeCompartilhar: nome, quantas vagas faltam e o preço", () => {
  const dif = set("x", "  HOP ·  Soundwave ", oito([1, 2])); dif.vagas[2].valor = 5000;
  assert.equal(textoDeCompartilhar(dif), "Set “HOP · Soundwave” no antiSETS · faltam 2 vagas · a partir de R$ 40,00");
  assert.equal(textoDeCompartilhar(set("y", "Um só", oito([3]))), "Set “Um só” no antiSETS · falta 1 vaga · R$ 40,00 cada vaga");
  assert.ok(!textoDeCompartilhar(dif).includes("\u00a0"), "sem espaço não separável");
});
