// Teste de navegador da Lojinha SEM as subabas ANTICEG e ANTIRESGATE (aba "Itens da COMU"). API SIMULADA (Playwright): NÃO toca no Supabase real.
// Cobre LOJINHA_VITRINE_ATIVA = false (src/App.jsx). Com a constante em true, rode tests/antiresgate.e2e.mjs.
// Uso: node tests/lojinha-sem-vitrine.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5195, REF = "ghjfsmwwcfpfvrouyrka";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const ANA = { id: 7, cog: "ana", nome: "Ana Souza", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };

// o que o banco teria: vitrine da ANTICEG e itens do ANTIRESGATE — a tela NÃO pode mostrar nenhum dos dois
const LOJA = [{ id: 1, ceg: "CEG VITRINE", nome_do_item: "ITEM DA VITRINE UM", valor_item: 50, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "No Brasil" }];
const RESGATE = [{ id: 21, ceg: "CEG A", nome_do_item: "FELIX PHOTOCARD RESGATE", valor_item: 40, frete_inter: 5, taxa_rf: 2, info_adicionais: null, status: "No Brasil" }];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const uid = "00000000-0000-0000-0000-000000000007", email = ANA.email;
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessaoDe(uid, email)]);
  const reg = { rpc: [], masterlistBuscas: [] };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessaoDe(uid, email).user) : json(200, {}); }
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc) {
      const n = rpc[1]; reg.rpc.push(n);
      if (n === "antiresgate_itens") return json(200, RESGATE);
      if (n === "is_admin") return json(200, false);
      if (n === "meu_estado_conta") return json(200, { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" });
      if (n === "meus_dados") return json(200, { cog: "ana", nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email });
      if (n === "meu_cog") return json(200, "ana");
      return json(200, null);
    }
    const url = new URL(u), tabela = url.pathname.split("/").pop(), busca = decodeURIComponent(url.search);
    if (tabela === "masterlist") {
      reg.masterlistBuscas.push(busca);
      if (/na_loja=eq\.true/.test(busca)) return json(200, LOJA, { "content-range": "*/0" });
      return json(200, [], { "content-range": "*/0" });
    }
    if (tabela === "joiners") return json(200, objeto ? { bloqueado: false } : [], { "content-range": "*/0" });
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  return { ctx, page, erros, reg };
}
const abasDe = page => page.locator("[data-testid^=lojinha-sub-]").evaluateAll(l => l.map(x => x.dataset.testid.replace("lojinha-sub-", "")));
const negrito = (page, id) => page.getByTestId(`lojinha-sub-${id}`).evaluate(e => getComputedStyle(e).fontWeight);
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// ── 1) endereços antigos e o endereço novo caem todos em ANTIJOINERS, sem as subabas tiradas ───────────────────────
for (const caminho of ["/disponiveis", "/disponiveis/anticeg", "/disponiveis/antiresgate"]) {
  const { ctx, page, erros, reg } = await nova();
  await page.goto(`http://localhost:${PORTA}${caminho}`, { waitUntil: "networkidle" });
  await page.getByTestId("lojinha-sub-repasses").waitFor({ timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
  const abas = await abasDe(page);
  ok(abas.join(",") === "repasses,historico", `${caminho}: só ANTIJOINERS e Histórico na barra (${abas.join(",")})`);
  ok(await negrito(page, "repasses") === "700", `${caminho}: abre com ANTIJOINERS marcada`);
  ok(new URL(page.url()).pathname === "/disponiveis/antijoiner", `${caminho}: o endereço vira /disponiveis/antijoiner (${new URL(page.url()).pathname})`);
  const corpo = await page.locator("body").innerText();
  ok(!/◱\s*ANTICEG|⟲\s*ANTIRESGATE/.test(corpo), `${caminho}: nenhuma subaba ANTICEG/ANTIRESGATE na tela`);
  ok(await page.locator("[data-testid=lojinha-item]").count() === 0 && !/ITEM DA VITRINE UM|FELIX PHOTOCARD RESGATE/.test(corpo), `${caminho}: nenhum item da vitrine nem do ANTIRESGATE aparece`);
  ok(!reg.rpc.includes("antiresgate_itens") && !reg.masterlistBuscas.some(b => /na_loja=eq\.true/.test(b)), `${caminho}: a tela nem busca mais a vitrine nem os itens do ANTIRESGATE`);
  ok(await semRolagemLateral(page), `${caminho}: no celular (390px) sem rolagem lateral`);
  if (FOTOS && caminho === "/disponiveis") await page.screenshot({ path: `${FOTOS}/lojinha-sem-vitrine-celular.png`, fullPage: true });
  ok(erros.length === 0, `${caminho}: sem erro de script` + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

// ── 2) as duas subabas que ficam continuam funcionando e o botão voltar do navegador também ───────────────────────
{
  const { ctx, page, erros } = await nova();
  await page.goto(`http://localhost:${PORTA}/disponiveis/antijoiner`, { waitUntil: "networkidle" });
  await page.getByTestId("lojinha-sub-historico").waitFor({ timeout: 10000 });
  await page.getByTestId("lojinha-sub-historico").click(); await page.waitForTimeout(300);
  ok(new URL(page.url()).pathname === "/disponiveis/historico" && await negrito(page, "historico") === "700", "Histórico abre em /disponiveis/historico e fica marcada");
  await page.getByTestId("lojinha-sub-repasses").click(); await page.waitForTimeout(300);
  ok(new URL(page.url()).pathname === "/disponiveis/antijoiner" && await negrito(page, "repasses") === "700", "ANTIJOINERS volta a abrir em /disponiveis/antijoiner");
  await page.goBack(); await page.waitForTimeout(300);
  ok(new URL(page.url()).pathname === "/disponiveis/historico" && await negrito(page, "historico") === "700", "voltar no navegador volta para o Histórico");
  await page.goto(`http://localhost:${PORTA}/disponiveis/historico`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  ok(new URL(page.url()).pathname === "/disponiveis/historico" && await negrito(page, "historico") === "700", "abrir /disponiveis/historico direto continua no Histórico (não é redirecionado)");
  await page.goto(`http://localhost:${PORTA}/disponiveis/antijoiner/fulana`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  ok(new URL(page.url()).pathname === "/disponiveis/antijoiner/fulana" && await negrito(page, "repasses") === "700", "o link de um joiner (/disponiveis/antijoiner/<@>) continua valendo");
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DA LOJINHA SEM VITRINE PASSARAM");
process.exit(falhas ? 1 : 0);
