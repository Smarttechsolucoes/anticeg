// Teste de navegador do formulário WINTER VILLAGE POP-UP ONLINE (/na-coreia/winter-village-online): 34 itens da loja online (todos com preço; Handwarmer indisponível), compra em 8/01, pedidos até 07/01, fundo azul, só pagamento imediato.
// API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado. O relógio do navegador é fixado, para o teste não depender do dia em que roda.
// Uso: node tests/winter-village-online.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";
import { WINTER_VILLAGE_ONLINE_PRODUTOS as ITENS } from "../src/winterVillageOnlineDados.js";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5196, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000009";
const ANA = { id: 9, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 * 24 * 30 })}.assinatura`;
const sessao = t => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600 * 24 * 30, expires_at: Math.floor(t / 1000) + 3600 * 24 * 30, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const ABERTO = new Date("2026-12-20T12:00:00-03:00"), ULTIMA_HORA = new Date("2027-01-07T23:00:00-03:00"), ENCERRADO = new Date("2027-01-08T00:30:00-03:00");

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
  const reg = { escritas: [], pedidos: [], uploads: [] };
    await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (u.includes("/functions/v1/comprovante-upload")) { const c = JSON.parse(req.postData() || "{}"); reg.uploads.push(c); return json(200, { ok: true, bucket: c.bucket, path: c.path, token: "tok", tipo: "image/png" }); }
    if (u.includes("/storage/v1/object/upload/sign")) return json(200, { Key: "comprovantes/x" });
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
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}/na-coreia/winter-village-online`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}
const texto = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");

const fmt = n => "R$" + String(n) + ",00";
const card = (page, n) => page.locator("div").filter({ has: page.getByText(n, { exact: true }) }).filter({ has: page.getByLabel("aumentar") }).last();

// ── 20/12 12:00: aberto ──
{
  const { ctx, page, reg, erros } = await nova(ABERTO);
  const corpo = await texto(page);
  ok(await page.getByAltText("Winter Village Pop-up Online").isVisible() && /compra ONLINE/.test(corpo), "título (arte) e subtítulo 'compra ONLINE'");
  const pob = page.getByTestId("pob");
  ok(await pob.count() === 1 && /POB ONLINE/.test(await pob.innerText()) && !/POB OFFLINE/.test(corpo), "POB ONLINE (e não a POB OFFLINE): título aparece");
  ok(await pob.locator("img").evaluate(i => i.complete && i.naturalWidth > 300 && i.src.endsWith("/winter-village-online/pob-online.jpg")), "POB ONLINE: a imagem carrega");
  if (TELAS) { await page.getByText("AVISOS IMPORTANTES").scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: TELAS + "/wvo-celular-avisos.png" }); await pob.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: TELAS + "/wvo-celular-pob.png" }); }
  const fundo = await page.evaluate(() => { const d = [...document.querySelectorAll("div[aria-hidden='true']")].find(e => /gradient/.test(getComputedStyle(e).backgroundImage)); return d ? getComputedStyle(d).backgroundImage : ""; });
  ok(/rgb\(47, 123, 224\)/.test(fundo) && !/rgb\(15, 122, 82\)/.test(fundo), "fundo azul (e não o verde do Offline)");
  for (const a of ["Compra ONLINE do Winter Village Pop-up.", "Todos os itens serão comprados no dia 8 de janeiro", "Forms aberto até o dia 7 de janeiro", "Os itens Secret são aleatórios", "O envio da ONLINE está previsto pela JYPE para meados de abril (JYP > WH).", "Envio internacional apenas em maio.", "POB ONLINE: gastar aprox. R$200 e ganha 2 photocards ALEATÓRIOS.", "pagar agora", "até 7 de janeiro, junto com o fechamento do formulário"])
    ok(corpo.includes(a), "aviso na tela: " + a);
  ok(!/leva/i.test(corpo) && !/VENDA ATÉ|VENDA ENCERRADA/.test(corpo), "nada de leva 1 e 2 nem de janela de venda na tela");
  ok(/PEDIDOS ATÉ 07\/01/.test(corpo), "faixa 'PEDIDOS ATÉ 07/01'");
  const fotos = await page.locator("img[src^='/winter-village-online/']:not([src$='pob-online.jpg'])").evaluateAll(l => l.map(i => ({ src: i.getAttribute("src"), quebrada: i.complete && i.naturalWidth === 0 })));
  ok(fotos.length >= 34 && fotos.every(f => !f.quebrada), "34 fotos dos produtos na página, nenhuma quebrada (" + fotos.length + ")");
  const respostas = await Promise.all([...new Set(fotos.map(f => f.src))].map(async s => { const r = await page.request.get("http://localhost:" + PORTA + s); return { s, ok: r.status() === 200 && /image\/jpeg/.test(r.headers()["content-type"] || "") }; }));
  ok(respostas.length === 34 && respostas.every(r => r.ok), "cada uma das 34 fotos é servida como JPEG (" + respostas.filter(r => !r.ok).map(r => r.s).join(", ") + ")");
  for (const nome of ["SKZOO Plush Giant Ver.", "Silver Pin Badge Set by I.N", "Soon-Doong-Dori Cutlery by Lee Know", "BbokAri Plush Shoes by Felix", "SKZOO Secret Clicker Keyring", "SKZOO Reusable Bag"]) ok(corpo.includes(nome), "produto na tela: " + nome);
  ok(!corpo.includes("Reusable Bag M") && !corpo.includes("Reusable Bag XL"), "a bolsa é um item só (M e XL como tamanho)");
  ok(corpo.includes(fmt(606)) && corpo.includes(fmt(45)) && corpo.includes(fmt(105)) && corpo.includes("a partir de " + fmt(84)), "preços em R$ iguais aos do Offline (Giant 606, Roll Sticker 45, Ornament 105, bolsa a partir de 84)");
  ok(!/preço em breve/i.test(corpo) && await page.getByText("AINDA NÃO DÁ PARA PEDIR", { exact: true }).count() === 0, "nenhum item ficou com 'preço em breve' nem travado por falta de preço");
  ok([130, 80, 64, 225, 295, 275, 195, 365, 180, 390, 430, 175, 285].every(p => corpo.includes(fmt(p))), "preços dos itens novos aparecem em R$ (Glasses Case 130 … Silver Pin 430)");
  ok(await page.getByText("INDISPONÍVEL PARA COMPRA", { exact: true }).count() === 1, "o Rechargeable Handwarmer tem a etiqueta 'INDISPONÍVEL PARA COMPRA'");
  ok(await page.getByRole("button", { name: "Pagar agora" }).isVisible() && await page.getByRole("button", { name: "Pagar depois" }).isVisible() && await page.getByRole("button", { name: "PIX" }).isVisible() && await page.getByRole("button", { name: "Cartão" }).isVisible(), "pagamento: 'Pagar agora' (PIX e Cartão) e 'Pagar depois'");
  if (TELAS) { await page.screenshot({ path: TELAS + "/wvo-celular-topo.png" }); await page.getByText("SKZOO Plush Giant Ver.", { exact: true }).scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -140)); await page.waitForTimeout(300); await page.screenshot({ path: TELAS + "/wvo-celular-produtos.png" }); await page.getByText("Long Sleeve", { exact: true }).scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -140)); await page.waitForTimeout(300); await page.screenshot({ path: TELAS + "/wvo-celular-sem-preco.png" }); }

  // item novo (preço que ela mandou): aparece com o preço e dá para pedir
  const ls = card(page, "Long Sleeve");
  ok(/R\$295,00/.test(await ls.innerText()) && !/preço em breve/i.test(await ls.innerText()) && await ls.getByLabel("aumentar").isEnabled(), "item novo (Long Sleeve): R$295,00 e botão + liberado");
  // Handwarmer: indisponível, os 8 membros travados
  const hand = page.locator("div").filter({ has: page.getByText("SKZOO Rechargeable Handwarmer", { exact: true }) }).filter({ has: page.getByRole("button", { name: /ESCOLHER MEMBRO/ }) }).last();
  if (TELAS) { await hand.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: TELAS + "/wvo-celular-handwarmer.png" }); }
  await hand.getByRole("button", { name: /ESCOLHER MEMBRO/ }).click(); await page.waitForTimeout(300);
  if (TELAS) await page.screenshot({ path: TELAS + "/wvo-celular-handwarmer-janela.png" });
  const janela = await texto(page);
  const linhas = [];
  for (const m of ["Wolf Chan", "Leebit", "DWAEKKI", "Jiniret", "HAN QUOKKA", "BbokAri", "PuppyM", "FoxI.Ny"]) { const r = page.locator("div").filter({ has: page.getByText(m, { exact: true }) }).filter({ has: page.getByLabel("aumentar") }).last(); linhas.push(/INDISPONÍVEL PARA COMPRA/.test(await r.innerText()) && await r.getByLabel("aumentar").isDisabled()); }
  ok((janela.match(/INDISPONÍVEL PARA COMPRA/g) || []).length >= 8 && linhas.length === 8 && linhas.every(Boolean), "Handwarmer: os 8 membros 'INDISPONÍVEL PARA COMPRA', cada um com o botão + desligado");
  await page.getByRole("button", { name: /CONCLU/ }).click().catch(() => {}); await page.waitForTimeout(200);
  // bolsa: tamanhos M e XL com os preços do Offline
  const bolsa = page.locator("div").filter({ has: page.getByText("SKZOO Reusable Bag", { exact: true }) }).filter({ has: page.getByRole("button", { name: /ESCOLHER TAMANHO/ }) }).last();
  await bolsa.getByRole("button", { name: /ESCOLHER TAMANHO/ }).click(); await page.waitForTimeout(300);
  const tam = await texto(page);
  ok(/Tamanho M R\$84,00/.test(tam) && /Tamanho XL R\$94,00/.test(tam), "bolsa: Tamanho M R$84,00 e Tamanho XL R$94,00");
  await page.getByRole("button", { name: /CONCLU/ }).click().catch(() => {}); await page.waitForTimeout(200);

  // pedido: 2 × Roll Sticker + 1 × Music Box + 1 × Long Sleeve (item novo)
  await card(page, "SKZOO Roll Sticker").getByLabel("aumentar").click(); await page.waitForTimeout(80); await card(page, "SKZOO Roll Sticker").getByLabel("aumentar").click(); await page.waitForTimeout(80);
  await card(page, "SKZOO Music Box").getByLabel("aumentar").click(); await page.waitForTimeout(80);
  await card(page, "Long Sleeve").getByLabel("aumentar").click(); await page.waitForTimeout(150);
  const esperado = 2 * 45 + 606 + 295;
  const comCarrinho = await texto(page);
  ok(new RegExp("4 unidades " + fmt(esperado).replace(/\$/g, "\\$")).test(comCarrinho), "total do carrinho: 2 × Roll Sticker + Music Box + Long Sleeve = " + fmt(esperado) + " (visto: " + (/Total a pagar[^R]{0,30}R\$[\d.,]+/.exec(comCarrinho) || ["?"])[0] + ")");
  await page.locator("input[type=file]").first().setInputFiles({ name: "pix.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).click(); await page.waitForTimeout(1200);
  const e = reg.pedidos[0], d = e?.p_dados || {};
  ok(reg.pedidos.length === 1 && e.p_tabela === "pedidos_winter_village_online", "o pedido foi para pedidos_winter_village_online (API simulada)");
  ok(d.valor_total === esperado && d.qtd_total === 4 && d.forma_pagamento === "pix" && d.status === "aguardando", "pedido: 4 unidades, " + fmt(esperado) + ", PIX, aguardando");
  ok(d.itens?.some(i => i.produto === "SKZOO Roll Sticker" && i.qtd === 2 && i.preco === 45) && d.itens?.some(i => i.produto === "SKZOO Music Box" && i.qtd === 1 && i.preco === 606) && d.itens?.some(i => i.produto === "Long Sleeve" && i.qtd === 1 && i.preco === 295), "itens gravados com nome, quantidade e preço em R$ (inclui um item novo)");
  ok(reg.uploads.length === 1 && /winter-village-online\//.test(reg.uploads[0].path), "comprovante enviado para a pasta winter-village-online");
  ok(/Pedido registrado!/.test(await texto(page)), "tela de sucesso");
  ok(reg.escritas.filter(x => !/^PATCH joiners$/.test(x)).length === 0, "nenhuma outra escrita no banco além do pedido (API simulada)");
  ok(!erros.length, "sem erro de página" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}

// ── pagar depois: sem comprovante, e o prazo não repete o do Offline ──
{
  const { ctx, page, reg, erros } = await nova(ABERTO);
  await card(page, "SKZOO Roll Sticker").getByLabel("aumentar").click(); await page.waitForTimeout(150);
  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.waitForTimeout(200);
  const txt = await texto(page);
  ok(/Seu pedido será registrado sem pagamento agora\. O prazo de pagamento é até 7 de janeiro, junto com o fechamento do formulário\./.test(txt) && !/28 de dezembro/.test(txt), "pagar depois: o texto diz até 7 de janeiro, junto com o fechamento (e não o 28 de dezembro do Offline)");
  await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).click(); await page.waitForTimeout(1200);
  const e = reg.pedidos[0], d = e?.p_dados || {};
  ok(reg.pedidos.length === 1 && e.p_tabela === "pedidos_winter_village_online" && d.forma_pagamento === "depois" && d.status === "pendente" && d.valor_total === 45 && d.qtd_total === 1, "pedido: 1 Roll Sticker, R$45,00, pagar depois, pendente, na tabela do ONLINE");
  ok(reg.uploads.length === 0, "pagar depois: nenhum comprovante enviado");
  const fim = await texto(page);
  ok(/Pedido registrado!/.test(fim) && /Avisaremos como pagar\. O pagamento precisa ser feito até 7 de janeiro\./.test(fim) && !/28 de dezembro/.test(fim), "tela de sucesso do pagar depois: pagamento até 7 de janeiro");
  ok(!erros.length, "sem erro de página (pagar depois)" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}

// ── 07/01 às 23h: ainda aberto (a compra é no dia 8) ──
{
  const { ctx, page, erros } = await nova(ULTIMA_HORA);
  ok(await page.getByLabel("aumentar").count() > 0 && /PEDIDOS ATÉ 07\/01/.test(await texto(page)), "07/01 23h: ainda aceita pedidos (a aba OFFLINE já fechou, a ONLINE segue aberta)");
  ok(!erros.length, "sem erro de página (última hora)"); await ctx.close();
}

// ── 08/01 00h30: encerrado ──
{
  const { ctx, page, reg, erros } = await nova(ENCERRADO);
  ok(/encerrad/i.test(await texto(page)) && await page.getByLabel("aumentar").count() === 0 && reg.pedidos.length === 0, "08/01: formulário encerrado, sem botões de quantidade");
  ok(!erros.length, "sem erro de página (encerrado)"); await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
