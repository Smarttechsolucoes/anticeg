// Teste de navegador do formulário PERSONAL SHOPPER · COREIA (/na-coreia/personal-shop). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/personal-shop.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
process.env.VITE_NA_COREIA_ABERTA = "true";   // a página principal /na-coreia fica bloqueada (só admin) sem isto; este teste olha o conteúdo dela
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5197, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const ABERTA = new Date("2026-12-20T12:00:00-03:00"), ENCERRADA = new Date("2027-01-05T12:00:00-03:00");

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: cen.esquema || "dark", reducedMotion: cen.reduzir ? "reduce" : "no-preference" });
  await ctx.addInitScript(([u, ref, s, logada, t0]) => {
    if (logada) localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t0));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [{ ...ANA, ...(cen.usuario || {}) }, REF, sessao(cen.data ? cen.data.getTime() : Date.now()), true, cen.data ? cen.data.getTime() : Date.now()]);   // o token vale a partir da data simulada da página
  const reg = { uploads: [], puts: [], pedidos: [], escritas: [], tentativasPedido: 0 };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (FOTOS && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();   // só para as fotos saírem com as fontes certas
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (u.includes("/functions/v1/comprovante-upload")) { const c = JSON.parse(req.postData() || "{}"); reg.uploads.push(c); return json(200, { ok: true, bucket: c.bucket, path: c.path, token: "tok", tipo: c.tipo }); }
    if (u.includes("/storage/v1/object/upload/sign")) { reg.puts.push({ url: u, bytes: (req.postDataBuffer() || Buffer.alloc(0)).length }); return json(200, { Key: "comprovantes/x" }); }
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc && rpc[1] === "pedido_loja_criar") {
      reg.tentativasPedido++;
      const corpo = JSON.parse(req.postData() || "{}");
      if (cen.falhaNaPrimeira && reg.tentativasPedido === 1) return json(200, { ok: false, motivo: "dados_invalidos" });
      reg.pedidos.push(corpo);
      return json(200, { ok: true, id: corpo.p_dados?.id });
    }
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? (cen.online || []) : null);
    if (u.includes("/rest/v1/joiners")) { const j = cen.cadastroIncompleto ? { nome: "", nome_site: "", twitter: "", email: "" } : { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  if (cen.data) await page.clock.setFixedTime(cen.data);
  await page.goto(`http://localhost:${PORTA}/na-coreia/personal-shop`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}

// foto da página inteira (o site rola dentro de html/body/#root, então o "fullPage" do Playwright não pega tudo)
async function fotoInteira(page, arquivo) {
  await page.evaluate(() => { document.querySelectorAll("details").forEach(d => { d.open = true; }); });   // perguntas abertas para aparecerem no print
  const { w, h } = await page.evaluate(() => ({ w: window.innerWidth, h: Math.max(...[document.documentElement, document.body, document.getElementById("root"), document.querySelector(".nc")].filter(Boolean).map(e => e.scrollHeight)) }));
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
  await page.screenshot({ path: arquivo });
}

// uma foto grande de verdade (3000x2000), para provar que ela é reduzida antes de subir
async function fotoGrande(page, nome = "foto.png") {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 3000; c.height = 2000; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 3000, 2000); g.addColorStop(0, "#ff5c1a"); g.addColorStop(1, "#c9a8f0"); x.fillStyle = g; x.fillRect(0, 0, 3000, 2000);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${(i * 37) % 360} 70% 50%)`; x.fillRect((i * 97) % 3000, (i * 53) % 2000, 40, 40); }
    return c.toDataURL("image/png");
  });
  return { name: nome, mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") };
}
const produto = (page, n) => page.getByTestId("ps-produto").nth(n);
const campoEm = (page, n, rotulo) => produto(page, n).getByLabel(rotulo, { exact: false });

// ── 1) antes de 15/12: a página mostra, o formulário funciona, mas não envia ─────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova();   // data real (06/12/2026 ou depois): fora da janela

  // cabeçalho do site (igual ao da /na-coreia): barra do topo e, no celular, a barra de baixo, sem esconder o fim do formulário
  { const topo = await page.locator(".topbar").evaluate(e => ({ logo: e.querySelector(".topbar-logo")?.textContent, email: e.querySelector(".user-email")?.textContent, sair: e.querySelector(".logout-btn")?.textContent }));
    ok(topo.logo === "ANTICEG" && topo.email === "ana@exemplo.com" && topo.sair === "Sair ↗" && await page.locator(".bottom-nav").isVisible(), "cabeçalho do site: logo ANTICEG, e-mail da conta, Sair e a barra de baixo no celular (" + JSON.stringify(topo) + ")");
    const rolar = ate => page.evaluate(ate => { const fim = [...document.querySelectorAll("form > *")].pop(); for (let el = fim.parentElement; el; el = el.parentElement) el.scrollTop = ate ? el.scrollHeight : 0; window.scrollTo(0, ate ? 1e6 : 0); }, ate);   // a página rola num bloco interno, não na janela
    await rolar(true); await page.waitForTimeout(200);
    const m = await page.evaluate(() => { const nav = document.querySelector(".bottom-nav").getBoundingClientRect(), fim = [...document.querySelectorAll("form > *")].pop().getBoundingClientRect(); return { fim: Math.round(fim.bottom), nav: Math.round(nav.top), tela: window.innerHeight }; });
    ok(m.fim <= m.nav && m.fim < m.tela, "no fim da página a última linha do formulário fica acima da barra de baixo (" + JSON.stringify(m) + ")");
    await rolar(false); await page.waitForTimeout(100); }
  const agora = new Date();
  const esperado = agora < new Date("2026-12-15T00:00:00-03:00") ? "embreve" : agora > new Date("2027-01-03T23:59:59-03:00") ? "encerrado" : "aberto";
  if (esperado === "embreve") {
    const corpo = await page.locator("body").innerText();
    ok(/EM BREVE/.test(corpo) && /15\/12/.test(corpo), "antes da abertura: faixa 'EM BREVE' com a data");
    ok(/15\/12\/2026 — 03\/01\/2027/.test(corpo), "mostra o período da wishlist");
    ok(await page.getByRole("button", { name: /ABRE EM 15\/12/ }).isDisabled(), "botão de envio desabilitado ('ABRE EM 15/12')");
    if (FOTOS) { await page.screenshot({ path: `${FOTOS}/personal-shop-topo-celular.png` }); await page.mouse.wheel(0, 760); await page.waitForTimeout(300); await page.screenshot({ path: `${FOTOS}/personal-shop-meio-celular.png` }); }
    await page.getByRole("button", { name: "+ Adicionar produto" }).click();
    ok(await page.getByTestId("ps-produto").count() === 1, "dá para montar a wishlist antes da abertura (só o envio fica travado)");
    if (FOTOS) await page.screenshot({ path: `${FOTOS}/personal-shop-embreve-celular.png`, fullPage: true });
  } else console.log("INFO  fora da janela 'em breve' na data real: cenário 1 pulado");
  ok(!erros.length, "sem erro de página (em breve)" + (erros.length ? ": " + erros[0] : "")); await ctx.close();
}

// ── 2) aberta: caminho completo ───────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg, erros } = await nova({ data: ABERTA });
  const corpo0 = await page.locator("body").innerText();
  ok(!/EM BREVE/.test(corpo0) && await page.getByRole("button", { name: /ENVIAR WISHLIST/ }).isEnabled(), "aberta: sem faixa 'em breve' e botão habilitado");
  { const c = corpo0.replace(/\s+/g, " ");
    ok(/pré-reserva/i.test(c) && /3\. A compra será realizada apenas em JANEIRO de 2027\. 4\. O pagamento dos itens solicitados deve ser feito APÓS o envio da cotação, em até 24h\. Caso contrário, será cancelado\. 5\. Seu pedido pode ter taxa da Receita Federal e frete internacional\. 6\. Não serão aceitos itens com bateria\./.test(c)
      && /prazo de entrega, e que meu pedido pode ter taxa da Receita Federal e frete internacional/.test(c) && /sei que o pagamento deve ser feito APÓS o envio da cotação, em até 24h/.test(c)
      && !/ainda em dezembro|início de janeiro|manifestação de interesse/i.test(c), "formulário: aviso 'pré-reserva', passos 3 a 6 com as regras (janeiro, 24h, Receita, bateria) e caixas de ciência com o mesmo texto; nada de 'ainda em dezembro'"); }
  ok(await page.getByLabel("Nome completo").inputValue() === "Ana Souza Lima" && await page.getByLabel("E-mail").inputValue() === "ana@exemplo.com" && await page.getByLabel("@ cadastrado na antiCEG").inputValue() === "@ana", "nome, e-mail e @ vêm do cadastro");
  ok(await page.getByLabel("Nome completo").evaluate(e => e.readOnly) && await page.getByLabel("E-mail").evaluate(e => e.readOnly), "ficam travados (com 'Editar')");
  ok((await page.locator("a", { hasText: "Daiso Mall" }).getAttribute("href")) === "https://www.daisomall.co.kr/" && (await page.locator("a", { hasText: "Daiso Mall" }).getAttribute("rel")).includes("noopener"), "links de pesquisa abrem em nova aba com segurança");

  const enviar = () => page.getByRole("button", { name: /ENVIAR WISHLIST/ }).click();
  const erroGeral = () => page.locator("form [role=alert]").last().innerText();
  await enviar(); ok(/ao menos um produto/.test(await erroGeral()), "sem produto não envia");

  // produto 1: sem foto não salva; link ruim não salva; ok salva
  await page.getByRole("button", { name: "+ Adicionar produto" }).click();
  await produto(page, 0).getByRole("button", { name: "SALVAR PRODUTO" }).click();
  ok(/foto/i.test(await produto(page, 0).getByRole("alert").innerText()), "sem foto não salva o produto");
  await produto(page, 0).locator("input[type=file]").setInputFiles(await fotoGrande(page));
  await produto(page, 0).locator("img[alt='Prévia da referência']").waitFor({ timeout: 8000 });
  await campoEm(page, 0, "Nome do produto").fill("Máscara de argila");
  await campoEm(page, 0, "Marca").fill("Innisfree");
  await campoEm(page, 0, "Categoria").selectOption("Skincare");
  await campoEm(page, 0, "Qtd").fill("2");
  await campoEm(page, 0, "Loja de referência").fill("Olive Young");
  await campoEm(page, 0, "Link de referência").fill("javascript:alert(1)");
  await produto(page, 0).getByRole("button", { name: "SALVAR PRODUTO" }).click();
  ok(/http/.test(await produto(page, 0).getByRole("alert").innerText()), "link que não é http(s) não salva");
  await campoEm(page, 0, "Link de referência").fill("https://global.oliveyoung.com/goods/1");
  await campoEm(page, 0, "Orçamento máximo").fill("45,50".replace(",", "."));
  await campoEm(page, 0, "Informações adicionais").fill("versão verde");
  await produto(page, 0).getByRole("button", { name: "SALVAR PRODUTO" }).click();
  ok(/Máscara de argila · 2 un\./.test(await produto(page, 0).innerText()) && await produto(page, 0).getByRole("button", { name: /Editar/ }).count() === 1, "produto salvo vira resumo com 'Editar'");

  // produto 2: só a foto
  await page.getByRole("button", { name: "+ Adicionar outro produto" }).click();
  await produto(page, 1).locator("input[type=file]").setInputFiles(await fotoGrande(page, "outra.png"));
  await produto(page, 1).locator("img[alt='Prévia da referência']").waitFor({ timeout: 8000 });
  await enviar(); ok(/Salve ou exclua/.test(await erroGeral()), "produto aberto (não salvo) impede o envio");
  await produto(page, 1).getByRole("button", { name: "SALVAR PRODUTO" }).click();
  ok(/Produto de referência · 1 un\./.test(await produto(page, 1).innerText()), "produto só com foto salva (nome é opcional)");

  // produto 3: criado e excluído
  await page.getByRole("button", { name: "+ Adicionar outro produto" }).click();
  await produto(page, 2).getByRole("button", { name: "Excluir" }).click();
  ok(await page.getByTestId("ps-produto").count() === 2, "excluir remove o produto");

  await enviar(); ok(/duas declarações/.test(await erroGeral()), "sem marcar as duas declarações não envia");
  ok(reg.uploads.length === 0 && reg.pedidos.length === 0, "nada foi enviado até aqui");
  if (FOTOS) { await page.screenshot({ path: `${FOTOS}/personal-shop-preenchido-celular.png`, fullPage: true }); }
  await page.getByLabel(/Entendo que o envio/).check();
  await page.getByLabel(/Tenho interesse real/).check();
  await enviar();
  await page.getByText("Wishlist enviada!").waitFor({ timeout: 10000 });
  { const t = (await page.locator("body").innerText()).replace(/\s+/g, " "); ok(/depois enviar a cotação\. O pagamento dos itens solicitados deve ser feito APÓS o envio da cotação, em até 24h\. Caso contrário, será cancelado\. A compra será realizada apenas em JANEIRO de 2027\. Nenhum pagamento foi solicitado agora\./.test(t) && !/ainda em dezembro|início de janeiro/.test(t), "tela de sucesso: cotação, 24h e compra em janeiro (igual à FAQ)"); }
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/personal-shop-sucesso-celular.png` });

  ok(reg.uploads.length === 2 && reg.uploads.every(c => c.bucket === "comprovantes" && /^personal-shop\/[0-9a-f-]{36}\.jpg$/.test(c.path) && c.tipo === "image/jpeg"), "2 fotos autorizadas pela função de envio, como JPEG em personal-shop/<uuid>.jpg");
  ok(reg.uploads.every(c => c.tamanho > 1000 && c.tamanho < 450 * 1024), `fotos reduzidas antes de subir (${reg.uploads.map(c => Math.round(c.tamanho / 1024) + " KB").join(", ")}; a original passa de 1 MB)`);
  ok(reg.puts.length === 2, "os 2 arquivos subiram");
  ok(reg.pedidos.length === 1, "1 pedido registrado");
  const d = reg.pedidos[0]?.p_dados || {};
  ok(reg.pedidos[0]?.p_tabela === "pedidos_personal_shop", "grava na tabela pedidos_personal_shop");
  ok(d.nome === "Ana Souza Lima" && d.email === "ana@exemplo.com" && d.social === "@ana" && d.qtd_total === 3 && d.aceite === true && d.status === "recebido" && /^[0-9a-f-]{36}$/.test(d.id), "dados da pessoa, soma de unidades (2+1), ciência e status 'recebido'");
  ok(d.itens?.length === 2 && d.itens[0].produto === "Máscara de argila" && d.itens[0].marca === "Innisfree" && d.itens[0].categoria === "Skincare" && d.itens[0].qtd === 2 && d.itens[0].loja === "Olive Young" && d.itens[0].link === "https://global.oliveyoung.com/goods/1" && d.itens[0].orcamento_max === 45.5 && d.itens[0].info === "versão verde", "produto 1 completo");
  ok(d.itens?.[1].produto === null && d.itens[1].qtd === 1 && d.itens[1].orcamento_max === null, "produto 2 só com foto: campos vazios como null");
  ok(d.itens?.every((it, i) => it.foto_url.includes(reg.uploads[i].path) && /\/comprovantes\//.test(it.foto_url)), "cada produto aponta para a sua foto no bucket de comprovantes");
  const diretas = reg.escritas.filter(e => e !== "PATCH joiners");   // "PATCH joiners" é o last_seen que o próprio site grava ao abrir a sessão (App.jsx), não o formulário
  ok(!diretas.length, "nenhuma escrita direta em tabela (só a função do banco)" + (diretas.length ? ": " + diretas.join(",") : ""));
  ok(!erros.length, "sem erro de página (aberta)" + (erros.length ? ": " + erros[0] : "")); await ctx.close();
}

// ── 3) falha ao registrar: tenta de novo sem reenviar as fotos e sem duplicar ────────────────────────────────────────────
{
  const { ctx, page, reg, erros } = await nova({ data: ABERTA, falhaNaPrimeira: true });
  await page.getByRole("button", { name: "+ Adicionar produto" }).click();
  await produto(page, 0).locator("input[type=file]").setInputFiles(await fotoGrande(page));
  await produto(page, 0).locator("img[alt='Prévia da referência']").waitFor({ timeout: 8000 });
  await produto(page, 0).getByRole("button", { name: "SALVAR PRODUTO" }).click();
  await page.getByLabel(/Entendo que o envio/).check(); await page.getByLabel(/Tenho interesse real/).check();
  await page.getByRole("button", { name: /ENVIAR WISHLIST/ }).click();
  await page.locator("form [role=alert]").last().waitFor({ timeout: 8000 });
  ok(/Meus forms/.test(await page.locator("form [role=alert]").last().innerText()), "falha do banco: mensagem com orientação ('Meus forms') e o formulário continua preenchido");
  ok(await page.getByTestId("ps-produto").count() === 1 && reg.uploads.length === 1, "o produto continua na tela e a foto já subiu 1 vez");
  await page.getByRole("button", { name: /ENVIAR WISHLIST/ }).click();
  await page.getByText("Wishlist enviada!").waitFor({ timeout: 10000 });
  ok(reg.uploads.length === 1 && reg.puts.length === 1, "segunda tentativa NÃO reenvia a foto");
  ok(reg.tentativasPedido === 2 && reg.pedidos.length === 1, "segunda tentativa registra 1 pedido");
  ok(!erros.length, "sem erro de página (nova tentativa)"); await ctx.close();
}

// ── 4) cadastro incompleto: os campos ficam livres, inclusive durante a digitação ───────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ data: ABERTA, cadastroIncompleto: true });
  const nome = page.getByLabel("Nome completo");
  await nome.fill("Bia"); ok(!(await nome.evaluate(e => e.readOnly)) && await nome.inputValue() === "Bia", "cadastro sem nome/e-mail: o campo não trava enquanto a pessoa digita");
  await nome.fill("Bia Souza"); ok(await nome.inputValue() === "Bia Souza", "continua editável depois da primeira letra");
  ok(!erros.length, "sem erro de página (cadastro incompleto)"); await ctx.close();
}

// ── 5) encerrada ──────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ data: ENCERRADA });
  const corpo = await page.locator("body").innerText();
  ok(/Wishlist encerrada em 03\/01\/2027/.test(corpo) && await page.getByRole("button", { name: /ENVIAR/ }).count() === 0 && await page.getByTestId("ps-produto").count() === 0, "após 03/01: página mostra 'encerrada' e não tem formulário");
  ok(!erros.length, "sem erro de página (encerrada)"); await ctx.close();
}

// ── 6) endereço com barra final e aparelho com tema claro ───────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ data: ABERTA, esquema: "light", tela: { width: 1280, height: 900 } });
  await page.goto(`http://localhost:${PORTA}/na-coreia/personal-shop/`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
  ok(/Personal Shopper/.test(await page.locator("body").innerText()), "com barra no fim (/na-coreia/personal-shop/) a página abre");
  const fundo = await page.evaluate(() => getComputedStyle(document.querySelector("form").closest("div[style*='min-height']")).backgroundColor);
  ok(fundo === "rgb(19, 19, 16)", "aparelho com tema claro: fundo continua escuro (" + fundo + ")");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/personal-shop-computador.png`, fullPage: true });
  ok(!erros.length, "sem erro de página (computador)"); await ctx.close();
}

// ── 7) página dos joiners (/na-coreia) ──────────────────────────────────────────────────────────────────────────────────────
const cabeNaCapa = page => page.evaluate(() => { const s = document.querySelector(".nc-hero h1 span").getBoundingClientRect(), h = document.querySelector(".nc-hero").getBoundingClientRect(); return s.left >= h.left && s.right <= h.right - 8; });
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const rotulosDe = l => l.map(t => t.replace(/s+/g, " ").trim()).join();
const colunas = (page, sel) => page.evaluate(s => getComputedStyle(document.querySelector(s)).gridTemplateColumns.split(" ").length, sel);
{
  const { ctx, page, erros } = await nova({ data: new Date("2026-12-10T12:00:00-03:00"), tela: { width: 360, height: 780 } });
  await page.goto(`http://localhost:${PORTA}/na-coreia/`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);   // com barra no fim
  const corpo = await page.locator("body").innerText();

  // cabeçalho: o mesmo do painel (barra do topo; no celular as abas viram a barra de baixo) e nenhuma entrada "Na Coreia" no painel
  const topo = await page.locator(".topbar").evaluate(e => ({ bg: getComputedStyle(e).backgroundColor, h: Math.round(e.getBoundingClientRect().height), logo: e.querySelector(".topbar-logo")?.textContent, email: e.querySelector(".user-email")?.textContent, sair: e.querySelector(".logout-btn")?.textContent }));
  ok(topo.logo === "ANTICEG" && topo.h === 52 && topo.bg === "rgb(8, 8, 8)" && topo.sair === "Sair ↗" && topo.email === "ana@exemplo.com", "cabeçalho igual ao do painel: logo ANTICEG, barra de 52px, e-mail da conta e Sair (" + JSON.stringify(topo) + ")");
  ok(await page.locator(".nc-top, .nc-logo").count() === 0 && !/SOUTH KOREA/i.test(corpo), "o cabeçalho antigo (ANTICEG ☆ / South Korea · 2027) saiu");
  ok(!(await page.locator(".tabs-bar").isVisible()) && await page.locator(".bottom-nav").isVisible(), "celular: as abas do painel viram a barra de baixo, como no site");
  ok((await page.locator(".bottom-nav-label").allInnerTexts()).map(t => t.trim().toLowerCase()).join() === "lista,perfil,envio,claims,mais", "barra de baixo igual à do painel: Lista, Perfil, Envio, Claims, Mais");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/na-coreia-cabecalho-celular.png` });
  await page.locator(".bottom-nav-btn").last().click();
  const maisItens = (await page.locator(".bottom-nav-mais-item .bottom-nav-label").allInnerTexts()).map(t => t.trim().toLowerCase());
  ok(maisItens.join() === "cegs,datas,pré-vendas,loja,regras" && !/coreia/i.test(maisItens.join() + rotulosDe(await page.locator(".bottom-nav-btn .bottom-nav-label").allInnerTexts())), "no \"Mais\" só as entradas do painel; nada de \"Na Coreia\" no painel dos joiners (" + maisItens.join() + ")");
  await page.locator(".bottom-nav-mais-overlay").click({ position: { x: 5, y: 5 } });   // como no painel: tocar fora fecha

  // capa
  const tituloCapa = await page.locator("h1").innerText();
  ok(/^ANTICEG\s+SEOUL VERSION$/i.test(tituloCapa.trim()) && !/NA\s+COREIA/i.test(tituloCapa), "o título da capa é 'antiCEG Seoul Version' (sem 'Na Coreia')");
  ok(await page.locator(".nc-hero a, .nc-flag, .nc-faixa, .nc-trilho").count() === 0, "a capa não tem botão, bolha da bandeira nem faixa");
  ok(await cabeNaCapa(page), "celular de 360px: 'Seoul Version' cabe inteiro dentro da capa");
  ok(await page.locator(".nc-conta, [data-testid=na-coreia-contagem]").count() === 0, "a capa não tem contagem regressiva");
  if (FOTOS) await page.locator(".nc-hero").screenshot({ path: `${FOTOS}/na-coreia-capa-celular.png` });
  await page.setViewportSize({ width: 320, height: 700 }); await page.waitForTimeout(300);
  ok(await cabeNaCapa(page) && await semRolagemLateral(page), "celular pequeno de 320px: o título cabe, sem rolagem lateral");
  await page.setViewportSize({ width: 360, height: 780 });

  // abas
  const abas = page.getByRole("tab");
  ok(await abas.count() === 5, "5 abas em 'O que vem por aí' (as modalidades da FAQ)");
  const nomes = (await abas.allInnerTexts()).map(t => t.replace(/\s+/g, " "));
  ok(/Personal Shopper/i.test(nomes[0]) && /Merch & Events/i.test(nomes[1]) && /Claims ao vivo/i.test(nomes[2]) && /Pocamarket/i.test(nomes[3]) && /Seoul Coolhunting/i.test(nomes[4]), "abas: Personal Shopper, Merch & Events, Claims ao vivo, Pocamarket e Seoul Coolhunting (" + nomes.join(" | ") + ")");
  ok(!/Cool Hunting|Poca Market Shop|Photocards especiais/i.test(corpo), "os nomes antigos (Cool Hunting, Poca Market Shop, Photocards especiais) saíram");
  ok(await page.locator(".nc-num").count() === 0 && !/\b0[1-5]\b/.test(await page.locator(".nc-abas").innerText()), "sem numeração nas abas");
  ok(await colunas(page, ".nc-abas") === 2 && await page.evaluate(() => { const l = [...document.querySelectorAll(".nc-aba")], u = l[l.length - 1].getBoundingClientRect(), a = document.querySelector(".nc-abas").getBoundingClientRect(); return Math.abs(u.width - a.width) < 2; }), "no celular as abas ficam em 2 colunas e a quinta ocupa a linha inteira");
  ok(await abas.nth(0).getAttribute("aria-selected") === "true" && await page.getByTestId("na-coreia-item").count() === 1, "começa no Personal Shopper, com o link para o formulário");
  const painel = page.getByTestId("na-coreia-painel");
  const txtPS = (await painel.innerText()).replace(/\s+/g, " ");
  ok((await page.getByTestId("na-coreia-item").getAttribute("href")) === "/na-coreia/personal-shop" && /EM BREVE · abre 15\/12/i.test(txtPS) && /15 dez a 3 jan/i.test(txtPS) && /até 30 produtos/i.test(txtPS) && /K-\u2060beauty, K-\u2060pop e coisinhas variadas/.test(txtPS) && /apenas em JANEIRO de 2027/.test(txtPS) && /APÓS o envio da cotação, em até 24h/.test(txtPS) && /Receita Federal e frete internacional/.test(txtPS) && /Não serão aceitos itens com bateria/.test(txtPS) && !/ainda em dezembro/i.test(txtPS) && /não garante a compra/i.test(txtPS), "o painel do Personal Shopper leva ao formulário e traz a situação, o período, o limite, as regras novas (janeiro, 24h, Receita, bateria) e o aviso");
  if (FOTOS) await painel.screenshot({ path: `${FOTOS}/na-coreia-card-personal-shop-celular.png` });
  await abas.nth(1).click();
  const txtME = (await painel.innerText()).replace(/\s+/g, " ");
  ok(await abas.nth(1).getAttribute("aria-selected") === "true" && /Merch & Events/i.test(txtME) && /Encomendas antecipadas de merchs e produtos de shows, eventos, pop-ups e lançamentos/i.test(txtME) && /RUN IT TOUR/i.test(txtME) && await page.getByTestId("na-coreia-item").count() === 0, "Merch & Events: encomendas antecipadas de merchs (sem link, ainda não existe)");
  await abas.nth(2).click();
  ok(/Achadinhos diretamente das lojas, conforme oportunidades divulgadas no grupo/i.test(await painel.innerText()), "Claims ao vivo: texto mantido");
  await abas.nth(3).click();
  const txtPM = (await painel.innerText()).replace(/\s+/g, " ");
  ok(/Pocamarket/i.test(txtPM) && /vendedores participantes dos eventos presenciais do Pocamarket/i.test(txtPM) && /formulário exclusivo/i.test(txtPM), "Pocamarket: formulário exclusivo para os vendedores participantes dos eventos");
  await abas.nth(4).click();
  const txtCH = (await painel.innerText()).replace(/\s+/g, " ");
  ok(/Seoul Coolhunting/i.test(txtCH) && /lugares para ir, lojas para visitar e lugares para gastar em Seoul/i.test(txtCH) && /descobertas da anticomu na Coreia!/i.test(txtCH), "Seoul Coolhunting: indicações de lugares, lojas e onde gastar em Seoul; descobertas da anticomu na Coreia");
  await abas.nth(0).click(); await abas.nth(0).focus(); await page.keyboard.press("ArrowRight");
  ok(await abas.nth(1).getAttribute("aria-selected") === "true" && await page.evaluate(() => document.activeElement && document.activeElement.id) === "nc-aba-merch-events", "seta para a direita passa para a próxima aba e leva o foco");
  { const par = (await page.getByTestId("na-coreia-paradas").innerText()).replace(/\s+/g, " ").trim();
    ok(/^Primeira parada: Winter Village Pop-up Offline 31\/12 \(pedidos encerrados\) RUN IT TOUR Offline 01\/01 e 02\/01 \(formulário em breve\)$/i.test(par) && await page.getByTestId("na-coreia-item").count() === 0 && /EM BREVE/i.test(await painel.innerText())
      && await page.getByTestId("na-coreia-paradas").getByRole("link", { name: "Winter Village Pop-up Offline" }).getAttribute("href") === "/na-coreia/winter-village-offline",
      "Merch & Events: 'Primeira parada' com Winter Village (31/12, pedidos encerrados, com link) e RUN IT TOUR (01/01 e 02/01, em breve), sem botão (" + par + ")");
    if (FOTOS) await painel.screenshot({ path: `${FOTOS}/na-coreia-merch-events-celular.png` }); }
  await page.keyboard.press("End");
  ok(await abas.nth(4).getAttribute("aria-selected") === "true", "a tecla End vai para a última aba");
  await abas.nth(0).click();

  // linha do tempo
  const marcos = page.locator(".nc-marco");
  ok(await marcos.count() === 4, "linha do tempo com 4 marcos");
  const estados = await marcos.evaluateAll(l => l.map(x => x.dataset.estado));
  ok(estados.join() === "proximo,futuro,futuro,futuro" && /EM 5 DIAS/.test(await marcos.nth(0).innerText()), "em 10/12: 'Personal Shopper abre' é o próximo (EM 5 DIAS) e os outros são futuros (" + estados.join() + ")");
  ok(/RUN IT TOUR/i.test(corpo) && /01–02 JAN/i.test(corpo) && /sem calendário fixo/i.test(corpo), "a linha do tempo mostra o RUN IT TOUR · SEOUL e o aviso de que as próximas etapas saem no grupo");
  { const wv = (await marcos.nth(1).innerText()).replace(/\s+/g, " ").trim();
    ok(/^31 DEZ Winter Village Pop-up Compra presencial\.$/i.test(wv) && await marcos.nth(1).locator("p").innerText() === "Compra presencial.", "Winter Village Pop-up em 31/12, entre a abertura e o RUN IT TOUR, com 'Compra presencial.' na letra menor (" + wv + ")"); }
  if (FOTOS) await page.getByTestId("na-coreia-tempo").screenshot({ path: `${FOTOS}/na-coreia-linha-do-tempo-celular.png` });
  ok(await semRolagemLateral(page), "celular de 360px: sem rolagem para os lados");
  const fundo = await page.evaluate(() => getComputedStyle(document.querySelector(".nc")).backgroundColor);
  ok(fundo === "rgb(19, 19, 16)", "fundo escuro da identidade (" + fundo + ")");
  // FAQ: categorias + busca
  const cats = page.getByTestId("na-coreia-cat"), perguntasFaq = page.getByTestId("na-coreia-faq-item"), contFaq = page.getByTestId("na-coreia-faq-cont"), campoBusca = page.getByTestId("na-coreia-busca");
  ok(await cats.count() === 7 && await cats.first().getAttribute("aria-pressed") === "true", "FAQ: 7 categorias, a primeira (Sobre o projeto) já escolhida");
  ok(await perguntasFaq.count() === 7 && await page.locator(".nc-faq details[open]").count() === 0, "FAQ: as 7 perguntas de 'Sobre o projeto' começam fechadas");
  await perguntasFaq.first().locator("summary").click();
  ok(await page.locator(".nc-faq details[open]").count() === 1 && /Uma edição especial da antiCEG/.test(await perguntasFaq.first().innerText()), "FAQ: tocar numa pergunta abre a resposta");
  await perguntasFaq.nth(1).locator("summary").click();
  ok(await perguntasFaq.nth(1).locator("li").count() === 5, "FAQ: 'Quais serão as modalidades do projeto?' vira uma lista de 5 itens");
  ok(await page.evaluate(() => { const c = document.querySelector(".nc-cats"); return c.scrollWidth > c.clientWidth; }) && await semRolagemLateral(page), "FAQ: no celular as categorias rolam para o lado dentro da fileira, sem esticar a página");
  await cats.nth(1).click();
  ok(await perguntasFaq.count() === 22 && /22 perguntas em Personal Shopper/.test(await contFaq.innerText()) && await page.locator(".nc-faq details[open]").count() === 0, "FAQ: Personal Shopper tem 22 perguntas");
  const pagamento = perguntasFaq.filter({ hasText: "Quando precisarei realizar o pagamento?" });
  await pagamento.locator("summary").click();
  ok(/APÓS o envio da cotação, em até 24h/.test(await pagamento.innerText()) && !/ainda em dezembro|início de janeiro/.test(await pagamento.innerText()), "FAQ: o pagamento do Personal Shopper diz 'em até 24h após a cotação'");
  await campoBusca.fill("reembolso");
  ok(await perguntasFaq.count() >= 3 && await page.locator(".nc-faq-tag").count() === await perguntasFaq.count() && /resultados para “reembolso”/.test(await contFaq.innerText()) && (await cats.evaluateAll(l => l.every(b => b.getAttribute("aria-pressed") === "false"))), "FAQ: a busca 'reembolso' olha todas as categorias, mostra a categoria de cada resultado e desmarca as categorias");
  await campoBusca.fill("DESISTENCIA");
  ok(await perguntasFaq.count() >= 1 && /desist/i.test(await page.locator(".nc-faq").innerText()), "FAQ: a busca ignora acento e maiúsculas ('DESISTENCIA' acha 'desistências')");
  await campoBusca.fill("zzzxxx");
  ok(await perguntasFaq.count() === 0 && /Nenhuma pergunta encontrada/.test(await page.locator(".nc-faq-vazio").innerText()), "FAQ: busca sem resultado mostra a mensagem 'Nenhuma pergunta encontrada'");
  await cats.nth(2).click();
  ok(await campoBusca.inputValue() === "" && await perguntasFaq.count() === 7 && /7 perguntas em Merch & Events/.test(await contFaq.innerText()), "FAQ: escolher uma categoria limpa a busca (Merch & Events: 7 perguntas)");
  await cats.nth(1).click(); await perguntasFaq.first().locator("summary").click();
  if (FOTOS) await page.locator(".nc-faq").screenshot({ path: `${FOTOS}/na-coreia-faq-celular.png` });
  await cats.first().click();
  ok(await semRolagemLateral(page), "celular de 360px: sem rolagem para os lados");
  if (FOTOS) await fotoInteira(page, `${FOTOS}/na-coreia-celular.png`);
  await page.getByTestId("na-coreia-item").click(); await page.waitForURL("**/na-coreia/personal-shop");
  await page.waitForTimeout(500);
  ok(/Personal Shopper/.test(await page.locator("body").innerText()), "o botão do painel abre o formulário");
  await page.getByRole("link", { name: /NA COREIA/ }).click(); await page.waitForURL(/\/na-coreia$/);
  await page.getByTestId("na-coreia-item").waitFor({ timeout: 8000 });
  ok(await page.getByTestId("na-coreia-item").count() === 1, "o formulário tem '← NA COREIA' para voltar");
  ok(!erros.length, "sem erro de página (Na Coreia)"); await ctx.close();
}
{
  const ONLINE = Array.from({ length: 8 }, (_, i) => ({ cog: `joiner${i}`, nome: `Joiner ${i}`, foto_perfil: null }));
  const { ctx, page, erros } = await nova({ data: ABERTA, tela: { width: 1280, height: 800 }, online: ONLINE });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  const abasTopo = (await page.locator(".tabs-bar .tab-btn").allInnerTexts()).map(t => t.trim());
  ok(abasTopo.join(" | ") === "☰ Masterlist | ◈ CEGs | ◫ Calendário | ⚙ Meu Perfil | ◫ Envio Nacional | ◱ Itens da COMU | ◈ Pré-vendas | ◉ Claims | ☆ Regras", "computador: as mesmas abas do painel, na mesma ordem (" + abasTopo.join(" | ") + ")");
  ok(!abasTopo.some(t => /coreia/i.test(t)) && await page.locator(".tab-btn.active").count() === 0, "nenhuma aba \"Na Coreia\" no painel e nenhuma aba marcada");
  ok(await page.locator(".online-avatar").count() === 6 && (await page.locator(".online-avatar-more").innerText()).trim() === "+2", "avatares de quem está online: 6 e \"+2\"");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/na-coreia-cabecalho-computador.png`, clip: { x: 0, y: 0, width: 1280, height: 330 } });
  await page.getByTestId("site-online").click();
  ok((await page.locator(".modal-box").innerText()).includes("ONLINE AGORA (8)") && /@joiner7/.test(await page.locator(".modal-box").innerText()), "tocar nos avatares abre a lista de quem está online");
  await page.locator(".modal-overlay").click({ position: { x: 5, y: 5 } });
  ok(await page.locator(".modal-box").count() === 0, "a lista de online fecha ao tocar fora");
  ok(/ABERTO · até 03\/01/i.test(await page.getByTestId("na-coreia-painel").innerText()), "depois de 15/12 o painel diz 'ABERTO · até 03/01'");
  const estados = await page.locator(".nc-marco").evaluateAll(l => l.map(x => x.dataset.estado));
  ok(estados.join() === "passado,proximo,futuro,futuro" && /EM 11 DIAS/.test(await page.locator(".nc-marco").nth(1).innerText()), "em 20/12: a abertura já passou (✓) e o Winter Village Pop-up é o próximo (EM 11 DIAS) (" + estados.join() + ")");
  ok(await semRolagemLateral(page), "computador: sem rolagem para os lados");
  ok(await colunas(page, ".nc-explorar") === 2 && await colunas(page, ".nc-abas") === 1 && await colunas(page, ".nc-tempo") === 4, "no computador: abas ao lado do detalhe e linha do tempo em 4 colunas (uma por marco)");
  if (FOTOS) await page.getByTestId("na-coreia-tempo").screenshot({ path: `${FOTOS}/na-coreia-linha-do-tempo-computador.png` });
  ok(await page.evaluate(() => { const c = document.querySelector(".nc-cats"); return c.scrollWidth <= c.clientWidth; }), "no computador: as categorias da FAQ quebram em linhas, sem rolagem lateral");
  if (FOTOS) { await page.getByTestId("na-coreia-cat").nth(1).click(); await page.getByTestId("na-coreia-faq-item").first().locator("summary").click(); await page.locator(".nc-faq").screenshot({ path: `${FOTOS}/na-coreia-faq-computador.png` }); await page.getByTestId("na-coreia-cat").first().click(); }
  if (FOTOS) await fotoInteira(page, `${FOTOS}/na-coreia-computador.png`);
  ok(!erros.length, "sem erro de página (Na Coreia, computador)"); await ctx.close();
}
{
  // as abas do cabeçalho levam ao painel; Sair desconecta; administradora vê "Admin"; pré-cadastro não vê as abas privadas
  const abrir = (page, caminho = "/na-coreia") => page.goto(`http://localhost:${PORTA}${caminho}`, { waitUntil: "networkidle" }).then(() => page.waitForTimeout(300));
  const { ctx, page, erros } = await nova({ data: ABERTA, tela: { width: 1280, height: 800 } });
  await abrir(page);
  await page.locator(".tab-btn", { hasText: "Regras" }).click(); await page.waitForURL("**/regras");
  ok(new URL(page.url()).pathname === "/regras", "clicar numa aba do cabeçalho leva ao painel naquela aba (/regras)");
  await abrir(page);
  await page.locator(".tab-btn", { hasText: "Claims" }).click(); await page.waitForURL("**/claim");
  ok(new URL(page.url()).pathname === "/claim", "a aba Claims abre /claim");
  await abrir(page);
  await page.locator(".logout-btn").click(); await page.waitForURL(u => new URL(u).pathname === "/");
  await page.waitForTimeout(500);
  ok(await page.locator(".nc").count() === 0 && await page.evaluate(() => !localStorage.getItem("anticeg_user_v2")), "Sair desconecta e sai da página (volta para a entrada do site)");
  ok(!erros.length, "sem erro de página (cabeçalho, navegação e sair)"); await ctx.close();
}
{
  const { ctx, page, erros } = await nova({ data: ABERTA, tela: { width: 1280, height: 800 }, usuario: { twitter: "@nandaverseo_c" } });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  const t = (await page.locator(".tabs-bar .tab-btn").allInnerTexts()).map(x => x.trim());
  ok(t[t.length - 1] === "⚙ Admin" && t.length === 10, "administradora: a aba Admin aparece no fim, como no painel");
  ok(!erros.length, "sem erro de página (administradora)"); await ctx.close();
}
{
  const { ctx, page, erros } = await nova({ data: ABERTA, tela: { width: 1280, height: 800 }, usuario: { pre_cadastro: true } });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  const t = (await page.locator(".tabs-bar .tab-btn").allInnerTexts()).map(x => x.trim());
  ok(t.join(" | ") === "☰ Masterlist | ◈ CEGs | ◫ Calendário | ◈ Pré-vendas | ◉ Claims | ☆ Regras", "pré-cadastro: sem Meu Perfil, Envio Nacional e Itens da COMU (como no painel) (" + t.join(" | ") + ")");
  ok(!erros.length, "sem erro de página (pré-cadastro)"); await ctx.close();
}
{
  const { ctx, page } = await nova({ data: ENCERRADA });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  const estados = await page.locator(".nc-marco").evaluateAll(l => l.map(x => x.dataset.estado));
  ok(/ENCERRADO/i.test(await page.getByTestId("na-coreia-painel").innerText()) && estados.join() === "passado,passado,passado,passado", "depois de 03/01: 'ENCERRADO' e a linha do tempo toda como passada"); await ctx.close();
}
{
  // quem pediu "reduzir movimento" não vê as animações do painel nem o pulso da linha do tempo
  const { ctx, page } = await nova({ data: new Date("2026-12-10T12:00:00-03:00"), reduzir: true });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  const anim = await page.evaluate(() => [getComputedStyle(document.querySelector(".nc-painel")).animationName, getComputedStyle(document.querySelector(".nc-marco.proximo"), "::before").animationName]);
  ok(anim.every(a => a === "none"), "com 'reduzir movimento' o painel e o pulso não animam (" + anim.join(", ") + ")"); await ctx.close();
}
{
  // sem "reduzir movimento" o próximo marco pulsa
  const { ctx, page } = await nova({ data: new Date("2026-12-10T12:00:00-03:00") });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => getComputedStyle(document.querySelector(".nc-marco.proximo"), "::before").animationName) === "nc-pulso", "o próximo marco da linha do tempo pulsa"); await ctx.close();
}

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
