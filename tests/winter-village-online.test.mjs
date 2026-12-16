// Formulário WINTER VILLAGE POP-UP ONLINE (/na-coreia/winter-village-online): é uma cópia do Offline, com tabela própria, fundo azul e sem a POB OFFLINE. Só lê arquivos; não toca em nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WINTER_VILLAGE_CFG, WINTER_VILLAGE_ONLINE_CFG, WINTER_VILLAGE_PRODUTOS } from "../src/winterVillageDados.js";

const SQL = fs.readFileSync(new URL("../supabase/sql/pedidos_winter_village_online.sql", import.meta.url), "utf8");
const APP = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ON = WINTER_VILLAGE_ONLINE_CFG, OFF = WINTER_VILLAGE_CFG;

test("Winter Village Online: tabela, pasta e SQL próprios (não mistura com o Offline)", () => {
  assert.equal(ON.tabela, "pedidos_winter_village_online");
  assert.notEqual(ON.tabela, OFF.tabela);
  assert.equal(ON.pasta, "winter-village-online");
  assert.match(SQL, /create table public\.pedidos_winter_village_online \(/);
  assert.match(SQL, /revoke all on table public\.pedidos_winter_village_online from anon, public;/, "nasce fechada para o visitante");
  assert.match(SQL, /create policy admin_tudo on public\.pedidos_winter_village_online/);
  assert.match(SQL, /create policy le_proprios_por_email on public\.pedidos_winter_village_online for select/);
  assert.match(SQL, /array\['pedidos_winter_village_online',/, "entra na lista de lojas da função pedido_loja_criar");
  assert.ok(!/drop table|delete from|truncate/i.test(SQL), "não apaga nada");
  assert.ok(!/create table public\.pedidos_winter_village \(/.test(SQL), "não recria a tabela do Offline");
});

test("Winter Village Online: mesmos itens e preços, fundo azul, sem POB OFFLINE", () => {
  assert.ok(WINTER_VILLAGE_PRODUTOS.length === 22);
  assert.equal(ON.pob, null, "a POB OFFLINE é só do presencial");
  assert.match(ON.tema.fundo, /#2f7be0/i);
  assert.ok(!/0f7a52|0b6444|07452f/i.test(ON.tema.fundo), "sem o verde do Offline");
  assert.equal(ON.tema.aviso, "#1a56b0");
  assert.equal(ON.deadline.getTime(), OFF.deadline.getTime(), "mesmo prazo de pedidos (a confirmar com a dona)");
  assert.ok(ON.avisos.every(a => !/OFFLINE|presencial|POB/i.test(a)), "nenhum aviso do presencial");
  assert.ok(!ON.bloqueado);
});

test("Winter Village Online: rota, painel, exportação e histórico conhecem a tabela", () => {
  assert.match(APP, /ehCaminho\(window\.location\.pathname, "\/na-coreia\/winter-village-online"\)\) return <ExigeContaAtiva><SmolMerchFormPage pixKey=\{PIX_KEY\} cfg=\{WINTER_VILLAGE_ONLINE_CFG\}/, "a rota só abre para conta ativada");
  assert.match(APP, /"winter-village-online": \{ tabela:"pedidos_winter_village_online"/);
  assert.match(APP, /adminMainTab === "winter-village-online"/);
});
