// Teste de navegador do formulário RUN IT SEOUL SPECIAL (/run-it-seoul-special). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/run-it-seoul-special.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@conta_teste", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const ABERTO = new Date("2026-12-27T12:00:00-03:00"), ENCERRADO = new Date("2027-01-01T00:05:00-03:00");

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova({ tela = { width: 390, height: 844 }, url = "/run-it-seoul-special", agora = ABERTO, logada = true } = {}) {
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
    if (rpc) return json(200, !logada ? null : rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@conta_teste", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}${url}`, { waitUntil: "networkidle" }); await page.waitForTimeout(800);
  return { ctx, page, reg, erros };
}
const corpo = async page => (await page.locator("body").innerText()).replace(/\s+/g, " ");
const fotos = page => page.locator("img[src^='/run-it-seoul-special/']").count();
const botao = page => page.getByRole("button", { name: /CONFIRMAR PEDIDO/ });
// o card do produto (pela foto, que leva o nome no alt) e, dentro dele, a linha de uma opção (pelo rótulo)
const card = (page, produto) => page.locator(`xpath=//img[@alt="${produto}"]/ancestor::div[.//button[@aria-label="aumentar" or contains(., "ESCOLHER") or contains(., "no carrinho")]][1]`);
// a janela de escolha (produtos com vários tipos ou cores) e o + de uma opção dentro dela
const janela = page => page.getByRole("button", { name: /CONCLU/ }).locator("xpath=..");
const linhaNaJanela = (page, rotulo) => janela(page).getByText(rotulo, { exact: true }).first().locator(`xpath=ancestor::div[.//button[@aria-label="aumentar"]][1]`);
const abrir = (page, produto) => card(page, produto).getByRole("button", { name: /ESCOLHER|no carrinho/ }).click();
const fechar = async page => { await janela(page).getByRole("button", { name: /CONCLU/ }).click(); await page.waitForTimeout(150); };
// produto de uma opção só (o secret): o + está no próprio card; os outros: abre a janela, soma e fecha
const aceitar = async page => { for (const c of await page.getByRole("checkbox").all()) await c.check(); };   // marca as 4 caixinhas da confirmação
const mais = async (page, produto, rotulo) => {
  const direto = card(page, produto).getByLabel("aumentar");
  if (await direto.count() === 1) return direto.click();
  await abrir(page, produto); await page.waitForTimeout(150);
  await linhaNaJanela(page, rotulo).getByLabel("aumentar").click();
  await fechar(page);
};

// ── celular: tela, carrinho, pedido ──
{
  const { ctx, page, reg, erros } = await nova();
  await page.getByText("AVISOS IMPORTANTES").waitFor({ timeout: 30000 }).catch(() => {});
  let t = await corpo(page);
  ok(/RUN IT SEOUL SPECIAL/.test(t) && /PEDIDOS ATÉ 31\/12 às 23h59/i.test(t), "topo: nome e prazo");
  ok(/Compra presencial na RUN IT SEOUL/.test(t) && /NÃO acompanha POB benefit!/.test(t) && /Envio internacional previsto para fevereiro/.test(t), "avisos: presencial, sem POB, envio em fevereiro");
  ok(/Pagamento agora \(PIX ou cartão, com comprovante\) ou depois, até 01 de janeiro/.test(t), "aviso do pagamento (agora ou depois, até 01 de janeiro)");
  ok(await fotos(page) === 6, `6 fotos de produto (${await fotos(page)})`);
  const quebradas = await page.evaluate(async () => { const ruins = []; for (const i of document.querySelectorAll("img[src^='/run-it-seoul-special/']")) { i.scrollIntoView({ block: "center" });
    if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); }); if (!(i.complete && i.naturalWidth > 0)) ruins.push(i.getAttribute("src")); } window.scrollTo(0, 0); return ruins; });
  ok(quebradas.length === 0, `nenhuma foto quebrada ${quebradas.join(", ")}`);
  for (const nome of ["LONG SLEEVE", "SECRET ACRYLIC KEYRING", "IMAGE PICKET", "CARD HOLDER KEYRING", "PHOTOCARD (sem o holder keyring)", "HOLDER KEYRING (sem o photocard)"]) ok(await card(page, nome).count() === 1, `card: ${nome}`);
  ok(/R\$\s?260,00/.test(t) && /R\$\s?130,00/.test(t) && /R\$\s?80,00/.test(t) && /R\$\s?60,00/.test(t) && /R\$\s?55,00/.test(t) && /R\$\s?50,00/.test(t) && !/₩|KRW/.test(t), "preços só em reais");
  ok(/Aleatório: 1 de 16/.test(t) && (t.match(/Quantidades limitadas/g) || []).length >= 2, "secret aleatório e 'quantidades limitadas' nos dois avulsos");
  ok(await card(page, "SECRET ACRYLIC KEYRING").getByLabel("aumentar").count() === 1 && await card(page, "IMAGE PICKET").getByLabel("aumentar").count() === 0, "o secret tem o + no card; os de vários tipos abrem a janela de escolha");
  await abrir(page, "IMAGE PICKET"); await page.waitForTimeout(200);
  const tipos = (await janela(page).innerText()).replace(/\s+/g, " ");
  ok(["Bang Chan", "Lee Know", "Changbin", "Hyunjin", "Han", "Felix", "Seungmin", "I.N"].every(n => tipos.includes(n)) && await janela(page).getByLabel("aumentar").count() === 8, "IMAGE PICKET: a janela lista os 8 tipos");
  await fechar(page);
  await abrir(page, "LONG SLEEVE"); await page.waitForTimeout(200);
  ok(await janela(page).getByLabel("aumentar").count() === 2 && /Branca/.test(await janela(page).innerText()) && /Preta/.test(await janela(page).innerText()), "LONG SLEEVE: a janela lista Branca e Preta");
  await fechar(page);
  // dois por linha: o 1º e o 2º lado a lado, o 3º e o 4º embaixo; ITENS SOLTOS é o título dos dois últimos
  const cx = async n => await card(page, n).boundingBox();
  const [b1, b2, b3, b4, b5, b6] = [await cx("LONG SLEEVE"), await cx("SECRET ACRYLIC KEYRING"), await cx("IMAGE PICKET"), await cx("CARD HOLDER KEYRING"), await cx("PHOTOCARD (sem o holder keyring)"), await cx("HOLDER KEYRING (sem o photocard)")];
  const mesmaLinha = (a, b) => Math.abs(a.y - b.y) < 3 && a.x < b.x;
  ok(mesmaLinha(b1, b2) && mesmaLinha(b3, b4) && mesmaLinha(b5, b6), "dois produtos por linha (LONG SLEEVE + SECRET, IMAGE PICKET + CARD HOLDER, PHOTOCARD + HOLDER KEYRING)");
  ok(b3.y > b1.y + 50 && b5.y > b3.y + 50, "as linhas vêm na ordem pedida");
  const titulo = page.getByRole("heading", { name: "ITENS SOLTOS", exact: true });
  ok(await titulo.count() === 1 && (await titulo.boundingBox()).y < b5.y && (await titulo.boundingBox()).y > b3.y, "ITENS SOLTOS: um título só, entre CARD HOLDER KEYRING e os dois avulsos");
  ok(await page.getByRole("heading", { level: 2 }).count() === 1, "nenhum outro título de grupo (só ITENS SOLTOS)");
  const larg = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  ok(larg[0] <= larg[1], `sem rolagem lateral no celular (${larg[0]} em ${larg[1]})`);
  if (TELAS) await page.screenshot({ path: `${TELAS}/ris-celular-topo.png` });

  await mais(page, "LONG SLEEVE", "Preta"); await mais(page, "LONG SLEEVE", "Preta");
  await mais(page, "IMAGE PICKET", "Felix");
  await mais(page, "HOLDER KEYRING (sem o photocard)", "Han");
  await page.waitForTimeout(300);
  t = await corpo(page);
  ok(/Total a pagar · 4 unidades R\$\s?625,00/.test(t), "total ao vivo: 2×260 + 55 + 50 = R$ 625,00");
  ok((t.match(/LONG SLEEVE ☆ Preta/g) || []).length === 1, "resumo: um título por produto, com as opções embaixo");
  if (TELAS) { await card(page, "IMAGE PICKET").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${TELAS}/ris-celular-itens.png` }); }

  await page.getByRole("button", { name: "Pagar depois" }).click(); await page.waitForTimeout(200);
  ok(/prazo de pagamento é até 01 de janeiro/.test(await corpo(page)), "pagar depois: prazo 01 de janeiro");
  await botao(page).click(); await page.waitForTimeout(400);
  ok(/Marque todas as confirmações/.test(await corpo(page)) && reg.pedidos.length === 0, "sem o aceite o pedido não sai");
  // confirmação: título "Estou ciente que:" e UMA CAIXINHA PARA CADA TÓPICO
  const grupo = page.getByRole("group", { name: "Estou ciente que:" });
  ok(await grupo.isVisible() && await grupo.getByRole("checkbox").count() === 4, "confirmação: 'Estou ciente que:' com 4 caixinhas, uma por tópico");
  const caixa = (await grupo.locator("label").allInnerTexts()).map(s => s.trim());
  ok(JSON.stringify(caixa) === JSON.stringify(["a compra é presencial na RUN IT SEOUL.", "não acompanha POB benefit.", "o item secret é aleatório (não dá para escolher).", "photocard e holder keyring avulsos têm quantidades limitadas."]), "os 4 tópicos, cada um na sua caixinha " + JSON.stringify(caixa));
  const caixas = grupo.getByRole("checkbox");
  for (const i of [0, 1, 2]) await caixas.nth(i).check();   // 3 de 4: ainda não sai
  await botao(page).click(); await page.waitForTimeout(400);
  ok(/Marque todas as confirmações/.test(await corpo(page)) && reg.pedidos.length === 0, "com só 3 das 4 caixinhas marcadas o pedido não sai");
  await caixas.nth(2).uncheck(); await caixas.nth(3).check();   // outra combinação de 3: também não sai
  await botao(page).click(); await page.waitForTimeout(300);
  ok(reg.pedidos.length === 0, "outra combinação de 3 marcadas: não sai");
  await caixas.nth(2).check();
  ok(!/fevereiro/.test(caixa.join(" ")), "a caixa de confirmação não repete o envio de fevereiro (ele segue nos avisos do topo)");
  ok(await caixas.evaluateAll(l => l.every(c => c.checked)), "as 4 marcadas");
  ok(!/Marque todas as confirmações/.test(await corpo(page)), "ao marcar a última caixinha o aviso vermelho some");
  if (TELAS) { await botao(page).scrollIntoViewIfNeeded(); await page.screenshot({ path: `${TELAS}/ris-celular-fim.png` }); }
  await botao(page).click(); await page.getByText("Pedido registrado!").waitFor({ timeout: 8000 }).catch(() => {});
  const env = reg.pedidos[0];
  ok(reg.pedidos.length === 1 && env.p_tabela === "pedidos_run_it_seoul_special", "pedido enviado uma vez, para a tabela nova");
  ok(env?.p_dados.valor_total === 625 && env.p_dados.qtd_total === 4 && env.p_dados.forma_pagamento === "depois" && env.p_dados.status === "pendente" && env.p_dados.email === ANA.email,
    "pedido: 4 unidades, R$ 625, pagar depois, com os dados do cadastro");
  const ids = env.p_dados.itens.map(i => i.id).sort();
  ok(JSON.stringify(ids) === JSON.stringify(["ris-holder-keyring-han", "ris-image-picket-felix", "ris-long-sleeve-preta"]), "itens enviados com os ids do catálogo");
  const resumo = (await page.getByTestId("resumo-sucesso").innerText().catch(() => "")).replace(/\s+/g, " ");
  ok(/2× LONG SLEEVE · Preta R\$\s?520,00/.test(resumo) && /1× IMAGE PICKET · Felix/.test(resumo) && /Total · 4 un R\$\s?625,00/.test(resumo), "a confirmação mostra o resumo do pedido");
  ok(await page.getByRole("link", { name: /Entrar no grupo/ }).getAttribute("href") === "https://chat.whatsapp.com/Icmz2dqOODyCTeDKPdSocL", "o botão leva ao grupo do RUN IT SEOUL SPECIAL, não ao geral");
  if (TELAS) await page.screenshot({ path: `${TELAS}/ris-celular-sucesso.png` });
  ok(reg.escritas.filter(e => !/^PATCH joiners$/.test(e)).length === 0, "nenhuma outra escrita no banco");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}

// ── pagar agora exige comprovante ──
{
  const { ctx, page, reg } = await nova();
  await mais(page, "SECRET ACRYLIC KEYRING", "Aleatório (1 de 16)");
  await aceitar(page);
  await botao(page).click(); await page.waitForTimeout(400);
  ok(/Anexe o comprovante do PIX/.test(await corpo(page)) && reg.pedidos.length === 0, "PIX sem comprovante não sai");
  await ctx.close();
}

// ── tela aberta antes do prazo, clique depois ──
{
  const { ctx, page, reg } = await nova({ agora: new Date("2026-12-31T23:58:00-03:00") });
  await mais(page, "SECRET ACRYLIC KEYRING", "Aleatório (1 de 16)");
  await page.getByRole("button", { name: "Pagar depois" }).click(); await aceitar(page);
  await page.clock.setSystemTime(ENCERRADO);
  await botao(page).click(); await page.waitForTimeout(400);
  const depois = await corpo(page);
  ok(/Pedidos encerrados em 31\/12 às 23h59/.test(depois) && reg.pedidos.length === 0 && !/Pedido registrado/.test(depois), "passou do prazo com a tela aberta: o clique não envia e a tela vira 'encerrados'");
  await ctx.close();
}

// ── depois do prazo ──
{
  const { ctx, page } = await nova({ agora: ENCERRADO });
  const t = await corpo(page);
  ok(/Pedidos encerrados em 31\/12 às 23h59/.test(t) && await botao(page).count() === 0 && await page.getByLabel("aumentar").count() === 0, "encerrado: sem botão de pedido nem quantidade");
  ok(await fotos(page) === 6, "encerrado: os itens continuam para consulta");
  await ctx.close();
}

// ── sem conta, computador e card em pré-vendas ──
{
  const a = await nova({ logada: false });
  ok(await a.page.getByTestId("exige-conta").isVisible() && await fotos(a.page) === 0, "sem conta: pede para entrar, não mostra o formulário");
  await a.ctx.close();
  const b = await nova({ tela: { width: 1280, height: 900 } });
  if (TELAS) await b.page.screenshot({ path: `${TELAS}/ris-computador.png` });
  ok(await fotos(b.page) === 6 && !b.erros.length, "computador: abre sem erro");
  await b.ctx.close();
  const c = await nova({ url: "/prevenda" });
  await c.page.getByText("RUN IT SEOUL SPECIAL").first().waitFor({ timeout: 15000 }).catch(() => {});
  const t = await corpo(c.page);
  ok(/RUN IT SEOUL SPECIAL/.test(t) && /6 produtos · de R\$ 50 a R\$ 260/.test(t), "o card aparece em Pré-vendas");
  await c.ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
