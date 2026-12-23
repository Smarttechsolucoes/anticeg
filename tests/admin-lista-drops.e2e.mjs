// Teste de navegador da lista "Todos os drops" do painel: quem já passou do prazo (ou está bloqueado) tem que ficar em ENCERRADOS, e não em EM ABERTO.
// Caso que motivou: PROMO-MURCE-50 (prazo 05/11/2026) continuava em "Em aberto" porque a lista só olhava o bloqueio, não o prazo.
// API SIMULADA (Playwright): não toca no Supabase real. Uso: node tests/admin-lista-drops.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5194, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-0000000000aa";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: "dona@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: "dona@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
await ctx.clock.setFixedTime(new Date("2026-12-23T12:00:00-03:00"));   // data fixa: o resultado não muda quando outros prazos vencerem
await ctx.addInitScript(([u, sess, ref]) => {
  localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
  localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
  localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sess));
}, [{ cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true, ativacao_liberada: true, twitter: "@nandaverseo_c", email: "dona@exemplo.com" }, sessao(), REF]);

const externos = [];
await ctx.route("**/*", async route => {
  const req = route.request(), u = req.url();
  if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
  const json = (status, body, h = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...h } });
  if (u.includes("supabase.co/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
  if (u.includes("/rest/v1/rpc/is_admin")) return json(200, true);
  if (u.includes("/rest/v1/rpc/meu_estado_conta")) return json(200, { vinculada: true, concluido: true, joiner_id: 1, cog: "nandaverseo_c", nome_site: "Dona", arroba: "@nandaverseo_c", email_mascarado: "d***@exemplo.com" });
  if (u.includes("/rest/v1/rpc/meu_cog")) return json(200, "nandaverseo_c");
  if (u.includes("supabase.co/rest/v1/")) { const objeto = (req.headers()["accept"] || "").includes("pgrst.object"); return json(200, objeto ? {} : [], { "content-range": "*/0" }); }
  if (!/^(data|blob):/.test(u) && !/fonts\.(googleapis|gstatic)\.com/.test(u)) externos.push(u);
  return route.fulfill({ status: 204, body: "" });
});
const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
await page.goto(`http://localhost:${PORTA}/admin/know`, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
await page.locator(".admin-sidebar-item", { hasText: "Todos os drops" }).click(); await page.waitForTimeout(800);

const texto = await page.locator("body").innerText();
const iAberto = texto.indexOf("EM ABERTO ("), iEncerrados = texto.indexOf("ENCERRADOS (");
ok(iAberto >= 0 && iEncerrados > iAberto, "a lista mostra os dois grupos: EM ABERTO e depois ENCERRADOS");
const emAberto = texto.slice(iAberto, iEncerrados), encerrados = texto.slice(iEncerrados);
ok(!emAberto.includes("PROMO-MURCE-50"), "PROMO-MURCE-50 (prazo 05/11/2026) NÃO está em EM ABERTO");
ok(encerrados.includes("PROMO-MURCE-50"), "PROMO-MURCE-50 está em ENCERRADOS");
ok(emAberto.includes("KNOW · LEE KNOW") && emAberto.includes("WAVE MAKER COLEÇÃO"), "KNOW e WAVE MAKER COLEÇÃO (prazos de janeiro) continuam em EM ABERTO");
ok(["PROMO MAKESTAR", "WEVERSE BLACK FRIDAY"].every(n => encerrados.includes(n) && !emAberto.includes(n)), "os outros já encerrados continuam em ENCERRADOS");
if (TELAS) await page.screenshot({ path: `${TELAS}/admin-lista-drops.png`, fullPage: true });

ok(erros.length === 0, "nenhum erro de página");
await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
