// Teste de navegador do painel de ENVIO OFICIAL do aviso de atraso. API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/envio-aviso.e2e.mjs [pasta-para-fotos]
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5197, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000005";
const ADMIN = /OWNER_COGS\s*=\s*\[\s*["']([^"']+)["']/.exec(readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8"))[1];
const usuario = cog => ({ id: 5, cog, nome: "Conta de Teste", nome_site: "Teste", email: "teste@exemplo.com", twitter: "@teste", confirmado: true });
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: "teste@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: "teste@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const PRAZO = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
const CONFIG = JSON.stringify({ ativo: true, prazo: PRAZO, ate: "2026-11-15", itens: ["1:item", "2:item", "3:item", "4:item"] });
const item = (id, cog) => ({ id, cog, ceg: "CEG DE TESTE", nome_do_item: `Card ${id}`, valor_item: 40, frete_inter: 0, taxa_rf: 0, pago_item: false, pago_frete: false, pago_rf: false, venc_item: "2026-10-31", venc_frete: null, venc_rf: null, oculto_joiner: false });
const ITENS = [item(1, "ana"), item(2, "bia"), item(3, "caio"), item(4, "eva")];
const JOINERS = [{ id: 1, cog: "ana", nome: "Ana", email: "ana@exemplo.test" }, { id: 2, cog: "bia", nome: "Bia", email: "" }, { id: 3, cog: "caio", nome: "Caio", email: "repetido@exemplo.test" }, { id: 4, cog: "duda", nome: "Duda", email: "repetido@exemplo.test" }, { id: 5, cog: "eva", nome: "Eva", email: "eva@exemplo.test" }];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(cen = {}) {
  const cog = cen.cog || ADMIN;
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 } });
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [usuario(cog), REF, sessao()]);
  const reg = { envios: [], escritas: [] };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (u.includes("/functions/v1/email-evento")) {
      if (m === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
      const corpo = JSON.parse(req.postData() || "{}"); reg.envios.push(corpo);
      const r = cen.resposta?.(corpo) || [200, { ok: true }];
      return json(r[0], r[1]);
    }
    if (u.includes("/auth/v1/")) return new URL(u).pathname.endsWith("/user") ? json(200, sessao().user) : json(200, {});
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 5, cog, nome_site: "Teste", arroba: "@teste", email_mascarado: "t***@exemplo.com" } : rpc[1] === "meu_cog" ? cog : rpc[1] === "is_admin" ? cen.ehAdmin !== false : null);
    if (u.includes("/rest/v1/config") && u.includes("key=eq.aviso_pendencias")) { const l = [{ value: CONFIG }]; return json(200, objeto ? l[0] : l); }
    const q = new URL(u).searchParams;
    if (u.includes("/rest/v1/masterlist") && (q.get("id") || "").startsWith("in.")) return json(200, ITENS.map(i => ({ id: i.id, cog: i.cog })));
    if (u.includes("/rest/v1/masterlist") && (q.get("cog") || "").startsWith("in.")) return json(200, ITENS);
    if (u.includes("/rest/v1/joiners") && q.get("select") === "id,cog,nome,email") return json(200, JOINERS);
    if (u.includes("/rest/v1/pagamento_demandas")) return json(200, []);
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}/masterlist${cen.url ?? "?enviar=aviso-pendencias"}`, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  return { ctx, page, reg, erros };
}
const pessoa = (page, cog) => page.getByTestId("avp-envio-pessoa").filter({ hasText: `@${cog}` });
const botao = page => page.getByRole("button", { name: /Enviar e-mail para/ });

{
  const { ctx, page, reg, erros } = await nova();
  ok(await page.getByTestId("avp-envio-pessoa").count() === 4, "lista as 4 pessoas com pendência");
  ok(await pessoa(page, "ana").locator("input").isChecked() && await pessoa(page, "eva").locator("input").isChecked(), "quem tem e-mail próprio vem marcado");
  ok(await pessoa(page, "bia").locator("input").isDisabled(), "sem e-mail: não dá para marcar");
  ok(!(await pessoa(page, "caio").locator("input").isChecked()) && (await pessoa(page, "caio").innerText()).includes("outro cadastro"), "e-mail repetido vem desmarcado, com aviso");
  ok((await botao(page).innerText()).includes("2 pessoas"), "botão diz quantas pessoas");
  ok(reg.envios.length === 0, "abrir o painel não envia nada");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/envio-celular.png` });
  page.once("dialog", d => d.dismiss());
  await botao(page).click(); await page.waitForTimeout(800);
  ok(reg.envios.length === 0, "cancelar a confirmação não envia nada");
  page.once("dialog", d => d.accept());
  await botao(page).click();
  await pessoa(page, "eva").getByText("enviado", { exact: true }).waitFor({ timeout: 10000 });
  ok(reg.envios.length === 2 && reg.envios.map(e => e.joiner_cog).join() === "ana,eva" && reg.envios.every(e => e.evento === "aviso_pendencias"), "um envio por pessoa marcada");
  ok(Object.keys(reg.envios[0]).sort().join() === "evento,joiner_cog,linhas" && reg.envios[0].linhas.length === 1 && reg.envios[0].linhas[0].id === 1, "manda só o @, a linha e a multa (sem destinatário nem texto)");
  ok(await pessoa(page, "ana").locator("input").isDisabled() && (await botao(page).innerText()).includes("0 pessoas") && await botao(page).isDisabled(), "quem já recebeu não pode ser marcado de novo");
  ok(reg.escritas.filter(e => /masterlist|pagamento|config|joiners$/.test(e) && !e.startsWith("PATCH joiners")).length === 0, "o painel não grava nada no banco");
  await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(900);
  ok((await pessoa(page, "ana").innerText()).includes("enviado") && (await botao(page).innerText()).includes("0 pessoas"), "depois de recarregar continua marcado como enviado");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, reg } = await nova({ resposta: c => (c.joiner_cog === "ana" ? [409, { error: "já enviado" }] : [502, { error: "falha no provedor de e-mail" }]) });
  page.once("dialog", d => d.accept());
  await botao(page).click();
  await pessoa(page, "eva").getByText("erro: falha no provedor de e-mail").waitFor({ timeout: 10000 });
  await botao(page).waitFor({ timeout: 10000 });   // o botão volta a dizer "Enviar e-mail para…" quando o envio termina
  ok((await pessoa(page, "ana").innerText()).includes("já tinha sido enviado"), "repetido: mostra que já tinha sido enviado");
  ok(!(await pessoa(page, "eva").locator("input").isDisabled()) && reg.envios.length === 2, "falha de envio fica disponível para tentar de novo");
  await ctx.close();
}
{
  const { ctx, page, reg } = await nova({ resposta: () => [400, { error: "evento inválido" }] });
  page.once("dialog", d => d.accept());
  await botao(page).click();
  await page.locator(".avp-erro").waitFor({ timeout: 10000 });
  ok(/ainda é a antiga/.test(await page.locator(".avp-erro").innerText()) && reg.envios.length === 1, "função antiga: para no primeiro e explica");
  await ctx.close();
}
{
  const { ctx, page, reg } = await nova({ ehAdmin: false });
  await page.locator(".avp-erro").waitFor({ timeout: 10000 });
  ok(await page.getByTestId("avp-envio-pessoa").count() === 0 && await botao(page).isDisabled() && reg.envios.length === 0, "sem sessão de administradora: não lista nem envia");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ cog: "ana" });
  ok(await page.getByText("E-mails de atraso").count() === 0, "quem não é administradora não vê o painel");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ url: "" });
  ok(await page.getByText("E-mails de atraso").count() === 0, "sem o endereço de envio o painel não aparece");
  await ctx.close();
}
if (FOTOS) {
  const { ctx, page } = await nova({ tela: { width: 1280, height: 900 } });
  await page.screenshot({ path: `${FOTOS}/envio-computador.png` });
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
