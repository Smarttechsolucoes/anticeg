// Catálogo e configuração do formulário WINTER VILLAGE POP-UP OFFLINE (src/winterVillageDados.js) e coerência com o SQL e com o "Meus forms".
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WINTER_VILLAGE_PRODUTOS, WINTER_VILLAGE_CFG, WINTER_VILLAGE_FAIXA, fotoWv } from "../src/winterVillageDados.js";
import { FORMS_PREVENDA } from "../src/historicoPreVenda.js";

const opcoes = WINTER_VILLAGE_PRODUTOS.flatMap(p => p.opcoes.map(o => ({ ...o, produto: p.id })));
const por = nome => WINTER_VILLAGE_PRODUTOS.find(p => p.nome === nome);

test("catálogo: 22 produtos na ordem da lista da dona, ids únicos de produto e de opção (o id da opção vai gravado no pedido)", () => {
  assert.deepEqual(WINTER_VILLAGE_PRODUTOS.map(p => p.nome), [
    "SKZOO Secret Ornament", "SKZOO Secret Plush Keyring Micro Ver.", "SKZOO Secret Mini Charm", "SKZOO Secret Lucky Keyring",
    "SKZOO Holiday Plush Mini Ver. (±15 cm)", "SKZOO Plush Giant Ver.", "SKZOO Plush Baby Ver.", "SKZOO Plush Warmer Ver.", "SKZOO Rechargeable Handwarmer",
    "SKZOO Happy Holiday Card Set", "SKZOO Snowy Sticker", "SKZOO Roll Sticker", "SKZOO Mug", "SKZOO Tissue Cover", "SKZOO Laptop Pouch", "SKZOO Face Pouch",
    "SKZOO Pajama Robe", "SKZOO Reusable Bag M", "SKZOO Reusable Bag XL", "SKZOO Desktop Figure", "SKZOO T-Shirt", "SKZOO Music Box",
  ]);
  assert.equal(new Set(WINTER_VILLAGE_PRODUTOS.map(p => p.id)).size, 22);
  assert.equal(new Set(opcoes.map(o => o.id)).size, opcoes.length, "id de opção repetido");
  for (const p of WINTER_VILLAGE_PRODUTOS) assert.ok(p.nome && p.foto && p.opcoes.length >= 1 && p.opcoes.every(o => o.label), p.id);
});

test("catálogo: cada foto existe em public/winter-village (e a capa também)", () => {
  for (const arq of [...WINTER_VILLAGE_PRODUTOS.map(p => p.foto), WINTER_VILLAGE_CFG.capa]) {
    assert.ok(fs.existsSync(new URL(`../public/winter-village/${arq}`, import.meta.url)), `falta a foto ${arq}`);
  }
  assert.equal(fotoWv("lucky corner.jpg"), "/winter-village/lucky%20corner.jpg");
});

test("catálogo: tipos de cada item como na lista da dona (8 personagens, aleatórios, 2 tipos, unidade; Roll Sticker e Music Box têm 1 tipo)", () => {
  const PERS = ["Wolf Chan", "Leebit", "DWAEKKI", "Jiniret", "HAN QUOKKA", "BbokAri", "PuppyM", "FoxI.Ny"];
  const oito = ["SKZOO Secret Plush Keyring Micro Ver.", "SKZOO Holiday Plush Mini Ver. (±15 cm)", "SKZOO Plush Giant Ver.", "SKZOO Plush Baby Ver.", "SKZOO Plush Warmer Ver.",
    "SKZOO Rechargeable Handwarmer", "SKZOO Happy Holiday Card Set", "SKZOO Snowy Sticker", "SKZOO Mug", "SKZOO Tissue Cover", "SKZOO Laptop Pouch", "SKZOO Face Pouch",
    "SKZOO Pajama Robe", "SKZOO Desktop Figure", "SKZOO T-Shirt"];
  for (const n of oito) assert.deepEqual(por(n).opcoes.map(o => o.label), PERS, n);
  // Secret aleatório: não dá para escolher o design
  for (const n of ["SKZOO Secret Ornament", "SKZOO Secret Mini Charm", "SKZOO Secret Lucky Keyring"]) assert.deepEqual(por(n).opcoes.map(o => o.label), ["Aleatório"], n);
  assert.ok(por("SKZOO Secret Ornament").avisos.some(a => /1 de 8/.test(a)));
  assert.ok(por("SKZOO Secret Mini Charm").avisos.some(a => /1 de 16/.test(a)) && por("SKZOO Secret Lucky Keyring").avisos.some(a => /1 de 16/.test(a)));
  assert.ok(por("SKZOO Secret Plush Keyring Micro Ver.").avisos.some(a => /Original ou Milk/.test(a) && /1 de 2/.test(a)));
  assert.equal(por("SKZOO Reusable Bag M").opcoes.length, 2);
  assert.equal(por("SKZOO Reusable Bag XL").opcoes.length, 2);
  assert.deepEqual(por("SKZOO Roll Sticker").opcoes.map(o => o.label), ["Unidade"]);
  assert.deepEqual(por("SKZOO Music Box").opcoes.map(o => o.label), ["Unidade"], "Music Box: 1 tipo só");
  assert.ok(por("SKZOO T-Shirt").avisos.includes("Tamanho único."), "T-Shirt: tamanho único (sem escolha de tamanho)");
});

test("preços: os 22 valores enviados pela dona (R$), na ordem da lista; todas as opções do produto custam o mesmo", () => {
  assert.deepEqual(WINTER_VILLAGE_PRODUTOS.map(p => p.opcoes[0].preco),
    [105, 82, 65, 60, 149, 606, 184, 134, 209, 50, 70, 45, 243, 124, 238, 179, 556, 84, 94, 124, 248, 606]);
  for (const p of WINTER_VILLAGE_PRODUTOS) assert.ok(p.opcoes.every(o => typeof o.preco === "number" && o.preco === p.opcoes[0].preco), p.id);
  assert.deepEqual(WINTER_VILLAGE_FAIXA, { min: 45, max: 606 });
});

test("config: tabela e pasta certas, pagar agora ou depois; ABERTO com pedidos até 26/12 e pagamento até 28/12 (prazos dela, 09/12)", () => {
  assert.equal(WINTER_VILLAGE_CFG.bloqueado, false);
  assert.equal(WINTER_VILLAGE_CFG.avisoDestaque, undefined, "sem o aviso amarelo de 'ainda não está aberto'");
  assert.equal(WINTER_VILLAGE_CFG.deadline.toISOString(), "2026-12-27T02:59:59.000Z", "pedidos até o fim do dia 26/12 (horário de Brasília)");
  assert.equal(WINTER_VILLAGE_CFG.pedidosAte, "26/12");
  assert.match(WINTER_VILLAGE_CFG.pagarAte, /28 de dezembro/);
  assert.match(WINTER_VILLAGE_CFG.textoDepois, /28 de dezembro/);
  assert.match(WINTER_VILLAGE_CFG.sucessoDepois, /28 de dezembro/);
  assert.match(WINTER_VILLAGE_CFG.sub, /compra presencial OFFLINE$/);
  assert.deepEqual(WINTER_VILLAGE_CFG.pob, { titulo: "POB OFFLINE", foto: "pob-offline.jpg" });
  assert.ok(fs.existsSync(new URL("../public/winter-village/pob-offline.jpg", import.meta.url)), "a arte do POB OFFLINE está em public/winter-village/");
  assert.equal(WINTER_VILLAGE_CFG.tema.aviso, "#088559", "caixa de avisos em verde sólido");
  assert.equal(WINTER_VILLAGE_CFG.tabela, "pedidos_winter_village");
  assert.equal(WINTER_VILLAGE_CFG.pagamentoAgora, true);
  assert.equal(WINTER_VILLAGE_CFG.cartaoComprovante, true);
  assert.equal(WINTER_VILLAGE_CFG.rotulosPagamento, undefined, "rótulos padrão: Pagar agora / Pagar depois");
  assert.equal(WINTER_VILLAGE_CFG.avisos.length, 7, "os 7 avisos do texto dela (envio internacional e POB OFF vieram em 09/12, depois dos 5 primeiros)");
  assert.ok(WINTER_VILLAGE_CFG.avisos.every(a => typeof a === "string"));
  const avisos = WINTER_VILLAGE_CFG.avisos.join(" | ").split("**").join("");
  assert.match(avisos, /Encomenda antecipada para a compra presencial no pop-up com a POB OFFLINE, na Coreia\./);
  assert.match(avisos, /Caso o item se esgote, poderá ser direcionado para a compra ONLINE\./);
  assert.match(avisos, /Os itens Secret são aleatórios: não dá para escolher o design\./);
  assert.match(avisos, /Forms aberto até o dia 26 de dezembro/);
  assert.match(avisos, /Prazo de pagamento até o dia 28 de dezembro/);
  assert.ok(avisos.includes("Envio Inter e Taxa RF previstos para final de janeiro/início de fevereiro."));
  assert.ok(avisos.includes("POB OFF: gastar aprox. R$200 e ganha 2 photocards ALEATÓRIOS."));
});

test("SQL: cria a tabela fechada e entra na lista de lojas da função; histórico 'Meus forms' lê a mesma tabela", () => {
  const sql = fs.readFileSync(new URL("../supabase/sql/pedidos_winter_village.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("create table public.pedidos_winter_village"));
  assert.ok(sql.includes("revoke all on table public.pedidos_winter_village from anon, public"));
  assert.ok(sql.includes("array['pedidos_winter_village',"));
  assert.ok(!/skzoo_bubble|sb_antes/.test(sql), "sobrou nome do molde do Bubble no SQL");
  const f = FORMS_PREVENDA.find(x => x.chave === "winter-village");
  assert.equal(f.tabela, WINTER_VILLAGE_CFG.tabela);
  assert.deepEqual(f.dono, ["email", "social"]);
});
