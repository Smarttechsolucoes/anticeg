// Teste de navegador do formulário WINTER VILLAGE POP-UP OFFLINE (/na-coreia/winter-village-offline), ENCERRADO em 17/12 (o formulário aberto é testado com o relógio em 15/12; pagamento até 28/12). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/winter-village.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

const ABERTO = new Date("2026-12-15T12:00:00-03:00"), ENCERRADO = new Date("2026-12-17T12:00:00-03:00");

async function nova(tela, reduzirMovimento = false, url = "/na-coreia/winter-village-offline", agora = ABERTO) {
  const ctx = await browser.newContext({ viewport: tela, colorScheme: "dark", reducedMotion: reduzirMovimento ? "reduce" : "no-preference" });
  const t0 = agora.getTime();
  await ctx.clock.install({ time: agora }); await ctx.clock.resume();
  await ctx.addInitScript(([u, ref, s, t]) => {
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
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc && rpc[1] === "pedido_loja_criar") { reg.pedidos.push(JSON.parse(req.postData() || "{}")); return json(200, { ok: true, id: "x" }); }
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}${url}`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}

// ── celular ──
{
  const { ctx, page, reg, erros } = await nova({ width: 390, height: 844 });
  const corpo = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(await page.getByAltText("Winter Village Pop-up Offline").isVisible(), "a arte do evento aparece no lugar do título");
  ok(/SKZ x SKZOO Pop-up Store · RUN IT & STAY in Winter Village · compra presencial OFFLINE/.test(corpo), "subtítulo: evento e 'compra presencial OFFLINE'");
  const imgs = await page.locator("img[src^='/winter-village/']").count();
  ok(imgs >= 23, `capa + 22 fotos de produto carregadas (${imgs})`);
  const quebradas = await page.evaluate(() => [...document.images].filter(i => i.src.includes("/winter-village/") && i.complete && i.naturalWidth === 0).map(i => i.src));
  ok(quebradas.length === 0, "nenhuma foto quebrada" + (quebradas.length ? ": " + quebradas.join(", ") : ""));
  // as fotos dos produtos são todas em quadrado: nomes e preços das duas colunas ficam alinhados
  const caixas = await page.evaluate(() => [...document.images].filter(i => i.src.includes("/winter-village/") && !i.src.endsWith("capa.jpg") && !i.src.endsWith("pob-offline.jpg") && i.alt !== "Winter Village Pop-up Offline").map(i => { const r = i.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) }; }));
  const linhas = {}; for (const c of caixas) (linhas[c.y] ||= []).push(c);
  ok(caixas.length === 22 && caixas.every(c => Math.abs(c.w - c.h) <= 1), `as 22 fotos de produto ficam em quadrado (${caixas.length})`);
  ok(Object.values(linhas).every(l => l.length === 2 && l[0].h === l[1].h), "cada linha tem 2 cards com a foto na mesma altura (nomes alinhados)");
  for (const nome of ["SKZOO Plush Giant Ver.", "SKZOO Secret Ornament", "SKZOO Music Box", "SKZOO Reusable Bag XL", "SKZOO Pajama Robe"]) ok(corpo.includes(nome), `produto na tela: ${nome}`);
  ok(!/ainda não está aberto/i.test(corpo) && !/AINDA NÃO DISPONÍVEL/.test(corpo), "formulário aberto: sem o aviso amarelo de 'ainda não aberto'");
  ok(/PEDIDOS ATÉ 17\/12/.test(corpo), "faixa 'PEDIDOS ATÉ 17/12' no topo");
  ok(await page.getByTestId("selo-encerrado").count() === 0, "aberto: sem o selo ENCERRADO na capa");
  ok(!/preço em breve/.test(corpo) && !/R\$0,00/.test(corpo), "todos os itens têm preço (sem 'preço em breve' nem R$0,00)");
  ok(/R\$105,00/.test(corpo) && /R\$45,00/.test(corpo) && /R\$606,00/.test(corpo), "preços na tela: Secret Ornament R$105, Roll Sticker R$45, Plush Giant R$606");
  for (const t of ["Encomenda antecipada para a compra presencial no pop-up com a POB OFFLINE, na Coreia.", "Caso o item se esgote, poderá ser direcionado para a compra ONLINE.", "Os itens secret são aleatórios: não dá para escolher o design.", "Forms encerrado no dia 17 de dezembro", "Prazo de pagamento até o dia 28 de dezembro", "Envio Inter e Taxa RF previstos para final de janeiro/início de fevereiro.", "POB OFF: gastar aprox. R$200 e ganha 2 photocards ALEATÓRIOS."])
    ok(corpo.toLowerCase().includes(t.toLowerCase()), `aviso na tela: ${t}`);
  // caixa de avisos em verde sólido
  const caixaAviso = await page.evaluate(() => { const t = [...document.querySelectorAll("div")].find(d => d.firstElementChild && /AVISOS IMPORTANTES/.test(d.firstElementChild.textContent) && d.children.length >= 5); return { fundo: getComputedStyle(t).backgroundColor }; });
  ok(caixaAviso.fundo === "rgb(8, 133, 89)", `avisos: fundo verde sólido (${caixaAviso.fundo})`);
  // POB OFFLINE: a arte aparece abaixo dos avisos
  const pob = page.getByTestId("pob");
  ok(await pob.isVisible() && /POB OFFLINE/.test(await pob.innerText()), "POB OFFLINE: título aparece");
  ok(await pob.locator("img").evaluate(i => i.complete && i.naturalWidth > 300 && i.src.endsWith("/winter-village/pob-offline.jpg")), "POB OFFLINE: a imagem carrega");
  if (TELAS) { await page.screenshot({ path: `${TELAS}/winter-village-celular-abertura.png` }); await pob.scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: `${TELAS}/winter-village-celular-pob.png` }); await page.evaluate(() => window.scrollTo(0, 0)); }
  const botao = page.getByRole("button", { name: /CONFIRMAR PEDIDO/ });
  ok(await botao.isVisible() && await botao.isDisabled(), "botão de envio: CONFIRMAR PEDIDO, desligado enquanto não há item");
  // seletor de membro de um produto com 8 opções
  await page.getByRole("button", { name: /ESCOLHER MEMBRO/ }).first().click(); await page.waitForTimeout(300);
  const janela = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(["Wolf Chan", "DWAEKKI", "HAN QUOKKA", "FoxI.Ny"].every(n => janela.includes(n)), "janela 'ESCOLHER MEMBRO' lista os personagens");
  ok(/R\$82,00/.test(janela), "a janela mostra o preço do item (Micro ver. R$82)");
  await page.getByRole("button", { name: /CONCLU/ }).click(); await page.waitForTimeout(250);
  // carrinho: 2 × Secret Ornament (R$105) + 1 × Roll Sticker (R$45) = R$255; o botão de enviar segue desligado
  const card = n => page.locator(`xpath=(//div[contains(., "${n}") and .//button[@aria-label="aumentar"]])[last()]`);
  await card("SKZOO Secret Ornament").getByLabel("aumentar").click(); await page.waitForTimeout(100);
  await card("SKZOO Secret Ornament").getByLabel("aumentar").click(); await page.waitForTimeout(100);
  await card("SKZOO Roll Sticker").getByLabel("aumentar").click(); await page.waitForTimeout(200);
  const comCarrinho = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const totalVisto = /Total a pagar[^R]{0,40}R\$[\d.,]+/.exec(comCarrinho);
  ok(/Total a pagar · 3 unidades R\$255,00/.test(comCarrinho), "total do carrinho: 2 × R$105 + R$45 = R$255,00" + (totalVisto ? ` (visto: ${totalVisto[0]})` : " (total não apareceu)"));
  ok(await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).isEnabled(), "com itens no carrinho o botão de enviar liga");
  if (TELAS) {
    await page.screenshot({ path: `${TELAS}/winter-village-celular-topo.png` }); await page.screenshot({ path: `${TELAS}/winter-village-celular-tudo.png`, fullPage: true });
    // a linha das bolsas (fotos de formatos diferentes), para conferir o alinhamento
    await page.getByText("SKZOO Laptop Pouch", { exact: true }).scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -260)); await page.waitForTimeout(300);
    await page.screenshot({ path: `${TELAS}/winter-village-celular-bolsas.png` });
    // o fim do formulário (resumo, pagamento e botão), onde há mais texto pequeno
    await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    await page.screenshot({ path: `${TELAS}/winter-village-celular-fim.png` });
    await page.evaluate(() => window.scrollBy(0, -800)); await page.waitForTimeout(300);
    await page.screenshot({ path: `${TELAS}/winter-village-celular-fim2.png` });
  }
  // pagar depois: o texto mostra o prazo de 28 de dezembro, o pedido sai para a tabela certa com o total certo e a tela de sucesso repete o prazo
  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.waitForTimeout(200);
  const textoDepois = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(/Seu pedido será registrado sem pagamento agora\. O prazo de pagamento é até 28 de dezembro\./.test(textoDepois), "pagar depois: o texto mostra o prazo de pagamento (28 de dezembro)");
  await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).click(); await page.waitForTimeout(600);
  const enviado = reg.pedidos[0];
  ok(reg.pedidos.length === 1 && enviado.p_tabela === "pedidos_winter_village", "o pedido foi enviado uma vez, para pedidos_winter_village (API simulada)");
  ok(enviado?.p_dados.valor_total === 255 && enviado.p_dados.qtd_total === 3 && enviado.p_dados.forma_pagamento === "depois" && enviado.p_dados.status === "pendente", "pedido: 3 unidades, R$255, pagar depois, pendente");
  ok(enviado?.p_dados.itens.some(i => i.produto === "SKZOO Secret Ornament" && i.qtd === 2 && i.preco === 105) && enviado.p_dados.itens.some(i => i.produto === "SKZOO Roll Sticker" && i.qtd === 1 && i.preco === 45), "pedido: 2 × Secret Ornament (R$105) e 1 × Roll Sticker (R$45)");
  const sucesso = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(/Pedido registrado!/.test(sucesso) && /O pagamento precisa ser feito até 28 de dezembro/.test(sucesso), "tela de sucesso repete o prazo de pagamento");
  // o site em si grava a presença da conta (PATCH joiners); o único outro envio permitido é o pedido (feito pela função do banco)
  const escritasDePedido = reg.escritas.filter(e => !/^PATCH joiners$/.test(e));
  ok(escritasDePedido.length === 0, "nenhuma outra escrita no banco além do pedido (API simulada)" + (escritasDePedido.length ? ": " + escritasDePedido.join(", ") : ""));
  ok(!erros.length, "sem erro de página (celular)" + (erros.length ? ": " + erros.join(" | ") : "")); await ctx.close();
}

// ── neve caindo ──
{
  const { ctx, page, erros } = await nova({ width: 390, height: 844 });
  const neve = page.getByTestId("neve");
  ok(await neve.count() === 1 && await neve.getAttribute("aria-hidden") === "true", "neve: existe e fica escondida de leitor de tela");
  ok(await page.locator(".neve-floco").count() >= 30, "neve: pelo menos 30 flocos");
  const info = await page.evaluate(() => {
    const el = document.querySelector("[data-testid=neve]"), f = document.querySelector(".neve-floco"), c = getComputedStyle(f);
    const no = document.elementFromPoint(195, 400);
    return { pe: getComputedStyle(el).pointerEvents, anim: c.animationName, disp: c.display, topo: no === el || el.contains(no) };
  });
  ok(info.pe === "none" && !info.topo, "neve: não recebe clique nem toque (pointer-events: none)");
  ok(info.anim === "neve-cai" && info.disp !== "none", "neve: os flocos estão animados");
  const y1 = await page.locator(".neve-floco").first().evaluate(e => e.getBoundingClientRect().top); await page.waitForTimeout(900);
  const y2 = await page.locator(".neve-floco").first().evaluate(e => e.getBoundingClientRect().top);
  ok(y1 !== y2, `neve: o floco desce (${Math.round(y1)} → ${Math.round(y2)})`);
  ok(!erros.length, "sem erro de página (neve)"); await ctx.close();
}
{
  const { ctx, page } = await nova({ width: 390, height: 844 }, true);
  const visiveis = await page.evaluate(() => [...document.querySelectorAll(".neve-floco")].filter(e => getComputedStyle(e).display !== "none").length);
  ok(visiveis === 0, "reduzir movimento: a neve some (nenhum floco visível)"); await ctx.close();
}

// ── cartão no Pré-vendas ──
{
  const { ctx, page, erros } = await nova({ width: 390, height: 844 }, false, "/?tab=prevenda");
  const link = page.locator('a[href="/na-coreia/winter-village-offline"]');
  await link.first().waitFor({ timeout: 10000 });
  // a ordem das Abertas muda quando entra um form novo (o Esquire Han ficou no topo em 16/12): o que vale é o Offline estar entre as Abertas, com o ONLINE logo depois dele
  const hrefs = await page.getByText("PREENCHER FORMULÁRIO →").evaluateAll(l => l.map(e => e.getAttribute("href")));
  const iOff = hrefs.indexOf("/na-coreia/winter-village-offline");
  ok(iOff >= 0 && hrefs[iOff + 1] === "/na-coreia/winter-village-online", "Pré-vendas: o Winter Village Offline está entre as Abertas, e o ONLINE vem logo depois");
  const primeiro = page.locator('a[href="/na-coreia/winter-village-offline"]').filter({ hasText: "PREENCHER FORMULÁRIO →" }).first();
  const corpo = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(/WINTER VILLAGE POP-UP OFFLINE ABERTO/.test(corpo) && /Pedidos até 17\/12/.test(corpo) && /de R\$ 45 a R\$ 606/.test(corpo), "Pré-vendas: título, selo ABERTO, prazo e faixa de preço");
  const img = page.locator("img[src='/winter-village/card.jpg']").first();   // o cartão do ONLINE usa a mesma imagem
  ok(await img.evaluate(i => i.complete && i.naturalWidth > 0), "Pré-vendas: a imagem do cartão carrega");
  if (TELAS) await page.screenshot({ path: `${TELAS}/winter-village-prevendas.png` });
  await primeiro.click(); await page.waitForURL("**/na-coreia/winter-village-offline"); await page.getByAltText("Winter Village Pop-up Offline").waitFor({ timeout: 10000 });
  ok(true, "Pré-vendas: o botão abre o formulário");
  ok(!erros.length, "sem erro de página (Pré-vendas) " + erros.join(" | ")); await ctx.close();
}

// ── computador ──
{
  const { ctx, page, erros } = await nova({ width: 1280, height: 900 });
  if (TELAS) await page.screenshot({ path: `${TELAS}/winter-village-pc-topo.png` });
  ok(await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).isDisabled(), "computador: botão desligado até escolher um item");
  ok(!erros.length, "sem erro de página (computador)"); await ctx.close();
}

// ── depois do fechamento (17/12) ──
{
  const { ctx, page, reg, erros } = await nova({ width: 390, height: 844 }, false, "/na-coreia/winter-village-offline", ENCERRADO);
  const corpo = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(/Pedidos encerrados em 17\/12\./.test(corpo), "encerrado: aviso 'Pedidos encerrados em 17/12.'");
  ok(await page.getByLabel("aumentar").count() === 0 && await page.getByRole("button", { name: /CONFIRMAR PEDIDO/ }).count() === 0, "encerrado: sem botões de quantidade nem de envio");
  ok(reg.pedidos.length === 0 && !reg.escritas.some(e => /pedidos_/.test(e)) && !erros.length, "encerrado: nenhum pedido gravado e sem erro de página");
  const cobre = async p => p.evaluate(() => { const s = document.querySelector("[data-testid=selo-encerrado]"); if (!s) return null; const a = s.getBoundingClientRect(), i = s.parentElement.querySelector("img").getBoundingClientRect(), t = s.firstElementChild.getBoundingClientRect(); return { capa: Math.abs(a.width - i.width) <= 1 && Math.abs(a.height - i.height) <= 1, dentro: t.left >= i.left && t.right <= i.right && t.top >= i.top && t.bottom <= i.bottom, texto: s.innerText.trim(), px: parseFloat(getComputedStyle(s.firstElementChild).fontSize) }; });
  const cel = await cobre(page);
  ok(cel && cel.texto === "ENCERRADO" && cel.capa && cel.dentro, "encerrado (celular): 'ENCERRADO' cobre a capa e cabe nela " + JSON.stringify(cel));
  if (TELAS) await page.screenshot({ path: `${TELAS}/winter-village-encerrado.png` });
  await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(400);
  const pc = await cobre(page);
  ok(pc && pc.capa && pc.dentro && pc.px > cel.px, "encerrado (computador): selo maior, ainda dentro da capa " + JSON.stringify(pc));
  if (TELAS) await page.screenshot({ path: `${TELAS}/winter-village-encerrado-computador.png` });
  await ctx.close();
}

// ── Pré-vendas depois do fechamento: o Offline sai das Abertas e o Online continua ──
{
  const { ctx, page, erros } = await nova({ width: 390, height: 844 }, false, "/?tab=prevenda", ENCERRADO);
  await page.locator('a[href="/na-coreia/winter-village-online"]').first().waitFor({ timeout: 10000 });
  const hrefs = await page.getByText("PREENCHER FORMULÁRIO →").evaluateAll(l => l.map(e => e.getAttribute("href")));
  ok(!hrefs.includes("/na-coreia/winter-village-offline") && hrefs.includes("/na-coreia/winter-village-online") && !erros.length, "Pré-vendas em 17/12: o Offline saiu das Abertas e o ONLINE continua");
  await ctx.close();
}

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
