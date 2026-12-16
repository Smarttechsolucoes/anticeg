// Formulário WINTER VILLAGE · MEMBER CLAIM (aba da página /na-coreia/winter-village): só o SKZOO Secret Ornament, R$130, pagamento só depois de garantir o item,
// sem POB, vermelho natalino, tabela própria. Só lê arquivos; não toca em nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WINTER_VILLAGE_CFG } from "../src/winterVillageDados.js";
import { WINTER_VILLAGE_ONLINE_CFG } from "../src/winterVillageOnlineDados.js";
import { WINTER_VILLAGE_CLAIM_CFG as CL, WINTER_VILLAGE_CLAIM_PRODUTOS as ITENS, WINTER_VILLAGE_CLAIM_FAIXA, fotoWvClaim } from "../src/winterVillageClaimDados.js";

const SQL = fs.readFileSync(new URL("../supabase/sql/pedidos_winter_village_claim.sql", import.meta.url), "utf8");
const APP = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const PASTA = new URL("../public/winter-village-online/", import.meta.url);

test("Member Claim: tabela, pasta e SQL próprios (não mistura com o Offline nem com o Online)", () => {
  assert.equal(CL.tabela, "pedidos_winter_village_claim");
  assert.notEqual(CL.tabela, WINTER_VILLAGE_CFG.tabela);
  assert.notEqual(CL.tabela, WINTER_VILLAGE_ONLINE_CFG.tabela);
  assert.equal(CL.pasta, "winter-village-claim");
  assert.match(SQL, /create table public\.pedidos_winter_village_claim \(/);
  assert.match(SQL, /revoke all on table public\.pedidos_winter_village_claim from anon, public;/, "nasce fechada para o visitante");
  assert.match(SQL, /array\['pedidos_winter_village_claim',/, "entra na lista de lojas da função pedido_loja_criar");
  assert.ok(!/drop table|delete from|truncate/i.test(SQL), "não apaga nada");
});

test("Member Claim: só o SKZOO Secret Ornament, R$130 em cada um dos 8 membros", () => {
  assert.equal(ITENS.length, 1);
  const p = ITENS[0];
  assert.equal(p.nome, "SKZOO Secret Ornament");
  assert.deepEqual(p.opcoes.map(o => o.label), ["Wolf Chan", "Leebit", "DWAEKKI", "Jiniret", "HAN QUOKKA", "BbokAri", "PuppyM", "FoxI.Ny"]);
  assert.ok(p.opcoes.every(o => o.preco === 130 && !o.trava), "R$130 e liberado para pedir");
  assert.equal(new Set(p.opcoes.map(o => o.id)).size, 8, "ids das opções únicos (o id vai gravado no pedido)");
  assert.deepEqual(WINTER_VILLAGE_CLAIM_FAIXA, { min: 130, max: 130 });
  assert.ok(fs.existsSync(new URL(p.foto, PASTA)), "a foto existe na pasta do Online");
  assert.equal(fotoWvClaim("capa.jpg"), "/winter-village/capa.jpg");
  assert.equal(fotoWvClaim(p.foto), "/winter-village-online/secret-ornament.jpg");
});

test("Member Claim: pagamento só depois de garantir o item, sem POB, vermelho natalino, sem prazo informado", () => {
  assert.equal(CL.pob, null, "não inclui nenhuma POB");
  assert.equal(CL.pagamentoAgora, false, "sem pagar agora: o formulário não pede PIX, cartão nem comprovante");
  assert.match(CL.textoDepois, /apenas depois de garantir o item/);
  assert.match(CL.sucessoDepois, /apenas depois de garantir o item/);
  assert.ok(CL.avisos.some(a => /apenas depois de garantir o item/.test(a)));
  assert.ok(CL.avisos.some(a => /Não inclui nenhuma \*\*POB\*\*/.test(a)));
  assert.ok(!/POB (OFFLINE|ONLINE)|PIX|cartão/i.test(CL.avisos.join(" ")), "nenhum aviso das outras modalidades");
  assert.match(CL.tema.fundo, /#d62839/i, "vermelho natalino");
  assert.ok(!/0f7a52|2f7be0/i.test(CL.tema.fundo), "nem o verde do Offline nem o azul do Online");
  assert.equal(CL.tema.aviso, "#8f1022");
  assert.equal(CL.deadline, null); assert.equal(CL.pedidosAte, null); assert.equal(CL.pagarAte, null);
  assert.ok(!CL.bloqueado);
});

test("Member Claim: painel do admin, exportação e rota conhecem a tabela", () => {
  assert.match(APP, /adminMainTab === "winter-village-claim" && <AdminSmolMerch cfg=\{WINTER_VILLAGE_CLAIM_CFG\} produtos=\{WINTER_VILLAGE_CLAIM_PRODUTOS\} fotoDe=\{fotoWvClaim\}/);
  assert.match(APP, /"winter-village-claim": \{ tabela:"pedidos_winter_village_claim"/);
  assert.match(APP, /supabase\.from\("pedidos_winter_village_claim"\)/, "contagem de pendentes no painel");
  assert.match(APP, /"winter-village-claim":"WINTER VILLAGE MEMBER CLAIM"/);
  assert.match(APP, /id:"winter-village-claim", label:"WINTER VILLAGE MEMBER CLAIM"/);
});
