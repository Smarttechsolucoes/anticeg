// Teste de navegador da página com duas abas do Winter Village (/na-coreia/winter-village): OFFLINE e ONLINE. API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Confere: aba padrão por data, links antigos abrindo a aba certa, troca de aba (fundo, POB, itens), cada pedido na tabela da sua aba, aba encerrada.
// API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado. O relógio do navegador é fixado, para o teste não depender do dia em que roda.
// Uso: node tests/winter-village-online.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5197, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000009";
const ANA = { id: 9, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 * 24 * 30 })}.assinatura`;
const sessao = t => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600 * 24 * 30, expires_at: Math.floor(t / 1000) + 3600 * 24 * 30, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const ABERTO = new Date("2026-12-20T12:00:00-03:00"), SO_ONLINE = new Date("2026-12-27T12:00:00-03:00"), TUDO_FECHADO = new Date("2027-01-08T00:30:00-03:00");

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(agora, caminho = "/na-coreia/winter-village", tela = { width: 390, height: 844 }) {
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
  await page.goto(`http://localhost:${PORTA}${caminho}`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}
const texto = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");

const card = (page, n) => page.locator("div").filter({ has: page.getByText(n, { exact: true }) }).filter({ has: page.getByLabel("aumentar") }).last();
const fundo = page => page.evaluate(() => { const d = [...document.querySelectorAll("div[aria-hidden='true']")].find(e => /gradient/.test(getComputedStyle(e).backgroundImage)); return d ? getComputedStyle(d).backgroundImage : ""; });
const ehOffline = async page => /rgb\(15, 122, 82\)/.test(await fundo(page)) && await page.getByAltText("Winter Village Pop-up Offline").isVisible();
const ehOnline = async page => /rgb\(47, 123, 224\)/.test(await fundo(page)) && await page.getByAltText("Winter Village Pop-up Online").isVisible();
const aba = (page, id) => page.locator("[role=tab][data-aba=" + id + "]");

// ── link geral, 20/12: as duas abas abertas, abre o Offline; troca de aba ──
{
  const { ctx, page, reg, erros } = await nova(ABERTO);
  const abas = page.getByRole("tab");
  ok(await abas.count() === 3 && /OFFLINE/.test(await abas.nth(0).innerText()) && /ONLINE/.test(await abas.nth(1).innerText()) && /MEMBER CLAIM/.test(await abas.nth(2).innerText()), "três abas: OFFLINE, ONLINE e MEMBER CLAIM");
  ok(/até 26\/12/.test(await aba(page, "offline").innerText()) && /até 07\/01/.test(await aba(page, "online").innerText()), "cada aba mostra o prazo dos pedidos (26/12 e 07/01)");
  ok(await ehOffline(page) && await aba(page, "offline").getAttribute("aria-selected") === "true", "link geral abre a aba OFFLINE (fundo verde, arte do Offline)");
  ok(await page.getByTestId("pob").count() === 1, "aba OFFLINE mostra a POB OFFLINE");
  ok(await page.getByText("SKZOO Reusable Bag M", { exact: true }).count() === 1, "aba OFFLINE: itens do Offline (Reusable Bag M separada)");
  if (TELAS) await page.screenshot({ path: TELAS + "/abas-offline.png" });
  await card(page, "SKZOO Roll Sticker").getByLabel("aumentar").click(); await page.waitForTimeout(150);
  ok(/1 unidade/.test(await texto(page)), "item do Offline entra no carrinho");
  await aba(page, "online").click(); await page.waitForTimeout(500);
  if (TELAS) await page.screenshot({ path: TELAS + "/abas-online.png" });
  ok(await ehOnline(page) && await aba(page, "online").getAttribute("aria-selected") === "true", "clicar em ONLINE troca para o fundo azul e a arte do Online");
  ok(!/POB OFFLINE/.test(await texto(page)) && await page.getByText("SKZOO Reusable Bag", { exact: true }).count() === 1 && await page.getByText("SKZOO Reusable Bag M", { exact: true }).count() === 0, "aba ONLINE: sem a POB OFFLINE (a Online pode ter a própria) e com os itens do Online");
  ok(/PEDIDOS ATÉ 07\/01/.test(await texto(page)) && !/1 unidade/.test(await texto(page)), "aba ONLINE: prazo 07/01 e carrinho começa limpo");
  ok(new URL(page.url()).pathname === "/na-coreia/winter-village-online", "o endereço acompanha a aba (…-online)");
  await aba(page, "offline").click(); await page.waitForTimeout(500);
  ok(await ehOffline(page) && new URL(page.url()).pathname === "/na-coreia/winter-village-offline", "voltar para OFFLINE: fundo verde e endereço …-offline");
  ok(!erros.length, "sem erro de página (troca de abas)" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}

// ── cada aba manda o pedido para a tabela dela ──
for (const [id, tabela, item, total, rotulo] of [["offline", "pedidos_winter_village", "SKZOO Roll Sticker", 45, "OFFLINE"], ["online", "pedidos_winter_village_online", "SKZOO Roll Sticker", 45, "ONLINE"]]) {
  const { ctx, page, reg, erros } = await nova(ABERTO);
  if (id === "online") { await aba(page, "online").click(); await page.waitForTimeout(500); }
  await card(page, item).getByLabel("aumentar").click(); await page.waitForTimeout(150);
  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.waitForTimeout(200);
  await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).click(); await page.waitForTimeout(1200);
  const e = reg.pedidos[0], d = e?.p_dados || {};
  ok(reg.pedidos.length === 1 && e.p_tabela === tabela && d.valor_total === total && d.forma_pagamento === "depois", "aba " + rotulo + ": o pedido vai para " + tabela + " (R$" + total + ", pagar depois)");
  ok(/Pedido registrado!/.test(await texto(page)) && !erros.length, "aba " + rotulo + ": tela de sucesso, sem erro de página"); await ctx.close();
}

// ── MEMBER CLAIM: só o Secret Ornament, R$130, sem POB, vermelho, só pagar depois ──
const ehClaim = async page => /rgb\(214, 40, 57\)/.test(await fundo(page)) && await page.getByAltText("Winter Village Member Claim").isVisible();
{
  const { ctx, page, reg, erros } = await nova(ABERTO);
  await aba(page, "claim").click(); await page.waitForTimeout(500);
  if (TELAS) await page.screenshot({ path: TELAS + "/abas-claim.png" });
  if (TELAS) { await page.getByText("ESCOLHER MEMBRO", { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {}); await page.getByText("Wolf Chan", { exact: true }).first().scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -300)); await page.waitForTimeout(300); await page.screenshot({ path: TELAS + "/abas-claim-itens.png" }); }
  const corpo = await texto(page);
  ok(await ehClaim(page) && await aba(page, "claim").getAttribute("aria-selected") === "true" && new URL(page.url()).pathname === "/na-coreia/winter-village-member-claim", "aba MEMBER CLAIM: fundo vermelho, arte e endereço …-member-claim");
  ok(await page.getByTestId("pob").count() === 0 && !/POB (OFFLINE|ONLINE)/.test(corpo) && /Não inclui nenhuma POB/.test(corpo), "MEMBER CLAIM: sem nenhuma POB (e o aviso diz isso)");
  ok(await page.getByText("SKZOO Secret Ornament", { exact: true }).count() === 2 /* o item e o destaque no aviso */ && !/SKZOO Plush Giant|SKZOO Mug|Roll Sticker/.test(corpo), "MEMBER CLAIM: só o SKZOO Secret Ornament");
  ok((corpo.match(/R\$130,00/g) || []).length >= 8 && !/PEDIDOS ATÉ/.test(corpo), "MEMBER CLAIM: R$130,00 em cada um dos 8 membros e sem prazo de pedidos");
  ok(/MEMBER CLAIM:/.test(corpo) && /apenas depois de garantir o item/.test(corpo), "aviso: pagamento apenas depois de garantir o item");
  ok(await page.getByRole("button", { name: "Pagar agora" }).count() === 0 && await page.getByRole("button", { name: "PIX" }).count() === 0 && await page.getByRole("button", { name: "Cartão" }).count() === 0 && await page.locator("input[type=file]").count() === 0, "MEMBER CLAIM: sem pagar agora (nem PIX, nem cartão, nem comprovante)");
  // pedido: 1 × Leebit + 2 × FoxI.Ny = 3 × R$130 = R$390, pagar depois
  const linha = n => page.locator("div").filter({ has: page.getByText(n, { exact: true }) }).filter({ has: page.getByLabel("aumentar") }).last();
  await linha("Leebit").getByLabel("aumentar").click(); await page.waitForTimeout(80);
  await linha("FoxI.Ny").getByLabel("aumentar").click(); await page.waitForTimeout(80); await linha("FoxI.Ny").getByLabel("aumentar").click(); await page.waitForTimeout(150);
  ok(/3 unidades R\$390,00/.test(await texto(page)), "carrinho: 3 unidades, R$390,00 (3 × R$130)");
  await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).click(); await page.waitForTimeout(1200);
  const e = reg.pedidos[0], d = e?.p_dados || {};
  ok(reg.pedidos.length === 1 && e.p_tabela === "pedidos_winter_village_claim" && d.valor_total === 390 && d.qtd_total === 3 && d.forma_pagamento === "depois" && d.status === "pendente", "pedido vai para pedidos_winter_village_claim: 3 unidades, R$390, pagar depois, pendente");
  ok(d.itens?.some(i => i.produto === "SKZOO Secret Ornament" && i.opcao === "Leebit" && i.qtd === 1 && i.preco === 130) && d.itens?.some(i => i.opcao === "FoxI.Ny" && i.qtd === 2), "itens gravados com membro, quantidade e preço R$130");
  ok(reg.uploads.length === 0 && !d.comprovante_url, "nenhum comprovante enviado");
  const fim = await texto(page);
  ok(/Pedido registrado!/.test(fim) && /Avisaremos quando o seu item for garantido e como pagar\./.test(fim), "tela de sucesso: avisa que o pagamento vem depois de garantir o item");
  ok(reg.escritas.filter(x => !/^PATCH joiners$/.test(x)).length === 0, "nenhuma outra escrita no banco além do pedido");
  ok(!erros.length, "sem erro de página (member claim)" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}
{
  const { ctx, page, erros } = await nova(ABERTO, "/na-coreia/winter-village-member-claim");
  ok(await ehClaim(page) && await aba(page, "claim").getAttribute("aria-selected") === "true", "link /na-coreia/winter-village-member-claim abre a aba MEMBER CLAIM");
  await aba(page, "offline").click(); await page.waitForTimeout(500);
  ok(await ehOffline(page), "voltar para OFFLINE a partir do claim");
  ok(!erros.length, "sem erro de página (link claim)"); await ctx.close();
}

// ── links antigos abrem a aba certa ──
for (const [caminho, certa] of [["/na-coreia/winter-village-offline", "offline"], ["/na-coreia/winter-village-online", "online"], ["/na-coreia/winter-village-online/", "online"]]) {
  const { ctx, page, erros } = await nova(ABERTO, caminho);
  ok(await aba(page, certa).getAttribute("aria-selected") === "true" && (certa === "offline" ? await ehOffline(page) : await ehOnline(page)), "link antigo " + caminho + " abre a aba " + certa.toUpperCase());
  ok(!erros.length, "sem erro de página (" + caminho + ")"); await ctx.close();
}

// ── 27/12: o Offline já fechou (26/12), o link geral abre direto no Online ──
{
  const { ctx, page, erros } = await nova(SO_ONLINE);
  ok(await ehOnline(page) && await aba(page, "online").getAttribute("aria-selected") === "true", "27/12: o link geral abre no ONLINE (o Offline já fechou)");
  ok(/OFFLINE[\s\S]*encerrado/.test(await aba(page, "offline").innerText()), "27/12: a aba OFFLINE mostra 'encerrado'");
  await aba(page, "offline").click(); await page.waitForTimeout(500);
  ok(await ehOffline(page) && /encerrad/i.test(await texto(page)) && await page.getByLabel("aumentar").count() === 0, "27/12: abrir a aba OFFLINE mostra o formulário encerrado, sem botões de quantidade");
  ok(!erros.length, "sem erro de página (27/12)"); await ctx.close();
}

// ── 08/01: tudo encerrado ──
{
  const { ctx, page, erros } = await nova(TUDO_FECHADO);
  ok(await ehClaim(page) && /OFFLINE[\s\S]*encerrado/.test(await aba(page, "offline").innerText()) && /ONLINE[\s\S]*encerrado/.test(await aba(page, "online").innerText()), "08/01: Offline e Online encerrados; o link geral abre no MEMBER CLAIM (sem prazo, segue aberto)");
  await aba(page, "online").click(); await page.waitForTimeout(400);
  ok(/encerrad/i.test(await texto(page)) && await page.getByLabel("aumentar").count() === 0, "08/01: aba ONLINE encerrada, sem botões de quantidade");
  ok(!erros.length, "sem erro de página (08/01)"); await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
