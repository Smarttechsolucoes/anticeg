// Teste de navegador da BUSCA na aba PAGAMENTOS do Admin (por @ da joiner e por item), com a API simulada (Playwright). Dados FICTÍCIOS; não toca no Supabase real.
// Uso: em um terminal  `npx vite --port 5198 --strictPort`  e em outro  `node tests/admin-pagamentos-busca.e2e.mjs`   (SHOTS=<pasta> grava capturas de tela)
import { chromium } from "playwright";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, SHOTS = process.env.SHOTS;
const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const USER = { id: 1, cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", email: "dona@exemplo.com", twitter: "@nandaverseo_c", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: ADMIN_ID, email: "dona@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-1", user: { id: ADMIN_ID, aud: "authenticated", role: "authenticated", email: "dona@exemplo.com", factors: [], app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const JOINERS = [{ cog: "ana", nome: "Ana Souza", email: "ana@exemplo.com", bloqueado: false }, { cog: "diana", nome: "Diana Prado", email: "diana@exemplo.com", bloqueado: false }, { cog: "bia", nome: "Bia Lima", email: "bia@exemplo.com", bloqueado: false }, { cog: "carla", nome: "Carla Dias", email: "carla@exemplo.com", bloqueado: false }];
const it = (nome, ceg, id_linha, valor) => ({ nome_do_item: nome, ceg, id_linha, valor_item: valor, frete_inter: 0, taxa_rf: 0 });
const DEMANDAS = [
  { id: 101, joiner_cog: "ana",   status: "em_analise", created_at: "2026-12-01T10:00:00Z", valor_total: 80, itens: [it("Han LUCKY DRAW ONLINE", "MERCARI", "MERC-PHO-1", 50), it("Felix PHOTOCARD", "WAVE MAKER", "WAVE-ITE-2", 30)] },
  { id: 102, joiner_cog: "bia",   status: "pago",       created_at: "2026-11-20T10:00:00Z", valor_total: 50, itens: [it("Han LUCKY DRAW ONLINE", "MERCARI", "MERC-PHO-9", 50)], analisado_por: "Staff" },
  { id: 103, joiner_cog: "carla", status: "rejeitado",  created_at: "2026-11-10T10:00:00Z", valor_total: 40, itens: [it("STARRIVER FANSIGN R2", "THIS & THAT", "THIS-ITE-3", 40)], motivo_rejeicao: "ilegível" },
  { id: 104, joiner_cog: "diana", status: "em_analise", created_at: "2026-12-01T11:00:00Z", valor_total: 25, itens: [it("ALBUM BANANA PACK", "SUIATSU ALBUM", "SUIA-ITE-4", 25)] },
];
const ml = (id, cog, nome, item, ceg, cod, valor) => ({ id, id_linha: cod, cog, nome, ceg, nome_do_item: item, status: "Comprado", valor_item: valor, frete_inter: 0, taxa_rf: 0, pago_item: false, pago_frete: false, pago_rf: false, venc_item: "2099-01-01", venc_frete: null, venc_rf: null, info_adicionais: null });
const MASTERLIST = [ml(1, "ana", "Ana Souza", "Han LUCKY DRAW ONLINE", "MERCARI", "MERC-PHO-1", 50), ml(2, "bia", "Bia Lima", "ALBUM CARAMBOLA", "SUIATSU ALBUM", "SUIA-ITE-7", 90), ml(3, "carla", "Carla Dias", "Han LUCKY DRAW ONLINE", "MERCARI", "MERC-PHO-5", 50), ml(4, "diana", "Diana Prado", "ALBUM BANANA PACK", "SUIATSU ALBUM", "SUIA-ITE-4", 25)];

async function nova() {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1100, height: 1100 } });
  await ctx.addInitScript(u => { localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_session_at_v2", String(Date.now())); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1"); }, { ...USER, acesso_simples: false });
  const reg = { escritas: [], rpcsEscrita: [] };
  await ctx.route("**/*", route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, h = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: h });
    if (u.includes("supabase.co/auth/v1/")) {
      const p = new URL(u).pathname.replace("/auth/v1", "");
      if (p === "/token") return json(200, sessao()); if (p === "/user" && m === "GET") return json(200, sessao().user); if (p === "/logout") return route.fulfill({ status: 204, body: "" });
      return json(200, {});
    }
    if (u.includes("/rest/v1/rpc/is_admin")) return json(200, true);
    if (u.includes("/rest/v1/rpc/meu_papel_admin")) return json(200, "admin");
    if (u.includes("/rest/v1/rpc/")) { if (/admin_definir_status_pagamento|admin_marcar_pago/.test(u)) reg.rpcsEscrita.push(u); return json(200, null); }
    if (u.includes("supabase.co/rest/v1/")) {
      if (m === "OPTIONS" || m === "HEAD") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: "" });
      if (m !== "GET") { reg.escritas.push({ m, u }); return json(200, []); }
      const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
      if (/\/rest\/v1\/pagamento_demandas/.test(u)) return json(200, DEMANDAS, { "content-range": `0-${DEMANDAS.length - 1}/${DEMANDAS.length}` });
      if (/\/rest\/v1\/masterlist/.test(u)) { const off = Number(new URL(u).searchParams.get("offset") || 0); const r = (req.headers()["range"] || "0-999"); const ini = Number(r.split("-")[0]); return json(200, ini > 0 ? [] : MASTERLIST, { "content-range": `0-${MASTERLIST.length - 1}/${MASTERLIST.length}` }); }
      if (/\/rest\/v1\/joiners/.test(u)) return objeto ? json(200, USER) : json(200, JOINERS, { "content-range": `0-${JOINERS.length - 1}/${JOINERS.length}` });
      return route.fulfill({ status: 200, contentType: "application/json", body: objeto ? "{}" : "[]", headers: { "content-range": "*/0" } });
    }
    return route.fulfill({ status: 204, body: "" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  return { browser, page, reg, erros };
}
const shot = async (page, n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: false }); };
const corpo = page => page.locator("body").innerText();

const T = await nova(); const { page, reg } = T;
await page.goto(`http://localhost:${PORTA}/admin`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
if (await page.getByLabel("E-mail do administrador").count()) { await page.getByLabel("E-mail do administrador").fill("dona@exemplo.com"); await page.getByLabel("Senha", { exact: true }).fill("senha-qualquer-1"); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await page.waitForTimeout(1200); }
// abre a aba PAGAMENTOS do painel
await page.getByRole("button", { name: /Pagamentos/ }).first().click(); await page.waitForTimeout(1500);
const campo = page.getByPlaceholder(/Buscar por @ da joiner ou nome do item/);
ok(await campo.count() === 1, "o campo de busca aparece na aba Pagamentos (Formulário)");
await shot(page, "1-formulario-sem-busca");
await page.waitForTimeout(800); const escritasAntes = reg.escritas.length;   // o login/painel gravam rotina própria (último acesso, config); o que importa é que BUSCAR não acrescente nada
let t = await corpo(page);
ok(t.includes("@ana") && t.includes("Han LUCKY DRAW ONLINE"), "sem busca: a demanda em análise da ana aparece");
ok(t.includes("@diana"), "sem busca: a demanda em análise da diana aparece");

// 1) @ana: só a ana (NÃO a diana, que tem 'ana' no meio do @)
await campo.fill("@ana"); await page.waitForTimeout(300); t = await corpo(page);
ok(t.includes("@ana") && !t.includes("@diana"), "'@ana' mostra a ana e NÃO a diana");
ok(t.includes("Onde aparece"), "aparece o resumo 'Onde aparece' quando há busca");
await shot(page, "2-arroba-ana");

// 2) item: 'lucky draw' → a demanda da ana em análise; a da bia (confirmada) e a da carla (rejeitada) estão nos outros filtros; o resumo mostra onde
await campo.fill("lucky draw"); await page.waitForTimeout(300); t = await corpo(page);
ok(t.includes("@ana") && !t.includes("@diana"), "'lucky draw' em análise: só a demanda da ana");
const chipConf = page.getByRole("button", { name: /Formulário · confirmados/ });
ok(await chipConf.count() === 1 && /1/.test(await chipConf.innerText()), "o resumo mostra 1 confirmado com esse item (da bia)");
await chipConf.click(); await page.waitForTimeout(300); t = await corpo(page);
ok(t.includes("@bia") && !t.includes("@ana"), "clicar no resumo leva aos confirmados: aparece a bia");
await shot(page, "3-item-lucky-confirmados");

// 3) vários itens na mesma demanda: 'felix' destaca o item e atenua o outro (demanda da ana)
await campo.fill("@ana felix"); await page.waitForTimeout(300);
await page.getByRole("button", { name: /Formulário · em análise/ }).click(); await page.waitForTimeout(300);
const linhaFelix = page.getByText("Felix PHOTOCARD").first(), linhaHan = page.getByText("Han LUCKY DRAW ONLINE").first();
const opFelix = await linhaFelix.evaluate(e => { let n = e; while (n && !(n.style && n.style.display === "grid")) n = n.parentElement; return n ? getComputedStyle(n).opacity : "?"; });
const opHan = await linhaHan.evaluate(e => { let n = e; while (n && !(n.style && n.style.display === "grid")) n = n.parentElement; return n ? getComputedStyle(n).opacity : "?"; });
ok(opFelix === "1" && Number(opHan) < 1, `o item buscado fica em destaque (opacidade ${opFelix}) e o outro item da demanda fica atenuado (${opHan})`);
await shot(page, "4-destaque-do-item");

// 4) Em aberto: busca por item e por @; abre sozinho com poucos resultados
await campo.fill("banana"); await page.waitForTimeout(300);
await page.getByRole("button", { name: /^Em aberto/ }).first().click(); await page.waitForTimeout(500); t = await corpo(page);
ok(t.includes("@diana") && !t.includes("@bia") && !t.includes("@carla"), "Em aberto + 'banana': só a diana");
ok(t.includes("ALBUM BANANA PACK"), "com poucos resultados os itens já aparecem abertos");
await shot(page, "5-em-aberto-banana");
await campo.fill("@ana"); await page.waitForTimeout(300); t = await corpo(page);
ok(t.includes("@ana") && !t.includes("@diana"), "Em aberto + '@ana': a ana, sem a diana");
await campo.fill("sem-resultado-xyz"); await page.waitForTimeout(300); t = await corpo(page);
ok(t.includes("Nada encontrado aqui para esta busca."), "busca sem resultado: mensagem clara");

// 5) a busca vale ao trocar de sub-aba e limpar mostra tudo de novo
await campo.fill(""); await page.waitForTimeout(300); t = await corpo(page);
ok(t.includes("@ana") && t.includes("@bia") && t.includes("@carla") && t.includes("@diana"), "limpar a busca volta a mostrar todos em Em aberto");
await campo.fill("carla"); await page.keyboard.press("Escape"); await page.waitForTimeout(200);
ok((await campo.inputValue()) === "", "Esc limpa a busca");

// 6) buscar não pode gravar nada nem chamar ação de pagamento
ok(reg.escritas.length === escritasAntes && reg.rpcsEscrita.length === 0, "buscar, trocar de aba e limpar não gravam nada nem chamam confirmar/rejeitar/marcar pago (gravações novas: " + (reg.escritas.length - escritasAntes) + ", ações de pagamento: " + reg.rpcsEscrita.length + ")");
ok(T.erros.length === 0, "sem erro de script na tela" + (T.erros.length ? ": " + T.erros[0] : ""));
await T.browser.close();
if (process.env.DEBUG_ESCRITAS) console.log(JSON.stringify(reg.escritas.map(e => e.m + " " + new URL(e.u).pathname)));
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
