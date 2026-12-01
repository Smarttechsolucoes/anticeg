// Teste de navegador da página /definir-senha (código que já chegou + senha nova), com a API SIMULADA (Playwright). Não toca no Supabase real nem envia nada.
// Uso: VITE_JOINERS_AUTH=true npx vite --port 5197 --strictPort   e depois   node tests/definir-senha.e2e.mjs
import { chromium } from "playwright";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "00000000-0000-0000-0000-000000000005", email: "ana@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-j",
  user: { id: "00000000-0000-0000-0000-000000000005", aud: "authenticated", role: "authenticated", email: "ana@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const PORTA = 5197;

async function nova(cen = {}) {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 420, height: 900 } });
  await ctx.addInitScript(() => { localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); });
  const reg = { otp: [], verify: [], put: [], rpc: [], ordem: [], ativarCog: null };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (u.includes("/functions/v1/pedir-codigo-joiner")) { reg.otp.push(1); return json(200, { ok: true }); }
    if (u.includes("supabase.co/auth/v1/")) {
      const p = new URL(u).pathname.replace("/auth/v1", "");
      if (p === "/verify") { const c = JSON.parse(req.postData() || "{}"); reg.verify.push(c); reg.ordem.push("verify"); return c.token === "123456" ? json(200, sessao()) : json(403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" }); }
      if (p === "/user" && m === "PUT") { const c = JSON.parse(req.postData() || "{}"); reg.put.push(c.password); reg.ordem.push("senha"); return json(200, sessao().user); }
      if (p === "/user") return json(200, sessao().user);
      if (p === "/logout") return route.fulfill({ status: 204, body: "" });
      return json(200, {});
    }
    if (u.includes("/rest/v1/rpc/")) {
      const nome = new URL(u).pathname.split("/").pop(); const corpo = JSON.parse(req.postData() || "{}"); reg.rpc.push(nome);
      if (nome === "ativar_minha_conta") { reg.ordem.push("ativar"); reg.ativarCog = corpo.p_cog; return json(200, { status: cen.ativar || "ok" }); }
      if (nome === "cog_para_ativar") return json(200, "ana");
      return json(200, null);
    }
    if (u.includes("supabase.co/rest/v1/")) { const objeto = (req.headers()["accept"] || "").includes("pgrst.object"); return route.fulfill({ status: 200, contentType: "application/json", body: objeto ? "{}" : "[]", headers: { "content-range": "*/0" } }); }
    return route.fulfill({ status: 204, body: "" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  return { browser, page, reg, erros };
}
const ir = async (page, q = "") => { await page.goto(`http://localhost:${PORTA}/definir-senha${q}`, { waitUntil: "networkidle" }); await page.waitForTimeout(600); };
const corpo = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ").toLowerCase();
const rot = (page, n) => page.getByLabel(n, { exact: true });
const botao = (page) => page.getByRole("button", { name: /SALVAR SENHA E ATIVAR/i });
const preencher = async (page, { email = "ana@exemplo.com", cog = "", codigo = "123456", senha = "SenhaForte#2026", repetir = senha } = {}) => {
  await rot(page, "E-mail").fill(email); if (cog) await rot(page, "Seu @").fill(cog); await rot(page, "Código").fill(codigo);
  await rot(page, "Crie sua senha").fill(senha); await rot(page, "Repita a senha").fill(repetir);
};

// 1) caminho feliz com @ digitado: confere o código, grava a senha e só então liga a conta
{
  const T = await nova(); const { page, reg } = T; await ir(page);
  ok(await page.getByTestId("definir-senha-pagina").count() === 1, "a página /definir-senha abre sem passar pelo Primeiro acesso");
  ok((await corpo(page)).includes("definir minha senha"), "mostra o título e os campos (e-mail, código, senha)");
  await preencher(page, { cog: "@Ana" }); await botao(page).click(); await page.waitForTimeout(1500);
  ok(reg.ordem.join(">") === "verify>senha>ativar", "ordem: código conferido, depois a senha gravada, depois o vínculo (" + reg.ordem.join(">") + ")");
  ok(reg.verify[0]?.token === "123456" && reg.verify[0]?.email === "ana@exemplo.com", "o código e o e-mail certos foram conferidos");
  ok(reg.put[0] === "SenhaForte#2026", "a senha digitada foi a gravada");
  ok(reg.ativarCog === "ana", "o vínculo usa o @ normalizado (ana)");
  ok(reg.otp.length === 0, "nenhum código novo foi pedido por esta página");
  ok(await page.getByTestId("definir-senha-ok").count() === 1, "mostra conta ativada");
  ok(T.erros.length === 0, "sem erros de JavaScript " + T.erros.join(" | "));
  await T.browser.close();
}
// 2) sem @ (opcional): o servidor diz qual é o @ da conta
{
  const T = await nova(); const { page, reg } = T; await ir(page, "?email=ana@exemplo.com");
  ok(await rot(page, "E-mail").inputValue() === "ana@exemplo.com", "e-mail pode vir preenchido pelo link (?email=)");
  await preencher(page); await botao(page).click(); await page.waitForTimeout(1500);
  ok(reg.rpc.includes("cog_para_ativar") && reg.ativarCog === "ana", "sem @ digitado, usa cog_para_ativar e liga à conta certa");
  await T.browser.close();
}
// 3) código errado: não grava senha nem vincula
{
  const T = await nova(); const { page, reg } = T; await ir(page);
  await preencher(page, { codigo: "999999" }); await botao(page).click(); await page.waitForTimeout(1200);
  ok(reg.put.length === 0 && !reg.rpc.includes("ativar_minha_conta"), "código inválido: nenhuma senha gravada e nada vinculado");
  ok((await corpo(page)).includes("código inválido ou expirado"), "mostra a mensagem de código inválido");
  ok(await page.getByTestId("definir-senha-ok").count() === 0, "não mostra sucesso");
  await T.browser.close();
}
// 4) validações locais: senhas diferentes, senha curta, e-mail inválido, código curto — sem chamar o servidor
{
  const T = await nova(); const { page, reg } = T; await ir(page);
  await preencher(page, { senha: "SenhaForte#2026", repetir: "outra coisa 123" }); await botao(page).click(); await page.waitForTimeout(300);
  ok((await corpo(page)).includes("diferentes"), "senhas diferentes: avisa");
  await preencher(page, { senha: "curta", repetir: "curta" }); await botao(page).click(); await page.waitForTimeout(300);
  ok((await corpo(page)).includes("pelo menos 8"), "senha curta: avisa");
  await preencher(page, { email: "isso-nao-e-email" }); await botao(page).click(); await page.waitForTimeout(300);
  ok((await corpo(page)).includes("digite o e-mail"), "e-mail inválido: avisa");
  await preencher(page, { codigo: "12" }); await botao(page).click(); await page.waitForTimeout(300);
  ok((await corpo(page)).includes("código numérico"), "código curto: avisa");
  ok(reg.verify.length === 0 && reg.put.length === 0, "nenhuma das tentativas inválidas chegou ao servidor");
  await T.browser.close();
}
// 5) conta aguardando liberação e cadastro pendente de conferência
for (const [ativar, id, texto] of [["aguardando_liberacao", "definir-senha-aguardando", "ainda não foi liberada"], ["pendente", "definir-senha-pendente", "conferido pela administração"]]) {
  const T = await nova({ ativar }); const { page } = T; await ir(page);
  await preencher(page, { cog: "ana" }); await botao(page).click(); await page.waitForTimeout(1500);
  ok(await page.getByTestId(id).count() === 1 && (await corpo(page)).includes(texto), `resultado ${ativar}: mostra a tela correta`);
  await T.browser.close();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
