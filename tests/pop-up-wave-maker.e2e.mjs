// Teste de navegador do formulário WAVE MAKER coleção (/pop-up-wave-maker). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/pop-up-wave-maker.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5197, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const ABERTO = new Date("2026-12-22T12:00:00-03:00"), ENCERRADO = new Date("2027-01-13T00:05:00-03:00");

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova({ tela = { width: 390, height: 844 }, url = "/pop-up-wave-maker", agora = ABERTO, logada = true } = {}) {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark" });
  const t0 = agora.getTime();
  await ctx.clock.install({ time: agora }); await ctx.clock.resume();
  if (logada) await ctx.addInitScript(([u, ref, s, t]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao(t0), t0]);
  const reg = { escritas: [], pedidos: [] };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao(t0).user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc && rpc[1] === "pedido_loja_criar") { reg.pedidos.push(JSON.parse(req.postData() || "{}")); return json(200, { ok: true, id: "x" }); }
    if (rpc) return json(200, !logada ? null : rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}${url}`, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  return { ctx, page, reg, erros };
}
const corpo = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");
const card = (page, foto) => page.locator(`xpath=//img[@src="/pop-up-wave-maker/${foto}"]/ancestor::div[.//button[@aria-label="aumentar"]][1]`);
const fotos = page => page.locator("img[src^='/pop-up-wave-maker/']").count();
const titulos = page => page.getByRole("heading", { level: 2 }).allInnerTexts();
const botao = page => page.getByRole("button", { name: /CONFIRMAR PEDIDO/ });

// ── celular: tela, filtro, carrinho, pedido ──
{
  const { ctx, page, reg, erros } = await nova();
  await page.getByText("AVISOS IMPORTANTES").waitFor({ timeout: 30000 }).catch(() => {});
  let t = await corpo(page);
  ok(/WAVE MAKER/.test(t) && /PEDIDOS ATÉ 12\/01 às 23h59/i.test(t), "topo: nome e prazo");
  ok(/meados de abril de 2027/.test(t) && /serão cobrados depois/.test(t) && !/brinde|\bPOB\b/i.test(t), "topo: previsão de envio e fretes; sem brinde/POB");
  ok(await fotos(page) === 39, `39 fotos de produto (${await fotos(page)})`);
  // as fotos carregam quando chegam perto da tela: leva cada uma até a vista e espera
  const quebradas = await page.evaluate(async () => { const ruins = []; for (const i of document.querySelectorAll("img[src^='/pop-up-wave-maker/']")) { i.scrollIntoView({ block: "center" });
    if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); }); if (!(i.complete && i.naturalWidth > 0)) ruins.push(i.getAttribute("src")); } window.scrollTo(0, 0); return ruins; });
  ok(quebradas.length === 0, `nenhuma foto quebrada ${quebradas.join(", ")}`);
  ok(JSON.stringify((await titulos(page)).map(x => x.toUpperCase())) === JSON.stringify(["GERAL", "KEY HOLDER SKZOO", "ACRYLIC STAND", "POSTER", "PHOTO BADGE"]), "produtos separados por categoria");
  ok(/R\$\s?490,00/.test(t) && /R\$\s?260,00/.test(t) && /R\$\s?25,00/.test(t) && !/¥/.test(t), "preços só em reais");
  ok(/Medidas: altura 69 x largura 67 cm/.test(t), "medidas à mostra");
  const larg = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  ok(larg[0] <= larg[1], `sem rolagem lateral no celular (${larg[0]} em ${larg[1]})`);
  if (TELAS) await page.screenshot({ path: `${TELAS}/wm-celular-topo.png` });

  await page.getByRole("button", { name: "Hyunjin · Jiniret" }).click(); await page.waitForTimeout(300);
  ok(await fotos(page) === 4 && (await titulos(page)).length === 4, "filtro Hyunjin · Jiniret: só os 4 itens dele, por categoria");
  if (TELAS) { await page.getByRole("button", { name: "Hyunjin · Jiniret" }).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${TELAS}/wm-celular-filtro.png` }); }
  await card(page, "photo-badge-hyunjin.jpg").getByLabel("aumentar").click();
  await page.getByRole("button", { name: "Todos" }).click(); await page.waitForTimeout(300);
  ok(await fotos(page) === 39, "'Todos' volta a mostrar os 39");
  await card(page, "jacket-m.jpg").getByLabel("aumentar").click();
  await card(page, "jacket-m.jpg").getByLabel("aumentar").click();
  await card(page, "acrylic-stand-felix.jpg").getByLabel("aumentar").click();
  await card(page, "acrylic-stand-i-n.jpg").getByLabel("aumentar").click();
  await page.waitForTimeout(300);
  t = await corpo(page);
  ok(/Total a pagar · 5 unidades R\$\s?1\.?085,00/.test(t), "total ao vivo: 2×490 + 40 + 40 + 25 = R$ 1.085,00");
  ok((t.match(/Acrylic Stand ☆ Felix/g) || []).length === 1 && /☆ I\.N/.test(t), "resumo: um título por produto, com as opções embaixo");
  // um item escondido pelo filtro continua no carrinho
  await page.getByRole("button", { name: "Felix · BbokAri" }).click(); await page.waitForTimeout(200);
  ok(/Total a pagar · 5 unidades/.test(await corpo(page)), "filtrar não tira itens do carrinho");
  await page.getByRole("button", { name: "Todos" }).click();

  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.waitForTimeout(200);
  ok(/prazo de pagamento é até 13 de janeiro/.test(await corpo(page)), "pagar depois: prazo 13 de janeiro");
  await botao(page).click(); await page.waitForTimeout(400);
  ok(/Marque a confirmação/.test(await corpo(page)) && reg.pedidos.length === 0, "sem o aceite o pedido não sai");
  await page.getByRole("checkbox").check();
  if (TELAS) { await botao(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${TELAS}/wm-celular-fim.png` }); }
  await botao(page).click(); await page.getByText("Pedido registrado!").waitFor({ timeout: 8000 }).catch(() => {});
  const env = reg.pedidos[0];
  ok(reg.pedidos.length === 1 && env.p_tabela === "pedidos_pop_up_wave_maker", "pedido enviado uma vez, para a tabela nova");
  ok(env?.p_dados.valor_total === 1085 && env.p_dados.qtd_total === 5 && env.p_dados.forma_pagamento === "depois" && env.p_dados.status === "pendente" && env.p_dados.email === ANA.email,
    "pedido: 5 unidades, R$ 1.085, pagar depois, com os dados do cadastro");
  const resumo = (await page.getByTestId("resumo-sucesso").innerText().catch(() => "")).replace(/\s+/g, " ");
  ok(/2× Jacket · M R\$\s?980,00/.test(resumo) && /1× Photo Badge · Hyunjin/.test(resumo) && /Total · 5 un R\$\s?1\.?085,00/.test(resumo), "a confirmação mostra o resumo do pedido");
  ok(await page.getByRole("link", { name: /Entrar no grupo/ }).getAttribute("href") === "https://chat.whatsapp.com/LoJCNp8htV31x9oeYvPqyc", "o botão leva ao grupo da WAVE MAKER");
  if (TELAS) await page.screenshot({ path: `${TELAS}/wm-celular-sucesso.png` });
  ok(reg.escritas.filter(e => !/^PATCH joiners$/.test(e)).length === 0, "nenhuma outra escrita no banco");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}

// ── pagar agora exige comprovante ──
{
  const { ctx, page, reg } = await nova();
  await card(page, "cap.jpg").getByLabel("aumentar").click();
  await page.getByRole("checkbox").check();
  await botao(page).click(); await page.waitForTimeout(400);
  ok(/Anexe o comprovante do PIX/.test(await corpo(page)) && reg.pedidos.length === 0, "PIX sem comprovante não sai");
  await ctx.close();
}

// ── tela aberta antes do prazo, clique depois ──
{
  const { ctx, page, reg } = await nova({ agora: new Date("2027-01-12T23:58:00-03:00") });
  await card(page, "cap.jpg").getByLabel("aumentar").click();
  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.getByRole("checkbox").check();
  await page.clock.setSystemTime(ENCERRADO);
  await botao(page).click(); await page.waitForTimeout(400);
  const depois = await corpo(page);
  ok(/Pedidos encerrados em 12\/01 às 23h59/.test(depois) && reg.pedidos.length === 0 && !/Pedido registrado/.test(depois), "passou do prazo com a tela aberta: o clique não envia e a tela vira 'encerrados'");
  await ctx.close();
}

// ── depois do prazo ──
{
  const { ctx, page } = await nova({ agora: ENCERRADO });
  const t = await corpo(page);
  ok(/Pedidos encerrados em 12\/01 às 23h59/.test(t) && await botao(page).count() === 0 && await page.getByLabel("aumentar").count() === 0, "encerrado: sem botão de pedido nem quantidade");
  ok(await fotos(page) === 39, "encerrado: os itens continuam para consulta");
  await ctx.close();
}

// ── sem conta, computador e card em pré-vendas ──
{
  const a = await nova({ logada: false });
  ok(await a.page.getByTestId("exige-conta").isVisible() && await fotos(a.page) === 0, "sem conta: pede para entrar, não mostra o formulário");
  await a.ctx.close();
  const b = await nova({ tela: { width: 1280, height: 900 } });
  if (TELAS) await b.page.screenshot({ path: `${TELAS}/wm-computador.png` });
  ok(await fotos(b.page) === 39 && !b.erros.length, "computador: abre sem erro");
  await b.ctx.close();
  const c = await nova({ url: "/prevenda" });
  await c.page.getByText("WAVE MAKER · COLEÇÃO OFICIAL").first().waitFor({ timeout: 15000 }).catch(() => {});
  const t = await corpo(c.page);
  ok(/WAVE MAKER · COLEÇÃO OFICIAL/.test(t) && /39 itens · de R\$ 25 a R\$ 490/.test(t), "o card aparece em Pré-vendas");
  await c.ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
