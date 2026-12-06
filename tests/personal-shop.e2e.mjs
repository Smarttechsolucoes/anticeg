// Teste de navegador do formulário PERSONAL SHOPPER · COREIA (/na-coreia/personal-shop). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/personal-shop.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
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
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: cen.esquema || "dark" });
  await ctx.addInitScript(([u, ref, s, logada, t0]) => {
    if (logada) localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t0));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao(cen.data ? cen.data.getTime() : Date.now()), true, cen.data ? cen.data.getTime() : Date.now()]);   // o token vale a partir da data simulada da página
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
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : null);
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
{
  const { ctx, page, erros } = await nova({ data: new Date("2026-12-10T12:00:00-03:00"), tela: { width: 360, height: 780 } });
  await page.goto(`http://localhost:${PORTA}/na-coreia/`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);   // com barra no fim
  const corpo = await page.locator("body").innerText();
  ok(/NA\s+COREIA/i.test(corpo) && await page.getByTestId("na-coreia-item").count() === 1, "/na-coreia mostra a página com o Personal Shopper");
  ok(/ANTICEG SEOUL VERSION/i.test(await page.locator("h1").innerText()), "o título da capa tem o subtítulo 'antiCEG Seoul Version'");
  ok(await page.getByTestId("na-coreia-embreve").count() === 3, "os outros 3 cartões do passaporte aparecem como 'Em breve'");
  ok((await page.getByTestId("na-coreia-item").getAttribute("href")) === "/na-coreia/personal-shop" && /EM BREVE · abre 15\/12/i.test(corpo) && /15 dez a 3 jan/i.test(corpo), "o cartão leva ao formulário e diz 'EM BREVE · abre 15/12' com o período");
  const cta = page.getByTestId("na-coreia-cta");
  ok(await cta.count() === 1 && (await cta.getAttribute("href")) === "/na-coreia/personal-shop" && /CONHECER O PERSONAL SHOPPER/i.test(await cta.innerText()) && /15\/12/.test(await cta.innerText()), "o botão da capa leva ao formulário e avisa que abre 15/12");
  ok(/RUN IT TOUR/i.test(corpo) && /01–02 JAN/i.test(corpo), "a agenda mostra o RUN IT TOUR · SEOUL");
  ok(/sem calendário fixo/i.test(corpo), "o aviso de que as próximas etapas saem no grupo está na página");
  const larg = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, janela: window.innerWidth }));
  ok(larg.doc <= larg.janela, `celular de 360px: sem rolagem para os lados (${larg.doc} ≤ ${larg.janela})`);
  const fundo = await page.evaluate(() => getComputedStyle(document.querySelector(".nc")).backgroundColor);
  ok(fundo === "rgb(19, 19, 16)", "fundo escuro da identidade (" + fundo + ")");
  const faq = page.locator(".nc-faq details");
  ok(await faq.count() === 4 && await page.locator(".nc-faq details[open]").count() === 0, "4 perguntas, todas fechadas no começo");
  await faq.first().locator("summary").click();
  ok(await page.locator(".nc-faq details[open]").count() === 1 && /Não\. A aquisição depende/.test(await faq.first().innerText()), "tocar numa pergunta abre a resposta");
  if (FOTOS) await fotoInteira(page, `${FOTOS}/na-coreia-celular.png`);
  await page.getByTestId("na-coreia-item").click(); await page.waitForURL("**/na-coreia/personal-shop");
  await page.waitForTimeout(500);
  ok(/Personal Shopper/.test(await page.locator("body").innerText()), "clicar no cartão abre o formulário");
  await page.getByRole("link", { name: /NA COREIA/ }).click(); await page.waitForURL(/\/na-coreia$/);
  await page.getByTestId("na-coreia-item").waitFor({ timeout: 8000 });
  ok(await page.getByTestId("na-coreia-item").count() === 1, "o formulário tem '← NA COREIA' para voltar");
  ok(!erros.length, "sem erro de página (Na Coreia)"); await ctx.close();
}
{
  const { ctx, page, erros } = await nova({ data: ABERTA, tela: { width: 1280, height: 800 } });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  const corpo = await page.locator("body").innerText();
  ok(/ABERTO · até 03\/01/i.test(corpo), "depois de 15/12 o cartão diz 'ABERTO · até 03/01'");
  ok(/MONTAR MINHA WISHLIST/i.test(await page.getByTestId("na-coreia-cta").innerText()), "depois de 15/12 o botão da capa vira 'Montar minha wishlist'");
  const larg = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, janela: window.innerWidth }));
  ok(larg.doc <= larg.janela, `computador: sem rolagem para os lados (${larg.doc} ≤ ${larg.janela})`);
  const colunas = await page.evaluate(() => getComputedStyle(document.querySelector(".nc-grid")).gridTemplateColumns.split(" ").length);
  ok(colunas === 2, "no computador o passaporte tem 2 colunas");
  if (FOTOS) await fotoInteira(page, `${FOTOS}/na-coreia-computador.png`);
  ok(!erros.length, "sem erro de página (Na Coreia, computador)"); await ctx.close();
}
{
  const { ctx, page } = await nova({ data: ENCERRADA });
  await page.goto(`http://localhost:${PORTA}/na-coreia`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  ok(/ENCERRADO/i.test(await page.locator("body").innerText()) && await page.getByTestId("na-coreia-cta").count() === 0, "depois de 03/01 o cartão diz 'ENCERRADO' e o botão da capa some"); await ctx.close();
}
{
  // quem pediu "reduzir movimento" não vê a faixa andando
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.route("**/*", r => r.request().url().startsWith(`http://localhost:${PORTA}`) ? r.continue() : r.fulfill({ status: 204, body: "" }));
  await page.goto(`http://localhost:${PORTA}/`, { waitUntil: "domcontentloaded" });
  await page.addStyleTag({ url: `http://localhost:${PORTA}/src/NaCoreia.css` }).catch(() => {});
  const anim = await page.evaluate(() => { const d = document.createElement("div"); d.className = "nc-trilho"; document.body.appendChild(d); return getComputedStyle(d).animationName; });
  ok(anim === "none", "com 'reduzir movimento' a faixa não anima (" + anim + ")"); await ctx.close();
}

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
