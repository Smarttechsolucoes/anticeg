// Regras da tela do mural SEOUL COOLHUNTING (src/coolhuntingDados.js) e coerência com o SQL da tabela.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  COOLHUNTING_CFG, CORES_POSTIT, COR_PADRAO, corDoPostit, limparTexto, tamanhoDoTexto, validarPostit,
  inclinacao, arrobaDoPostit, quandoFoiColado, mensagemDoErro,
  FONTES_POSTIT, FONTE_PADRAO, fonteDoPostit, normalizarLink, dominioDoLink, ordenarMural,
} from "../src/coolhuntingDados.js";
import { NA_COREIA_ITENS, EXPLORAR, situacaoDoItem, rotuloCurtoDoItem } from "../src/naCoreia.js";

const SQL = fs.readFileSync(new URL("../supabase/sql/coolhunting_postits.sql", import.meta.url), "utf8");
const SQL2 = fs.readFileSync(new URL("../supabase/sql/coolhunting_fontes_link_curtidas.sql", import.meta.url), "utf8");

test("Coolhunting: cores, tamanho e limite são os mesmos do banco", () => {
  const cores = /cor in \(([^)]*)\)/.exec(SQL)[1].match(/'([a-z]+)'/g).map(s => s.slice(1, -1));
  assert.deepEqual(CORES_POSTIT.map(c => c.id), cores);
  assert.match(SQL, new RegExp(`char_length\\(texto\\) between ${COOLHUNTING_CFG.textoMin} and ${COOLHUNTING_CFG.textoMax}`));
  assert.match(SQL, new RegExp(`>= ${COOLHUNTING_CFG.porDia} then`));
  assert.match(SQL, new RegExp(`create table public\\.${COOLHUNTING_CFG.tabela} `));
  assert.match(SQL, /grant insert \(texto, cor\)/, "o site só preenche texto e cor");
  assert.equal(new Set(CORES_POSTIT.map(c => c.fundo)).size, CORES_POSTIT.length, "cores diferentes");
  assert.equal(COR_PADRAO, "amarelo");
  assert.equal(corDoPostit("nao-existe").id, "amarelo");
});

test("Coolhunting: texto limpo e contado como o banco conta", () => {
  assert.equal(limparTexto("  Café   Onion \n\n em Seongsu "), "Café Onion em Seongsu");
  assert.equal(limparTexto(null), "");
  assert.equal(tamanhoDoTexto("성수동 ☕"), 5, "hangul e emoji contam 1 cada");
  assert.equal(tamanhoDoTexto("   "), 0);
});

test("Coolhunting: validação antes de colar", () => {
  assert.equal(validarPostit({ texto: "Hongdae", cor: "rosa" }), null);
  assert.match(validarPostit({ texto: " a ", cor: "rosa" }), /Escreva o lugar/);
  assert.match(validarPostit({ texto: "a".repeat(121), cor: "rosa" }), /até 120/);
  assert.equal(validarPostit({ texto: "a".repeat(120), cor: "rosa" }), null);
  assert.match(validarPostit({ texto: "Hongdae", cor: "preto" }), /cor/);
});

test("Coolhunting: inclinação fixa por post-it, entre -4 e 4 graus", () => {
  const ids = Array.from({ length: 200 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  const graus = ids.map(inclinacao);
  assert.ok(graus.every(g => g >= -4 && g <= 4));
  assert.equal(inclinacao(ids[3]), inclinacao(ids[3]), "sempre igual para o mesmo id");
  assert.ok(new Set(graus).size > 20, "variam entre os post-its");
});

test("Coolhunting: @ do post-it nunca mostra e-mail", () => {
  assert.equal(arrobaDoPostit("ana"), "@ana");
  assert.equal(arrobaDoPostit("@ana"), "@ana");
  assert.equal(arrobaDoPostit("alguem@gmail.com"), null);
  assert.equal(arrobaDoPostit(""), null);
});

test("Coolhunting: hora do post-it", () => {
  const agora = new Date("2026-12-08T15:00:00-03:00");
  assert.equal(quandoFoiColado("2026-12-08T14:59:40-03:00", agora), "agora");
  assert.equal(quandoFoiColado("2026-12-08T14:50:00-03:00", agora), "há 10 min");
  assert.equal(quandoFoiColado("2026-12-08T12:00:00-03:00", agora), "há 3 h");
  assert.equal(quandoFoiColado("2026-12-06T23:30:00-03:00", agora), "06/12");
  assert.equal(quandoFoiColado("lixo", agora), "");
});

test("Coolhunting: mensagens de erro do banco", () => {
  assert.match(mensagemDoErro({ message: "limite_diario" }), /10 post-its/);
  assert.match(mensagemDoErro({ message: "conta_inativa", code: "42501" }), /cadastro concluído/);
  assert.match(mensagemDoErro({ code: "23514", message: "check" }), /de 2 a 120/);
  assert.match(mensagemDoErro({ message: "Failed to fetch" }), /Tente de novo/);
  assert.match(mensagemDoErro(null), /Tente de novo/);
});

test("Coolhunting: aparece aberto na /na-coreia, com link", () => {
  const it = NA_COREIA_ITENS.find(i => i.id === "coolhunting");
  assert.equal(it.caminho, "/na-coreia/coolhunting");
  assert.deepEqual(situacaoDoItem(it), { chave: "aberto", rotulo: "ABERTO" });
  assert.equal(rotuloCurtoDoItem(it), "Aberto");
  const aba = EXPLORAR.find(e => e.id === "coolhunting");
  assert.equal(aba.item, "coolhunting");
  assert.ok(aba.passos(it.cfg).every(t => typeof t === "string" && t.length > 10));
});

// ── 2ª etapa: letra, link, ♥ e ordem do mural ──────────────────────────────────────────────────────────────────────────────

test("Coolhunting: letras e link são os mesmos do banco", () => {
  const fontes = /fonte in \(([^)]*)\)/.exec(SQL2)[1].match(/'([a-z]+)'/g).map(s => s.slice(1, -1));
  assert.deepEqual(FONTES_POSTIT.map(f => f.id), fontes);
  assert.equal(FONTE_PADRAO, "marcador");
  assert.match(SQL2, /fonte text not null default 'marcador'/, "post-its antigos ficam com a letra de hoje");
  assert.ok(SQL2.includes(`char_length(link) <= ${COOLHUNTING_CFG.linkMax}`), "tamanho máximo do link igual ao do banco");
  assert.match(SQL2, /grant insert \(fonte, link\)/);
  assert.match(SQL2, /grant insert \(postit_id\) on table public\.coolhunting_curtidas/);
  assert.equal(fonteDoPostit("nao-existe").id, "marcador");
  assert.ok(FONTES_POSTIT.every(f => f.familia && f.escala > 0 && f.nome));
});

test("Coolhunting: link — completa o https://, recusa o que não é site", () => {
  assert.equal(normalizarLink(""), "");
  assert.equal(normalizarLink("   "), "");
  assert.equal(normalizarLink("instagram.com/loja"), "https://instagram.com/loja");
  assert.equal(normalizarLink("www.visitseoul.net/pt"), "https://www.visitseoul.net/pt");
  assert.equal(normalizarLink("https://naver.me/xyz"), "https://naver.me/xyz");
  assert.equal(normalizarLink("http://exemplo.com"), "http://exemplo.com/");
  for (const ruim of ["javascript:alert(1)", "data:text/html,oi", "ftp://x.com", "abc", "http://a b.com", "https://user:senha@x.com", `https://a.com/${"x".repeat(300)}`]) {
    assert.equal(normalizarLink(ruim), null, ruim.slice(0, 30));
  }
  assert.equal(dominioDoLink("https://www.instagram.com/loja"), "instagram.com");
  assert.equal(dominioDoLink("https://map.naver.com/p/1"), "map.naver.com");
  assert.equal(dominioDoLink("lixo"), "");
  assert.equal(validarPostit({ texto: "Hongdae", cor: "rosa", fonte: "caneta", link: "instagram.com/x" }), null);
  assert.match(validarPostit({ texto: "Hongdae", cor: "rosa", fonte: "caneta", link: "javascript:x" }), /link/);
  assert.match(validarPostit({ texto: "Hongdae", cor: "rosa", fonte: "comic" }), /letra/);
});

test("Coolhunting: ordem do mural (recentes / mais queridos) sem mexer na lista", () => {
  const l = [
    { id: "a", created_at: "2026-12-08T10:00:00Z", curtidas: 1 },
    { id: "b", created_at: "2026-12-08T12:00:00Z", curtidas: 0 },
    { id: "c", created_at: "2026-12-08T11:00:00Z", curtidas: 5 },
    { id: "d", created_at: "2026-12-08T09:00:00Z", curtidas: 1 },
  ];
  assert.deepEqual(ordenarMural(l).map(x => x.id), ["b", "c", "a", "d"]);
  assert.deepEqual(ordenarMural(l, "queridos").map(x => x.id), ["c", "a", "d", "b"], "empate: o mais recente primeiro");
  assert.deepEqual(l.map(x => x.id), ["a", "b", "c", "d"], "a lista original não muda");
  assert.match(mensagemDoErro({ message: "curtida_propria" }), /é seu/);
});
