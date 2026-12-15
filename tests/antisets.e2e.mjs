// Teste de navegador do antiSETS (/mercari/antisets). API SIMULADA (Playwright): NÃO toca no Supabase real, nada é gravado.
// As regras de verdade (só o responsável edita, vaga nunca vai para duas pessoas, centavos) são do banco e estão em tests/sql/antisets.mjs;
// aqui se confere a TELA: cabeçalho do site, filtros, quem vê qual botão, o que é enviado ao banco e como cada recusa aparece.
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
  ot8(1, "HOP · Soundwave LD", "bia_stay", { 0: "x", 3: "x", 4: "x", 5: "x", 6: "x", 7: "x" }),                       // livres: Lee Know, Changbin (2)
  ot8(2, "ATE · Makestar POB", "carol", { 1: "x", 2: "x", 3: "x", 6: "x" }, { set: { favorito: true } }),            // livres: Bang Chan, Han, Felix, I.N (4)
  ot8(3, "KARMA · Lucky Draw", "duda", Object.fromEntries(MEMBROS.map((_, i) => [i, "x"])), { set: { status: "completo" } }),
  ot8(4, "DO IT · FANS Shop", "ana", { 0: "bia_stay", 6: "ana" }, { verQuem: true }),                                   // livres: 6; a bia_stay tem uma vaga
  variado(5, "Variado da Ana", "ana", [["Han + Felix", 10000, "ana"], ["Lee Know A", 5050, null], ["Lote extra", 4950, null]]),   // ninguém além dela: pode cancelar
  variado(6, "MAXIDENT Withmuu", "lixie", [["Lee Know A", 5000, "lixie"], ["Han A", 3000, "ana"], ["Pelúcia", 2000, null]]),
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(cen = {}) {
  const usuario = { ...ANA, ...(cen.usuario || {}) };
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: "dark" });
  await ctx.addInitScript(([u, ref, s, t0]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(t0));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [usuario, REF, sessao(), Date.now()]);
  const banco = { sets: (cen.sets ?? fixtures()).map(s => JSON.parse(JSON.stringify(s))), muralFora: !!cen.muralFora };
  const reg = { rpcs: [], escritas: [] };
  const falha = cen.falha || {};
  let novoId = 100;
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (FOTOS && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();   // só para as fotos saírem com as fontes certas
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
      if (nome === "antisets_cancelar") { banco.sets = banco.sets.filter(x => x.id !== args.p_set); return json(200, null); }
      if (nome === "antisets_admin_status") { if (args.p_status === "cancelado") banco.sets = banco.sets.filter(x => x.id !== args.p_set); else s.status = args.p_status; return json(200, null); }
      if (nome === "antisets_editar") {
        s.nome = args.p_nome; s.tema = args.p_tema; s.anuncio = args.p_anuncio; s.total = args.p_total_centavos;
        if (args.p_vagas) args.p_vagas.forEach((v, i) => { s.vagas[i].nome = v.nome; s.vagas[i].valor = v.valor_centavos; });
        return json(200, null);
      }
      if (nome === "antisets_criar") {
        const id = uuid(novoId++);
        const vagas = args.p_tipo === "ot8"
          ? MEMBROS.map((mm, i) => ({ ordem: i, nome: mm, valor: Math.floor(args.p_total_centavos / 8) + (i < args.p_total_centavos % 8 ? 1 : 0), reservada: args.p_minhas.includes(i), minha: args.p_minhas.includes(i), quem: args.p_minhas.includes(i) ? "ana" : null }))
          : args.p_vagas.map((v, i) => ({ ordem: i, nome: v.nome, valor: v.valor_centavos, reservada: args.p_minhas.includes(i), minha: args.p_minhas.includes(i), quem: args.p_minhas.includes(i) ? "ana" : null }));
        banco.sets.unshift({ id, responsavel: "ana", nome: args.p_nome, anuncio: args.p_anuncio, tipo: args.p_tipo, total: args.p_total_centavos, tema: args.p_tema, status: "aberto", criado: new Date().toISOString(), meu: true, favorito: false, vagas });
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
  ok(/Claim registrado/.test(await page.getByTestId("as-feito").innerText()) && /Set completo! Aguardando conferência da ANTIGOM/.test(await page.getByTestId("as-feito").innerText()), "mostra o claim registrado e que o set completou");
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
  ok(await page.getByTestId("as-f-link").inputValue() === "https://jp.mercari.com/item/m00000000005" && await page.getByTestId("as-f-nome").inputValue() === "Variado da Ana" && await page.getByTestId("as-f-total").inputValue() === "200,00", "campos já vêm preenchidos");
  ok(await page.getByTestId("as-l-nome").count() === 3 && await page.getByTestId("as-l-meu").count() === 0 && await page.getByTestId("as-l-add").count() === 0, "edição: 3 linhas, sem marcar 'meu' e sem acrescentar linha");
  await page.getByTestId("as-f-nome").fill("Variado editado");
  await page.getByTestId("as-l-valor").nth(1).fill("40,50");
  ok(/Falta distribuir R\$\s10,00/.test(await page.getByTestId("as-calc").innerText()) && await page.getByTestId("as-f-enviar").isDisabled(), "soma errada: avisa quanto falta e trava o botão");
  await page.getByTestId("as-l-valor").nth(2).fill("59,50");
  ok(/Total conferido/.test(await page.getByTestId("as-calc").innerText()) && await page.getByTestId("as-f-enviar").isEnabled(), "soma conferida: botão liberado");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  const c = chamadas(reg, "antisets_editar");
  ok(c.length === 1 && c[0].args.p_set === uuid(5) && c[0].args.p_nome === "Variado editado" && c[0].args.p_anuncio === "m00000000005" && c[0].args.p_total_centavos === 20000
    && JSON.stringify(c[0].args.p_vagas.map(v => v.valor_centavos)) === "[10000,4050,5950]", `envia nome, link, total e as vagas ${JSON.stringify(c[0]?.args)}`);
  ok(/Set atualizado/.test(await page.getByTestId("as-aviso").innerText()) && /Variado editado/.test(await cartao(page, 5).innerText()), "avisa e o cartão mostra o novo nome");
  await ctx.close();
}
{
  const { ctx, page } = await nova();
  await abrir(page, 4);
  await page.getByTestId("as-editar").click();
  await page.getByTestId("as-form").waitFor();
  ok(await page.getByTestId("as-f-link").isDisabled() && await page.getByTestId("as-f-total").isDisabled() && await page.getByTestId("as-f-nome").isEnabled(), "com vaga de outra pessoa: link e total travados, nome liberado");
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
  await page.getByTestId("as-f-nome").fill("  HOP ·   Soundwave ");
  await page.getByTestId("as-f-total").fill("320,01");
  ok(/Escolha qual membro/.test(await page.getByTestId("as-calc").innerText()), "falta escolher o claim");
  await page.getByTestId("as-f-meu").selectOption("1");
  ok(/de R\$\s40,00 a R\$\s40,01 por membro/.test(await page.getByTestId("as-calc").innerText()) && await enviar.isEnabled(), `mostra o valor por membro (${await page.getByTestId("as-calc").innerText()})`);
  await page.getByTestId("as-f-tema").nth(2).check({ force: true });
  await enviar.click(); await espera(page);
  const c = chamadas(reg, "antisets_criar");
  ok(c.length === 1 && c[0].args.p_nome === "  HOP ·   Soundwave " && c[0].args.p_anuncio === "m99999999999" && c[0].args.p_tipo === "ot8" && c[0].args.p_total_centavos === 32001
    && c[0].args.p_vagas === null && JSON.stringify(c[0].args.p_minhas) === "[1]" && c[0].args.p_tema === 2, `envia o set OT8 ${JSON.stringify(c[0]?.args)}`);
  ok(await page.getByTestId("as-form").count() === 0 && /Set publicado no mural/.test(await page.getByTestId("as-aviso").innerText()), "fecha o formulário e avisa");
  ok(await page.getByTestId("as-aba-meus").getAttribute("aria-pressed") === "true" && /HOP/.test(await cards(page).first().innerText()), "vai para 'Meus sets' e o set novo aparece");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ falha: { antisets_criar: "link_repetido" } });
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m00000000001");
  await page.getByTestId("as-f-nome").fill("Repetido"); await page.getByTestId("as-f-total").fill("100"); await page.getByTestId("as-f-meu").selectOption("0");
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  ok(/já está no mural/.test(await page.getByTestId("as-f-msg").innerText()) && await page.getByTestId("as-form").count() === 1, "link repetido: aviso e o formulário continua aberto");
  await ctx.close();
}

// ── 10) criar set variado ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova();
  await page.getByTestId("as-criar").click();
  await page.getByTestId("as-tipo-variado").click();
  ok(await page.getByTestId("as-linha").count() === 2 && await page.getByTestId("as-l-remover").first().isDisabled(), "começa com 2 linhas e não deixa remover abaixo de 2");
  await page.getByTestId("as-f-link").fill("https://jp.mercari.com/item/m88888888888");
  await page.getByTestId("as-f-nome").fill("Variado novo");
  await page.getByTestId("as-f-total").fill("200");
  await page.getByTestId("as-l-nome").nth(0).fill("Han + Felix"); await page.getByTestId("as-l-valor").nth(0).fill("100");
  await page.getByTestId("as-l-nome").nth(1).fill("Lee Know A"); await page.getByTestId("as-l-valor").nth(1).fill("50");
  ok(/Falta distribuir R\$\s50,00/.test(await page.getByTestId("as-calc").innerText()), "mostra quanto falta distribuir");
  await page.getByTestId("as-l-valor").nth(1).fill("150");
  ok(/Passou do total em R\$\s50,00/.test(await page.getByTestId("as-calc").innerText()), "mostra quanto passou");
  await page.getByTestId("as-l-add").click();
  await page.getByTestId("as-l-nome").nth(2).fill("Lote");
  await page.getByTestId("as-l-dividir").click();
  ok(JSON.stringify(await page.getByTestId("as-l-valor").evaluateAll(l => l.map(e => e.value))) === JSON.stringify(["66,67", "66,67", "66,66"]), "Dividir igual reparte sem perder centavo (66,67 + 66,67 + 66,66)");
  ok(/Marque ao menos uma/.test(await page.getByTestId("as-calc").innerText()) && await page.getByTestId("as-f-enviar").isDisabled(), "precisa marcar a própria linha");
  await page.getByTestId("as-l-meu").nth(0).check(); await page.getByTestId("as-l-meu").nth(1).check(); await page.getByTestId("as-l-meu").nth(2).check();
  ok(/vaga livre para a comunidade/.test(await page.getByTestId("as-calc").innerText()), "não deixa ficar com todas as vagas");
  await page.getByTestId("as-l-meu").nth(2).uncheck();
  ok(/Total conferido · R\$\s200,00 · 1 vaga\(s\) livre/.test(await page.getByTestId("as-calc").innerText()), `confere o total (${await page.getByTestId("as-calc").innerText()})`);
  await page.getByTestId("as-f-enviar").click(); await espera(page);
  const c = chamadas(reg, "antisets_criar");
  ok(c.length === 1 && c[0].args.p_tipo === "variado" && c[0].args.p_total_centavos === 20000 && JSON.stringify(c[0].args.p_minhas) === "[0,1]"
    && JSON.stringify(c[0].args.p_vagas.map(v => v.valor_centavos)) === "[6667,6667,6666]" && c[0].args.p_vagas[0].nome === "Han + Felix", `envia o variado ${JSON.stringify(c[0]?.args)}`);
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
