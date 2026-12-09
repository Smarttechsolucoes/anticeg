// Teste de navegador do formulário POCAMARKET · COREIA (/na-coreia/pocamarket). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/pocamarket.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
process.env.VITE_NA_COREIA_ABERTA = "true";   // a página principal /na-coreia fica bloqueada (só admin) sem isto; este teste olha o conteúdo dela
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5199, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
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
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: "dark" });
  const t0 = cen.data ? cen.data.getTime() : Date.now();
  await ctx.addInitScript(([u, ref, s, t]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao(t0), t0]);
  const reg = { uploads: [], puts: [], pedidos: [], escritas: [], tentativasPedido: 0, idsTentados: [] };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (FOTOS && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();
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
      reg.idsTentados.push(corpo.p_dados?.id);
      if (cen.falhaNaPrimeira && reg.tentativasPedido === 1) return json(200, { ok: false, motivo: "dados_invalidos" });
      reg.pedidos.push(corpo);
      return json(200, { ok: true, id: corpo.p_dados?.id });
    }
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  if (cen.data) await page.clock.setFixedTime(cen.data);
  await page.goto(`http://localhost:${PORTA}${cen.caminho || "/na-coreia/pocamarket"}`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
  return { ctx, page, reg, erros };
}

// uma foto grande de verdade (3000x2000), para provar que ela é reduzida antes de subir
async function fotoGrande(page, nome = "print.png") {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 3000; c.height = 2000; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 3000, 2000); g.addColorStop(0, "#ff5c1a"); g.addColorStop(1, "#c9a8f0"); x.fillStyle = g; x.fillRect(0, 0, 3000, 2000);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `hsl(${(i * 37) % 360} 70% 50%)`; x.fillRect((i * 97) % 3000, (i * 53) % 2000, 40, 40); }
    return c.toDataURL("image/png");
  });
  return { name: nome, mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") };
}
const card = (page, n) => page.getByTestId("pm-photocard").nth(n);
const campoEm = (page, n, rotulo) => card(page, n).getByLabel(rotulo, { exact: false });
const comFoto = async (page, n, nome) => {
  await card(page, n).locator("input[type=file]").setInputFiles(await fotoGrande(page, nome));
  await card(page, n).locator("img[alt='Prévia do photocard']").waitFor({ timeout: 8000 });
};

// ── 1) antes de 15/12: a página mostra, o formulário funciona, mas não envia ─────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ data: new Date("2026-12-10T12:00:00-03:00") });
  const corpo = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  ok(/Pocamarket ☆/.test(corpo) && /EM BREVE/.test(corpo) && /15\/12/.test(corpo) && /15\/12\/2026 — 03\/01\/2027/.test(corpo), "antes da abertura: título, faixa 'EM BREVE' e o período");

  // cabeçalho do site (igual ao da /na-coreia): barra do topo e, no celular, a barra de baixo, sem esconder o fim do formulário
  { const topo = await page.locator(".topbar").evaluate(e => ({ logo: e.querySelector(".topbar-logo")?.textContent, email: e.querySelector(".user-email")?.textContent, sair: e.querySelector(".logout-btn")?.textContent }));
    ok(topo.logo === "ANTICEG" && topo.email === "ana@exemplo.com" && topo.sair === "Sair ↗" && await page.locator(".bottom-nav").isVisible(), "cabeçalho do site: logo ANTICEG, e-mail da conta, Sair e a barra de baixo no celular (" + JSON.stringify(topo) + ")");
    const rolar = ate => page.evaluate(ate => { const fim = [...document.querySelectorAll("form > *")].pop(); for (let el = fim.parentElement; el; el = el.parentElement) el.scrollTop = ate ? el.scrollHeight : 0; window.scrollTo(0, ate ? 1e6 : 0); }, ate);   // a página rola num bloco interno, não na janela
    await rolar(true); await page.waitForTimeout(200);
    const m = await page.evaluate(() => { const nav = document.querySelector(".bottom-nav").getBoundingClientRect(), fim = [...document.querySelectorAll("form > *")].pop().getBoundingClientRect(); return { fim: Math.round(fim.bottom), nav: Math.round(nav.top), tela: window.innerHeight }; });
    ok(m.fim <= m.nav && m.fim < m.tela, "no fim da página a última linha do formulário fica acima da barra de baixo (" + JSON.stringify(m) + ")");
    await rolar(false); await page.waitForTimeout(100); }
  ok(await page.getByRole("button", { name: /ABRE EM 15\/12/ }).isDisabled(), "botão de envio desabilitado ('ABRE EM 15/12')");
  ok(/vendedores participantes dos eventos presenciais do Pocamarket/.test(corpo) && /não garante a compra/.test(corpo) && /Nenhum pagamento será solicitado/.test(corpo) && /separado da wishlist do Personal Shopper/.test(corpo) && /outros artistas/.test(corpo), "textos iguais aos da FAQ: só vendedores participantes, sem garantia, sem pagamento, separado do Personal Shopper, vale outros artistas");
  ok(/orientações e os prazos de pagamento serão informados após a validação das solicitações/.test(corpo), "passo 3: pagamento informado após a validação (como na FAQ)");
  const site = page.locator("a", { hasText: "Pocamarket ↗" });
  ok((await site.getAttribute("href")) === "https://pocamarket.com/" && (await site.getAttribute("rel")).includes("noopener") && (await site.getAttribute("target")) === "_blank", "link para pesquisar no Pocamarket abre em nova aba com segurança");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/pocamarket-topo-celular.png` });
  await page.getByRole("button", { name: "+ Adicionar photocard" }).click();
  ok(await page.getByTestId("pm-photocard").count() === 1 && await campoEm(page, 0, "Artista").inputValue() === "Stray Kids", "dá para montar a lista antes da abertura; o artista já vem 'Stray Kids'");
  ok(!erros.length, "sem erro de página (em breve)" + (erros.length ? ": " + erros[0] : "")); await ctx.close();
}

// ── 2) aberta: caminho completo ───────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg, erros } = await nova({ data: ABERTA });
  ok(await page.getByRole("button", { name: /ENVIAR SOLICITAÇÃO/ }).isEnabled() && !/EM BREVE/.test(await page.locator("body").innerText()), "aberta: sem faixa 'em breve' e botão habilitado");
  ok(await page.getByLabel("Nome completo").inputValue() === "Ana Souza Lima" && await page.getByLabel("E-mail").inputValue() === "ana@exemplo.com" && await page.getByLabel("@ cadastrado na antiCEG").inputValue() === "@ana", "nome, e-mail e @ vêm do cadastro");

  const enviar = () => page.getByRole("button", { name: /ENVIAR SOLICITAÇÃO/ }).click();
  const erroGeral = () => page.locator("form [role=alert]").last().innerText();
  await enviar(); ok(/ao menos um photocard/.test(await erroGeral()), "sem photocard não envia");

  // photocard 1: sem foto não salva; link e preço ruins não salvam; completo salva
  await page.getByRole("button", { name: "+ Adicionar photocard" }).click();
  await card(page, 0).getByRole("button", { name: "SALVAR PHOTOCARD" }).click();
  ok(/print do anúncio ou uma foto/.test(await card(page, 0).getByRole("alert").innerText()), "sem foto não salva o photocard");
  await comFoto(page, 0);
  ok(await campoEm(page, 0, "Membro").getAttribute("list") === "pm-membros" && await page.locator("#pm-membros option").count() === 8, "campo Membro sugere os 8 membros do Stray Kids");
  await campoEm(page, 0, "Membro").fill("Felix");
  await campoEm(page, 0, "Álbum").fill("5-STAR");
  await campoEm(page, 0, "Vendedor").fill("pocashop");
  await campoEm(page, 0, "Link do anúncio").fill("javascript:alert(1)");
  await card(page, 0).getByRole("button", { name: "SALVAR PHOTOCARD" }).click();
  ok(/endereço de site/.test(await card(page, 0).getByRole("alert").innerText()), "link que não é site não salva");
  await campoEm(page, 0, "Link do anúncio").fill("pocamarket.com/item/123");
  await campoEm(page, 0, "Preço no anúncio").fill("quinze mil");
  await card(page, 0).getByRole("button", { name: "SALVAR PHOTOCARD" }).click();
  ok(/won/.test(await card(page, 0).getByRole("alert").innerText()), "preço que não é número não salva");
  await campoEm(page, 0, "Preço no anúncio").fill("15.000");
  await campoEm(page, 0, "Qtd").fill("2");
  await campoEm(page, 0, "Observações").fill("aceito outra versão do Felix");
  await card(page, 0).getByRole("button", { name: "SALVAR PHOTOCARD" }).click();
  const resumo1 = (await card(page, 0).innerText()).replace(/\s+/g, " ");
  ok(/Felix · 5-STAR · 2 un\./.test(resumo1) && /vendedor: pocashop/.test(resumo1) && /₩ 15\.000/.test(resumo1) && await card(page, 0).getByRole("button", { name: /Editar/ }).count() === 1, "photocard salvo vira resumo (membro · álbum · qtd, vendedor, preço em won) com 'Editar'");

  // photocard 2: só a foto, de outro artista
  await page.getByRole("button", { name: "+ Adicionar outro photocard" }).click();
  await comFoto(page, 1, "outro.png");
  await enviar(); ok(/Salve ou exclua/.test(await erroGeral()), "photocard aberto (não salvo) impede o envio");
  await campoEm(page, 1, "Artista").fill("TWICE");
  await card(page, 1).getByRole("button", { name: "SALVAR PHOTOCARD" }).click();
  ok(/Photocard TWICE · 1 un\./.test(await card(page, 1).innerText()), "photocard só com foto salva (outro artista vale)");

  // photocard 3: criado e excluído
  await page.getByRole("button", { name: "+ Adicionar outro photocard" }).click();
  await card(page, 2).getByRole("button", { name: "Excluir" }).click();
  ok(await page.getByTestId("pm-photocard").count() === 2, "excluir remove o photocard");

  await enviar(); ok(/duas declarações/.test(await erroGeral()), "sem marcar as duas declarações não envia");
  ok(reg.uploads.length === 0 && reg.pedidos.length === 0, "nada foi enviado até aqui");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/pocamarket-preenchido-celular.png`, fullPage: true });
  await page.getByLabel(/Entendo que o envio/).check();
  await page.getByLabel(/Tenho interesse real/).check();
  await enviar();
  await page.getByText("Solicitação enviada!").waitFor({ timeout: 10000 });
  ok(/Nenhum pagamento foi solicitado/.test(await page.locator("body").innerText()), "tela de sucesso: sem pagamento");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/pocamarket-sucesso-celular.png` });

  ok(reg.uploads.length === 2 && reg.uploads.every(c => c.bucket === "comprovantes" && /^pocamarket\/[0-9a-f-]{36}\.jpg$/.test(c.path) && c.tipo === "image/jpeg"), "2 fotos autorizadas pela função de envio, como JPEG em pocamarket/<uuid>.jpg");
  ok(reg.uploads.every(c => c.tamanho > 1000 && c.tamanho < 450 * 1024), `fotos reduzidas antes de subir (${reg.uploads.map(c => Math.round(c.tamanho / 1024) + " KB").join(", ")})`);
  ok(reg.puts.length === 2 && reg.pedidos.length === 1, "os 2 arquivos subiram e 1 solicitação foi registrada");
  const d = reg.pedidos[0]?.p_dados || {};
  ok(reg.pedidos[0]?.p_tabela === "pedidos_pocamarket", "grava na tabela pedidos_pocamarket");
  ok(d.nome === "Ana Souza Lima" && d.email === "ana@exemplo.com" && d.social === "@ana" && d.qtd_total === 3 && d.aceite === true && d.status === "recebido" && /^[0-9a-f-]{36}$/.test(d.id), "dados da pessoa, soma de unidades (2+1), ciência e status 'recebido'");
  const [i1, i2] = d.itens || [];
  ok(i1 && i1.artista === "Stray Kids" && i1.membro === "Felix" && i1.album === "5-STAR" && i1.vendedor === "pocashop" && i1.link === "https://pocamarket.com/item/123" && i1.preco_krw === 15000 && i1.qtd === 2 && i1.info === "aceito outra versão do Felix", "photocard 1 completo (link com https:// completado, preço 15.000 → 15000)");
  ok(i2 && i2.artista === "TWICE" && i2.membro === null && i2.link === null && i2.preco_krw === null && i2.qtd === 1, "photocard 2 só com foto: campos vazios como null");
  ok(d.itens?.every((it, i) => it.foto_url.includes(reg.uploads[i].path)), "cada photocard aponta para a sua foto");
  const diretas = reg.escritas.filter(e => e !== "PATCH joiners");   // "PATCH joiners" é o last_seen que o próprio site grava ao abrir a sessão
  ok(!diretas.length, "nenhuma escrita direta em tabela (só a função do banco)" + (diretas.length ? ": " + diretas.join(",") : ""));
  ok(!erros.length, "sem erro de página (aberta)" + (erros.length ? ": " + erros[0] : "")); await ctx.close();
}

// ── 3) falha ao registrar: tenta de novo sem reenviar as fotos e sem duplicar ────────────────────────────────────────────
{
  const { ctx, page, reg, erros } = await nova({ data: ABERTA, falhaNaPrimeira: true });
  await page.getByRole("button", { name: "+ Adicionar photocard" }).click();
  await comFoto(page, 0);
  await card(page, 0).getByRole("button", { name: "SALVAR PHOTOCARD" }).click();
  await page.getByLabel(/Entendo que o envio/).check(); await page.getByLabel(/Tenho interesse real/).check();
  await page.getByRole("button", { name: /ENVIAR SOLICITAÇÃO/ }).click();
  await page.locator("form [role=alert]").last().waitFor({ timeout: 8000 });
  ok(/Meus forms/.test(await page.locator("form [role=alert]").last().innerText()) && reg.uploads.length === 1, "falha do banco: orienta a conferir 'Meus forms'; a foto já subiu 1 vez");
  await page.getByRole("button", { name: /ENVIAR SOLICITAÇÃO/ }).click();
  await page.getByText("Solicitação enviada!").waitFor({ timeout: 10000 });
  ok(reg.uploads.length === 1 && reg.puts.length === 1, "segunda tentativa NÃO reenvia a foto");
  ok(reg.tentativasPedido === 2 && reg.pedidos.length === 1, "segunda tentativa registra 1 solicitação");
  ok(reg.idsTentados.length === 2 && new Set(reg.idsTentados).size === 1, "o mesmo id nas duas tentativas (o banco não duplica)");
  ok(!erros.length, "sem erro de página (nova tentativa)"); await ctx.close();
}

// ── 4) encerrada ──────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ data: ENCERRADA });
  ok(/Solicitações encerradas em 03\/01\/2027/.test(await page.locator("body").innerText()) && await page.getByRole("button", { name: /ENVIAR/ }).count() === 0, "após 03/01: 'encerradas' e sem formulário");
  ok(!erros.length, "sem erro de página (encerrada)"); await ctx.close();
}

// ── 5) a aba Pocamarket da /na-coreia leva ao formulário ───────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ data: new Date("2026-12-10T12:00:00-03:00"), caminho: "/na-coreia" });
  const aba = page.getByRole("tab", { name: /Pocamarket/ });
  ok(/Abre 15\/12/i.test(await aba.innerText()), "a aba mostra 'Abre 15/12' (não mais 'Em breve' sem data)");
  await aba.click();
  const painel = page.getByTestId("na-coreia-painel");
  const txt = (await painel.innerText()).replace(/\s+/g, " ");
  ok(/EM BREVE · abre 15\/12/i.test(txt) && /15 dez a 3 jan/i.test(txt) && /até 30 photocards/i.test(txt) && /não garante a compra/i.test(txt) && /formulário exclusivo/i.test(txt), "painel: situação, período, limite, aviso e 'formulário exclusivo'");
  ok((await page.getByTestId("na-coreia-item").getAttribute("href")) === "/na-coreia/pocamarket" && /ABRIR POCAMARKET/i.test(await page.getByTestId("na-coreia-item").innerText()), "botão 'ABRIR POCAMARKET →' leva ao formulário");
  if (FOTOS) await painel.screenshot({ path: `${FOTOS}/na-coreia-aba-pocamarket.png` });
  ok(!erros.length, "sem erro de página (/na-coreia)"); await ctx.close();
}

await browser.close(); await servidor.close();
process.exitCode = falhas ? 1 : 0;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
