// Teste de navegador do formulário WINTER VILLAGE POP-UP OFFLINE (/na-coreia/winter-village-offline). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/winter-village.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(tela, reduzirMovimento = false) {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark", reducedMotion: reduzirMovimento ? "reduce" : "no-preference" });
  const t0 = Date.now();
  await ctx.addInitScript(([u, ref, s, t]) => {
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
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc && rpc[1] === "pedido_loja_criar") { reg.pedidos.push(JSON.parse(req.postData() || "{}")); return json(200, { ok: true, id: "x" }); }
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}/na-coreia/winter-village-offline`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}

// ── celular ──
{
  const { ctx, page, reg, erros } = await nova({ width: 390, height: 844 });
  const corpo = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(await page.getByAltText("Winter Village Pop-up Offline").isVisible(), "a arte do evento aparece no lugar do título");
  ok(/SKZ x SKZOO Pop-up Store/.test(corpo) && /31\/12/.test(corpo), "subtítulo com o evento e a data da compra presencial");
  const imgs = await page.locator("img[src^='/winter-village/']").count();
  ok(imgs >= 23, `capa + 22 fotos de produto carregadas (${imgs})`);
  const quebradas = await page.evaluate(() => [...document.images].filter(i => i.src.includes("/winter-village/") && i.complete && i.naturalWidth === 0).map(i => i.src));
  ok(quebradas.length === 0, "nenhuma foto quebrada" + (quebradas.length ? ": " + quebradas.join(", ") : ""));
  for (const nome of ["SKZOO Plush Giant Ver.", "SKZOO Secret Ornament", "SKZOO Music Box", "SKZOO Reusable Bag XL", "SKZOO Pajama Robe"]) ok(corpo.includes(nome), `produto na tela: ${nome}`);
  ok(/O formulário ainda não está aberto para pedidos/.test(corpo), "aviso em destaque: formulário ainda não aberto");
  ok(!/preço em breve/.test(corpo) && !/R\$0,00/.test(corpo), "todos os itens têm preço (sem 'preço em breve' nem R$0,00)");
  ok(/R\$105,00/.test(corpo) && /R\$45,00/.test(corpo) && /R\$606,00/.test(corpo), "preços na tela: Secret Ornament R$105, Roll Sticker R$45, Plush Giant R$606");
  ok(/Encomenda antecipada/.test(corpo) && /não garante/.test(corpo), "avisos: encomenda antecipada e sem garantia de compra");
  const botao = page.getByRole("button", { name: /AINDA NÃO DISPONÍVEL/ });
  ok(await botao.isVisible() && await botao.isDisabled(), "botão de envio: AINDA NÃO DISPONÍVEL e desligado");
  // seletor de membro de um produto com 8 opções
  await page.getByRole("button", { name: /ESCOLHER MEMBRO/ }).first().click(); await page.waitForTimeout(300);
  const janela = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(["Wolf Chan", "DWAEKKI", "HAN QUOKKA", "FoxI.Ny"].every(n => janela.includes(n)), "janela 'ESCOLHER MEMBRO' lista os personagens");
  ok(/R\$82,00/.test(janela), "a janela mostra o preço do item (Micro ver. R$82)");
  await page.getByRole("button", { name: /CONCLU/ }).click(); await page.waitForTimeout(250);
  // carrinho: 2 × Secret Ornament (R$105) + 1 × Roll Sticker (R$45) = R$255; o botão de enviar segue desligado
  const card = n => page.locator(`xpath=(//div[contains(., "${n}") and .//button[@aria-label="aumentar"]])[last()]`);
  await card("SKZOO Secret Ornament").getByLabel("aumentar").click(); await page.waitForTimeout(100);
  await card("SKZOO Secret Ornament").getByLabel("aumentar").click(); await page.waitForTimeout(100);
  await card("SKZOO Roll Sticker").getByLabel("aumentar").click(); await page.waitForTimeout(200);
  const comCarrinho = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const totalVisto = /Total a pagar[^R]{0,40}R\$[\d.,]+/.exec(comCarrinho);
  ok(/Total a pagar · 3 unidades R\$255,00/.test(comCarrinho), "total do carrinho: 2 × R$105 + R$45 = R$255,00" + (totalVisto ? ` (visto: ${totalVisto[0]})` : " (total não apareceu)"));
  ok(await page.getByRole("button", { name: /AINDA NÃO DISPONÍVEL/ }).isDisabled(), "com itens no carrinho o botão de enviar continua desligado");
  if (TELAS) {
    await page.screenshot({ path: `${TELAS}/winter-village-celular-topo.png` }); await page.screenshot({ path: `${TELAS}/winter-village-celular-tudo.png`, fullPage: true });
    // o fim do formulário (resumo, pagamento e botão), onde há mais texto pequeno
    await page.getByRole("button", { name: /AINDA NÃO DISPONÍVEL/ }).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    await page.screenshot({ path: `${TELAS}/winter-village-celular-fim.png` });
    await page.evaluate(() => window.scrollBy(0, -800)); await page.waitForTimeout(300);
    await page.screenshot({ path: `${TELAS}/winter-village-celular-fim2.png` });
  }
  // o site em si grava a presença da conta (PATCH joiners); o que não pode existir é qualquer escrita de pedido
  const escritasDePedido = reg.escritas.filter(e => !/^PATCH joiners$/.test(e));
  ok(escritasDePedido.length === 0 && reg.pedidos.length === 0, "nenhum pedido foi enviado ao banco (API simulada)" + (escritasDePedido.length ? ": " + escritasDePedido.join(", ") : ""));
  ok(!erros.length, "sem erro de página (celular)" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}

// ── neve caindo ──
{
  const { ctx, page, erros } = await nova({ width: 390, height: 844 });
  const neve = page.getByTestId("neve");
  ok(await neve.count() === 1 && await neve.getAttribute("aria-hidden") === "true", "neve: existe e fica escondida de leitor de tela");
  ok(await page.locator(".neve-floco").count() >= 30, "neve: pelo menos 30 flocos");
  const info = await page.evaluate(() => {
    const el = document.querySelector("[data-testid=neve]"), f = document.querySelector(".neve-floco"), c = getComputedStyle(f);
    const no = document.elementFromPoint(195, 400);
    return { pe: getComputedStyle(el).pointerEvents, anim: c.animationName, disp: c.display, topo: no === el || el.contains(no) };
  });
  ok(info.pe === "none" && !info.topo, "neve: não recebe clique nem toque (pointer-events: none)");
  ok(info.anim === "neve-cai" && info.disp !== "none", "neve: os flocos estão animados");
  const y1 = await page.locator(".neve-floco").first().evaluate(e => e.getBoundingClientRect().top); await page.waitForTimeout(900);
  const y2 = await page.locator(".neve-floco").first().evaluate(e => e.getBoundingClientRect().top);
  ok(y1 !== y2, `neve: o floco desce (${Math.round(y1)} → ${Math.round(y2)})`);
  ok(!erros.length, "sem erro de página (neve)"); await ctx.close();
}
{
  const { ctx, page } = await nova({ width: 390, height: 844 }, true);
  const visiveis = await page.evaluate(() => [...document.querySelectorAll(".neve-floco")].filter(e => getComputedStyle(e).display !== "none").length);
  ok(visiveis === 0, "reduzir movimento: a neve some (nenhum floco visível)"); await ctx.close();
}

// ── computador ──
{
  const { ctx, page, erros } = await nova({ width: 1280, height: 900 });
  if (TELAS) await page.screenshot({ path: `${TELAS}/winter-village-pc-topo.png` });
  ok(await page.getByRole("button", { name: /AINDA NÃO DISPONÍVEL/ }).isDisabled(), "computador: botão desligado");
  ok(!erros.length, "sem erro de página (computador)"); await ctx.close();
}

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
