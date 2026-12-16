// Teste de navegador do formulário WINTER VILLAGE POP-UP ONLINE (/na-coreia/winter-village-online): cópia do Offline (mesmos 22 itens e preços), fundo azul, sem POB OFFLINE, pedidos até 26/12.
// API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado. O relógio do navegador é fixado, para o teste não depender do dia em que roda.
// Uso: node tests/winter-village-online.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5196, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000009";
const ANA = { id: 9, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = t => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const ABERTO = new Date("2026-12-17T12:00:00-03:00"), ENCERRADO = new Date("2026-12-27T10:00:00-03:00");

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(agora, tela = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark" });
  const t0 = agora.getTime();
  await ctx.clock.install({ time: agora }); await ctx.clock.resume();
  await ctx.addInitScript(([u, ref, s, t]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao(t0), t0]);
  const reg = { escritas: [], pedidos: [], abertas: [] };
  let paginaPrincipal = null; ctx.on("page", p => { if (paginaPrincipal && p !== paginaPrincipal) reg.abertas.push(p.url()); });
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
        if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao(t0).user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_0-9]+)/.exec(u);
    if (rpc && rpc[1] === "pedido_loja_criar") { reg.pedidos.push(JSON.parse(req.postData() || "{}")); return json(200, { ok: true, id: 321 }); }
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 9, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); paginaPrincipal = page; const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}/na-coreia/winter-village-online`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}
const texto = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");

// ── aberto (17/12): a página, o azul, o carrinho e o pedido ──
{
  const { ctx, page, reg, erros } = await nova(ABERTO);
  const corpo = await texto(page);
  ok(await page.getByAltText("Winter Village Pop-up Online").isVisible(), "a arte do evento aparece no lugar do título");
  ok(/compra ONLINE/.test(corpo), "subtítulo diz 'compra ONLINE'");
  ok(!/OFFLINE/.test(corpo.replace(/Winter Village Pop-up Offline/g, "")), "nenhuma menção a OFFLINE na tela (nem POB OFFLINE)");
  ok(await page.getByTestId("pob").count() === 0, "não existe o bloco da POB OFFLINE");
  // fundo azul: a camada fixa de trás usa o degradê azul (e não o verde do Offline)
  const fundo = await page.evaluate(() => { const d = [...document.querySelectorAll("div[aria-hidden='true']")].find(e => /gradient/.test(getComputedStyle(e).backgroundImage)); return d ? getComputedStyle(d).backgroundImage : ""; });
  ok(/rgb\(47, 123, 224\)/.test(fundo) && /rgb\(18, 63, 135\)/.test(fundo) && !/rgb\(15, 122, 82\)/.test(fundo), "fundo: degradê azul (sem o verde do Offline)");
  const caixaAviso = await page.evaluate(() => { const t = [...document.querySelectorAll("div")].find(d => d.firstElementChild && /AVISOS IMPORTANTES/.test(d.firstElementChild.textContent) && d.children.length >= 4); return t ? getComputedStyle(t).backgroundColor : ""; });
  ok(caixaAviso === "rgb(26, 86, 176)", "avisos: caixa em azul sólido (" + caixaAviso + ")");
  for (const t of ["Compra ONLINE do Winter Village Pop-up.", "Os itens Secret são aleatórios", "Forms aberto até o dia 26 de dezembro.", "Prazo de pagamento até o dia 28 de dezembro.", "Envio Inter e Taxa RF previstos para final de janeiro/início de fevereiro."])
    ok(corpo.includes(t), "aviso na tela: " + t);
  ok(!/Caso o item se esgote, poderá ser direcionado para a compra ONLINE/.test(corpo) && !/POB OFF:/.test(corpo), "avisos do presencial (esgotou → online, POB OFF) não aparecem");
  ok(/PEDIDOS ATÉ 26\/12/.test(corpo), "faixa 'PEDIDOS ATÉ 26/12'");
  for (const nome of ["SKZOO Plush Giant Ver.", "SKZOO Secret Ornament", "SKZOO Music Box", "SKZOO Reusable Bag XL", "SKZOO Pajama Robe"]) ok(corpo.includes(nome), "produto na tela: " + nome);
  ok(/R\$105,00/.test(corpo) && /R\$45,00/.test(corpo) && /R\$606,00/.test(corpo), "mesmos preços do Offline: R$105, R$45, R$606");
  const imgs = await page.locator("img[src^='/winter-village/']").count();
  ok(imgs >= 23, "capa + 22 fotos de produto (" + imgs + ")");
  if (TELAS) { await page.screenshot({ path: TELAS + "/wv-online-celular-topo.png" }); await page.getByText("SKZOO Plush Giant Ver.", { exact: true }).scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -140)); await page.waitForTimeout(400); await page.screenshot({ path: TELAS + "/wv-online-celular-produtos.png" }); }

  // 2 × Secret Ornament (R$105) + 1 × Roll Sticker (R$45) = R$255
  const card = n => page.locator(`xpath=(//div[contains(., "${n}") and .//button[@aria-label="aumentar"]])[last()]`);
  await card("SKZOO Secret Ornament").getByLabel("aumentar").click(); await page.waitForTimeout(100);
  await card("SKZOO Secret Ornament").getByLabel("aumentar").click(); await page.waitForTimeout(100);
  await card("SKZOO Roll Sticker").getByLabel("aumentar").click(); await page.waitForTimeout(200);
  ok(/Total a pagar · 3 unidades R\$255,00/.test(await texto(page)), "total do carrinho: 2 × R$105 + R$45 = R$255,00");
  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.waitForTimeout(200);
  ok(/O prazo de pagamento é até 28 de dezembro/.test(await texto(page)), "pagar depois: mostra o prazo de 28 de dezembro");
  await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).click(); await page.waitForTimeout(700);
  const e = reg.pedidos[0], d = e?.p_dados || {};
  ok(reg.pedidos.length === 1 && e.p_tabela === "pedidos_winter_village_online", "o pedido foi para pedidos_winter_village_online (e não para a tabela do Offline)");
  ok(d.valor_total === 255 && d.qtd_total === 3 && d.forma_pagamento === "depois" && d.status === "pendente", "pedido: 3 unidades, R$255, pagar depois");
  ok(d.itens?.some(i => i.produto === "SKZOO Secret Ornament" && i.qtd === 2 && i.preco === 105) && d.itens?.some(i => i.produto === "SKZOO Roll Sticker" && i.qtd === 1 && i.preco === 45), "itens gravados com nome, quantidade e preço");
  ok(/Pedido registrado!/.test(await texto(page)), "tela de sucesso");
  ok(reg.escritas.filter(x => !/^PATCH joiners$/.test(x)).length === 0, "nenhuma outra escrita no banco além do pedido (API simulada)");
  ok(!erros.length, "sem erro de página" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}

// ── depois de 26/12: encerrado ──
{
  const { ctx, page, reg, erros } = await nova(ENCERRADO);
  const corpo = await texto(page);
  ok(/encerrad/i.test(corpo), "27/12: o formulário aparece como encerrado");
  ok(await page.getByLabel("aumentar").count() === 0 && reg.pedidos.length === 0, "encerrado: sem botões de quantidade e sem pedido");
  ok(!erros.length, "sem erro de página (encerrado)"); await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
