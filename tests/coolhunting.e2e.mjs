// Teste de navegador do mural SEOUL COOLHUNTING (/na-coreia/coolhunting). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é gravado.
// Uso: node tests/coolhunting.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
process.env.VITE_NA_COREIA_ABERTA = "true";   // a página principal /na-coreia fica bloqueada (só admin) sem isto; este teste olha o conteúdo dela
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

// post-its fictícios
const h = min => new Date(Date.now() - min * 60000).toISOString();
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MURAL = [
  { id: uuid(1), cog: "bia_stay", texto: "Seongsu-dong: pop-ups novos toda semana e cafés lindos", cor: "rosa", fonte: "caneta", link: "https://www.instagram.com/seongsu.popup", curtidas: 3, created_at: h(4) },
  { id: uuid(2), cog: "ana", texto: "Olive Young de Myeongdong, a maior loja", cor: "verde", fonte: "marcador", link: null, curtidas: 2, created_at: h(50) },
  { id: uuid(3), cog: "carol.skz", texto: "Gwangjang Market para comer bindaetteok ☆", cor: "laranja", fonte: "fofa", link: null, curtidas: 0, created_at: h(200) },
  { id: uuid(4), cog: "alguem@gmail.com", texto: "Biblioteca Starfield no COEX", cor: "azul", fonte: "maquina", link: "https://map.naver.com/p/starfield", curtidas: 1, created_at: h(3000) },
  { id: uuid(5), cog: "duda", texto: "익선동 Ikseon-dong: ruelas de hanok com lojinhas", cor: "lilas", fonte: "pincel", link: null, curtidas: 5, created_at: h(4000) },
  { id: uuid(6), cog: "bia_stay", texto: "Hongdae à noite: artistas de rua e lojas de photocard", cor: "amarelo", fonte: "marcador", link: null, curtidas: 0, created_at: h(5000) },
];
const MINHAS = [uuid(5)];   // a Ana já deu ♥ no post-it da duda

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(cen = {}) {
  const usuario = { ...ANA, ...(cen.usuario || {}) };
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: "dark", reducedMotion: cen.reduzir ? "reduce" : "no-preference" });
  await ctx.addInitScript(([u, ref, s, t0]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t0));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [usuario, REF, sessao(), Date.now()]);
  const reg = { inserts: [], deletes: [], curtidas: [], descurtidas: [], escritasOutras: [] };
  let mural = (cen.mural ?? MURAL).map(p => ({ ...p }));
  let n = 100;
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (FOTOS && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();   // só para as fotos saírem com as fontes certas
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
    if (u.includes("/rest/v1/coolhunting_postits")) {
      if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
      if (cen.muralFora) return json(500, { message: "erro" });
      if (m === "GET") return json(200, mural);
      if (m === "POST") {
        const corpo = JSON.parse(req.postData() || "{}");
        reg.inserts.push(corpo);
        if (cen.limite) return json(400, { code: "P0001", message: "limite_diario", details: null, hint: "No máximo 10 post-its por pessoa em 24 horas." });
        const novo = { id: uuid(n++), cog: usuario.cog, texto: String(corpo.texto), cor: corpo.cor, fonte: corpo.fonte || "marcador", link: corpo.link || null, curtidas: 0, created_at: new Date().toISOString() };
        mural = [novo, ...mural];
        return json(201, objeto ? novo : [novo]);
      }
      if (m === "DELETE") {
        const id = new URL(u).searchParams.get("id")?.replace(/^eq\./, "");
        reg.deletes.push(id);
        const alvo = mural.find(p => p.id === id);
        const pode = alvo && (alvo.cog === usuario.cog || cen.admin);
        if (pode) mural = mural.filter(p => p.id !== id);
        return json(200, pode ? [{ id }] : []);
      }
    }
    if (u.includes("/rest/v1/coolhunting_curtidas")) {
      if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
      if (m === "GET") return json(200, (cen.minhas ?? MINHAS).map(postit_id => ({ postit_id })));
      if (m === "POST") {
        const corpo = JSON.parse(req.postData() || "{}");
        reg.curtidas.push(corpo);
        if (mural.find(p => p.id === corpo.postit_id)?.cog === usuario.cog) return json(400, { code: "P0001", message: "curtida_propria" });
        if (cen.curtidaFalha) return json(500, { message: "erro" });
        return route.fulfill({ status: 201, body: "", headers: { "access-control-allow-origin": "*" } });
      }
      if (m === "DELETE") { reg.descurtidas.push(new URL(u).searchParams.get("postit_id")?.replace(/^eq\./, "")); return route.fulfill({ status: 204, body: "", headers: { "access-control-allow-origin": "*" } }); }
    }
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritasOutras.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: usuario.cog, nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? usuario.cog : rpc[1] === "is_admin" ? !!cen.admin : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  page.on("dialog", d => d.accept());
  await page.goto(`http://localhost:${PORTA}${cen.caminho || "/na-coreia/coolhunting"}`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}

async function fotoInteira(page, arquivo) {
  const { w, h: alt } = await page.evaluate(() => ({ w: window.innerWidth, h: Math.max(...[document.documentElement, document.body, document.getElementById("root"), document.querySelector(".nc")].filter(Boolean).map(e => e.scrollHeight)) }));
  await page.setViewportSize({ width: w, height: alt }); await page.waitForTimeout(500);
  await page.screenshot({ path: arquivo });
}
const postits = page => page.getByTestId("ch-postit");

// ── 1) mural carregado, @ certo, e-mail escondido, × só nos meus ─────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova();
  ok(await postits(page).count() === MURAL.length, `mostra os ${MURAL.length} post-its`);
  ok(/6 post-its/i.test(await page.getByTestId("ch-total").innerText()), "contagem do mural");
  const autores = await page.getByTestId("ch-autor").allInnerTexts();
  ok(autores[0].startsWith("@bia_stay") && autores[1] === "@ana · você", "mostra o @ e marca 'você' no meu");
  ok(!autores.join(" ").includes("gmail") && autores[3] === "joiner antiCEG", "cadastro com e-mail no lugar do @ não mostra o e-mail");
  ok(await page.getByTestId("ch-tirar").count() === 1 && await postits(page).nth(1).getByTestId("ch-tirar").count() === 1, "× só no post-it que é meu");
  const rot = await postits(page).evaluateAll(els => els.map(e => getComputedStyle(e).getPropertyValue("--r")));
  ok(new Set(rot).size > 1, "post-its com inclinações diferentes");
  ok(await page.getByTestId("site-topbar").count() === 1, "cabeçalho do painel no topo");
  if (FOTOS) { await page.screenshot({ path: `${FOTOS}/coolhunting-topo-celular.png` }); await fotoInteira(page, `${FOTOS}/coolhunting-inteira-celular.png`); }
  ok(erros.length === 0, `sem erro de página ${erros.join(" | ")}`);
  await ctx.close();
}

// ── 2) escrever, trocar a cor, a letra, pôr link e colar ──────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg, erros } = await nova();
  const botao = page.getByTestId("ch-colar");
  ok(await botao.isDisabled(), "sem texto, o botão fica desabilitado");
  await page.getByTestId("ch-texto").fill("a".repeat(121));
  ok(await botao.isDisabled() && (await page.getByTestId("ch-contador").innerText()) === "121/120", "passou de 120: contador avisa e o botão trava");
  await page.getByTestId("ch-texto").fill("  Café Onion   em Seongsu:\n pão incrível  ");
  ok((await page.getByTestId("ch-contador").innerText()) === "35/120", "contador conta o texto limpo");
  await page.getByLabel("Lilás").check();
  const fundo = await page.locator(".ch-rascunho").evaluate(e => getComputedStyle(e).backgroundColor);
  ok(fundo === "rgb(205, 184, 255)", `o rascunho muda para a cor escolhida (${fundo})`);
  await page.getByLabel("Caneta").check();
  const letra = await page.getByTestId("ch-texto").evaluate(e => getComputedStyle(e).fontFamily);
  ok(/Caveat/.test(letra), `o rascunho muda para a letra escolhida (${letra})`);
  await page.getByTestId("ch-link-campo").fill("javascript:alert(1)");
  ok(await botao.isDisabled() && /não parece um endereço/.test(await page.locator("#ch-link-ajuda").innerText()), "link que não é site: aviso e botão travado");
  await page.getByTestId("ch-link-campo").fill("instagram.com/cafe.onion");
  ok(!(await botao.isDisabled()) && /instagram\.com/.test(await page.locator(".ch-rascunho").getByTestId("ch-link").innerText()), "link bom aparece no post-it de escrever");
  if (FOTOS) { await page.getByTestId("ch-form").screenshot({ path: `${FOTOS}/coolhunting-escrevendo-celular.png` }); }
  await botao.click();
  await page.getByTestId("ch-msg").waitFor();
  const esperado = { texto: "Café Onion em Seongsu: pão incrível", cor: "lilas", fonte: "caneta", link: "https://instagram.com/cafe.onion" };
  ok(reg.inserts.length === 1 && JSON.stringify(reg.inserts[0]) === JSON.stringify(esperado), `manda texto (limpo), cor, letra e link completo, sem @ (${JSON.stringify(reg.inserts[0])})`);
  ok(/colado no mural/.test(await page.getByTestId("ch-msg").innerText()), "mensagem de sucesso");
  ok(await postits(page).count() === MURAL.length + 1, "o post-it novo entra no mural");
  const primeiro = postits(page).first();
  ok((await primeiro.innerText()).includes("Café Onion em Seongsu") && (await primeiro.getAttribute("data-cor")) === "lilas" && (await primeiro.getAttribute("data-fonte")) === "caneta" && (await primeiro.getByTestId("ch-autor").innerText()).startsWith("@ana"), "entra no topo, na cor e letra escolhidas e com o meu @");
  ok((await primeiro.getByTestId("ch-link").getAttribute("href")) === "https://instagram.com/cafe.onion", "o link vai junto no post-it");
  ok((await page.getByTestId("ch-texto").inputValue()) === "" && (await page.getByTestId("ch-link-campo").inputValue()) === "", "o post-it de escrever e o link ficam em branco de novo");
  // Enter também cola
  await page.getByTestId("ch-texto").fill("Hongdae");
  await page.getByTestId("ch-texto").press("Enter");
  await page.waitForTimeout(400);
  ok(reg.inserts.length === 2 && reg.inserts[1].texto === "Hongdae" && reg.inserts[1].cor === "lilas" && reg.inserts[1].fonte === "caneta" && reg.inserts[1].link === null, "Enter cola (cor e letra continuam; sem link)");
  const outras = reg.escritasOutras.filter(e => e !== "PATCH joiners");   // "PATCH joiners" é o last_seen que o próprio site grava ao abrir a sessão (App.jsx)
  ok(outras.length === 0, `nenhuma outra tabela é escrita (${outras.join(", ")})`);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/coolhunting-colado-celular.png` });
  ok(erros.length === 0, `sem erro de página ${erros.join(" | ")}`);
  await ctx.close();
}

// ── 2b) letra, link e ♥ no mural ───────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg, erros } = await nova({ tela: { width: 1280, height: 900 } });
  const letraDe = i => postits(page).nth(i).locator(".ch-texto").evaluate(e => getComputedStyle(e).fontFamily);
  ok(/Caveat/.test(await letraDe(0)) && /Permanent Marker/.test(await letraDe(1)) && /Gaegu/.test(await letraDe(2)) && /Special Elite/.test(await letraDe(3)) && /Nanum Pen Script/.test(await letraDe(4)), "cada post-it na letra dele");
  const link = postits(page).first().getByTestId("ch-link");
  ok((await link.getAttribute("href")) === "https://www.instagram.com/seongsu.popup" && (await link.getAttribute("target")) === "_blank" && /noopener/.test(await link.getAttribute("rel")) && (await link.innerText()).includes("instagram.com"), "link abre em outra aba, mostrando só o site");
  ok(await postits(page).nth(2).getByTestId("ch-link").count() === 0, "post-it sem link não mostra nada");
  // meu post-it: só o número, sem botão
  const meuQuero = postits(page).nth(1).getByTestId("ch-quero");
  ok((await meuQuero.evaluate(e => e.tagName)) === "SPAN" && (await meuQuero.innerText()).includes("2"), "no meu post-it o ♥ é só o número (não dá para curtir o próprio)");
  // já curti o da duda
  const duda = postits(page).nth(4).getByTestId("ch-quero");
  ok((await duda.getAttribute("aria-pressed")) === "true" && (await duda.innerText()).includes("5"), "o ♥ que já dei aparece marcado");
  // curtir o da carol (0)
  const carol = postits(page).nth(2).getByTestId("ch-quero");
  ok(/quero ir/i.test(await carol.innerText()), "post-it sem ♥ convida: 'quero ir'");
  await carol.click(); await page.waitForTimeout(300);
  ok(reg.curtidas.length === 1 && reg.curtidas[0].postit_id === uuid(3) && Object.keys(reg.curtidas[0]).join() === "postit_id", "♥ manda só o post-it (o @ é do banco)");
  ok((await carol.getAttribute("aria-pressed")) === "true" && (await carol.innerText()).includes("1"), "♥ marca e soma 1");
  await carol.click(); await page.waitForTimeout(300);
  ok(reg.descurtidas[0] === uuid(3) && (await carol.getAttribute("aria-pressed")) === "false" && /quero ir/i.test(await carol.innerText()), "clicar de novo tira o ♥");
  // ordem: mais queridos
  await page.getByTestId("ch-ordem-queridos").click();
  const textos = await postits(page).locator(".ch-texto").allInnerTexts();
  ok(textos[0].includes("Ikseon") && textos[1].includes("Seongsu") && textos[2].includes("Olive"), "'Mais queridos' põe os com mais ♥ primeiro");
  await page.getByTestId("ch-ordem-recentes").click();
  ok((await postits(page).first().locator(".ch-texto").innerText()).includes("Seongsu"), "'Mais recentes' volta à ordem de antes");
  if (FOTOS) await fotoInteira(page, `${FOTOS}/coolhunting-letras-computador.png`);
  ok(erros.length === 0, `sem erro de página ${erros.join(" | ")}`);
  await ctx.close();
}

// ── 2c) ♥ que o banco recusa volta atrás ───────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova({ curtidaFalha: true });
  const carol = postits(page).nth(2).getByTestId("ch-quero");
  await carol.click(); await page.waitForTimeout(400);
  ok((await carol.getAttribute("aria-pressed")) === "false" && /quero ir/i.test(await carol.innerText()) && /Não consegui registrar o ♥/.test(await page.getByTestId("ch-msg").innerText()), "falhou no banco: o ♥ desmarca e avisa");
  await ctx.close();
}

// ── 3) tirar o meu post-it ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await postits(page).nth(1).getByTestId("ch-tirar").click();
  await page.waitForTimeout(400);
  ok(reg.deletes.length === 1 && reg.deletes[0] === uuid(2), "pede para apagar só o meu");
  ok(await postits(page).count() === MURAL.length - 1 && !(await page.getByTestId("ch-mural").innerText()).includes("Olive Young"), "some do mural");
  await ctx.close();
}

// ── 4) limite de 10 por dia ────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova({ limite: true });
  await page.getByTestId("ch-texto").fill("Mais um lugar");
  await page.getByTestId("ch-colar").click();
  await page.getByTestId("ch-msg").waitFor();
  ok(/10 post-its nas últimas 24 horas/.test(await page.getByTestId("ch-msg").innerText()), "o 11º do dia mostra o aviso do limite");
  ok(await postits(page).count() === MURAL.length && (await page.getByTestId("ch-texto").inputValue()) === "Mais um lugar", "não entra no mural e o texto não se perde");
  await ctx.close();
}

// ── 5) admin vê × em todos e tira de outra pessoa ──────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova({ admin: true, usuario: { cog: "nandaverseo_c", twitter: "@nandaverseo_c", email: "dona@exemplo.com" } });
  ok(await page.getByTestId("ch-tirar").count() === MURAL.length, "admin vê o × em todos os post-its");
  await postits(page).first().getByTestId("ch-tirar").click();
  await page.waitForTimeout(400);
  ok(reg.deletes[0] === uuid(1) && await postits(page).count() === MURAL.length - 1, "admin tira o post-it de outra pessoa");
  await ctx.close();
}

// ── 6) mural vazio e mural fora do ar ──────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova({ mural: [] });
  ok(/ainda está vazio/.test(await page.getByTestId("ch-vazio").innerText()), "mural vazio convida a colar o primeiro");
  await ctx.close();
  const b = await nova({ muralFora: true });
  ok(/Não consegui carregar o mural/.test(await b.page.locator(".ch-vazio").innerText()), "erro ao carregar mostra aviso (sem quebrar a página)");
  ok(b.erros.length === 0, "sem erro de página");
  await b.ctx.close();
}

// ── 7) computador e movimento reduzido ─────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ tela: { width: 1280, height: 900 }, reduzir: true });
  const colunas = await page.getByTestId("ch-mural").evaluate(e => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  ok(colunas >= 4, `no computador o mural tem várias colunas (${colunas})`);
  const largura = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(largura, "sem rolagem para o lado");
  if (FOTOS) await fotoInteira(page, `${FOTOS}/coolhunting-inteira-computador.png`);
  ok(erros.length === 0, "sem erro de página");
  await ctx.close();
}

// ── 8) /na-coreia: a aba Seoul Coolhunting abre o mural ────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ caminho: "/na-coreia", tela: { width: 1280, height: 900 } });
  const aba = page.getByTestId("na-coreia-aba").filter({ hasText: "Seoul Coolhunting" });
  ok(/aberto/i.test(await aba.innerText()), "aba mostra 'Aberto'");
  await aba.click();
  const link = page.getByTestId("na-coreia-item");
  ok((await link.getAttribute("href")) === "/na-coreia/coolhunting" && /ABRIR SEOUL COOLHUNTING/.test(await link.innerText()), "botão leva ao mural");
  ok((await page.getByTestId("na-coreia-painel").innerText()).includes("Escolha a cor do post-it"), "painel explica o mural");
  if (FOTOS) await page.getByTestId("na-coreia-painel").screenshot({ path: `${FOTOS}/na-coreia-aba-coolhunting.png` });
  const ps = page.getByTestId("na-coreia-aba").filter({ hasText: "Personal Shopper" });
  ok(/abre 15\/12|aberto|encerrado/i.test(await ps.innerText()), "aba do Personal Shopper continua com a situação dela");
  ok(erros.length === 0, `sem erro de página ${erros.join(" | ")}`);
  await ctx.close();
}

await browser.close();
await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
