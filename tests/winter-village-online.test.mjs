// Formulário WINTER VILLAGE POP-UP ONLINE (/na-coreia/winter-village-online): catálogo próprio de 34 itens (21 com o preço do Offline, 13 com os preços que ela mandou), compra em 8/01,
// fundo azul, sem POB OFFLINE, tabela própria. Só lê arquivos; não toca em nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WINTER_VILLAGE_CFG } from "../src/winterVillageDados.js";
import { WINTER_VILLAGE_ONLINE_CFG as ON, WINTER_VILLAGE_ONLINE_PRODUTOS as ITENS, fotoWvOnline } from "../src/winterVillageOnlineDados.js";

const SQL = fs.readFileSync(new URL("../supabase/sql/pedidos_winter_village_online.sql", import.meta.url), "utf8");
const APP = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const PASTA = new URL("../public/winter-village-online/", import.meta.url);

// os itens que JÁ têm preço (o mesmo do formulário do Offline, em R$); a dona definiu em 16/12. nome -> preço(s)
const COM_PRECO = {
  "SKZOO Secret Ornament": 105, "SKZOO Secret Plush Keyring Micro Ver.": 82, "SKZOO Secret Mini Charm": 65, "SKZOO Secret Lucky Keyring": 60,
  "SKZOO Holiday Plush Mini Ver.": 149, "SKZOO Plush Giant Ver.": 606, "SKZOO Plush Baby Ver.": 184, "SKZOO Plush Warmer Ver.": 134,
  "SKZOO Rechargeable Handwarmer": 209, "SKZOO Happy Holiday Card Set": 50, "SKZOO Snowy Sticker": 70, "SKZOO Roll Sticker": 45,
  "SKZOO Mug": 243, "SKZOO Tissue Cover": 124, "SKZOO Laptop Pouch": 238, "SKZOO Face Pouch": 179, "SKZOO Pajama Robe": 556,
  "SKZOO Reusable Bag": [84, 94], "SKZOO Desktop Figure": 124, "SKZOO T-Shirt": 248, "SKZOO Music Box": 606,
};
// os 13 itens que não existem no Offline: preços enviados pela dona em 16/12 e AJUSTADOS por ela no mesmo dia (valem os desta lista)
const NOVOS = {
  "SKZOO Glasses Case": 130, "SKZOO Secret Clicker Keyring": 80, "Secret Acrylic Keyring": 64, "SKZOO Plush Dancing Ver.": 225, "Long Sleeve": 295, "Long Sleeve by Bang Chan": 275,
  "Soon-Doong-Dori Cutlery by Lee Know": 195, "DWAEKKI Silver Bracelet by Changbin": 365, "Metal Keyring by Hyunjin": 180, "HAN QUOKKA Plush Lying Ver. by HAN": 390,
  "Silver Pin Badge Set by I.N": 430, "PuppyM Plush Back Clip by Seungmin": 175, "BbokAri Plush Shoes by Felix": 285,
};
const FIM = new Date("2027-01-07T23:59:59-03:00").getTime();

test("Winter Village Online: tabela, pasta e SQL próprios (não mistura com o Offline)", () => {
  assert.equal(ON.tabela, "pedidos_winter_village_online");
  assert.notEqual(ON.tabela, WINTER_VILLAGE_CFG.tabela);
  assert.equal(ON.pasta, "winter-village-online");
  assert.match(SQL, /create table public\.pedidos_winter_village_online \(/);
  assert.match(SQL, /revoke all on table public\.pedidos_winter_village_online from anon, public;/, "nasce fechada para o visitante");
  assert.match(SQL, /array\['pedidos_winter_village_online',/, "entra na lista de lojas da função pedido_loja_criar");
  assert.ok(!/drop table|delete from|truncate/i.test(SQL), "não apaga nada");
});

test("Winter Village Online: os 34 itens da dona, todos com preço (21 do Offline e 13 que ela mandou); só o Handwarmer fica travado", () => {
  assert.equal(ITENS.length, 34);
  assert.equal(new Set(ITENS.map(p => p.id)).size, 34, "ids dos produtos únicos");
  const opcoes = ITENS.flatMap(p => p.opcoes);
  assert.equal(new Set(opcoes.map(o => o.id)).size, opcoes.length, "ids das opções únicos (o id vai gravado no pedido)");
  assert.deepEqual(ITENS.map(p => p.nome).sort(), [...Object.keys(COM_PRECO), ...Object.keys(NOVOS)].sort(), "exatamente os itens da lista da dona");
  for (const [nome, preco] of [...Object.entries(COM_PRECO), ...Object.entries(NOVOS)]) {
    const p = ITENS.find(x => x.nome === nome);
    assert.deepEqual(p.opcoes.map(o => o.preco), Array.isArray(preco) ? preco : p.opcoes.map(() => preco), `${nome}: preço certo`);
    if (nome !== "SKZOO Rechargeable Handwarmer") assert.ok(p.opcoes.every(o => !o.trava) && !p.etiqueta, `${nome}: liberado para pedir`);
  }
  assert.ok(opcoes.every(o => typeof o.preco === "number" && o.preco > 0), "nenhuma opção ficou sem preço");
  assert.deepEqual(opcoes.filter(o => o.trava).map(o => o.trava).filter((v, i, l) => l.indexOf(v) === i), ["INDISPONÍVEL PARA COMPRA"], "a única trava é a do Handwarmer");
  assert.ok(!ON.avisos.some(a => /preço em breve/i.test(a)), "sem aviso de 'preço em breve': todos os itens têm preço");
  assert.ok(ITENS.every(p => p.opcoes.every(o => !o.ate)), "não há mais janela de venda por item (nada de leva 1 e 2)");
});

test("Winter Village Online: o Rechargeable Handwarmer fica com a etiqueta 'INDISPONÍVEL PARA COMPRA' e não dá para pedir", () => {
  const p = ITENS.find(x => x.nome === "SKZOO Rechargeable Handwarmer");
  assert.equal(p.etiqueta, "INDISPONÍVEL PARA COMPRA");
  assert.equal(p.etiquetaVermelha, true);
  assert.equal(p.opcoes.length, 8);
  assert.ok(p.opcoes.every(o => o.trava === "INDISPONÍVEL PARA COMPRA"));
});

test("Winter Village Online: o motor só trava opção que tem 'trava' (os outros formulários não mudam)", () => {
  const SM = fs.readFileSync(new URL("../src/SmolMerch.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(SM, /const travada = o => !!o\?\.trava;/);
  assert.match(SM, /const restam = \(o, v = vendidos\) => travada\(o\) \? 0 :/);
  assert.match(SM, /const travado = escolhidos\.find\(travada\);/);
  assert.ok(!/vencida|ateRotulo/.test(SM), "sem o recurso de janela por item");
});

test("Winter Village Online: toda foto existe na pasta e a capa vem da pasta do Offline", () => {
  for (const p of ITENS) assert.ok(fs.existsSync(new URL(p.foto, PASTA)), `foto ausente: ${p.foto}`);
  assert.equal(fotoWvOnline("capa.jpg"), "/winter-village/capa.jpg");
  assert.equal(fotoWvOnline("mug.jpg"), "/winter-village-online/mug.jpg");
});

test("Winter Village Online: fundo azul, POB ONLINE (não a OFFLINE), envio, pagar agora ou depois, pedidos até 07/01 (compra em 8/01)", () => {
  assert.deepEqual(ON.pob, { titulo: "POB ONLINE", foto: "pob-online.jpg" }, "a POB do Online é a própria, não a do Offline");
  assert.notDeepEqual(ON.pob, WINTER_VILLAGE_CFG.pob);
  assert.ok(fs.existsSync(new URL(ON.pob.foto, PASTA)), "a imagem da POB ONLINE existe na pasta do Online");
  assert.match(ON.tema.fundo, /#2f7be0/i);
  assert.ok(!/0f7a52|0b6444|07452f/i.test(ON.tema.fundo), "sem o verde do Offline");
  assert.equal(ON.tema.aviso, "#1a56b0");
  assert.ok(!ON.soAgora && ON.pagamentoAgora && !ON.soPix, "as duas opções: pagar agora ou pagar depois");
  assert.equal(ON.pagarAte, "7 de janeiro", "o prazo do pagar depois é o do fechamento do formulário (07/01), não o do Offline");
  assert.ok(!/28 de dezembro|28\/12/.test(`${ON.textoDepois} ${ON.sucessoDepois} ${ON.avisos.join(" ")}`), "nenhum texto do ONLINE repete o prazo do Offline");
  assert.match(ON.textoDepois, /O prazo de pagamento é até \*\*7 de janeiro\*\*, junto com o fechamento do formulário\./);
  assert.match(ON.sucessoDepois, /até 7 de janeiro/);
  assert.ok(ON.avisos.some(a => /depois\*\* \(até \*\*7 de janeiro\*\*/.test(a)), "o aviso do formulário diz o prazo do pagar depois");
  assert.equal(ON.deadline.getTime(), FIM);
  assert.equal(ON.pedidosAte, "07/01");
  assert.ok(ON.avisos.some(a => /8 de janeiro/.test(a)), "avisa a data da compra");
  assert.ok(ON.avisos.every(a => !/OFFLINE|presencial|POB OFF|leva/i.test(a)), "nenhum aviso do presencial, da POB OFFLINE nem de leva");
  assert.ok(ON.avisos.includes("**POB ONLINE:** gastar aprox. **R$200** e ganha **2 photocards ALEATÓRIOS**."), "mesma regra da POB do Offline");
  assert.ok(ON.avisos.includes("O envio da **ONLINE** está previsto pela JYPE para **meados de abril** (JYP > WH)."), "envio previsto");
  assert.ok(ON.avisos.includes("**Envio internacional** apenas em **maio**."), "envio internacional só em maio");
  assert.ok(!ON.bloqueado);
});

test("Winter Village Online: rota, painel, exportação e histórico conhecem a tabela e usam os itens do ONLINE", () => {
  assert.match(APP, /"\/na-coreia\/winter-village-online"\)\) return <ExigeContaAtiva><WinterVillageAbas pixKey=\{PIX_KEY\} abaInicial="online" \/>/, "o link antigo abre a página com abas na aba ONLINE");
  assert.match(APP, /<AdminSmolMerch cfg=\{WINTER_VILLAGE_ONLINE_CFG\} produtos=\{WINTER_VILLAGE_ONLINE_PRODUTOS\} fotoDe=\{fotoWvOnline\}/);
  assert.match(APP, /"winter-village-online": \{ tabela:"pedidos_winter_village_online"/);
});
