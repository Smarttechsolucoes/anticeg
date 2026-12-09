// Teste de navegador da área COREIA do painel admin (/admin/coreia-personal-shop): lista de wishlists, fotos pelo link assinado, status e visão de produtos.
// API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado nem alterado.
// Uso: node tests/admin-coreia.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
process.env.VITE_NA_COREIA_ABERTA = "true";   // a página principal /na-coreia fica bloqueada (só admin) sem isto; este teste olha o conteúdo dela
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5196, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-0000000000aa";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: "dona@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: "dona@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const foto = n => `https://${REF}.supabase.co/storage/v1/object/public/comprovantes/personal-shop/00000000-0000-4000-8000-00000000000${n}.jpg`;
const ID_A = "aaaaaaaa-0000-4000-8000-000000000001", ID_B = "bbbbbbbb-0000-4000-8000-000000000002", ID_C = "cccccccc-0000-4000-8000-000000000003";
const PEDIDOS = [
  { id: ID_A, created_at: "2026-12-20T15:00:00Z", nome: "Ana Souza", email: "ana@exemplo.com", social: "@ana", status: "recebido", qtd_total: 3, aceite: true, itens: [
    { n: 1, foto_url: foto(1), produto: "Máscara de argila", marca: "Innisfree", categoria: "Skincare", qtd: 2, loja: "Olive Young", link: "https://global.oliveyoung.com/goods/1", orcamento_max: 45.5, info: "versão verde" },
    { n: 2, foto_url: foto(2), produto: null, marca: null, categoria: "K-pop", qtd: 1, loja: null, link: null, orcamento_max: null, info: null }] },
  { id: ID_B, created_at: "2026-12-21T10:00:00Z", nome: "Bia Lima", email: "bia@exemplo.com", social: "@bia", status: "em_analise", qtd_total: 3, aceite: true, itens: [
    { n: 1, foto_url: "https://evil.example/pixel.png", produto: "Item suspeito", marca: null, categoria: "Colecionáveis", qtd: 3, loja: null, link: "javascript:alert(1)", orcamento_max: null, info: null }] },
  { id: ID_C, created_at: "2026-12-22T09:00:00Z", nome: "Cris Alves", email: "cris@exemplo.com", social: "@cris", status: "cancelado", qtd_total: 5, aceite: true, itens: [
    { n: 1, foto_url: foto(3), produto: "Item cancelado", marca: null, categoria: "Skincare", qtd: 5, loja: null, link: null, orcamento_max: null, info: null }] },
];
// Pocamarket: mesma tela, com photocards
const fotoPM = n => `https://${REF}.supabase.co/storage/v1/object/public/comprovantes/pocamarket/10000000-0000-4000-8000-00000000000${n}.jpg`;
const ID_PM1 = "dddddddd-0000-4000-8000-000000000004", ID_PM2 = "eeeeeeee-0000-4000-8000-000000000005";
const SOLICITACOES = [
  { id: ID_PM1, created_at: "2026-12-20T15:00:00Z", nome: "Duda Reis", email: "duda@exemplo.com", social: "@duda", status: "recebido", qtd_total: 3, aceite: true, itens: [
    { n: 1, foto_url: fotoPM(1), artista: "Stray Kids", membro: "Felix", album: "5-STAR", vendedor: "pocashop", link: "https://pocamarket.com/item/1", preco_krw: 15000, qtd: 2, info: "aceito outra versão" },
    { n: 2, foto_url: fotoPM(2), artista: "TWICE", membro: null, album: null, vendedor: null, link: null, preco_krw: null, qtd: 1, info: null }] },
  { id: ID_PM2, created_at: "2026-12-21T10:00:00Z", nome: "Eva Melo", email: "eva@exemplo.com", social: "@eva", status: "recebido", qtd_total: 1, aceite: true, itens: [
    { n: 1, foto_url: fotoPM(3), artista: "Stray Kids", membro: "Felix", album: "ATE", vendedor: null, link: null, preco_krw: 9000, qtd: 1, info: null }] },
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${PORTA}` });
await ctx.addInitScript(([u, sess, ref]) => {
  localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
  localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
  localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sess));
}, [{ cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true, ativacao_liberada: true, twitter: "@nandaverseo_c", email: "dona@exemplo.com" }, sessao(), REF]);

const reg = { urlsAssinadas: [], patches: [], patchesPM: [], externos: [] };
await ctx.route("**/*", async route => {
  const req = route.request(), u = req.url(), m = req.method();
  if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
  const json = (status, body, h = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...h } });
  if (u.includes("evil.example")) { reg.externos.push(u); return route.fulfill({ status: 200, contentType: "image/png", body: PNG }); }
  if (u.startsWith("https://fotos.exemplo.test/")) return route.fulfill({ status: 200, contentType: "image/png", body: PNG, headers: { "access-control-allow-origin": "*" } });
  if (u.includes("/functions/v1/comprovante-url")) { const c = JSON.parse(req.postData() || "{}"); reg.urlsAssinadas.push(c.path); return json(200, { ok: true, url: `https://fotos.exemplo.test/${encodeURIComponent(c.path)}` }); }
  if (u.includes("supabase.co/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : p === "/logout" ? route.fulfill({ status: 204, body: "" }) : json(200, {}); }
  if (u.includes("/rest/v1/rpc/is_admin")) return json(200, true);
  if (u.includes("/rest/v1/rpc/meu_estado_conta")) return json(200, { vinculada: true, concluido: true, joiner_id: 1, cog: "nandaverseo_c", nome_site: "Dona", arroba: "@nandaverseo_c", email_mascarado: "d***@exemplo.com" });
  if (u.includes("/rest/v1/rpc/meu_cog")) return json(200, "nandaverseo_c");
  if (u.includes("/rest/v1/pedidos_personal_shop")) {
    if (m === "PATCH") { reg.patches.push({ url: decodeURIComponent(new URL(u).search), corpo: JSON.parse(req.postData() || "{}") }); return route.fulfill({ status: 204, body: "", headers: { "access-control-allow-origin": "*" } }); }
    const cont = decodeURIComponent(new URL(u).search);
    if (m === "HEAD" || /select=id/.test(cont)) { const n = PEDIDOS.filter(p => p.status === "recebido").length; return route.fulfill({ status: 200, body: "", headers: { "content-range": `*/${n}`, "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" } }); }
    return json(200, PEDIDOS, { "content-range": `0-${PEDIDOS.length - 1}/${PEDIDOS.length}` });
  }
  if (u.includes("/rest/v1/pedidos_pocamarket")) {
    if (m === "PATCH") { reg.patchesPM.push({ url: decodeURIComponent(new URL(u).search), corpo: JSON.parse(req.postData() || "{}") }); return route.fulfill({ status: 204, body: "", headers: { "access-control-allow-origin": "*" } }); }
    const cont = decodeURIComponent(new URL(u).search);
    if (m === "HEAD" || /select=id/.test(cont)) { const n = SOLICITACOES.filter(p => p.status === "recebido").length; return route.fulfill({ status: 200, body: "", headers: { "content-range": `*/${n}`, "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" } }); }
    return json(200, SOLICITACOES, { "content-range": `0-${SOLICITACOES.length - 1}/${SOLICITACOES.length}` });
  }
  if (u.includes("supabase.co/rest/v1/")) { const objeto = (req.headers()["accept"] || "").includes("pgrst.object"); return json(200, objeto ? {} : [], { "content-range": "*/0" }); }
  return route.fulfill({ status: 204, body: "" });
});
const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
await page.goto(`http://localhost:${PORTA}/admin`, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
// (o painel não abre itens por endereço direto, nem os existentes: a pessoa chega pelo menu)
await page.locator(".admin-sidebar-item", { hasText: "Personal Shopper" }).click(); await page.waitForTimeout(600);

const corpo = () => page.locator("body").innerText();
// o modo de desenvolvimento do React (StrictMode) roda cada efeito duas vezes: contamos fotos DISTINTAS, não chamadas
const assinadas = () => [...new Set(reg.urlsAssinadas)];
const cartao = nome => page.getByTestId("coreia-wishlist").filter({ hasText: nome });
if (!(await corpo()).includes("COREIA — PERSONAL SHOPPER")) { console.log("DEBUG página:", (await corpo()).slice(0, 600)); if (FOTOS) await page.screenshot({ path: `${FOTOS}/admin-coreia-debug.png` }); }

ok((await corpo()).includes("COREIA — PERSONAL SHOPPER"), "clicar em Coreia › Personal Shopper no menu abre a área");
const item = page.locator(".admin-sidebar-item", { hasText: "Personal Shopper" });
ok(await page.locator(".admin-sidebar-group-label", { hasText: "Na Coreia" }).count() === 1 && await item.count() === 1, "o menu tem o grupo 'Na Coreia' com o item 'Personal Shopper'");
const linkMenu = page.locator("a.admin-sidebar-item", { hasText: "Página dos joiners" });
ok(await linkMenu.count() === 1 && (await linkMenu.getAttribute("href")) === "/na-coreia" && (await linkMenu.getAttribute("target")) === "_blank" && (await linkMenu.getAttribute("rel")).includes("noopener"), "o menu tem 'Página dos joiners ↗' que abre /na-coreia em nova aba");
const quadro = page.getByTestId("links-joiners");
const txtQuadro = await quadro.innerText();
ok(txtQuadro.includes("https://anticeg.vercel.app/na-coreia") && txtQuadro.includes("https://anticeg.vercel.app/na-coreia/personal-shop"), "o quadro mostra os links completos da página Na Coreia e do Personal Shopper");
await quadro.getByRole("button", { name: "Copiar link" }).first().click();
ok((await page.evaluate(() => navigator.clipboard.readText())) === "https://anticeg.vercel.app/na-coreia" && /copiado/.test(await quadro.innerText()), "'Copiar link' copia o endereço completo e avisa");
const copiarDaLinha = n => quadro.locator("button").nth(n);   // o rótulo vira "✓ copiado" depois do clique, então a linha é achada pela posição
await copiarDaLinha(1).click();
ok((await page.evaluate(() => navigator.clipboard.readText())) === "https://anticeg.vercel.app/na-coreia/personal-shop", "o link do formulário também copia");
ok((await quadro.getByRole("link", { name: "Abrir ↗" }).nth(1).getAttribute("href")) === "/na-coreia/personal-shop", "'Abrir ↗' leva ao formulário dos joiners");
await copiarDaLinha(2).click();
ok((await page.evaluate(() => navigator.clipboard.readText())) === "https://anticeg.vercel.app/na-coreia/coolhunting", "o link do mural Seoul Coolhunting também está no quadro");
ok((await quadro.getByRole("link", { name: "Abrir ↗" }).nth(2).getAttribute("href")) === "/na-coreia/coolhunting", "'Abrir ↗' do mural leva ao mural");
await copiarDaLinha(3).click();
ok((await page.evaluate(() => navigator.clipboard.readText())) === "https://anticeg.vercel.app/na-coreia/pocamarket" && (await quadro.getByRole("link", { name: "Abrir ↗" }).nth(3).getAttribute("href")) === "/na-coreia/pocamarket", "o link do formulário do Pocamarket também está no quadro");
ok((await item.locator(".admin-sidebar-badge").innerText()) === "1", "o selo do menu conta só as wishlists novas (1)");
ok(/2 wishlists · 3 produtos · 6 unidades/.test(await corpo()), "resumo sem canceladas: 2 wishlists · 3 produtos · 6 unidades");
ok(/Colecionáveis 3 un · Skincare 2 un · K-pop 1 un/.test(await corpo()), "resumo por categoria (maior primeiro, sem canceladas)");
ok(await page.getByTestId("coreia-wishlist").count() === 1 && await cartao("Ana Souza").count() === 1, "filtro padrão 'novas': só a Ana");
ok(reg.urlsAssinadas.length === 0, "lista fechada: nenhuma foto foi pedida ainda (nada de dezenas de chamadas de uma vez)");

await cartao("Ana Souza").getByRole("button", { name: /Ver produtos e fotos/ }).click();
await page.waitForFunction(() => document.querySelectorAll("img[alt='Foto de referência']").length === 2, null, { timeout: 8000 });
ok(assinadas().length === 2 && assinadas().every(p => /^personal-shop\/00000000-0000-4000-8000-00000000000[12]\.jpg$/.test(p)), "abrir a wishlist pede o link assinado das 2 fotos (bucket privado)");
const txtA = await cartao("Ana Souza").innerText();
ok(/Máscara de argila/.test(txtA) && /Innisfree · Skincare/.test(txtA) && /Loja: Olive Young/.test(txtA) && /R\$ 45,50 por un/.test(txtA) && /versão verde/.test(txtA) && /Produto de referência/.test(txtA), "mostra nome, marca, categoria, loja, orçamento, observação e o produto sem nome");
const a = cartao("Ana Souza").locator("a", { hasText: "oliveyoung" });
ok((await a.getAttribute("href")) === "https://global.oliveyoung.com/goods/1" && (await a.getAttribute("rel")).includes("noopener") && (await a.getAttribute("target")) === "_blank", "o link do produto abre em nova aba com segurança");
if (FOTOS) await page.screenshot({ path: `${FOTOS}/admin-coreia-pessoas.png`, fullPage: true });
await cartao("Ana Souza").locator("img[alt='Foto de referência']").first().click();
ok(await page.locator("div[style*='position: fixed'] img[alt='Foto de referência']").count() === 1, "clicar na foto abre ela ampliada");
await page.locator("div[style*='position: fixed']").click(); ok(await page.locator("div[style*='position: fixed'] img[alt='Foto de referência']").count() === 0, "clicar de novo fecha");

await page.getByRole("button", { name: /^todas/ }).click();
ok(await page.getByTestId("coreia-wishlist").count() === 3, "filtro 'todas': as 3 wishlists, inclusive a cancelada");
await cartao("Bia Lima").getByRole("button", { name: /Ver produtos e fotos/ }).click();
await page.waitForTimeout(600);
ok(await cartao("Bia Lima").locator("a").count() === 0, "link que não é http(s) (javascript:) NÃO vira link clicável");
ok(/sem foto/.test(await cartao("Bia Lima").innerText()) && reg.externos.length === 0, "foto com endereço de fora não é carregada no navegador de quem administra");
ok(assinadas().length === 2, "nenhum link assinado foi pedido para a foto inválida");

await page.getByRole("button", { name: /^novas/ }).click();
await cartao("Ana Souza").getByRole("button", { name: "Em análise" }).click();
await page.waitForFunction(() => document.querySelectorAll("[data-testid=coreia-wishlist]").length === 0, null, { timeout: 5000 });
ok(reg.patches.length === 1 && reg.patches[0].corpo.status === "em_analise" && new RegExp(`id=eq\\.${ID_A}`).test(reg.patches[0].url), "'Em análise' grava só o status, só nessa wishlist (id=eq.…)");
ok(await page.locator(".admin-sidebar-item", { hasText: "Personal Shopper" }).locator(".admin-sidebar-badge").count() === 0, "o selo do menu cai para 0 depois de tirar da fila de novas");
await page.getByRole("button", { name: /^em análise/ }).click();
ok(await page.getByTestId("coreia-wishlist").count() === 2, "a Ana aparece em 'em análise' junto com a Bia");
await cartao("Ana Souza").getByRole("button", { name: "Confirmar" }).click(); await page.waitForTimeout(400);
ok(reg.patches.length === 2 && reg.patches[1].corpo.status === "confirmado", "'Confirmar' grava confirmado");
await page.getByRole("button", { name: /^todas/ }).click();
ok(await cartao("Cris Alves").getByRole("button", { name: "Confirmar" }).count() === 0 && await cartao("Cris Alves").getByRole("button", { name: "Reabrir (nova)" }).count() === 1, "cancelada só oferece 'Reabrir'");

await page.getByPlaceholder(/Buscar por nome/).fill("bia");
ok(await page.getByTestId("coreia-wishlist").count() === 1, "busca por nome/@/e-mail filtra as pessoas");
await page.getByPlaceholder(/Buscar por nome/).fill("");

await page.getByRole("button", { name: /Todos os produtos/ }).click();
await page.waitForTimeout(500);
ok(await page.getByTestId("coreia-produto").count() === 3, "visão de produtos: 3 produtos (os da cancelada ficam de fora)");
ok(/pedido por Ana Souza \(@ana\)/.test(await corpo()), "cada produto diz quem pediu");
await page.getByLabel("Categoria").selectOption("Skincare");
ok(await page.getByTestId("coreia-produto").count() === 1 && /Máscara de argila/.test(await corpo()), "filtro de categoria (Skincare): 1 produto");
await page.getByLabel("Categoria").selectOption("");
await page.getByPlaceholder(/Buscar por produto/).fill("olive");
ok(await page.getByTestId("coreia-produto").count() === 1, "busca por loja ('olive'): 1 produto");
if (FOTOS) await page.screenshot({ path: `${FOTOS}/admin-coreia-produtos.png`, fullPage: true });

// ── Pocamarket ──
const itemPM = page.locator(".admin-sidebar-item", { hasText: "Pocamarket" });
ok(await itemPM.count() === 1 && (await itemPM.locator(".admin-sidebar-badge").innerText()) === "2", "o menu 'Na Coreia' tem 'Pocamarket', com o selo das solicitações novas (2)");
await itemPM.click(); await page.waitForTimeout(600);
const txtPM = await corpo();
ok(txtPM.includes("COREIA — POCAMARKET") && !txtPM.includes("COREIA — PERSONAL SHOPPER"), "clicar em Pocamarket abre a área do Pocamarket");
ok(/2 solicitações · 3 photocards · 4 unidades/.test(txtPM), "resumo: 2 solicitações · 3 photocards · 4 unidades");
ok(/Stray Kids · Felix 3 un · TWICE 1 un/.test(txtPM), "resumo por artista e membro");
const cartaoPM = nome => page.getByTestId("coreia-wishlist").filter({ hasText: nome });
ok(await page.getByTestId("coreia-wishlist").count() === 2 && /Felix · 5-STAR · Photocard TWICE/.test(await cartaoPM("Duda Reis").innerText()), "cada solicitação mostra os photocards pelo nome (membro · álbum)");
const antesPM = assinadas().length;
await cartaoPM("Duda Reis").getByRole("button", { name: /Ver photocards e fotos/ }).click();
await page.waitForFunction(() => document.querySelectorAll("img[alt='Foto de referência']").length === 2, null, { timeout: 8000 });
ok(assinadas().length === antesPM + 2 && assinadas().slice(antesPM).every(p => /^pocamarket\/10000000-0000-4000-8000-00000000000[12]\.jpg$/.test(p)), "as fotos do Pocamarket abrem pelo link assinado, da pasta pocamarket/");
const txtD = await cartaoPM("Duda Reis").innerText();
ok(/Felix · 5-STAR/.test(txtD) && /Artista: Stray Kids/.test(txtD) && /Vendedor: pocashop/.test(txtD) && /₩ 15\.000 por un/.test(txtD) && /aceito outra versão/.test(txtD) && /Photocard TWICE/.test(txtD), "mostra membro, álbum, artista, vendedor, preço em won e observação");
await cartaoPM("Duda Reis").getByRole("button", { name: "Confirmar" }).click(); await page.waitForTimeout(400);
ok(reg.patchesPM.length === 1 && reg.patchesPM[0].corpo.status === "confirmado" && new RegExp(`id=eq\\.${ID_PM1}`).test(reg.patchesPM[0].url) && reg.patches.length === 2, "'Confirmar' grava na tabela do Pocamarket (e não na do Personal Shopper)");
await page.getByRole("button", { name: /Todos os photocards/ }).click(); await page.waitForTimeout(400);
await page.getByLabel("Artista e membro").selectOption("Stray Kids · Felix");
ok(await page.getByTestId("coreia-produto").count() === 2, "filtro por artista e membro (Stray Kids · Felix): 2 photocards");
await page.getByLabel("Artista e membro").selectOption("");
await page.getByPlaceholder(/Buscar por artista/).fill("pocashop");
ok(await page.getByTestId("coreia-produto").count() === 1, "busca pelo vendedor: 1 photocard");
if (FOTOS) await page.screenshot({ path: `${FOTOS}/admin-pocamarket.png`, fullPage: true });
ok(!erros.length, "sem erro de página" + (erros.length ? ": " + erros[0] : ""));

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
