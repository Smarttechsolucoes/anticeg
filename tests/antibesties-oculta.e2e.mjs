// Teste de navegador da AntiBesties ESCONDIDA: só a administração abre /antibesties (e os links das publicações), só pelo endereço (a aba não aparece em menu nenhum); as demais pessoas voltam para o início do site,
// sem ver nome, título, "em breve" nem pedido de login com o nome da área. API SIMULADA (Playwright): NÃO toca no Supabase real.
// O banco simulado diz "pode entrar" para todo mundo (ab_pode_entrar = true) de propósito: prova que a tela esconde mesmo se o banco estivesse aberto.
// Roda SEM VITE_ANTIBESTIES_ABERTA (como em produção). Uso: node tests/antibesties-oculta.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
delete process.env.VITE_ANTIBESTIES_ABERTA;
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5200, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@conta_teste", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// esperar: "inicio" = espera a volta para o início do site ("/"); outro texto = data-testid que precisa aparecer; null = não espera nada
async function abrir(caminho, { usuario = {}, logada = true, admin = false, tela = { width: 1280, height: 800 }, esperar = "inicio" } = {}) {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark" });
  const u = { ...ANA, ...usuario }, t0 = Date.now();
  if (logada) await ctx.addInitScript(([user, ref, s, t]) => {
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
    if (rpc) {
      const n = rpc[1];
      if (!logada) return json(null);
      if (n === "meu_estado_conta") return json({ vinculada: true, concluido: true, joiner_id: 7, cog: u.cog, nome_site: "Ana", arroba: u.twitter, email_mascarado: "a***@exemplo.com" });
      if (n === "meu_cog") return json(u.cog);
      if (n === "is_admin") return json(admin);
      if (n === "ab_pode_entrar") return json(true);          // o banco "deixaria" todo mundo entrar: quem esconde é a tela
      return json(null);
    }
    if (url.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: u.twitter, email: ANA.email }; return json(objeto ? j : [j]); }
    return json(objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}${caminho}`, { waitUntil: "networkidle" });
  if (esperar === "inicio") await page.waitForURL(u2 => u2.pathname === "/", { timeout: 20000 }).catch(() => {});
  else if (esperar) await page.getByTestId(esperar).waitFor({ state: "visible", timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
  return { ctx, page, erros };
}
const corpo = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");
const SEM_RASTRO = /AntiBesties|Em breve ☆|ainda não está aberta/i;
const abas = page => page.getByRole("button", { name: /AntiBesties/ }).count();
const naBarra = page => page.locator(".tabs-bar").getByText(/AntiBesties/).count();   // a barra de abas do topo (no painel e nas páginas soltas)

// ── pessoa comum com conta ativa: volta para o início, sem rastro, também nos links das publicações ──
for (const caminho of ["/antibesties", "/antibesties/", "/antibesties/123", "/AntiBesties"]) {
  const { ctx, page, erros } = await abrir(caminho);
  const t = await corpo(page);
  ok(new URL(page.url()).pathname === "/", `pessoa comum em ${caminho}: é mandada para o início do site (${new URL(page.url()).pathname})`);
  ok(await page.locator("[data-testid^='ab-']").count() === 0 && !SEM_RASTRO.test(t), `pessoa comum em ${caminho}: nenhum texto nem tela da área (nem "em breve")` + (SEM_RASTRO.test(t) ? ` (achou: ${t.match(SEM_RASTRO)[0]})` : ""));
  ok(await abas(page) === 0, `pessoa comum em ${caminho}: a aba "AntiBesties" não aparece no menu, mesmo com o banco dizendo que pode entrar`);
  ok(!erros.length, `sem erro de página (pessoa comum, ${caminho})` + (erros.length ? ": " + erros.join(" | ") : ""));
  if (TELAS && caminho === "/antibesties") await page.screenshot({ path: `${TELAS}/antibesties-pessoa-comum.png` });
  await ctx.close();
}

// ── visitante sem login: pedido de login neutro, sem o nome da área ──
{
  const { ctx, page } = await abrir("/antibesties", { logada: false, esperar: "exige-conta" });
  await page.getByText("Entre na sua conta").waitFor({ timeout: 20000 });   // a caixa nasce com "carregando…"
  const t = await corpo(page);
  ok(await page.getByTestId("exige-conta").isVisible(), "visitante: vê o pedido de login");
  ok(!SEM_RASTRO.test(t), "visitante: o pedido de login não cita a AntiBesties" + (SEM_RASTRO.test(t) ? ` (achou: ${t.match(SEM_RASTRO)[0]})` : ""));
  ok(new URL(page.url()).pathname === "/antibesties", "visitante: fica no endereço para poder entrar (a administração entra por aqui)");
  await ctx.close();
}

// ── administração: abre a área pelo endereço, mas a aba não existe em menu nenhum ──
{
  const { ctx, page, erros } = await abrir("/antibesties", { usuario: { twitter: "@nandaverseo_c", cog: "nandaverseo_c" }, admin: true, esperar: null });
  await page.locator("main.ab, [data-testid^='ab-']").first().waitFor({ timeout: 20000 }).catch(() => {});
  ok(new URL(page.url()).pathname === "/antibesties", "administração: fica em /antibesties (não é mandada para o início)");
  ok(await page.locator("main.ab, [data-testid^='ab-']").count() > 0 && /BESTIES/i.test(await corpo(page)), "administração: a tela da AntiBesties abre (o conteúdo depende do banco; aqui o banco simulado só responde vazio)");
  ok(!erros.length, "sem erro de página (administração)" + (erros.length ? ": " + erros.join(" | ") : ""));
  ok(await naBarra(page) === 0, 'administração, dentro da AntiBesties: a barra de abas não tem "AntiBesties"');
  ok(await page.locator(".tabs-bar .tab-btn").count() >= 5, "e a barra de abas segue com as outras abas (Masterlist, Pré-vendas, Claims, Regras...)");
  if (TELAS) await page.screenshot({ path: `${TELAS}/antibesties-admin.png` });
  await ctx.close();
  const h = await abrir("/", { usuario: { twitter: "@nandaverseo_c", cog: "nandaverseo_c" }, admin: true, esperar: null });
  await h.page.waitForTimeout(1500);
  ok(await abas(h.page) === 0 && await naBarra(h.page) === 0, 'administração: a aba "✧ AntiBesties" NÃO aparece no menu do início');
  ok(await h.page.locator(".tabs-bar .tab-btn", { hasText: "Regras" }).count() === 1 && await h.page.locator(".tabs-bar .tab-btn", { hasText: "Claims" }).count() === 1, "administração: as abas vizinhas (Claims, Regras) continuam lá");
  await h.ctx.close();
  // celular: nem o menu "Mais" da barra de baixo tem a aba
  const m = await abrir("/", { usuario: { twitter: "@nandaverseo_c", cog: "nandaverseo_c" }, admin: true, esperar: null, tela: { width: 390, height: 844 } });
  await m.page.waitForTimeout(1500);
  await m.page.getByRole("button", { name: /Mais/ }).last().click().catch(() => {});
  await m.page.waitForTimeout(300);
  ok(await m.page.locator(".bottom-nav-mais-item").count() > 0 && await m.page.locator(".bottom-nav-mais-item", { hasText: "AntiBesties" }).count() === 0, 'administração, no celular: o menu "Mais" abre e não tem "AntiBesties"');
  await m.ctx.close();
}

// ── celular ──
{
  const { ctx, page } = await abrir("/antibesties", { tela: { width: 390, height: 844 } });
  ok(new URL(page.url()).pathname === "/" && !SEM_RASTRO.test(await corpo(page)), "celular: pessoa comum é mandada para o início, sem rastro da área");
  if (TELAS) await page.screenshot({ path: `${TELAS}/antibesties-pessoa-comum-celular.png` });
  await ctx.close();
}

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
