// Teste de navegador do antiSETS (/mercari/antisets). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é gravado.
// As regras de verdade (só o responsável edita, vaga nunca vai para duas pessoas, centavos) são do banco e estão em tests/sql/antisets.mjs;
// aqui se confere a TELA: cabeçalho do site, filtros, quem vê qual botão, o que é enviado ao banco e como cada recusa aparece, a conversão de ienes
// (igual à calculadora da Caixinha Mercari), a foto do anúncio (busca sozinha, anexo manual, envio ao Storage) e o envio do pedido para a GOM.
// Uso: node tests/antisets.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5199, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const MEMBROS = ["Bang Chan", "Lee Know", "Changbin", "Hyunjin", "Han", "Felix", "Seungmin", "I.N"];
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const anuncio = n => `m${String(n).padStart(11, "0")}`;
const h = min => new Date(Date.now() - min * 60000).toISOString();
// vagas do OT8: ocupadas = { ordem: "quem" } (o @ só vem para o responsável; "minha" = a Ana)
const ot8 = (id, nome, resp, ocupadas, extra = {}) => ({
  id: uuid(id), responsavel: resp, nome, anuncio: anuncio(id), tipo: "ot8", total: 32000, tema: id % 4, status: "aberto", criado: h(id * 30), meu: resp === "ana", favorito: false,
  vagas: MEMBROS.map((m, i) => ({ ordem: i, nome: m, valor: 4000, reservada: i in ocupadas, minha: ocupadas[i] === "ana", quem: extra.verQuem || ocupadas[i] === "ana" ? ocupadas[i] ?? null : null })), ...extra.set,
});
const variado = (id, nome, resp, linhas, extra = {}) => ({
  id: uuid(id), responsavel: resp, nome, anuncio: anuncio(id), tipo: "variado", total: linhas.reduce((a, l) => a + l[1], 0), tema: id % 4, status: "aberto", criado: h(id * 30), meu: resp === "ana", favorito: false,
  vagas: linhas.map(([n, v, quem], i) => ({ ordem: i, nome: n, valor: v, reservada: !!quem, minha: quem === "ana", quem: quem && (extra.verQuem || quem === "ana") ? quem : null })), ...extra.set,
});
const fixtures = () => [
  ot8(1, "HOP · Soundwave LD", "bia_stay", { 0: "x", 3: "x", 4: "x", 5: "x", 6: "x", 7: "x" }, { set: { valor_jpy: 8000, cambio: 29.25, total: 32301, foto: "uid-da-bia/capa1.jpg" } }),   // livres: Lee Know, Changbin (2)
  ot8(2, "ATE · Makestar POB", "carol", { 1: "x", 2: "x", 3: "x", 6: "x" }, { set: { favorito: true, foto: "uid-da-carol/quebrada.jpg" } }),            // livres: Bang Chan, Han, Felix, I.N (4); a foto não abre

  ot8(3, "KARMA · Lucky Draw", "duda", Object.fromEntries(MEMBROS.map((_, i) => [i, "x"])), { set: { status: "completo" } }),
  ot8(4, "DO IT · FANS Shop", "ana", { 0: "bia_stay", 6: "ana" }, { verQuem: true }),                                   // livres: 6; a bia_stay tem uma vaga
  variado(5, "Variado da Ana", "ana", [["Han + Felix", 10000, "ana"], ["Lee Know A", 5050, null], ["Lote extra", 4950, null]]),   // ninguém além dela: pode cancelar
  variado(6, "MAXIDENT Withmuu", "lixie", [["Lee Know A", 5000, "lixie"], ["Han A", 3000, "ana"], ["Pelúcia", 2000, null]]),
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();
// uma foto JPEG de verdade (300×200), feita no próprio navegador, para o "Mercari" simulado devolver
const JPEG = await (async () => {
  const pg = await browser.newPage();
  const b64 = await pg.evaluate(() => { const c = document.createElement("canvas"); c.width = 300; c.height = 200; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 300, 200); g.addColorStop(0, "#FF5C1A"); g.addColorStop(1, "#C9A8F0"); x.fillStyle = g; x.fillRect(0, 0, 300, 200);
    x.fillStyle = "#1B1030"; x.font = "bold 40px sans-serif"; x.fillText("SET", 100, 115); return c.toDataURL("image/jpeg", 0.85).split(",")[1]; });
  await pg.close(); return Buffer.from(b64, "base64");
})();
const CORS = { "access-control-allow-origin": "*" };

async function nova(cen = {}) {
  const usuario = { ...ANA, ...(cen.usuario || {}) };
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: "dark" });
  await ctx.addInitScript(([u, ref, s, t0]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t0));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [usuario, REF, sessao(), Date.now()]);
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${PORTA}` });
  const banco = { sets: (cen.sets ?? fixtures()).map(s => JSON.parse(JSON.stringify(s))), muralFora: !!cen.muralFora };
  const reg = { rpcs: [], escritas: [], uploads: [], fotosBuscadas: [] };
  const falha = cen.falha || {};
  let novoId = 100;
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (FOTOS && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();   // só para as fotos saírem com as fontes certas
    if (u.includes("static.mercdn.net")) {   // a foto do anúncio no Mercari (simulada)
      const id = /photos\/(m\d{11})_1/.exec(u)?.[1];
      reg.fotosBuscadas.push(id);
      if ((cen.semFotoMercari || []).includes(id)) return route.fulfill({ status: 403, body: "", headers: CORS });
      return route.fulfill({ status: 200, contentType: "image/jpeg", body: JPEG, headers: CORS });
    }
    if (u.includes("/storage/v1/object/public/antisets-fotos/")) return /quebrada/.test(u) ? route.fulfill({ status: 404, body: "", headers: CORS }) : route.fulfill({ status: 200, contentType: "image/jpeg", body: JPEG, headers: CORS });
    if (u.includes("/storage/v1/object/antisets-fotos/") && m === "POST") {   // envio da foto do set ao Storage (simulado)
      if (cen.falhaUpload) return json(500, { statusCode: "500", error: "Internal", message: "erro" });
      const caminho = decodeURIComponent(new URL(u).pathname.split("/storage/v1/object/antisets-fotos/")[1]);
      reg.uploads.push({ caminho, bytes: req.postDataBuffer()?.length || 0, tipo: req.headers()["content-type"] || "" });
      return json(200, { Key: `antisets-fotos/${caminho}`, Id: "u1" });
    }
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_0-9]+)/.exec(u);
    if (rpc && rpc[1].startsWith("antisets_")) {
      const nome = rpc[1], args = JSON.parse(req.postData() || "{}");
      if (nome === "antisets_mural") {
        if (banco.muralFora) return json(500, { message: "erro" });
        return json(200, banco.sets);
      }
      reg.rpcs.push({ nome, args });
      if (falha[nome]) return json(400, { code: "P0001", message: falha[nome], details: null, hint: null });
      const s = banco.sets.find(x => x.id === (args.p_set));
      if (nome === "antisets_favoritar") { if (s) s.favorito = !!args.p_ligado; return json(200, null); }
      if (nome === "antisets_reservar") {
        for (const o of args.p_ordens) { const v = s.vagas.find(x => x.ordem === o); v.reservada = true; v.minha = true; v.quem = "ana"; }
        if (s.vagas.every(v => v.reservada)) s.status = "completo";
        return json(200, null);
      }
      if (nome === "antisets_liberar") { const v = s.vagas.find(x => x.ordem === args.p_ordem); v.reservada = false; v.minha = false; v.quem = null; return json(200, null); }
      if (nome === "antisets_enviar_gom") { s.enviado_gom_em = new Date().toISOString(); return json(200, null); }
      if (nome === "antisets_desfazer_envio") { s.enviado_gom_em = null; return json(200, null); }
      if (nome === "antisets_cancelar") { banco.sets = banco.sets.filter(x => x.id !== args.p_set); return json(200, null); }
      if (nome === "antisets_admin_status") { if (args.p_status === "cancelado") banco.sets = banco.sets.filter(x => x.id !== args.p_set); else s.status = args.p_status; return json(200, null); }
      if (nome === "antisets_editar") {
        s.nome = args.p_nome; s.tema = args.p_tema; s.anuncio = args.p_anuncio; s.total = args.p_total_centavos;
        if (args.p_valor_jpy) { s.valor_jpy = args.p_valor_jpy; s.cambio = args.p_cambio; }
        if (args.p_foto) s.foto = args.p_foto;
        if (args.p_vagas) args.p_vagas.forEach((v, i) => { s.vagas[i].nome = v.nome; s.vagas[i].valor = v.valor_centavos; });
        return json(200, null);
      }
      if (nome === "antisets_criar") {
        const id = uuid(novoId++);
        const vagas = args.p_tipo === "ot8"
          ? MEMBROS.map((mm, i) => ({ ordem: i, nome: mm, valor: Math.floor(args.p_total_centavos / 8) + (i < args.p_total_centavos % 8 ? 1 : 0), reservada: args.p_minhas.includes(i), minha: args.p_minhas.includes(i), quem: args.p_minhas.includes(i) ? "ana" : null }))
          : args.p_vagas.map((v, i) => ({ ordem: i, nome: v.nome, valor: v.valor_centavos, reservada: args.p_minhas.includes(i), minha: args.p_minhas.includes(i), quem: args.p_minhas.includes(i) ? "ana" : null }));
        banco.sets.unshift({ id, responsavel: "ana", nome: args.p_nome, anuncio: args.p_anuncio, tipo: args.p_tipo, total: args.p_total_centavos, tema: args.p_tema, status: "aberto", criado: new Date().toISOString(), meu: true, favorito: false,
          valor_jpy: args.p_valor_jpy, cambio: args.p_cambio, foto: args.p_foto, vagas });
        return json(200, id);
      }
    }
    if (m !== "GET" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 7, cog: usuario.cog, nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? usuario.cog : rpc[1] === "is_admin" ? !!cen.admin : rpc[1] === "joiners_online" ? [] : null);
    if (u.includes("/rest/v1/joiners")) { const j = { nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email }; return json(200, objeto ? j : [j]); }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  page.on("dialog", d => d.accept());
  await page.goto(`http://localhost:${PORTA}${cen.caminho || "/mercari/antisets"}`, { waitUntil: "networkidle" }); await page.waitForTimeout(600);
  return { ctx, page, reg, banco, erros };
}

const cards = page => page.getByTestId("as-card");
const cartao = (page, n) => page.locator(`[data-set="${uuid(n)}"]`);
const titulo = async page => (await page.getByTestId("as-titulo-lista").innerText()).replace(/\s+/g, " ");
const abrir = async (page, n) => { await cartao(page, n).getByTestId("as-ver").click(); await page.getByTestId("as-detalhe").waitFor(); };
const chamadas = (reg, nome) => reg.rpcs.filter(r => r.nome === nome);
const espera = page => page.waitForTimeout(350);
const fotoPronta = page => page.locator('[data-testid="as-f-foto"][data-estado="ok"]').waitFor({ timeout: 6000 });
const estadoFoto = page => page.getByTestId("as-f-foto").getAttribute("data-estado");

// ── 1) a página abre em /mercari/antisets, com o cabeçalho real do site ─────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova();
  ok(new URL(page.url()).pathname === "/mercari/antisets", `o endereço continua /mercari/antisets (${new URL(page.url()).pathname})`);
  ok(await page.getByTestId("site-topbar").count() === 1 && await page.getByTestId("site-abas").count() === 1, "mostra o cabeçalho e as abas do site");
  ok(/anti\s*SETS/i.test(await page.locator("h1").innerText()), "título antiSETS");
  ok((await page.getByTestId("as-subtitulo").innerText()) === "Espaço colaborativo para fechar sets mercari entre antijoiners!", "subtítulo com o texto pedido, sem virar caixa alta");
  ok(await cards(page).count() === 6, "mostra os 6 sets");
  ok(/Explorar sets \(6\)/i.test(await titulo(page)), `contagem no título (${await titulo(page)})`);
  ok(/HOP · Soundwave LD/i.test(await cartao(page, 1).innerText()) && /@bia_stay/i.test(await cartao(page, 1).innerText()), "cartão mostra o nome e o @ do responsável");
  ok(/2\/8 claims|6\/8 claims/.test(await cartao(page, 1).innerText()) && /Restam 2/.test(await cartao(page, 1).innerText()), "cartão mostra o progresso e as vagas que restam");
  ok(/R\$\s40,00/.test(await cartao(page, 1).innerText()), "cartão mostra o preço da vaga");
  ok(/¥\s8\.000 \+ taxas · R\$\s323,01 no total/.test(await cartao(page, 1).getByTestId("as-preco-set").innerText()), `cartão com ienes mostra o valor do anúncio e o total (${await cartao(page, 1).getByTestId("as-preco-set").innerText()})`);
  { const t = await cartao(page, 3).getByTestId("as-preco-set").innerText(); ok(/R\$\s320,00 no total/.test(t) && !/¥/.test(t), `set antigo (sem ienes) mostra só o total (${t})`); }
  await page.waitForTimeout(400);
  const img1 = cartao(page, 1).getByTestId("as-foto");
  ok(await img1.count() === 1 && /\/storage\/v1\/object\/public\/antisets-fotos\/uid-da-bia\/capa1\.jpg$/.test(await img1.getAttribute("src")) && await img1.evaluate(e => e.naturalWidth > 0), "o card com foto mostra a foto do anúncio (endereço público do bucket antisets-fotos)");
  ok(await cartao(page, 1).locator(".as-arte").count() === 0, "…no lugar da arte dos quadradinhos");
  ok(await cartao(page, 3).getByTestId("as-foto").count() === 0 && await cartao(page, 3).locator(".as-arte").count() === 1, "set antigo, sem foto, continua com a arte dos quadradinhos");
  ok(await cartao(page, 2).getByTestId("as-foto").count() === 0 && await cartao(page, 2).locator(".as-arte").count() === 1, "foto que não abre: o card volta para a arte (sem imagem quebrada)");
  ok(/Completo/.test(await cartao(page, 3).innerText()) && /Fechado/.test(await cartao(page, 3).innerText()), "set completo aparece como completo/fechado");
  ok(/você/i.test(await cartao(page, 4).innerText()), "o meu set é marcado como 'você'");
  const fundo = await page.locator(".nc").evaluate(e => getComputedStyle(e).backgroundColor);
  ok(fundo === "rgb(19, 19, 16)", `fundo escuro da identidade antiCEG (${fundo})`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem rolagem para o lado no celular");
  if (FOTOS) { await page.screenshot({ path: `${FOTOS}/antisets-topo-celular.png` }); }
  ok(erros.length === 0, `sem erro de página ${erros.join(" | ")}`);
  await ctx.close();
}

// ── 2) abas, busca, membro e últimas vagas ──────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova();
  await page.getByTestId("as-aba-favoritos").click();
  ok(await cards(page).count() === 1 && /Favoritos \(1\)/i.test(await titulo(page)), "aba Favoritos mostra só o favorito");
  await page.getByTestId("as-aba-meus").click();
  ok(await cards(page).count() === 3 && /Meus sets \(3\)/i.test(await titulo(page)), "aba Meus sets mostra o que eu criei e onde reservei vaga");
  await page.getByTestId("as-aba-mural").click();
  await page.getByTestId("as-busca").fill("soundwave");
  ok(await cards(page).count() === 1, "busca pelo nome do set");
  await page.getByTestId("as-busca").fill("lixie");
  ok(await cards(page).count() === 1, "busca pelo @ do responsável");
  await page.getByTestId("as-busca").fill("");
  await page.getByTestId("as-membro").selectOption("Felix");
  ok(await cards(page).count() === 2 && /ATE/i.test(await cards(page).first().innerText()) && /DO IT/i.test(await cards(page).nth(1).innerText()), "filtro de membro: só sets com o Felix LIVRE (o set 5 tem Felix, mas já reservado)");
  await page.getByTestId("as-membro").selectOption("");
  await page.getByTestId("as-ultimas").click();
  ok(await cards(page).count() === 3 && await page.getByTestId("as-ultimas").getAttribute("aria-pressed") === "true", "Últimas vagas: só sets com 1 ou 2 vagas livres");
  await page.getByTestId("as-ultimas").click();
  await page.getByTestId("as-busca").fill("xyzxyz");
  ok(/Nenhum set com esses filtros/.test(await page.getByTestId("as-vazio").innerText()), "sem resultado: mensagem amigável");
  await ctx.close();
}

// ── 3) favoritar (e desfazer se o banco recusar) ──────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await cartao(page, 1).getByTestId("as-favoritar").click(); await espera(page);
  ok(chamadas(reg, "antisets_favoritar").length === 1 && chamadas(reg, "antisets_favoritar")[0].args.p_ligado === true && chamadas(reg, "antisets_favoritar")[0].args.p_set === uuid(1), "♡ chama o banco com o set e ligado=true");
  ok(/♥/.test(await cartao(page, 1).getByTestId("as-favoritar").innerText()), "o coração fica cheio");
  await page.getByTestId("as-aba-favoritos").click();
  ok(await cards(page).count() === 2, "o set entra em Favoritos");
  await ctx.close();
  const b = await nova({ falha: { antisets_favoritar: "conta_inativa" } });
  await cartao(b.page, 1).getByTestId("as-favoritar").click(); await espera(b.page);
  ok(/♡/.test(await cartao(b.page, 1).getByTestId("as-favoritar").innerText()) && /Entre na sua conta/.test(await b.page.getByTestId("as-aviso").innerText()), "se o banco recusar, o coração volta e aparece o aviso");
  await b.ctx.close();
}

// ── 4) reservar vagas ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await abrir(page, 1);
  const confirmar = page.getByTestId("as-confirmar");
  ok(await page.getByTestId("as-escolher").count() === 2 && await confirmar.isDisabled() && /Selecione uma vaga/.test(await confirmar.innerText()), "só as 2 vagas livres têm caixa; botão travado sem escolha");
  ok(/Reservado/.test(await page.getByTestId("as-reservado").first().innerText()) && !/@/.test(await page.getByTestId("as-vagas").innerText()), "vaga de outra pessoa aparece só como 'Reservado' (sem @)");
  ok(await page.getByTestId("as-editar").count() === 0 && await page.getByTestId("as-cancelar").count() === 0 && await page.getByTestId("as-encerrar").count() === 0, "set de outra pessoa: sem Editar, Cancelar nem Encerrar");
  ok(/jp\.mercari\.com\/item\/m00000000001/.test(await page.getByTestId("as-anuncio").getAttribute("href")), "link do anúncio no Mercari JP");
  await page.getByTestId("as-escolher").nth(0).check();
  ok(/Confirmar claim · R\$\s40,00/.test(await confirmar.innerText()), `soma a vaga escolhida (${await confirmar.innerText()})`);
  await page.getByTestId("as-escolher").nth(1).check();
  ok(/Confirmar claim · R\$\s80,00/.test(await confirmar.innerText()), "soma as duas vagas");
  await confirmar.click(); await espera(page);
  const c = chamadas(reg, "antisets_reservar");
  ok(c.length === 1 && c[0].args.p_set === uuid(1) && JSON.stringify(c[0].args.p_ordens) === "[1,2]", `envia o set e as vagas escolhidas (${JSON.stringify(c[0]?.args)})`);
  ok(/Claim registrado/.test(await page.getByTestId("as-feito").innerText()) && /Set completo! A responsável vai enviar o pedido para a GOM/.test(await page.getByTestId("as-feito").innerText()), "mostra o claim registrado e que o set completou");
  await page.getByTestId("as-feito").getByRole("button", { name: "Fechar" }).click();
  ok(/Completo/.test(await cartao(page, 1).innerText()), "o cartão já aparece como completo");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ falha: { antisets_reservar: "vaga_ocupada" } });
  await abrir(page, 1);
  await page.getByTestId("as-escolher").nth(0).check();
  await page.getByTestId("as-confirmar").click(); await espera(page);
  ok(/reservou essa vaga antes de você/.test(await page.getByTestId("as-msg").innerText()), "vaga que alguém levou antes: aviso claro");
  await ctx.close();
}

// ── 5) desistir de uma vaga ────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await abrir(page, 6);
  ok(/Seu claim/.test(await page.locator('[data-ordem="1"]').innerText()) && await page.getByTestId("as-desistir").count() === 1, "minha vaga aparece como 'Seu claim' com opção de desistir");
  await page.getByTestId("as-desistir").click(); await espera(page);
  const c = chamadas(reg, "antisets_liberar");
  ok(c.length === 1 && c[0].args.p_set === uuid(6) && c[0].args.p_ordem === 1, "desistir chama o banco com o set e a vaga");
  ok(await page.getByTestId("as-escolher").count() === 2, "a vaga volta a ficar livre");
  await ctx.close();
}

// ── 6) só o responsável edita/cancela ─────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova();
  await abrir(page, 4);
  ok(await page.getByTestId("as-editar").count() === 1 && await page.getByTestId("as-cancelar").count() === 0, "meu set com vaga de outra pessoa: posso editar, mas não cancelar");
  ok(/@bia_stay/.test(await page.getByTestId("as-vagas").innerText()), "o responsável vê QUEM reservou cada vaga");
  ok(await page.getByTestId("as-desistir").count() === 0, "o responsável não larga a única vaga dele (é só cancelar o set)");
  await page.getByTestId("as-fechar").click();
  await abrir(page, 5);
  ok(await page.getByTestId("as-editar").count() === 1 && await page.getByTestId("as-cancelar").count() === 1, "meu set sem ninguém mais: posso editar e cancelar");
  await page.keyboard.press("Escape");
  ok(await page.getByTestId("as-detalhe").count() === 0, "Esc fecha a janela");
  await abrir(page, 2);
  ok(await page.getByTestId("as-editar").count() === 0 && await page.getByTestId("as-dono").count() === 0, "set de outra pessoa: nenhum controle de responsável");
  await ctx.close();
}

// ── 7) editar o meu set ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await abrir(page, 5);
  await page.getByTestId("as-editar").click();
  await page.getByTestId("as-form").waitFor();
  ok(/Editar set/.test(await page.locator("#as-form-t").innerText()) && await page.getByTestId("as-tipo-ot8").count() === 0, "formulário de edição (sem trocar o tipo)");
  ok(await page.getByTestId("as-f-link").inputValue() === "https://jp.mercari.com/item/m00000000005" && await page.getByTestId("as-f-nome").inputValue() === "Variado da Ana" && await page.getByTestId("as-f-ienes").inputValue() === "", "campos já vêm preenchidos (set antigo: sem ienes)");
  ok(/criado antes da conversão em ienes: deixe vazio para manter R\$\s200,00/.test(await page.locator(".as-nota-ienes").innerText()), "set antigo: o formulário explica que dá para manter o total ou digitar os ienes");
  ok(await page.getByTestId("as-l-nome").count() === 3 && await page.getByTestId("as-l-meu").count() === 0 && await page.getByTestId("as-l-add").count() === 0, "edição: 3 linhas, sem marcar 'meu' e sem acrescentar linha");
  await page.getByTestId("as-f-nome").fill("Variado editado");
  await page.getByTestId("as-l-valor").nth(1).fill("40,50");
  ok(/Falta distribuir R\$\s10,00/.test(await page.getByTestId("as-calc").innerText()) && await page.getByTestId("as-f-enviar").isDisabled(), "soma errada: avisa quanto falta e trava o botão");
  await page.getByTestId("as-l-valor").nth(2).fill("59,50");
  ok(/Total conferido/.test(await page.getByTestId("as-calc").innerText()) && await page.getByTestId("as-f-enviar").isEnabled(), "soma conferida: botão liberado (sem pedir foto nova: o link é o mesmo)");
  await fotoPronta(page);
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  const c = chamadas(reg, "antisets_editar");
  ok(c.length === 1 && c[0].args.p_set === uuid(5) && c[0].args.p_nome === "Variado editado" && c[0].args.p_anuncio === "m00000000005" && c[0].args.p_total_centavos === 20000
    && JSON.stringify(c[0].args.p_vagas.map(v => v.valor_centavos)) === "[10000,4050,5950]" && c[0].args.p_valor_jpy === null && c[0].args.p_cambio === null, `envia nome, link, total e as vagas, sem inventar ienes ${JSON.stringify(c[0]?.args)}`);
  ok(reg.uploads.length === 1 && c[0].args.p_foto === reg.uploads[0].caminho && c[0].args.p_foto.startsWith(`${UID}/`) && /\.jpg$/.test(c[0].args.p_foto), "o set antigo ganhou a foto do anúncio (puxada sozinha e enviada para a pasta da própria pessoa)");
  ok(/Set atualizado/.test(await page.getByTestId("as-aviso").innerText()) && /Variado editado/.test(await cartao(page, 5).innerText()), "avisa e o cartão mostra o novo nome");
  await ctx.close();
}
{
  const { ctx, page } = await nova();
  await abrir(page, 4);
  await page.getByTestId("as-editar").click();
  await page.getByTestId("as-form").waitFor();
  ok(await page.getByTestId("as-f-link").isDisabled() && await page.getByTestId("as-f-ienes").isDisabled() && await page.getByTestId("as-f-nome").isEnabled(), "com vaga de outra pessoa: link e valor em ienes travados, nome liberado");
  ok(await page.getByTestId("as-f-enviar").isEnabled(), "dá para salvar o nome/cor mesmo assim");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ falha: { antisets_editar: "sem_permissao" } });
  await abrir(page, 5); await page.getByTestId("as-editar").click();
  await page.getByTestId("as-f-nome").fill("Outro nome");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  ok(/Só quem criou o set/.test(await page.getByTestId("as-f-msg").innerText()), "se o banco disser que não é o responsável, a tela avisa e não fecha");
  await ctx.close();
}

// ── 8) cancelar o meu set ───────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await abrir(page, 5);
  await page.getByTestId("as-cancelar").click(); await espera(page);
  ok(chamadas(reg, "antisets_cancelar").length === 1 && chamadas(reg, "antisets_cancelar")[0].args.p_set === uuid(5), "cancelar chama o banco");
  ok(await cartao(page, 5).count() === 0 && await cards(page).count() === 5 && /Set cancelado/.test(await page.getByTestId("as-aviso").innerText()), "o set some do mural e a tela avisa");
  await ctx.close();
}

// ── 9) criar set OT8 ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-form").waitFor();
  const enviar = page.getByTestId("as-f-enviar");
  ok(await enviar.isDisabled() && /Cole o link/.test(await page.getByTestId("as-calc").innerText()), "formulário vazio: botão travado e orientação");
  await page.getByTestId("as-f-link").fill("https://google.com/item/m1");
  ok(/não parece um anúncio do Mercari JP/.test(await page.getByTestId("as-calc").innerText()), "link que não é do Mercari JP: aviso");
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m99999999999?afid=123");
  await fotoPronta(page);
  ok(reg.fotosBuscadas.join() === "m99999999999" && await page.getByTestId("as-f-foto-img").evaluate(e => e.naturalWidth > 0 && /^blob:/.test(e.src)), "ao colar o link, a foto do anúncio é buscada sozinha e aparece na pré-visualização");
  ok(/Foto puxada do anúncio/.test(await page.getByTestId("as-f-foto-msg").innerText()), "avisa que a foto veio do anúncio");
  ok(/Dê um nome/.test(await page.getByTestId("as-calc").innerText()), "com o link e a foto prontos, falta o nome");
  await page.getByTestId("as-f-nome").fill("  HOP ·   Soundwave ");
  ok(/Digite o valor do anúncio em ienes/.test(await page.getByTestId("as-calc").innerText()), "falta o valor em ienes");
  await page.getByTestId("as-f-ienes").fill("1000");
  ok(/R\$\s43,86/.test(await page.getByTestId("as-conta-total").innerText()), "¥ 1.000 viram R$ 43,86 (a conta aparece na tela)");
  ok(/Escolha qual membro/.test(await page.getByTestId("as-calc").innerText()), "falta escolher o claim");
  await page.getByTestId("as-f-meu").selectOption("1");
  ok(/de R\$\s5,48 a R\$\s5,49 por membro/.test(await page.getByTestId("as-calc").innerText()) && await enviar.isEnabled(), `mostra o valor por membro (${await page.getByTestId("as-calc").innerText()})`);
  await page.getByTestId("as-f-tema").nth(2).check({ force: true });
  if (FOTOS) { await page.getByTestId("as-formulario").evaluate(e => e.scrollIntoView()); await page.screenshot({ path: `${FOTOS}/antisets-criar-ienes-celular.png` }); await page.getByTestId("as-f-enviar").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${FOTOS}/antisets-criar-ienes-celular-fim.png` }); }
  await enviar.click(); await espera(page);
  const c = chamadas(reg, "antisets_criar");
  ok(c.length === 1 && c[0].args.p_nome === "  HOP ·   Soundwave " && c[0].args.p_anuncio === "m99999999999" && c[0].args.p_tipo === "ot8" && c[0].args.p_total_centavos === 4386
    && c[0].args.p_vagas === null && JSON.stringify(c[0].args.p_minhas) === "[1]" && c[0].args.p_tema === 2, `envia o set OT8 ${JSON.stringify(c[0]?.args)}`);
  ok(c[0].args.p_valor_jpy === 1000 && c[0].args.p_cambio === 29.25, "envia os ienes e o câmbio usados na conta (¥ 1.000 · 29,25)");
  ok(reg.uploads.length === 1 && c[0].args.p_foto === reg.uploads[0].caminho && new RegExp(`^${UID}/[0-9]+-[a-z0-9]+\\.jpg$`).test(c[0].args.p_foto), `a foto vai para a pasta da própria pessoa e o caminho dela segue para o banco (${c[0].args.p_foto})`);
  ok(/multipart\/form-data/.test(reg.uploads[0].tipo) && reg.uploads[0].bytes > 500 && reg.uploads[0].bytes < 3 * 1024 * 1024, `o arquivo enviado é pequeno, bem abaixo do limite de 3 MB (${reg.uploads[0].bytes} bytes)`);
  ok(await page.getByTestId("as-form").count() === 0 && /Set publicado no mural/.test(await page.getByTestId("as-aviso").innerText()), "fecha o formulário e avisa");
  ok(await page.getByTestId("as-aba-meus").getAttribute("aria-pressed") === "true" && /HOP/.test(await cards(page).first().innerText()), "vai para 'Meus sets' e o set novo aparece");
  await ctx.close();
}
{
  const { ctx, page, reg } = await nova({ falha: { antisets_criar: "link_repetido" } });
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m00000000001"); await fotoPronta(page);
  await page.getByTestId("as-f-nome").fill("Repetido"); await page.getByTestId("as-f-ienes").fill("1000"); await page.getByTestId("as-f-meu").selectOption("0");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  ok(/já está no mural/.test(await page.getByTestId("as-f-msg").innerText()) && await page.getByTestId("as-form").count() === 1, "link repetido: aviso e o formulário continua aberto");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  ok(reg.rpcs.filter(r => r.nome === "antisets_criar").length === 2 && reg.uploads.length === 1, "tentar de novo reaproveita a foto que já subiu (não sobe outra cópia)");
  await ctx.close();
}

// ── 9b) a conversão em ienes é IGUAL à da calculadora da Caixinha Mercari ───────────────────────────────────────────────
{
  const calc = await nova({ caminho: "/mercari" });
  await calc.page.getByRole("button", { name: /Calculadora/ }).click();
  const naCalculadora = async jpy => { await calc.page.locator(".mc-input-wrap input").first().fill(String(jpy)); await calc.page.waitForTimeout(150); return (await calc.page.locator(".mc-sell-price .mc-amt").first().innerText()).trim(); };
  const { ctx, page } = await nova();
  await page.getByTestId("as-criar").click();
  const naTela = async jpy => { await page.getByTestId("as-f-ienes").fill(String(jpy)); return (await page.getByTestId("as-conta-total").innerText()).replace(/R\$\s*/, "").trim(); };
  let iguais = 0; const lista = [300, 1000, 1814, 2500, 4999, 12345, 98765];
  for (const j of lista) { const a = await naCalculadora(j), b = await naTela(j); if (a === b) iguais++; else console.log(`  diferença em ¥ ${j}: calculadora ${a} × antiSETS ${b}`); }
  ok(iguais === lista.length, `o total em reais do antiSETS é o mesmo da calculadora para ${lista.length} preços (${iguais}/${lista.length}): ${(await Promise.all([naCalculadora(1000), naTela(1000)])).join(" = ")}`);
  await page.getByTestId("as-f-ienes").fill("1000");
  const linhasConta = (await page.getByTestId("as-conta").innerText()).replace(/\s+/g, " ");
  ok(/valor do item ¥ 1\.000/.test(linhasConta) && /taxa por link ¥ 100/.test(linhasConta) && /taxa de serviço 8% ¥ 88/.test(linhasConta) && /total em iene ¥ 1\.283/.test(linhasConta) && /câmbio aplicado R\$ 0,03419/.test(linhasConta),
    `a tela mostra as mesmas linhas da calculadora (${linhasConta})`);
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m33333333333"); await fotoPronta(page);
  await page.getByTestId("as-f-nome").fill("Valores errados");
  await page.getByTestId("as-f-ienes").fill("12,5");
  ok(/só números/i.test(await page.getByTestId("as-calc").innerText()) && await page.getByTestId("as-conta").count() === 0, "ienes com vírgula/centavos: avisa e não mostra conta");
  await page.getByTestId("as-f-ienes").fill("250");
  ok(/menor preço no Mercari é ¥\s300/.test(await page.getByTestId("as-calc").innerText()), "abaixo de ¥ 300: avisa");
  await page.getByTestId("as-f-ienes").fill("R$ 40");
  ok(/só números/i.test(await page.getByTestId("as-calc").innerText()), "valor em reais no campo de ienes: avisa");
  await ctx.close(); await calc.ctx.close();
}

// ── 9c) foto: não achou sozinha → anexar na mão; trocar o link busca outra; falha ao enviar ──────────────────────────────
{
  const { ctx, page, reg } = await nova({ semFotoMercari: ["m77777777777"] });
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m77777777777");
  await page.getByTestId("as-f-foto").and(page.locator('[data-estado="falhou"]')).waitFor({ timeout: 6000 });
  ok(/Não consegui puxar a foto sozinha/.test(await page.getByTestId("as-f-foto-msg").innerText()), "anúncio sem foto acessível: avisa que não conseguiu puxar sozinha");
  await page.getByTestId("as-f-nome").fill("Sem foto sozinha"); await page.getByTestId("as-f-ienes").fill("1000"); await page.getByTestId("as-f-meu").selectOption("0");
  ok(await page.getByTestId("as-f-enviar").isDisabled() && /Anexe a foto/.test(await page.getByTestId("as-calc").innerText()), "sem foto o set não pode ser publicado (botão travado e orientação)");
  await page.getByTestId("as-f-foto-arquivo").setInputFiles({ name: "foto-do-celular.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await fotoPronta(page);
  ok(/Foto anexada/.test(await page.getByTestId("as-f-foto-msg").innerText()) && await page.getByTestId("as-f-enviar").isEnabled(), "foto anexada na mão: libera o botão");
  await page.getByTestId("as-f-foto-arquivo").setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("não sou imagem") });
  await page.waitForTimeout(300);
  ok(/imagem/i.test(await page.getByTestId("as-f-msg").innerText()) && await estadoFoto(page) === "ok", "arquivo que não é imagem: avisa e mantém a foto que já estava boa");
  // trocar o link busca a foto do novo anúncio e substitui a anexada
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m66666666666");
  await fotoPronta(page);
  ok(reg.fotosBuscadas.includes("m66666666666") && /Foto puxada do anúncio/.test(await page.getByTestId("as-f-foto-msg").innerText()), "link trocado: busca a foto do novo anúncio e deixa de usar a anexada");
  await ctx.close();
}
{
  const { ctx, page, reg } = await nova({ falhaUpload: true });
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m55555555555"); await fotoPronta(page);
  await page.getByTestId("as-f-nome").fill("Upload falha"); await page.getByTestId("as-f-ienes").fill("1000"); await page.getByTestId("as-f-meu").selectOption("0");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  ok(/Não consegui enviar a foto/.test(await page.getByTestId("as-f-msg").innerText()) && chamadas(reg, "antisets_criar").length === 0 && await page.getByTestId("as-form").count() === 1,
    "se a foto não sobe, avisa, NÃO cria o set e o formulário continua aberto");
  await ctx.close();
}
{
  // o banco recusa a conta/foto (mensagens)
  const { ctx, page } = await nova({ falha: { antisets_criar: "foto_invalida" } });
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m44444444444"); await fotoPronta(page);
  await page.getByTestId("as-f-nome").fill("Foto recusada"); await page.getByTestId("as-f-ienes").fill("1000"); await page.getByTestId("as-f-meu").selectOption("0");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  ok(/A foto não foi aceita/.test(await page.getByTestId("as-f-msg").innerText()), "o banco recusou a foto: mensagem em português");
  await ctx.close();
}

// ── 9d) editar set com ienes e foto ─────────────────────────────────────────────────────────────────────────────────────
{
  const meu = ot8(7, "RUN IT", "ana", { 0: "ana" }, { set: { valor_jpy: 1000, cambio: 29.25, total: 4386, foto: `${UID}/capa7.jpg` } });
  const { ctx, page, reg } = await nova({ sets: [meu] });
  await abrir(page, 7);
  ok(await page.getByTestId("as-detalhe").getByTestId("as-foto").count() === 1 && /¥\s1\.000 no anúncio \+ taxas/.test(await page.getByTestId("as-detalhe").innerText()) && /R\$\s43,86/.test(await page.getByTestId("as-detalhe").innerText()), "o detalhe mostra a foto, os ienes e o total");
  await page.getByTestId("as-editar").click(); await page.getByTestId("as-form").waitFor();
  ok(await page.getByTestId("as-f-ienes").inputValue() === "1000" && /R\$\s43,86/.test(await page.getByTestId("as-conta-total").innerText()), "editar: os ienes já vêm preenchidos e a conta aparece");
  ok(await estadoFoto(page) === "atual" && await page.getByTestId("as-f-foto-img").evaluate(e => /\/antisets-fotos\/.+capa7\.jpg$/.test(e.src)), "editar: mostra a foto atual do set");
  await page.waitForTimeout(500);
  ok(reg.fotosBuscadas.length === 0 && await page.getByTestId("as-f-enviar").isEnabled(), "mesmo link e mesma foto: não busca outra foto e deixa salvar");
  await page.getByTestId("as-f-ienes").fill("2000");
  ok(/R\$\s83,73/.test(await page.getByTestId("as-conta-total").innerText()), "mudar os ienes recalcula o total (¥ 2.000 = R$ 83,73)");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  const c = chamadas(reg, "antisets_editar");
  ok(c.length === 1 && c[0].args.p_valor_jpy === 2000 && c[0].args.p_cambio === 29.25 && c[0].args.p_total_centavos === 8373 && c[0].args.p_foto === null && reg.uploads.length === 0,
    `salva os novos ienes e total, mantém a foto (p_foto vazio, nenhum envio) ${JSON.stringify(c[0]?.args)}`);
  await ctx.close();
}
{
  // mesmo valor: o câmbio guardado no set é o que vale (se o câmbio do site mudar depois, o total deste set não muda sozinho)
  const meu = ot8(8, "CÂMBIO ANTIGO", "ana", { 0: "ana" }, { set: { valor_jpy: 1000, cambio: 30.75, total: 4172, foto: `${UID}/capa8.jpg` } });
  const { ctx, page, reg } = await nova({ sets: [meu] });
  await abrir(page, 8); await page.getByTestId("as-editar").click(); await page.getByTestId("as-form").waitFor();
  ok(/R\$\s41,72/.test(await page.getByTestId("as-conta-total").innerText()) && /R\$ 0,03252/.test(await page.getByTestId("as-conta").innerText()), "set criado com outro câmbio continua com o total e o câmbio dele (R$ 41,72 · 30,75)");
  await page.getByTestId("as-f-nome").fill("Só o nome"); await page.getByTestId("as-f-enviar").click(); await espera(page);
  const c = chamadas(reg, "antisets_editar");
  ok(c.length === 1 && c[0].args.p_total_centavos === 4172 && c[0].args.p_cambio === 30.75 && c[0].args.p_valor_jpy === 1000, "…e ao salvar só o nome, o total e o câmbio guardados são reenviados sem mudar");
  await ctx.close();
}
{
  // com vaga de outra pessoa: link e ienes travados, mas a foto pode ser trocada
  const meu = ot8(9, "TRAVADO", "ana", { 0: "ana", 1: "bia_stay" }, { verQuem: true, set: { valor_jpy: 1000, cambio: 29.25, total: 4386, foto: `${UID}/capa9.jpg` } });
  const { ctx, page, reg } = await nova({ sets: [meu] });
  await abrir(page, 9); await page.getByTestId("as-editar").click(); await page.getByTestId("as-form").waitFor();
  ok(await page.getByTestId("as-f-ienes").isDisabled() && await page.getByTestId("as-f-link").isDisabled(), "com vaga de outra pessoa: ienes e link travados");
  await page.getByTestId("as-f-foto-arquivo").setInputFiles({ name: "nova.jpg", mimeType: "image/jpeg", buffer: JPEG });
  await fotoPronta(page);
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  const c = chamadas(reg, "antisets_editar");
  ok(c.length === 1 && c[0].args.p_valor_jpy === 1000 && c[0].args.p_total_centavos === 4386 && reg.uploads.length === 1 && c[0].args.p_foto === reg.uploads[0].caminho, "trocar só a foto continua permitido e reenvia os mesmos ienes e total");
  await ctx.close();
}

// ── 9e) enviar o pedido para a GOM ─────────────────────────────────────────────────────────────────────────────────────
const todas = resp => Object.fromEntries(MEMBROS.map((_, i) => [i, i === 0 ? "ana" : resp]));
const completoDaAna = (id, extra = {}) => ot8(id, "CLAIM TESTE", "ana", todas("bia_stay"), { verQuem: true, set: { status: "completo", valor_jpy: 1000, cambio: 29.25, total: 4386, foto: `${UID}/capa${id}.jpg`, ...extra } });
{
  const { ctx, page, reg } = await nova({ sets: [completoDaAna(10), ot8(11, "COMPLETO DA DUDA", "duda", todas("x"), { set: { status: "completo" } })] });
  ok(await page.getByTestId("as-aba-gom").count() === 0, "joiner comum NÃO vê a aba 'Pedidos GOM'");
  ok(/Enviar pedido/.test(await cartao(page, 10).getByTestId("as-ver").innerText()) && /Completo/.test(await cartao(page, 10).innerText()), "no card do meu set completo o botão vira 'Enviar pedido'");
  ok(/Ver set/.test(await cartao(page, 11).getByTestId("as-ver").innerText()), "no set completo de outra pessoa continua 'Ver set'");
  await abrir(page, 11);
  ok(/Aguardando a responsável enviar o pedido para a GOM/.test(await page.getByTestId("as-completo").innerText()) && await page.getByTestId("as-enviar-gom").count() === 0 && await page.getByTestId("as-copiar-resumo").count() === 0,
    "set completo de outra pessoa: avisa que a responsável é quem envia e não mostra o botão nem o resumo");
  await page.getByTestId("as-fechar").click();
  await abrir(page, 10);
  ok(/Falta enviar o pedido para a GOM/.test(await page.getByTestId("as-completo").innerText()), "meu set completo: avisa que falta enviar o pedido");
  ok(await page.getByTestId("as-enviar-gom").isEnabled() && /Enviar pedido para a GOM/.test(await page.getByTestId("as-enviar-gom").innerText()), "mostra o botão 'Enviar pedido para a GOM'");
  ok(await page.getByTestId("as-editar").count() === 0 && await page.getByTestId("as-cancelar").count() === 0 && await page.getByTestId("as-desistir").count() === 0, "set completo: sem Editar, sem Cancelar (tem vaga de outra pessoa) e sem desistir");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antisets-gom-enviar-celular.png` });
  await page.getByTestId("as-copiar-resumo").click(); await espera(page);
  const texto = await page.evaluate(() => navigator.clipboard.readText());
  ok(/pedido para a GOM/.test(texto) && /@bia_stay/.test(texto) && /item\/m00000000010/.test(texto) && /¥ 1\.000 no anúncio/.test(texto) && /R\$ 43,86/.test(texto), "'Copiar resumo do pedido' copia o texto com o link, o valor e quem reservou");
  await page.getByTestId("as-enviar-gom").click(); await espera(page);
  const c = chamadas(reg, "antisets_enviar_gom");
  ok(c.length === 1 && c[0].args.p_set === uuid(10), "enviar chama o banco com o set");
  ok(/Pedido enviado para a GOM em/.test(await page.getByTestId("as-completo").innerText()) && await page.getByTestId("as-enviar-gom").count() === 0, "depois de enviado: mostra a data e o botão some");
  ok(await page.getByTestId("as-cancelar").count() === 0 && /só a GOM mexe/.test(await page.getByTestId("as-dono").innerText()), "o responsável não cancela mais e a tela explica");
  await page.getByTestId("as-fechar").click();
  ok(/Enviado à GOM/.test(await cartao(page, 10).innerText()) && /Ver set/.test(await cartao(page, 10).getByTestId("as-ver").innerText()), "o card passa a mostrar 'Enviado à GOM'");
  await ctx.close();
}
{
  const { ctx, page, reg } = await nova({ sets: [completoDaAna(10)], falha: { antisets_enviar_gom: "ja_enviado" } });
  await abrir(page, 10); await page.getByTestId("as-enviar-gom").click(); await espera(page);
  ok(/já foi enviado para a GOM/.test(await page.getByTestId("as-msg").innerText()) && chamadas(reg, "antisets_enviar_gom").length === 1, "se o banco recusar (já enviado), a tela explica em português");
  await ctx.close();
  const b = await nova({ sets: [completoDaAna(10)], falha: { antisets_enviar_gom: "nao_esta_completo" } });
  await abrir(b.page, 10); await b.page.getByTestId("as-enviar-gom").click(); await espera(b.page);
  ok(/todas as vagas/.test(await b.page.getByTestId("as-msg").innerText()), "se o set deixou de estar completo, a tela explica");
  await b.ctx.close();
}
{
  // a administradora (GOM): fila, devolver, encerrar
  const enviado = (id, quando, extra = {}) => completoDaAna(id, { responsavel: "carol", meu: false, enviado_gom_em: quando, ...extra });
  const A = { admin: true, usuario: { cog: "nandaverseo_c", twitter: "@nandaverseo_c", email: "dona@exemplo.com" } };
  const mk = () => [enviado(20, h(30)), enviado(21, h(90)), ot8(22, "COMPLETO SEM ENVIO", "duda", todas("x"), { verQuem: true, set: { status: "completo" } }), ot8(23, "ABERTO", "lixie", { 0: "x" })];
  const { ctx, page, reg, banco } = await nova({ ...A, sets: mk() });
  ok(/Pedidos GOM \(2\)/.test(await page.getByTestId("as-aba-gom").innerText()), `a administradora vê a aba com a contagem da fila (${await page.getByTestId("as-aba-gom").innerText()})`);
  await page.getByTestId("as-aba-gom").click();
  await page.waitForTimeout(300);
  ok(await page.getByTestId("as-aba-gom").getAttribute("aria-pressed") === "true" && /active/.test(await page.getByTestId("as-aba-gom").getAttribute("class")) && await page.getByTestId("as-aba-mural").getAttribute("aria-pressed") === "false", "a aba 'Pedidos GOM' fica marcada como ativa");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antisets-gom-fila-celular.png` });
  ok(/Pedidos para a GOM \(2\)/i.test(await titulo(page)) && await cards(page).count() === 2, "a fila mostra só os sets com pedido enviado (o completo sem envio e o aberto ficam de fora)");
  ok(/CLAIM TESTE/i.test(await cards(page).first().innerText()) && (await cards(page).first().getAttribute("data-set")) === uuid(21), "o pedido mais antigo vem primeiro");
  await abrir(page, 21);
  ok(/Pedido enviado para a GOM em/.test(await page.getByTestId("as-completo").innerText()) && /@bia_stay/.test(await page.getByTestId("as-vagas").innerText()), "a administradora vê o envio e quem reservou cada vaga");
  ok(await page.getByTestId("as-enviar-gom").count() === 0 && await page.getByTestId("as-editar").count() === 0, "a administradora não envia nem edita em nome do responsável");
  ok(await page.getByTestId("as-devolver").count() === 1 && await page.getByTestId("as-encerrar").count() === 1 && await page.getByTestId("as-copiar-resumo").count() === 1, "mas vê Devolver, Encerrar e Copiar resumo");
  await page.getByTestId("as-devolver").click(); await espera(page);
  ok(chamadas(reg, "antisets_desfazer_envio").length === 1 && chamadas(reg, "antisets_desfazer_envio")[0].args.p_set === uuid(21), "devolver chama a função da administradora");
  await page.getByTestId("as-fechar").click();
  ok(await cards(page).count() === 1 && /Pedidos GOM \(1\)/.test(await page.getByTestId("as-aba-gom").innerText()), "o pedido devolvido sai da fila");
  await abrir(page, 20);
  await page.getByTestId("as-encerrar").click(); await espera(page);
  ok(chamadas(reg, "antisets_admin_status").length === 1 && chamadas(reg, "antisets_admin_status")[0].args.p_status === "encerrado", "encerrar (compra feita) chama o banco");
  await page.getByTestId("as-fechar").click();
  ok(await cards(page).count() === 0 && /Nenhum pedido aguardando a GOM/.test(await page.getByTestId("as-vazio").innerText()), "fila vazia: mensagem amigável");
  await ctx.close();
}
{
  // a administradora também pode ser responsável por um set: envia o pedido dela e depois encerra (compra feita)
  const dela = ot8(30, "CLAIM TESTE", "nandaverseo_c", todas("bia_stay"), { verQuem: true, set: { status: "completo", meu: true, valor_jpy: 1000, cambio: 29.25, total: 4386 } });
  dela.vagas[0].quem = "nandaverseo_c"; dela.vagas[0].minha = true;
  const { ctx, page, reg } = await nova({ admin: true, usuario: { cog: "nandaverseo_c", twitter: "@nandaverseo_c", email: "dona@exemplo.com" }, sets: [dela] });
  ok(/Enviar pedido/.test(await cartao(page, 30).getByTestId("as-ver").innerText()), "o card do set completo da administradora oferece 'Enviar pedido'");
  await abrir(page, 30);
  ok(/Responsável e GOM/i.test(await page.getByTestId("as-dono").innerText()), "o painel mostra que ela é responsável e GOM");
  ok(await page.getByTestId("as-enviar-gom").count() === 1 && await page.getByTestId("as-encerrar").count() === 1, "ela vê Enviar pedido e Encerrar no próprio set");
  ok(await page.getByTestId("as-cancelar").count() + await page.getByTestId("as-admin-cancelar").count() === 1, "e só UM botão de cancelar (sem duplicar)");
  await page.getByTestId("as-enviar-gom").click(); await espera(page);
  ok(chamadas(reg, "antisets_enviar_gom").length === 1 && await page.getByTestId("as-devolver").count() === 1 && await page.getByTestId("as-enviar-gom").count() === 0, "enviou: agora aparece 'Devolver ao responsável' (e o botão de enviar some)");
  await page.getByTestId("as-encerrar").click(); await espera(page);
  ok(chamadas(reg, "antisets_admin_status").length === 1 && chamadas(reg, "antisets_admin_status")[0].args.p_set === uuid(30), "e ela encerra o próprio set");
  await ctx.close();
}

// ── 10) criar set variado ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-tipo-variado").click();
  ok(await page.getByTestId("as-linha").count() === 2 && await page.getByTestId("as-l-remover").first().isDisabled(), "começa com 2 linhas e não deixa remover abaixo de 2");
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m88888888888"); await fotoPronta(page);
  await page.getByTestId("as-f-nome").fill("Variado novo");
  await page.getByTestId("as-f-ienes").fill("5.000");
  ok(/R\$\s203,38/.test(await page.getByTestId("as-conta-total").innerText()), "¥ 5.000 (digitado com ponto de milhar) viram R$ 203,38");
  await page.getByTestId("as-l-nome").nth(0).fill("Han + Felix"); await page.getByTestId("as-l-valor").nth(0).fill("100");
  await page.getByTestId("as-l-nome").nth(1).fill("Lee Know A"); await page.getByTestId("as-l-valor").nth(1).fill("50");
  ok(/Falta distribuir R\$\s53,38/.test(await page.getByTestId("as-calc").innerText()), "mostra quanto falta distribuir");
  await page.getByTestId("as-l-valor").nth(1).fill("150");
  ok(/Passou do total em R\$\s46,62/.test(await page.getByTestId("as-calc").innerText()), "mostra quanto passou");
  await page.getByTestId("as-l-add").click();
  await page.getByTestId("as-l-nome").nth(2).fill("Lote");
  await page.getByTestId("as-l-dividir").click();
  ok(JSON.stringify(await page.getByTestId("as-l-valor").evaluateAll(l => l.map(e => e.value))) === JSON.stringify(["67,80", "67,79", "67,79"]), "Dividir igual reparte o total convertido sem perder centavo (67,80 + 67,79 + 67,79 = R$ 203,38)");
  ok(/Marque ao menos uma/.test(await page.getByTestId("as-calc").innerText()) && await page.getByTestId("as-f-enviar").isDisabled(), "precisa marcar a própria linha");
  await page.getByTestId("as-l-meu").nth(0).check(); await page.getByTestId("as-l-meu").nth(1).check(); await page.getByTestId("as-l-meu").nth(2).check();
  ok(/vaga livre para a comunidade/.test(await page.getByTestId("as-calc").innerText()), "não deixa ficar com todas as vagas");
  await page.getByTestId("as-l-meu").nth(2).uncheck();
  ok(/Total conferido · R\$\s203,38 · 1 vaga\(s\) livre/.test(await page.getByTestId("as-calc").innerText()), `confere o total (${await page.getByTestId("as-calc").innerText()})`);
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  const c = chamadas(reg, "antisets_criar");
  ok(c.length === 1 && c[0].args.p_tipo === "variado" && c[0].args.p_total_centavos === 20338 && JSON.stringify(c[0].args.p_minhas) === "[0,1]" && c[0].args.p_valor_jpy === 5000
    && JSON.stringify(c[0].args.p_vagas.map(v => v.valor_centavos)) === "[6780,6779,6779]" && c[0].args.p_vagas[0].nome === "Han + Felix", `envia o variado ${JSON.stringify(c[0]?.args)}`);
  ok(/Variado novo/.test(await cards(page).first().innerText()), "o set aparece em Meus sets");
  await ctx.close();
}

// ── 11) administradora: modera sem editar ──────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova({ admin: true, usuario: { cog: "nandaverseo_c", twitter: "@nandaverseo_c", email: "dona@exemplo.com" } });
  await abrir(page, 1);
  ok(await page.getByTestId("as-editar").count() === 0, "a administradora NÃO vê 'Editar' no set de outra pessoa");
  ok(await page.getByTestId("as-encerrar").count() === 1 && await page.getByTestId("as-admin-cancelar").count() === 1, "mas vê Encerrar e Cancelar (moderação)");
  await page.getByTestId("as-encerrar").click(); await espera(page);
  const c = chamadas(reg, "antisets_admin_status");
  ok(c.length === 1 && c[0].args.p_set === uuid(1) && c[0].args.p_status === "encerrado", "encerrar chama a função da administradora");
  await ctx.close();
}

// ── 12) mural fora do ar, vazio e atualização ao voltar para a aba ───────────────────────────────────────────────────
{
  const b = await nova({ muralFora: true });
  ok(/Não consegui carregar os sets/.test(await b.page.getByTestId("as-erro-mural").innerText()), "mural fora do ar: aviso (sem quebrar a página)");
  b.banco.muralFora = false;
  await b.page.getByRole("button", { name: "Tentar de novo" }).click(); await espera(b.page);
  ok(await cards(b.page).count() === 6, "'Tentar de novo' recarrega os sets");
  ok(b.erros.length === 0, "sem erro de página");
  await b.ctx.close();
  const v = await nova({ sets: [] });
  ok(/Ainda não há sets no mural/.test(await v.page.getByTestId("as-vazio").innerText()), "mural vazio convida a criar o primeiro");
  await v.ctx.close();
  const a = await nova();
  a.banco.sets.unshift(ot8(50, "SET NOVO DE OUTRA PESSOA", "carol", { 0: "x" }));
  await a.page.evaluate(() => window.dispatchEvent(new Event("focus"))); await espera(a.page);
  ok(await cards(a.page).count() === 7 && /SET NOVO DE OUTRA PESSOA/.test(await cards(a.page).first().innerText()), "ao voltar para a página, a lista é lida de novo e mostra o set novo");
  await a.ctx.close();
}

// ── 13) computador e celular: layout ────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ tela: { width: 1280, height: 900 } });
  const colunas = await page.getByTestId("as-grade").evaluate(e => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  ok(colunas === 3, `no computador os cards ficam em 3 colunas (${colunas})`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "sem rolagem para o lado no computador");
  if (FOTOS) {
    const alt = await page.evaluate(() => Math.max(...[document.documentElement, document.body, document.getElementById("root"), document.querySelector(".nc")].filter(Boolean).map(e => e.scrollHeight)));
    await page.setViewportSize({ width: 1280, height: alt }); await page.waitForTimeout(400);
    await page.screenshot({ path: `${FOTOS}/antisets-computador.png` });
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await abrir(page, 4);
  const centrada = async id => page.getByTestId(id).evaluate(e => { const r = e.getBoundingClientRect(); return { dx: Math.abs((r.left + r.right) / 2 - window.innerWidth / 2), dy: Math.abs((r.top + r.bottom) / 2 - window.innerHeight / 2), larg: r.width }; });
  const c1 = await centrada("as-detalhe");
  ok(c1.dx <= 2 && c1.dy <= 2 && c1.larg <= 481, `no computador a janela do set fica no CENTRO da tela (desvio ${c1.dx.toFixed(1)} × ${c1.dy.toFixed(1)}px, largura ${c1.larg})`);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antisets-detalhe-computador.png` });
  await page.keyboard.press("Escape");
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-form").waitFor();
  const c2 = await centrada("as-form");
  ok(c2.dx <= 2 && c2.dy <= 2, `no computador a janela de criar set também fica no centro (desvio ${c2.dx.toFixed(1)} × ${c2.dy.toFixed(1)}px)`);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antisets-criar-computador.png` });
  await page.keyboard.press("Escape");
  ok(erros.length === 0, "sem erro de página");
  await ctx.close();
  const c = await nova();
  await c.page.getByTestId("as-criar").click();
  await c.page.getByTestId("as-tipo-variado").click();
  if (FOTOS) { await c.page.screenshot({ path: `${FOTOS}/antisets-criar-celular.png` }); }
  ok(await c.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "formulário sem rolagem para o lado no celular");
  const caixa = await c.page.getByTestId("as-form").evaluate(e => { const r = e.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1; });
  ok(caixa, "o formulário cabe na largura do celular");
  await c.page.keyboard.press("Escape");
  await c.page.getByTestId("as-aba-mural").click();
  await abrir(c.page, 4);
  if (FOTOS) { await c.page.screenshot({ path: `${FOTOS}/antisets-detalhe-celular.png` }); }
  await c.page.keyboard.press("Escape");
  await abrir(c.page, 1);
  if (FOTOS) { await c.page.screenshot({ path: `${FOTOS}/antisets-detalhe-foto-celular.png` }); }
  await c.ctx.close();
}

// ── 14) a porta de entrada na caixinha Mercari ─────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova({ caminho: "/mercari" });
  const botao = page.getByTestId("mc-antisets");
  ok(await botao.count() === 1, "a caixinha Mercari tem o botão antiSETS");
  if (await botao.count()) {
    await botao.click(); await page.waitForTimeout(800);
    ok(new URL(page.url()).pathname === "/mercari/antisets" && await page.locator("h1").count() > 0 && /anti\s*SETS/i.test(await page.locator("h1").first().innerText()), "o botão leva para /mercari/antisets");
  }
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
