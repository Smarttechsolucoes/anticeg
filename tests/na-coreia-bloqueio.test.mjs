// Bloqueio da página principal /na-coreia (NA_COREIA_SO_ADMIN em src/naCoreia.js): só administradoras abrem; as demais veem "Em breve".
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { NA_COREIA_SO_ADMIN, naCoreiaVisivel } from "../src/naCoreia.js";

test("bloqueio: ligado por padrão (sem VITE_NA_COREIA_ABERTA) e só a página principal é bloqueada para quem não é admin", () => {
  assert.equal(NA_COREIA_SO_ADMIN, true);
  assert.equal(naCoreiaVisivel(true), true, "administradora sempre vê");
  assert.equal(naCoreiaVisivel(false), false, "as demais veem 'Em breve'");
  assert.equal(naCoreiaVisivel(undefined), false);
  assert.equal(naCoreiaVisivel(null), false);
});

test("bloqueio desligado: todas as pessoas veem a página", () => {
  assert.equal(naCoreiaVisivel(false, false), true);
  assert.equal(naCoreiaVisivel(true, false), true);
});

test("rota: só a página principal passa pelo bloqueio; Personal Shopper, Pocamarket, Coolhunting e Winter Village seguem como estavam", () => {
  const app = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.equal(app.split("naCoreiaVisivel(").length - 1, 1, "naCoreiaVisivel é usado em um só lugar (a rota da página principal)");
  const linhas = app.split(/\r?\n/);
  const bloco = linhas.findIndex(l => l.includes("ehCaminho(window.location.pathname, CAMINHO_NA_COREIA)"));
  assert.ok(bloco > 0 && linhas.slice(bloco, bloco + 4).some(l => l.includes("naCoreiaVisivel(")), "a rota de CAMINHO_NA_COREIA usa o bloqueio");
  for (const sub of ["/na-coreia/personal-shop", "/na-coreia/pocamarket", "/na-coreia/winter-village-offline"]) {
    const l = linhas.find(x => x.includes(`ehCaminho(window.location.pathname, "${sub}")`));
    assert.ok(l && !l.includes("naCoreiaVisivel"), `${sub} não passa pelo bloqueio`);
  }
});
