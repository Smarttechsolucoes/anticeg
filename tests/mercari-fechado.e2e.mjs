// Caixinha Mercari aberta até o fim de 22/12 e depois pausada (volta no início de janeiro). Fechada: aviso, botão travado, nada é enviado, abas de consulta seguem funcionando e o card da pré-venda mostra "TEMP. FECHADO".
// API SIMULADA (Playwright): NÃO toca no Supabase real. Uso: node tests/mercari-fechado.e2e.mjs
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
delete process.env.VITE_MERCARI_TESTE_ABERTO;   // aqui o site é como o publicado: sem a chave de teste
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000006";
const usuario = { id: 6, cog: "ana", nome: "Conta de Teste", nome_site: "Teste", email: "teste@exemplo.com", twitter: "@ana", confirmado: true };
// relógio do navegador: primeiro antes do prazo, depois passado o prazo
const ANTES = Date.parse("2026-12-22T22:00:00-03:00"), DEPOIS = Date.parse("2026-12-23T00:05:00-03:00");
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: "teste@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(DEPOIS / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(DEPOIS / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: "teste@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(([u, ref, s]) => {
  localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
  localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
  localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
}, [usuario, REF, sessao()]);
const reg = { gravacoes: [], envios: [] };
await ctx.route("**/*", async route => {
  const req = route.request(), u = req.url(), m = req.method();
  if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
  if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  if (m === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
  const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { ...cors, ...extra } });
  if (m === "POST" && /mercari_pedidos/.test(u)) reg.gravacoes.push(u);
  if (/comprovante-upload|\/storage\/v1\/object\//.test(u) && m !== "GET") reg.envios.push(u);
  if (u.includes("/auth/v1/")) return new URL(u).pathname.endsWith("/user") ? json(200, sessao().user) : json(200, {});
  const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
  if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 6, cog: "ana", nome_site: "Teste", arroba: "@ana", email_mascarado: "t***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : null);
  const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
  return json(200, objeto ? {} : [], { "content-range": "*/0" });
});
await ctx.clock.setFixedTime(ANTES);
const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));

// ── antes do prazo: aberta, com o aviso de até quando
await page.goto(`http://localhost:${PORTA}/mercari`, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
await page.getByTestId("mc-prazo").waitFor({ timeout: 30000 }).catch(() => {});
let a = await page.locator("body").innerText();
ok(a.includes("ABERTA ATÉ 22/12 ÀS 23H59") && !a.includes("TEMPORARIAMENTE FECHADO"), "antes do prazo: aviso de aberta até 22/12 às 23h59, sem aviso de fechada");
ok(!/Caixinha fechada/i.test(await page.locator(".mc-btn-primary").innerText()), "antes do prazo: o botão é o de enviar pedido");
if (FOTOS) await page.screenshot({ path: `${FOTOS}/mercari-aberto-celular.png` });
await page.goto(`http://localhost:${PORTA}/prevenda`, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
a = await page.locator("div").filter({ hasText: "Compras no Japão" }).filter({ hasText: "VER FORMUL|ACESSAR|PREENCHER" }).last().innerText().catch(() => "") || await page.locator("body").innerText();
ok(/Pedidos abertos/i.test(a) && /Até 22\/12/i.test(a), "antes do prazo: o card MERCARI mostra 'Pedidos abertos' e 'Até 22/12'");

// ── depois do prazo: fecha sozinha
await page.clock.setFixedTime(DEPOIS);
await page.goto(`http://localhost:${PORTA}/mercari`, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
const corpo = () => page.locator("body").innerText();
let t = await corpo();
ok(t.includes("TEMPORARIAMENTE FECHADO") && /volta no início de janeiro/i.test(t), "a caixinha mostra o aviso 'volta no início de janeiro'");
ok(t.includes("Meu Storage") && t.includes("Meus Pedidos"), "as abas de consulta continuam à vista");
if (FOTOS) await page.screenshot({ path: `${FOTOS}/mercari-fechado-celular.png` });
const c = page.locator(".mc-item-card").first();
await c.locator('input[type="url"]').fill("https://jp.mercari.com/item/m30000000001"); await c.locator('input[type="number"]').fill("900");
await page.waitForTimeout(600);
for (const k of await page.locator(".mc-check-item").all()) await k.click();
const enviar = page.locator(".mc-btn-primary");
ok(await enviar.isDisabled(), "mesmo com tudo preenchido o botão fica travado");
ok(/Caixinha fechada/i.test(await enviar.innerText()) && /início de janeiro/i.test(await enviar.innerText()), "o botão diz que está fechada e quando volta: " + (await enviar.innerText()));
await enviar.click({ force: true, timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500);
ok(reg.gravacoes.length === 0 && reg.envios.length === 0, "nada é gravado nem enviado");
await page.locator(".mc-tab-btn", { hasText: "Meus Pedidos" }).click(); await page.waitForTimeout(500);
ok(/Meus Pedidos/.test(await page.locator(".mc-tab-btn.active").innerText()), "a aba Meus Pedidos abre");
await page.locator(".mc-tab-btn", { hasText: "Meu Storage" }).click(); await page.waitForTimeout(500);
ok(/Meu Storage/.test(await page.locator(".mc-tab-btn.active").innerText()), "a aba Meu Storage abre");

// ── o card na lista de pré-vendas
await page.goto(`http://localhost:${PORTA}/prevenda`, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
const card = page.locator("div").filter({ hasText: "Compras no Japão" }).filter({ hasText: "VER FORMUL" }).last();
t = await card.innerText().catch(() => "");
ok(/MERCARI/.test(t) && /TEMP\. FECHADO/.test(t) && /Volta no início de janeiro/.test(t), "o card MERCARI mostra TEMP. FECHADO e 'Volta no início de janeiro'");
ok(!/Pedidos abertos/.test(t) && !/PREENCHER|ACESSAR/.test(t), "e não diz 'Pedidos abertos' nem oferece 'Acessar'");
ok(/VER FORMUL/.test(t), "mas ainda deixa entrar para ver pedidos e Storage");
ok(!erros.length, "sem erro de página " + erros.join(" | "));
await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
