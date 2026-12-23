// Teste de navegador do formulário KNOW (/know). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Os preços do arquivo de dados estão EM BREVE (null). Para exercitar carrinho e pedido, o teste troca a linha "const PRECO" do módulo por preços FICTÍCIOS (só aqui, só no navegador do teste);
// o bloco "EM BREVE" no fim roda com o arquivo como ele está de verdade.
// Uso: node tests/know.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";
import { KNOW_PRODUTOS as P, KNOW_CFG as CFG } from "../src/knowDados.js";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const TESTE = { "know-set": 120, "know-you-nothing": 65, "know-lofi": 45, "know-love-fight": 95, "know-playback": 140 };
const ABERTO = new Date("2026-12-22T12:00:00-03:00"), ENCERRADO = new Date("2027-01-12T00:05:00-03:00");

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova({ tela = { width: 390, height: 844 }, url = "/know", agora = ABERTO, logada = true, precos = true } = {}) {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark" });
  const t0 = agora.getTime();
  await ctx.clock.install({ time: agora }); await ctx.clock.resume();
  if (logada) await ctx.addInitScript(([u, ref, s, t]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao(t0), t0]);
  const reg = { escritas: [], pedidos: [] };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao(t0).user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc && rpc[1] === "pedido_loja_criar") { reg.pedidos.push(JSON.parse(req.postData() || "{}")); return json(200, { ok: true, id: "x" }); }
    if (rpc) return json(200, !logada ? null : rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  if (precos) await ctx.route(/\/src\/knowDados\.js/, async route => {
    const r = await route.fetch(); const corpo = await r.text();
    const novo = corpo.replace(/const PRECO = \{[^}]*\};/, `const PRECO = ${JSON.stringify(TESTE)};`);
    if (novo === corpo) throw new Error("não achei a linha const PRECO no módulo");
    await route.fulfill({ response: r, body: novo });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}${url}`, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  return { ctx, page, reg, erros };
}
const corpo = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");
const reais = n => "R$" + Number(n).toFixed(2).replace(".", ",");
const preco = id => TESTE[id];
const nomeDe = id => P.find(p => p.id === id).nome;
const cardDe = (page, id) => page.getByText(nomeDe(id), { exact: true }).first().locator("xpath=ancestor::div[.//button[@aria-label='aumentar']][1]");
const fotos = page => page.locator("img[src^='/know/']").count();
const botao = page => page.getByRole("button", { name: /CONFIRMAR PEDIDO/ });
const PROIBIDO = /US\$|USD|dólar|cotação|margem|app\.fans|\bDAS\b/i;

// ── celular: tela, comparativo, fichas, carrinho, pedido ──
{
  const { ctx, page, reg, erros } = await nova();
  const externos = []; page.on("request", r => { const u = r.url(); if (!u.startsWith(`http://localhost:${PORTA}`) && !u.includes("supabase.co") && !u.startsWith("data:")) externos.push(u); });
  await page.getByText("AVISOS IMPORTANTES").waitFor({ timeout: 30000 }).catch(() => {});
  let t = await corpo(page);
  ok(await page.locator("img[alt='KNOW']").isVisible() && /PEDIDOS ATÉ 11\/01 às 23h59/i.test(t) && /LEE KNOW SPECIAL SOLO ALBUM/.test(t), "topo: logo KNOW, nome do álbum e prazo");
  for (const [re, nome] of [[/23\/12\/2026 a 18\/01\/2027/, "pré-venda da loja"], [/após 19\/01\/2027/, "envio da loja"], [/15 dias úteis ou mais/, "15 dias úteis"], [/provisórias/, "artes provisórias"],
    [/tracklist/i, "tracklist"], [/reprint/, "reprint"], [/mesma probabilidade/, "itens aleatórios"], [/composição pode mudar/, "composição"], [/serão cobrados depois/, "fretes"]]) ok(re.test(t), `informação geral: ${nome}`);
  ok(await page.getByTestId("preco-topo").count() === 5 && await page.getByTestId("inclusos").count() === 5 && await page.getByTestId("brinde").count() === 5, "5 cards, cada um com preço, itens inclusos e brinde de pré-venda");
  for (const p of P) ok((await cardDe(page, p.id).getByTestId("preco-topo").innerText()).includes(reais(TESTE[p.id])), `${p.id}: preço ${reais(TESTE[p.id])} no card`);
  ok(await fotos(page) === 6, `logo + 5 capas (${await fotos(page)} fotos do site)`);
  const quebradas = await page.evaluate(async () => { const ruins = []; for (const i of document.querySelectorAll("img[src^='/know/']")) { i.scrollIntoView({ block: "center" });
    if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); }); if (!(i.complete && i.naturalWidth > 0)) ruins.push(i.getAttribute("src")); } window.scrollTo(0, 0); return ruins; });
  ok(quebradas.length === 0, `nenhuma foto quebrada ${quebradas.join(", ")}`);
  ok(externos.length === 0, `nenhuma foto ou arquivo de fora do site (${externos.slice(0, 3).join(", ")})`);
  ok(!PROIBIDO.test(t) && !PROIBIDO.test(await page.content()), "nada de dólar, cotação, margem ou link da loja na tela nem no HTML");
  const fonte = await (await page.request.get(`http://localhost:${PORTA}/src/knowDados.js`)).text();
  ok(!/\busd\b|d[óo]lar|cota[çc][ãa]o|margem|app\.fans/i.test(fonte), "nem no código da página que o navegador recebe");
  // avisos obrigatórios visíveis ANTES de pôr no carrinho
  ok(/aleatória: não dá para escolher entre YOU e NOTHING/i.test(t) && /Para garantir as duas, escolha o SET/.test(t), "aviso do avulso YOU/NOTHING visível antes de pedir");
  ok(/NÃO vem CD\. É um álbum digital, ouvido no app FANS pelo QR code/.test(t) && /não pode ser transferido/.test(t), "aviso do LOVE FIGHT (sem CD) visível antes de pedir");
  ok(/Esgotado na loja em 23\/12\/2026/.test(t), "aviso do PLAYBACK esgotado visível");
  const larg = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  ok(larg[0] <= larg[1], `sem rolagem lateral no celular (${larg[0]} em ${larg[1]})`);
  await page.evaluate(() => { document.body.style.scrollBehavior = "auto"; document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, 0); document.body.scrollTop = 0; document.documentElement.scrollTop = 0; }); await page.waitForTimeout(400);
  if (TELAS) { await page.screenshot({ path: `${TELAS}/know-celular-topo.png` }); await cardDe(page, "know-set").scrollIntoViewIfNeeded(); await page.evaluate(() => { document.body.scrollTop += 0; }); await page.waitForTimeout(300); await page.screenshot({ path: `${TELAS}/know-celular-card.png` }); }

  // PLAYBACK: aparece, com preço e carimbo, mas não dá para pedir
  const pb = cardDe(page, "know-playback");
  ok(await pb.getByTestId("selo-produto").isVisible() && /ESGOTADO/.test(await pb.innerText()), "PLAYBACK: carimbo ESGOTADO sobre a foto");
  ok(await pb.getByLabel("aumentar").isDisabled(), "PLAYBACK: o botão + está desligado");
  await pb.getByLabel("aumentar").click({ force: true, timeout: 2000 }).catch(() => {}); await page.waitForTimeout(200);
  ok(!/Total/.test(await corpo(page)) && await botao(page).isDisabled(), "PLAYBACK: clicar não coloca nada no carrinho e o envio continua desligado");
  await pb.scrollIntoViewElementIfNeeded?.().catch(() => {}); await pb.scrollIntoViewIfNeeded();
  if (TELAS) await page.screenshot({ path: `${TELAS}/know-celular-playback.png` });

  // comparativo
  await page.getByTestId("botao-comparar").click();
  const dlg = page.getByRole("dialog");
  await dlg.waitFor({ timeout: 5000 });
  const cab = (await dlg.locator("thead th").allInnerTexts()).map(x => x.trim()).filter(Boolean);
  ok(JSON.stringify(cab) === JSON.stringify(["SET", "YOU / NOTHING", "LO-FI", "LOVE FIGHT", "PLAYBACK"]), `comparativo: 5 colunas (${cab.join(" | ")})`);
  const tc = (await dlg.innerText()).replace(/\s+/g, " ");
  ok(tc.includes(reais(preco("know-set"))) && tc.includes(reais(preco("know-lofi"))) && /ESGOTADO/.test(tc), "comparativo: linha Valor com os preços e o PLAYBACK esgotado");
  ok(/NÃO vem CD · álbum digital/.test(tc) && /1 versão aleatória|1 aleatória \(YOU ou NOTHING\)/.test(tc) && /2 mini pôsteres/.test(tc), "comparativo: sem CD no LOVE FIGHT, versão aleatória, brindes");
  const rol = await dlg.getByTestId("comparativo").evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth, sh: e.scrollHeight, ch: e.clientHeight }));
  ok(rol.sw > rol.cw, `comparativo rola para o lado no celular (${rol.sw} > ${rol.cw})`);
  const dentro = await dlg.evaluate(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight; });
  ok(dentro, "comparativo cabe na tela");
  if (TELAS) await page.screenshot({ path: `${TELAS}/know-celular-comparar.png` });
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  ok(await page.getByRole("dialog").count() === 0, "Esc fecha o comparativo");

  // fichas: o SET e o YOU/NOTHING têm duas
  await cardDe(page, "know-set").getByRole("button", { name: /VER AS FICHAS COMPLETAS/ }).click();
  const fd = page.getByRole("dialog"); await fd.waitFor({ timeout: 5000 });
  const img = fd.locator("img");
  await img.evaluate(i => i.complete && i.naturalWidth ? 1 : new Promise(r => { i.onload = i.onerror = r; }));
  ok((await img.getAttribute("src")) === "/know/ficha-you.jpg" && await img.evaluate(i => i.naturalWidth > 0), "SET: abre a ficha do YOU");
  const r1 = await fd.getByTestId("ficha-rolagem").evaluate(e => ({ sh: e.scrollHeight, ch: e.clientHeight }));
  ok(r1.sh > r1.ch * 1.2, `a ficha é comprida e rola dentro da janela (${r1.sh} em ${r1.ch})`);
  if (TELAS) await page.screenshot({ path: `${TELAS}/know-celular-ficha.png` });
  await fd.getByRole("button", { name: "FICHA · NOTHING VER." }).click(); await page.waitForTimeout(300);
  ok((await img.getAttribute("src")) === "/know/ficha-nothing.jpg", "SET: a segunda aba troca para a ficha do NOTHING");
  await fd.getByRole("button", { name: /fechar/i }).click();
  ok(await page.getByRole("dialog").count() === 0, "fechar a ficha");
  await cardDe(page, "know-lofi").getByRole("button", { name: /VER FICHA COMPLETA/ }).click();
  const fl = page.getByRole("dialog"); await fl.waitFor({ timeout: 5000 });
  ok((await fl.locator("img").getAttribute("src")) === "/know/ficha-lo-fi.jpg" && await fl.getByRole("button", { name: /FICHA ·/ }).count() === 0, "LO-FI: uma ficha só, sem abas");
  await page.keyboard.press("Escape");
  await cardDe(page, "know-you-nothing").getByRole("button", { name: /VER AS FICHAS COMPLETAS/ }).click();
  ok(await page.getByRole("dialog").getByRole("button", { name: /FICHA ·/ }).count() === 2, "YOU/NOTHING avulso também tem as duas fichas");
  await page.keyboard.press("Escape");

  // carrinho: 1 SET + 2 LO-FI
  await cardDe(page, "know-set").getByLabel("aumentar").click();
  await cardDe(page, "know-lofi").getByLabel("aumentar").click();
  await cardDe(page, "know-lofi").getByLabel("aumentar").click();
  await page.waitForTimeout(300);
  const esperado = preco("know-set") + 2 * preco("know-lofi");
  t = await corpo(page);
  ok(t.includes(`Total a pagar · 3 unidades ${reais(esperado)}`), `total ao vivo: SET + 2 LO-FI = ${reais(esperado)}`);
  ok(/2× ?KNOW · LO-FI VER\.|LO-FI VER\. ☆ Unidade × 2/.test(t) || /Unidade × 2/.test(t), "resumo mostra a quantidade");

  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.waitForTimeout(200);
  ok(/prazo de pagamento é até 12 de janeiro/.test(await corpo(page)), "pagar depois: prazo 12 de janeiro");
  await botao(page).click(); await page.waitForTimeout(400);
  ok(/Marque a confirmação/.test(await corpo(page)) && reg.pedidos.length === 0, "sem o aceite o pedido não sai");
  await page.getByRole("checkbox").check();
  if (TELAS) { await botao(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${TELAS}/know-celular-fim.png` }); }
  await botao(page).click(); await page.getByText("Pedido registrado!").waitFor({ timeout: 8000 }).catch(() => {});
  const env = reg.pedidos[0];
  ok(reg.pedidos.length === 1 && env.p_tabela === "pedidos_know", "pedido enviado uma vez, para a tabela do KNOW");
  ok(env?.p_dados.valor_total === esperado && env.p_dados.qtd_total === 3 && env.p_dados.forma_pagamento === "depois" && env.p_dados.status === "pendente" && env.p_dados.email === ANA.email,
    `pedido: 3 unidades, ${reais(esperado)}, pagar depois, com os dados do cadastro`);
  ok(JSON.stringify(env.p_dados.itens.map(i => [i.id, i.qtd])) === JSON.stringify([["know-set", 1], ["know-lofi", 2]]) && !env.p_dados.itens.some(i => i.id === "know-playback"), "itens enviados: só o que foi escolhido, nunca o PLAYBACK");
  const resumo = (await page.getByTestId("resumo-sucesso").innerText().catch(() => "")).replace(/\s+/g, " ");
  ok(resumo.includes("Total · 3 un") && resumo.includes(reais(esperado)), "a confirmação mostra o resumo do pedido");
  ok(await page.getByRole("link", { name: /Entrar no grupo/ }).getAttribute("href") === CFG.grupoWhatsapp, "o botão leva ao grupo de atualizações");
  if (TELAS) await page.screenshot({ path: `${TELAS}/know-celular-sucesso.png` });
  ok(reg.escritas.filter(e => !/^PATCH joiners$/.test(e)).length === 0, "nenhuma outra escrita no banco");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}

// ── pagar agora exige comprovante ──
{
  const { ctx, page, reg } = await nova();
  await cardDe(page, "know-lofi").getByLabel("aumentar").click();
  await page.getByRole("checkbox").check();
  await botao(page).click(); await page.waitForTimeout(400);
  ok(/Anexe o comprovante do PIX/.test(await corpo(page)) && reg.pedidos.length === 0, "PIX sem comprovante não sai");
  await ctx.close();
}

// ── tela aberta antes do prazo, clique depois ──
{
  const { ctx, page, reg } = await nova({ agora: new Date("2027-01-11T23:58:00-03:00") });
  await cardDe(page, "know-lofi").getByLabel("aumentar").click();
  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.getByRole("checkbox").check();
  await page.clock.setSystemTime(ENCERRADO);
  await botao(page).click(); await page.waitForTimeout(400);
  const depois = await corpo(page);
  ok(/Pedidos encerrados em 11\/01 às 23h59/.test(depois) && reg.pedidos.length === 0 && !/Pedido registrado/.test(depois), "passou do prazo com a tela aberta: o clique não envia e a tela vira 'encerrados'");
  await ctx.close();
}

// ── depois do prazo ──
{
  const { ctx, page } = await nova({ agora: ENCERRADO });
  const t = await corpo(page);
  ok(/Pedidos encerrados em 11\/01 às 23h59/.test(t) && await botao(page).count() === 0 && await page.getByLabel("aumentar").count() === 0, "encerrado: sem botão de pedido nem quantidade");
  ok(await page.getByTestId("preco-topo").count() === 5 && await page.getByTestId("botao-comparar").count() === 1, "encerrado: os 5 álbuns e o comparativo continuam para consulta");
  await ctx.close();
}

// ── EM BREVE: o arquivo de dados como está de verdade (sem preços) ──
{
  const { ctx, page, reg, erros } = await nova({ precos: false });
  await page.getByText("AVISOS IMPORTANTES").waitFor({ timeout: 30000 }).catch(() => {});
  const t = await corpo(page);
  ok(/preços e a abertura dos pedidos aqui no site saem em breve/.test(t), "aviso: preços e abertura dos pedidos saem em breve");
  ok(!/PEDIDOS ATÉ|11 de janeiro|12 de janeiro|23h59|serão cobrados depois|R\$\s?\d/.test(t), "sem prazo, pagamento, frete nem valor em reais na tela");
  const topo = await page.getByTestId("preco-topo").allInnerTexts();
  ok(topo.length === 4 && topo.every(x => x.trim() === "EM BREVE"), `os 4 álbuns à venda mostram EM BREVE no lugar do preço (${topo.join(" | ")})`);
  const pb = cardDe(page, "know-playback");
  ok(await pb.getByTestId("preco-topo").count() === 0 && await pb.getByTestId("selo-produto").isVisible(), "PLAYBACK: continua ESGOTADO, sem linha de preço");
  ok(await page.getByTestId("inclusos").count() === 5 && await page.getByTestId("brinde").count() === 5, "itens inclusos e brinde de pré-venda continuam à mostra");
  let desligados = 0; for (const p of P) if (await cardDe(page, p.id).getByLabel("aumentar").isDisabled()) desligados++;
  ok(desligados === 5, "nenhum álbum aceita quantidade (os 5 botões + desligados)");
  const bt = page.getByRole("button", { name: /PEDIDOS ABREM EM BREVE/ });
  ok(await bt.isVisible() && await bt.isDisabled(), "o botão de envio diz PEDIDOS ABREM EM BREVE e está desligado");
  await page.getByTestId("botao-comparar").click();
  const tc = (await page.getByRole("dialog").innerText()).replace(/\s+/g, " ");
  ok(/Valor EM BREVE EM BREVE EM BREVE EM BREVE ESGOTADO/.test(tc), "comparativo: linha Valor com EM BREVE nos 4 e ESGOTADO no PLAYBACK");
  await page.keyboard.press("Escape");
  await cardDe(page, "know-lofi").getByLabel("aumentar").click({ force: true, timeout: 2000 }).catch(() => {});
  await page.getByRole("checkbox").check({ force: true, timeout: 2000 }).catch(() => {});
  await bt.click({ force: true, timeout: 2000 }).catch(() => {});
  await page.waitForTimeout(300);
  ok(reg.pedidos.length === 0 && !/Pedido registrado/.test(await corpo(page)), "forçar cliques não envia pedido nenhum");
  if (TELAS) { await page.evaluate(() => { document.body.style.scrollBehavior = "auto"; document.body.scrollTop = 0; window.scrollTo(0, 0); }); await page.waitForTimeout(300); await page.screenshot({ path: `${TELAS}/know-em-breve-topo.png` }); await cardDe(page, "know-set").scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: `${TELAS}/know-em-breve-card.png` }); }
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}

// ── sem conta, computador e card em pré-vendas ──
{
  const a = await nova({ logada: false });
  ok(await a.page.getByTestId("exige-conta").isVisible() && await fotos(a.page) === 0, "sem conta: pede para entrar, não mostra o formulário");
  await a.ctx.close();
  const b = await nova({ tela: { width: 1280, height: 900 } });
  if (TELAS) await b.page.screenshot({ path: `${TELAS}/know-computador.png`, fullPage: true });
  ok(await fotos(b.page) === 6 && !b.erros.length, "computador: abre sem erro");
  await b.ctx.close();
  const c = await nova({ url: "/prevenda" });
  await c.page.getByText("KNOW · LEE KNOW SPECIAL SOLO ALBUM").first().waitFor({ timeout: 15000 }).catch(() => {});
  const t = await corpo(c.page);
  ok(/KNOW · LEE KNOW SPECIAL SOLO ALBUM/.test(t) && /4 versões à venda/.test(t) && /Pedidos até 11\/01 às 23h59/.test(t), "o card aparece em Pré-vendas (com preços)");
  await c.ctx.close();
  const d = await nova({ url: "/prevenda", precos: false });
  await d.page.getByText("KNOW · LEE KNOW SPECIAL SOLO ALBUM").first().waitFor({ timeout: 15000 }).catch(() => {});
  const t2 = await corpo(d.page);
  ok(/KNOW · LEE KNOW SPECIAL SOLO ALBUM/.test(t2) && /Preços em breve/.test(t2) && !/Pedidos até 11\/01/.test(t2), "EM BREVE: o card em Pré-vendas diz 'Preços em breve', sem prazo");
  await d.ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
