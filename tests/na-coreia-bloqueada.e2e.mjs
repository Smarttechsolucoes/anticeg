// Teste de navegador do BLOQUEIO da página principal /na-coreia: só administradora abre; as demais veem "Em breve". API SIMULADA (Playwright): NÃO toca no Supabase real.
// Roda SEM VITE_NA_COREIA_ABERTA (como em produção). Uso: node tests/na-coreia-bloqueada.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
delete process.env.VITE_NA_COREIA_ABERTA;
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5196, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function abrir(caminho, usuario = {}, tela = { width: 1280, height: 800 }, esperar = "na-coreia-embreve") {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark" });
  const u = { ...ANA, ...usuario }, t0 = Date.now();
  await ctx.addInitScript(([user, ref, s, t]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(user));
    localStorage.setItem("anticeg_session_at_v2", String(t));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [u, REF, sessao(t0), t0]);
  await ctx.route("**/*", async route => {
    const req = route.request(), url = req.url();
    if (url.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (body, extra = {}) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (!url.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (url.includes("/auth/v1/")) return json(new URL(url).pathname.endsWith("/user") ? sessao().user : {});
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url);
    if (rpc) return json(rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? [] : null);
    if (url.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(objeto ? j : [j]); }
    return json(objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}${caminho}`, { waitUntil: "networkidle" });
  // espera a tela certa aparecer (a primeira carga do servidor de desenvolvimento demora mais); sem ela, as checagens abaixo é que acusam o erro
  if (esperar) await page.getByTestId(esperar).waitFor({ state: "visible", timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);
  return { ctx, page, erros };
}

// ── pessoa comum: "Em breve", sem o conteúdo da página ──
for (const caminho of ["/na-coreia", "/na-coreia/"]) {
  const { ctx, page, erros } = await abrir(caminho);
  const corpo = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(await page.getByTestId("na-coreia-embreve").isVisible() && /Em breve/i.test(corpo), `pessoa comum em ${caminho}: vê a tela "Em breve"`);
  ok(await page.getByTestId("na-coreia-painel").count() === 0 && await page.getByTestId("na-coreia-tempo").count() === 0 && await page.getByTestId("na-coreia-faq-cont").count() === 0
    && !/Passaporte da viagem|Linha do tempo|Perguntas frequentes|Winter Village/i.test(corpo), `pessoa comum em ${caminho}: nenhum conteúdo da página (abas, linha do tempo, FAQ)`);
  ok(await page.getByTestId("na-coreia-bloqueio").count() === 0, `pessoa comum em ${caminho}: não vê o aviso de bloqueio (é só da administradora)`);
  ok(await page.locator(".tabs-bar").count() >= 1, `pessoa comum em ${caminho}: a barra do site continua no topo`);
  ok(!erros.length, `sem erro de página (pessoa comum, ${caminho})` + (erros.length ? ": " + erros.join(" | ") : ""));
  if (TELAS && caminho === "/na-coreia") await page.screenshot({ path: `${TELAS}/na-coreia-pessoa-comum.png` });
  await ctx.close();
}

// ── administradora: página inteira + aviso de bloqueio ──
{
  const { ctx, page, erros } = await abrir("/na-coreia", { twitter: "@nandaverseo_c" }, undefined, "na-coreia-painel");
  const aviso = page.getByTestId("na-coreia-bloqueio");
  ok(await page.getByTestId("na-coreia-painel").isVisible() && await page.getByTestId("na-coreia-tempo").isVisible(), "administradora: vê a página inteira (abas e linha do tempo)");
  ok(await page.getByTestId("na-coreia-embreve").count() === 0, "administradora: não cai na tela 'Em breve'");
  ok(await aviso.isVisible() && /só administradoras/.test(await aviso.innerText()), "administradora: vê o aviso 'Página bloqueada: só administradoras…'");
  ok(!erros.length, "sem erro de página (administradora)" + (erros.length ? ": " + erros.join(" | ") : ""));
  if (TELAS) await page.screenshot({ path: `${TELAS}/na-coreia-admin.png` });
  await ctx.close();
}

// ── celular ──
{
  const { ctx, page } = await abrir("/na-coreia", {}, { width: 390, height: 844 });
  ok(await page.getByTestId("na-coreia-embreve").isVisible(), "celular: pessoa comum vê 'Em breve'");
  if (TELAS) await page.screenshot({ path: `${TELAS}/na-coreia-pessoa-comum-celular.png` });
  await ctx.close();
}

// ── as páginas de dentro continuam como estavam (bloqueio é só da principal) ──
{
  const { ctx, page, erros } = await abrir("/na-coreia/winter-village-offline", {}, undefined, null);
  await page.getByAltText("Winter Village Pop-up Offline").waitFor({ timeout: 20000 }).catch(() => {});
  ok(await page.getByAltText("Winter Village Pop-up Offline").isVisible(), "pessoa comum: /na-coreia/winter-village-offline continua abrindo (bloqueada só pelo próprio formulário)");
  ok(await page.getByTestId("na-coreia-embreve").count() === 0, "pessoa comum: o formulário não mostra a tela 'Em breve' da página principal");
  ok(!erros.length, "sem erro de página (Winter Village)"); await ctx.close();
}
{
  const { ctx, page } = await abrir("/na-coreia/personal-shop", {}, undefined, null); await page.waitForTimeout(1200);
  ok(await page.getByTestId("na-coreia-embreve").count() === 0 && (await page.locator("body").innerText()).includes("Personal Shopper"), "pessoa comum: /na-coreia/personal-shop continua abrindo"); await ctx.close();
}
{
  const { ctx, page } = await abrir("/na-coreia/pocamarket", {}, undefined, null); await page.waitForTimeout(1200);
  ok(await page.getByTestId("na-coreia-embreve").count() === 0 && (await page.locator("body").innerText()).includes("Pocamarket"), "pessoa comum: /na-coreia/pocamarket continua abrindo"); await ctx.close();
}

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
