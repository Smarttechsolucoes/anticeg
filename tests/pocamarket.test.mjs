// Regras do formulário POCAMARKET · COREIA (src/pocamarketDados.js), coerência com o SQL e com a página /na-coreia e o "Meus forms".
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  POCAMARKET_CFG, MEMBROS_SKZ, LIMITES_PC, QTD_MAX_PC, photocardVazio, validarPhotocard, photocardParaPedido,
  nomeDoPhotocard, tituloDoPhotocard, won, precoEmWon, linkDoAnuncio,
} from "../src/pocamarketDados.js";
import { PERSONAL_SHOP_CFG, janelaDeEnvio, montarPedido, tamanhoEmBytes } from "../src/personalShopDados.js";
import { NA_COREIA_ITENS, EXPLORAR, situacaoDoItem, rotuloCurtoDoItem } from "../src/naCoreia.js";
import { FORMS_PREVENDA, normalizarPedido, filtroDoDono } from "../src/historicoPreVenda.js";

const SQL = fs.readFileSync(new URL("../supabase/sql/pedidos_pocamarket.sql", import.meta.url), "utf8");
const CFG = POCAMARKET_CFG;
const card = extra => ({ ...photocardVazio(1), foto: { size: 1 }, ...extra });

test("Pocamarket: tabela, pasta e janela iguais às do banco e às do Personal Shopper", () => {
  assert.match(SQL, new RegExp(`create table public\\.${CFG.tabela} \\(`));
  assert.match(SQL, /revoke all on table public\.pedidos_pocamarket from anon, public;/, "nasce fechada para o visitante");
  assert.match(SQL, /create policy admin_tudo on public\.pedidos_pocamarket/);
  assert.match(SQL, /create policy le_proprios_por_email on public\.pedidos_pocamarket for select/);
  assert.match(SQL, /array\['pedidos_pocamarket','/, "entra na lista de lojas da função pedido_loja_criar");
  assert.match(SQL, /status +text not null default 'recebido'/);
  assert.ok(!/drop table|delete from|truncate/i.test(SQL), "não apaga nada");
  assert.equal(CFG.pasta, "pocamarket");
  assert.equal(CFG.abre.getTime(), PERSONAL_SHOP_CFG.abre.getTime());
  assert.equal(CFG.fecha.getTime(), PERSONAL_SHOP_CFG.fecha.getTime());
  assert.equal(janelaDeEnvio(new Date("2026-12-14T23:59:00-03:00"), CFG), "embreve");
  assert.equal(janelaDeEnvio(new Date("2026-12-15T00:00:00-03:00"), CFG), "aberto");
  assert.equal(janelaDeEnvio(new Date("2027-01-03T23:59:00-03:00"), CFG), "aberto");
  assert.equal(janelaDeEnvio(new Date("2027-01-04T00:00:00-03:00"), CFG), "encerrado");
});

test("Pocamarket: validação do photocard", () => {
  assert.match(validarPhotocard({ ...photocardVazio(1) }), /print do anúncio ou uma foto/);
  assert.equal(validarPhotocard(card()), null, "só a foto basta");
  assert.match(validarPhotocard(card({ qtd: "0" })), /entre 1 e 10/);
  assert.match(validarPhotocard(card({ qtd: String(QTD_MAX_PC + 1) })), /entre 1 e 10/);
  assert.match(validarPhotocard(card({ qtd: "1.5" })), /inteiro/);
  assert.equal(validarPhotocard(card({ link: "pocamarket.com/item/1" })), null);
  assert.match(validarPhotocard(card({ link: "javascript:alert(1)" })), /endereço de site/);
  assert.match(validarPhotocard(card({ preco: "quinze" })), /won/);
  assert.match(validarPhotocard(card({ preco: "-500" })), /won/);
  assert.equal(validarPhotocard(card({ preco: "₩ 15,000" })), null);
  assert.match(validarPhotocard(card({ album: "x".repeat(LIMITES_PC.album + 1) })), new RegExp(`${LIMITES_PC.album} caracteres`));
});

test("Pocamarket: preço em won e link do anúncio", () => {
  for (const [v, w] of [["15000", 15000], ["15.000", 15000], ["15,000", 15000], ["₩ 15.000", 15000], ["15000원", 15000], ["0", 0]]) assert.equal(precoEmWon(v), w, v);
  for (const v of ["abc", "15k", "-1", "", "1".repeat(10)]) assert.ok(Number.isNaN(precoEmWon(v)), v);
  assert.equal(won(15000), "₩ 15.000");
  assert.equal(linkDoAnuncio(""), "");
  assert.equal(linkDoAnuncio("pocamarket.com/item/1"), "https://pocamarket.com/item/1");
  assert.equal(linkDoAnuncio("https://pocamarket.com/ko/상품"), "https://pocamarket.com/ko/%EC%83%81%ED%92%88", "hangul vira %XX e continua aceito");
  assert.equal(linkDoAnuncio("data:text/html,oi"), null);
});

test("Pocamarket: photocard no formato do banco e nomes", () => {
  const p = photocardParaPedido(card({ membro: " Felix ", album: "5-STAR", vendedor: "pocashop", link: "pocamarket.com/x", preco: "15.000", qtd: "2", info: " ok " }), 1, "https://x/foto.jpg");
  assert.deepEqual(p, { n: 1, foto_url: "https://x/foto.jpg", artista: "Stray Kids", membro: "Felix", album: "5-STAR", vendedor: "pocashop", link: "https://pocamarket.com/x", preco_krw: 15000, qtd: 2, info: "ok" });
  const v = photocardParaPedido(card({ artista: " " }), 2, "u");
  assert.deepEqual([v.artista, v.membro, v.album, v.vendedor, v.link, v.preco_krw, v.info, v.qtd], [null, null, null, null, null, null, null, 1]);
  assert.equal(nomeDoPhotocard(p), "Felix · 5-STAR");
  assert.equal(nomeDoPhotocard({ artista: "TWICE" }), "Photocard TWICE");
  assert.equal(nomeDoPhotocard({}), "Photocard");
  assert.equal(tituloDoPhotocard(card({ membro: "Han", qtd: "3" })), "Han · 3 un.");
  assert.deepEqual(MEMBROS_SKZ, ["Bang Chan", "Lee Know", "Changbin", "Hyunjin", "Han", "Felix", "Seungmin", "I.N"]);
});

test("Pocamarket: 30 photocards com textos comuns cabem no limite de tamanho", () => {
  const foto = "https://ghjfsmwwcfpfvrouyrka.supabase.co/storage/v1/object/public/comprovantes/pocamarket/7c9e6679-7425-40de-944b-e07fc1f90ae7.jpg";
  const itens = Array.from({ length: CFG.maxItens }, (_, n) => photocardParaPedido(card({ membro: "Seungmin", album: "5-STAR Digipack POB Soundwave", vendedor: "loja de photocards", link: "https://pocamarket.com/ko/products/1234567890", preco: "15000", info: "aceito outra versão do mesmo membro, se não tiver esta" }), n + 1, foto));
  assert.ok(tamanhoEmBytes(montarPedido({ id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", nome: "Ana", email: "a@b.com", social: "@a", itens })) < CFG.maxBytes);
});

test("Pocamarket: aparece na /na-coreia com o formulário e no painel", () => {
  const it = NA_COREIA_ITENS.find(i => i.id === "pocamarket");
  assert.equal(it.caminho, "/na-coreia/pocamarket");
  assert.equal(it.abaAdmin, "coreia-pocamarket");
  assert.equal(it.cfg, CFG);
  assert.equal(NA_COREIA_ITENS[NA_COREIA_ITENS.length - 1].id, "pocamarket", "entra no fim da lista (os links do painel seguem a mesma ordem)");
  assert.deepEqual(situacaoDoItem(it, new Date("2026-12-10T12:00:00-03:00")), { chave: "embreve", rotulo: "EM BREVE · abre 15/12" });
  assert.equal(rotuloCurtoDoItem(it, new Date("2026-12-20T12:00:00-03:00")), "Aberto");
  const aba = EXPLORAR.find(e => e.id === "pocamarket");
  assert.equal(aba.item, "pocamarket");
  assert.equal(aba.quando, undefined, "a situação vem das datas, não de um texto fixo");
  const passos = aba.passos(CFG);
  assert.ok(passos[1].includes("15 dez a 3 jan") && passos[1].includes(`${CFG.maxItens} photocards`));
  assert.match(passos[2], /após|depois da validação/);
});

test("Pocamarket: 'Meus forms' mostra os photocards, sem valor nem pagamento", () => {
  const f = FORMS_PREVENDA.find(x => x.chave === "pocamarket");
  assert.equal(f.tabela, "pedidos_pocamarket");
  assert.deepEqual([...f.dono].sort(), ["email", "social"]);
  const r = normalizarPedido(f, { id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", created_at: "2026-12-20T15:00:00Z", status: "recebido", qtd_total: 3,
    itens: [{ artista: "Stray Kids", membro: "Felix", album: "5-STAR", qtd: 2, preco_krw: 15000 }, { artista: "TWICE", qtd: 1 }] });
  assert.deepEqual(r.linhas, ["2× Felix · 5-STAR", "1× Photocard TWICE"]);
  assert.equal(r.status.chave, "pendente");
  assert.equal(r.valor, 0, "o preço do anúncio (won) não vira valor a pagar");
  assert.equal(r.pagamento, null);
  assert.equal(filtroDoDono(f, { email: "ana@exemplo.com", cog: "ana", arroba: "ana" }), 'email.ilike."ana@exemplo.com",social.ilike."@ana",social.ilike."ana"');
});
