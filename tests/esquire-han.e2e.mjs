// Teste de navegador do formulário ESQUIRE HAN (/esquire-han): 3 capas, R$ 70, pagamento imediato (PIX ou cartão com juros), pedidos até 20/12 às 23h59.
// API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado. O relógio do navegador é fixado, para o teste não depender do dia em que roda.
// Uso: node tests/esquire-han.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5197, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000009";
const ANA = { id: 9, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = t => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const ABERTO = new Date("2026-12-17T12:00:00-03:00"), ENCERRADO = new Date("2026-12-21T10:00:00-03:00");

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(agora, tela = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark" });
  const t0 = agora.getTime();
  await ctx.clock.install({ time: agora }); await ctx.clock.resume();
  await ctx.addInitScript(([u, ref, s, t]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao(t0), t0]);
  const reg = { escritas: [], pedidos: [], abertas: [] };
  let paginaPrincipal = null; ctx.on("page", p => { if (paginaPrincipal && p !== paginaPrincipal) reg.abertas.push(p.url()); });
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (u.includes("image.aladin.co.kr")) return route.fulfill({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAAAAACw=", "base64") });
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao(t0).user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_0-9]+)/.exec(u);
    if (rpc && rpc[1] === "pedido_loja_criar") { reg.pedidos.push(JSON.parse(req.postData() || "{}")); return json(200, { ok: true, id: 321 }); }
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 9, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); paginaPrincipal = page; const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}/esquire-han`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}
const texto = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");

// ── aberto (17/12): a página, os avisos, o total e o pedido ──
{
  const { ctx, page, reg, erros } = await nova(ABERTO);
  const corpo = await texto(page);
  ok(/ESQUIRE/.test(corpo) && /HAN/.test(corpo), "título: ESQUIRE · HAN");
  ok(/PEDIDOS ATÉ 20\/12\/2026 ÀS 23H59/i.test(corpo), "faixa: pedidos até 20/12/2026 às 23h59");
  // cada capa aparece na grade e de novo ao lado do seletor de quantidade: conferimos as três, sem repetir
  const capas = [...new Set(await page.locator("img[src*='image.aladin.co.kr/product/40982/']").evaluateAll(l => l.map(i => i.getAttribute("src"))))];
  ok(capas.length === 3
    && capas[0] === "https://image.aladin.co.kr/product/40982/35/cover500/k402132786_1.jpg"
    && capas[1] === "https://image.aladin.co.kr/product/40982/37/cover500/k562132786_1.jpg"
    && capas[2] === "https://image.aladin.co.kr/product/40982/37/cover500/k532132786_1.jpg", "as 3 capas (A, B, C) com os endereços informados");
  ok(["Capa A", "Capa B", "Capa C"].every(c => corpo.includes(c)), "rótulos: Capa A, Capa B, Capa C");
  for (const t of ["Alto risco de sold-out", "não poderá ser cancelado", "Pagamento imediato", "PIX ou cartão com juros", "20 de dezembro, às 23h59",
    "frete será adicionado no fechamento da compra, no dia 21 de dezembro, com prazo a definir pela GOM", "Envio previsto para 6 de janeiro", "Não haverá taxa da Receita Federal"])
    ok(corpo.includes(t), `aviso na tela: ${t}`);
  ok(!/Pagar depois/.test(corpo), "pagamento imediato: não existe 'Pagar depois'");
  ok(await page.getByRole("button", { name: "PIX" }).isVisible() && await page.getByRole("button", { name: "Cartão" }).isVisible(), "formas de pagamento: PIX e Cartão");
  ok(!/R\$ ?60/.test(corpo), "nenhum R$ 60 na tela (o valor é R$ 70)");
  if (TELAS) await page.screenshot({ path: `${TELAS}/esquire-han-celular-topo.png`, fullPage: true });

  // 2 × Capa A + 1 × Capa C = 3 unidades = R$ 210
  const mais = i => page.getByRole("button", { name: "+", exact: true }).nth(i);
  await mais(0).click(); await mais(0).click(); await mais(2).click(); await page.waitForTimeout(200);
  const comCarrinho = await texto(page);
  ok(/3 unidades/.test(comCarrinho) && /210,00/.test(comCarrinho), "total: 3 unidades × R$ 70 = R$ 210,00");

  // PIX sem comprovante não envia
  await page.getByRole("button", { name: "PIX" }).click(); await page.waitForTimeout(150);
  await page.getByRole("button", { name: /confirmar|enviar|finalizar/i }).last().click(); await page.waitForTimeout(300);
  ok(/Anexe o comprovante do PIX/.test(await texto(page)) && reg.pedidos.length === 0, "PIX sem comprovante: pede o comprovante e não envia nada");

  // cartão: o pedido sai para a tabela certa, com o total certo, e abre o link de pagamento
  await page.getByRole("button", { name: "Cartão" }).click(); await page.waitForTimeout(150);
  ok(/linknabio/i.test(await texto(page)) || /link de pagamento/i.test(await texto(page)), "cartão: explica que abre o link de pagamento");
  await page.getByRole("button", { name: /confirmar|enviar|finalizar/i }).last().click(); await page.waitForTimeout(900);
  const e = reg.pedidos[0];
  ok(reg.pedidos.length === 1 && e.p_tabela === "pedidos_esquire_han", "o pedido foi enviado uma vez, para pedidos_esquire_han (API simulada)");
  const d = e?.p_dados || {};
  ok(d.capa_a === 2 && d.capa_b === 0 && d.capa_c === 1 && d.qtd_total === 3 && d.valor_total === 210 && d.forma_pagamento === "cartao" && d.status === "cartao_whatsapp", "pedido: A×2, B×0, C×1, 3 unidades, R$ 210, cartão");
  ok(!("capa_d" in d) && !("capa_e" in d), "só existem as colunas capa_a, capa_b e capa_c");
  const sucesso = await texto(page);
  ok(/Pedido registrado!/.test(sucesso) && /#321/.test(sucesso), "tela de sucesso com o número do pedido");
  ok(await page.getByRole("link", { name: /Entrar no grupo de atualizações/ }).getAttribute("href") === "https://chat.whatsapp.com/EIsVZIvTU817HMwvN44nKz", "o botão 'Entrar no grupo de atualizações' leva ao grupo certo do WhatsApp");
  ok(reg.escritas.filter(x => !/^PATCH joiners$/.test(x)).length === 0, "nenhuma outra escrita no banco além do pedido (API simulada)");
  ok(!erros.length, "sem erro de página" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}

// ── depois de 20/12 às 23h59: encerrado ──
{
  const { ctx, page, reg, erros } = await nova(ENCERRADO);
  const corpo = await texto(page);
  ok(/Pedidos encerrados em 20\/12\/2026 às 23h59/.test(corpo), "21/12: 'Pedidos encerrados em 20/12/2026 às 23h59'");
  ok(await page.getByRole("button", { name: "+", exact: true }).count() === 0 && reg.pedidos.length === 0, "encerrado: sem botões de quantidade e sem pedido");
  ok(!erros.length, "sem erro de página (encerrado)"); await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
