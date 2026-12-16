// Página com duas abas do Winter Village (/na-coreia/winter-village): OFFLINE e ONLINE. Só lê arquivos e dados; não toca em nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { WINTER_VILLAGE_ABAS, WINTER_VILLAGE_CAMINHO, abaPadrao } from "../src/winterVillageAbasDados.js";
import { WINTER_VILLAGE_CFG } from "../src/winterVillageDados.js";
import { WINTER_VILLAGE_ONLINE_CFG } from "../src/winterVillageOnlineDados.js";

const APP = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SM = fs.readFileSync(new URL("../src/SmolMerch.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("Winter Village abas: duas abas, cada uma com a configuração, a tabela e o caminho antigo da sua modalidade", () => {
  assert.equal(WINTER_VILLAGE_CAMINHO, "/na-coreia/winter-village");
  assert.deepEqual(WINTER_VILLAGE_ABAS.map(a => a.id), ["offline", "online"]);
  const [off, on] = WINTER_VILLAGE_ABAS;
  assert.equal(off.cfg, WINTER_VILLAGE_CFG);
  assert.equal(on.cfg, WINTER_VILLAGE_ONLINE_CFG);
  assert.equal(off.cfg.tabela, "pedidos_winter_village");
  assert.equal(on.cfg.tabela, "pedidos_winter_village_online");
  assert.notEqual(off.cfg.tabela, on.cfg.tabela, "cada pedido vai para a tabela da sua aba");
  assert.equal(off.caminho, "/na-coreia/winter-village-offline");
  assert.equal(on.caminho, "/na-coreia/winter-village-online");
  assert.ok(off.produtos.length > 0 && on.produtos.length > 0 && off.produtos !== on.produtos);
});

test("Winter Village abas: a aba padrão é a primeira que ainda aceita pedidos", () => {
  assert.equal(abaPadrao(new Date("2026-12-20T12:00:00-03:00")), "offline", "as duas abertas: Offline primeiro");
  assert.equal(abaPadrao(new Date("2026-12-27T12:00:00-03:00")), "online", "Offline fechou em 26/12: abre no Online");
  assert.equal(abaPadrao(new Date("2027-01-08T00:30:00-03:00")), "offline", "as duas fechadas: volta para a primeira");
});

test("Winter Village abas: rotas (link geral e links antigos), slot de topo no formulário e painel do admin separado", () => {
  assert.match(APP, /ehCaminho\(window\.location\.pathname, WINTER_VILLAGE_CAMINHO\)\) return <ExigeContaAtiva><WinterVillageAbas pixKey=\{PIX_KEY\} \/>/);
  assert.match(APP, /"\/na-coreia\/winter-village-offline"\)\) return <ExigeContaAtiva><WinterVillageAbas pixKey=\{PIX_KEY\} abaInicial="offline" \/>/);
  assert.match(APP, /"\/na-coreia\/winter-village-online"\)\) return <ExigeContaAtiva><WinterVillageAbas pixKey=\{PIX_KEY\} abaInicial="online" \/>/);
  assert.match(SM, /interno = false, topo = null \}\) \{/);
  assert.match(SM, /\{topo && <div /);
  // o painel do admin segue com as duas abas separadas, cada uma na sua tabela
  assert.match(APP, /adminMainTab === "winter-village-online" && <AdminSmolMerch cfg=\{WINTER_VILLAGE_ONLINE_CFG\}/);
  assert.match(APP, /"winter-village-online": \{ tabela:"pedidos_winter_village_online"/);
});
