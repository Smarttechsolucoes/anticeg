// Teste de navegador da AntiBesties: as telas de verdade falando com o SQL de verdade (PGlite), com DADOS FICTÍCIOS. NÃO toca no Supabase real.
// Uso: npm i --no-save @electric-sql/pglite && node tests/antibesties.e2e.mjs [pasta-para-fotos-das-telas]
import { chromium } from "playwright";
import { createServer } from "vite";
import { banco, como, rpc, UID, PESSOAS, CADASTRO } from "./helpers/antibesties-banco.mjs";

process.env.VITE_JOINERS_AUTH = "true";
process.env.VITE_ANTIBESTIES_ABERTA = "true";   // a área fica escondida (só administração) sem isto; este teste olha as telas para joiners também
const FOTOS = process.argv[2] || "";
let falhas = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5199, REF = "ghjfsmwwcfpfvrouyrka";

const db = await banco();
await db.query("update public.joiners set nome_site = 'antiGOM' where cog = 'dona_c'");
await db.exec(CADASTRO);
let fila = Promise.resolve();                                  // o PGlite tem uma conexão só: uma chamada por vez
const naFila = fn => { const r = fila.then(fn); fila = r.catch(() => {}); return r; };
const arquivos = new Map();

const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const usuarioDe = quem => {
  const [id, cog, nome, site] = PESSOAS[quem], dona = quem === "dona";
  return { id, cog: dona ? "nandaverseo_c" : cog, nome, nome_site: site, foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true,
    ativacao_liberada: true, twitter: "@" + cog, email: `${quem}@exemplo.com` };
};

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function pessoa(quem, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, colorScheme: "dark" });
  const uid = UID[quem], u = usuarioDe(quem), sessao = sessaoDe(uid, u.email);
  await ctx.addInitScript(([user, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(user));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
    sessionStorage.setItem("anticeg_ativacao_dispensada", "1");
  }, [u, REF, sessao]);
  await ctx.route("**/*", async route => {
    const req = route.request(), url = req.url(), m = req.method();
    if (url.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: cors });
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url)) return route.continue();   // só as letras do site, para as fotos das telas
    if (!url.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const caminho = decodeURIComponent(new URL(url).pathname);
    if (caminho.startsWith("/auth/v1")) return caminho === "/auth/v1/user" ? json(200, sessao.user) : json(200, {});

    // fotos: o "banco" decide quem grava, assina e apaga (as mesmas regras do Storage)
    if (caminho.startsWith("/storage/v1/object/sign/antibesties")) {
      if (m === "GET") return route.fulfill({ status: 200, contentType: "image/jpeg", body: arquivos.get(caminho.replace("/storage/v1/object/sign/antibesties/", "")) || Buffer.alloc(0), headers: cors });
      const { paths } = JSON.parse(req.postData() || "{}");
      const pode = await naFila(() => como(db, quem, async () => (await db.query("select name from storage.objects where bucket_id = 'antibesties' and name = any($1::text[])", [paths])).rows.map(r => r.name)));
      return json(200, paths.map(p => (pode.includes(p) ? { path: p, signedURL: `/object/sign/antibesties/${p}?token=t`, error: null } : { path: p, signedURL: null, error: "nao" })));
    }
    if (caminho.startsWith("/storage/v1/object/antibesties")) {
      if (m === "DELETE") {
        const { prefixes } = JSON.parse(req.postData() || "{}");
        await naFila(() => como(db, quem, () => db.query("delete from storage.objects where bucket_id = 'antibesties' and name = any($1::text[])", [prefixes])));
        return json(200, []);
      }
      const nome = caminho.replace("/storage/v1/object/antibesties/", "");
      try { await naFila(() => como(db, quem, () => db.query("insert into storage.objects (bucket_id, name) values ('antibesties', $1)", [nome]))); }
      catch (e) { return json(403, { message: String(e.message) }); }
      const corpo = req.postDataBuffer() || Buffer.alloc(0);            // multipart: guarda só o JPEG
      const ini = corpo.indexOf(Buffer.from([0xff, 0xd8])), fim = corpo.lastIndexOf(Buffer.from([0xff, 0xd9]));
      arquivos.set(nome, ini >= 0 && fim > ini ? corpo.subarray(ini, fim + 2) : corpo);
      return json(200, { Key: "antibesties/" + nome, Id: nome });
    }

    const rpcUrl = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url);
    if (rpcUrl) {
      const n = rpcUrl[1];
      if (n.startsWith("ab_")) {
        try { return json(200, await naFila(() => rpc(db, quem, n, JSON.parse(req.postData() || "{}")))); }
        catch (e) { return json(400, { code: e.code || "P0001", message: String(e.message) }); }
      }
      if (n === "is_admin") return json(200, quem === "dona");
      if (n === "meu_estado_conta") return json(200, { vinculada: true, concluido: true, joiner_id: u.id, cog: u.cog, nome_site: u.nome_site, arroba: u.twitter, email_mascarado: "x***@exemplo.com" });
      if (n === "meus_dados") return json(200, u);
      if (n === "meu_cog") return json(200, u.cog);
      return json(200, null);
    }
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    const tabela = new URL(url).pathname.split("/").pop();
    if (tabela === "joiners") return json(200, objeto ? { bloqueado: false } : []);
    return json(200, objeto ? {} : []);
  });
  const page = await ctx.newPage();
  const erros = []; page.on("pageerror", e => erros.push(String(e)));
  page.on("dialog", d => d.accept());
  return { ctx, page, erros, quem };
}

const ir = (p, rota) => p.page.goto(`http://localhost:${PORTA}${rota}`);
const t = (p, id) => p.page.getByTestId(id);
const aparece = async loc => { try { await loc.first().waitFor({ timeout: 8000 }); return true; } catch { return false; } };
// o site rola por dentro: a foto é sempre da tela, a partir do topo
const foto = async (p, nome) => {
  if (!FOTOS) return;
  await p.page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll("*").forEach(e => { e.scrollTop = 0; }); });
  await p.page.waitForTimeout(500);
  await p.page.screenshot({ path: `${FOTOS}/${nome}.png` });
};
// nada da área pode passar da largura da tela (a barra de abas rola sozinha, por dentro)
const cabeNaTela = p => p.page.evaluate(() => [...document.querySelectorAll("main.ab, main.ab .ab-painel, main.ab button")].filter(e => !e.closest(".ab-lado") || e.classList.contains("ab-lado"))
  .every(e => e.getBoundingClientRect().right <= window.innerWidth + 1));

try {
  // ── administradora: cria o perfil e publica com foto ──
  const dona = await pessoa("dona");
  await ir(dona, "/antibesties");
  ok(await aparece(t(dona, "ab-perfil-form")), "administradora entra e vê a criação do perfil");
  const botao = dona.page.getByRole("button", { name: /Entrar na AntiBesties/ });
  ok(await botao.isDisabled(), "sem aceitar as regras não entra");
  ok(await dona.page.locator("main.ab input:not([type=checkbox]), main.ab textarea").count() === 0, "não há nada para preencher");
  ok(/antiGOM[\s\S]*@dona_c/.test(await t(dona, "ab-quem-sou").innerText()), "nome e @ já vêm do cadastro");
  await t(dona, "ab-aceito").check();
  await foto(dona, "01-criar-perfil-celular");
  await botao.click();
  ok(await aparece(t(dona, "ab-vazio")), "entra no feed vazio");
  await t(dona, "ab-texto").fill("Bem-vindas ao AntiBesties! Esse cantinho é nosso ☆");
  // foto de verdade, gerada no próprio navegador
  const png = await dona.page.evaluate(() => { const c = document.createElement("canvas"); c.width = 900; c.height = 600; const x = c.getContext("2d");
    x.fillStyle = "#2d1914"; x.fillRect(0, 0, 900, 600); x.fillStyle = "#c9a8f0"; x.font = "90px sans-serif"; x.fillText("FOTO DE TESTE", 80, 330); return c.toDataURL("image/png").split(",")[1]; });
  await t(dona, "ab-arquivo").setInputFiles({ name: "binder.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  ok(await aparece(dona.page.getByAltText("Foto escolhida")), "foto escolhida aparece antes de publicar");
  await dona.page.getByRole("button", { name: /Publicar/ }).click();
  ok(await aparece(t(dona, "ab-publicacao")), "publicação aparece no feed");
  ok(await aparece(dona.page.getByAltText("Foto 1 de antiGOM")), "a foto privada é exibida por endereço temporário");

  // ── fechada para joiner enquanto a fase é só administração ──
  const bia = await pessoa("bia");
  await ir(bia, "/antibesties");
  ok(await aparece(t(bia, "ab-fechada")), "joiner vê apenas “Em breve” na fase de teste");
  ok(await bia.page.getByRole("button", { name: /AntiBesties/ }).count() === 0, "e não vê a aba no menu");

  // ── abre para todas pela moderação ──
  ok(await cabeNaTela(dona), "com a aba Moderação no menu também cabe");
  await t(dona, "ab-aba-moderacao").click();
  await t(dona, "ab-fase-todas").click();
  ok(await aparece(dona.page.getByTestId("ab-recado")), "fase alterada pela tela de moderação");

  await ir(bia, "/antibesties");
  ok(await aparece(t(bia, "ab-perfil-form")), "joiner entra depois de aberta");
  ok(/Bia[\s\S]*@bia_c/.test(await t(bia, "ab-quem-sou").innerText()), "joiner vê o próprio nome e @");
  await t(bia, "ab-aceito").check();
  await bia.page.getByRole("button", { name: /Entrar na AntiBesties/ }).click();
  ok(await aparece(t(bia, "ab-publicacao")), "joiner vê a publicação");
  ok(/@dona_c/.test(await t(bia, "ab-publicacao").innerText()), "a publicação mostra o @ de quem publicou");
  await t(bia, "ab-aba-perfil").click();
  await bia.page.getByRole("button", { name: "Editar perfil" }).click();
  await bia.page.locator('input[name="instagram"]').fill("biazinha.stay");
  await bia.page.getByRole("button", { name: "Salvar perfil" }).click();
  ok(await aparece(t(bia, "ab-cartao")), "extras opcionais são salvos depois");
  await t(bia, "ab-aba-feed").click();
  await aparece(t(bia, "ab-publicacao"));
  await t(bia, "ab-curtir").click();
  await t(bia, "ab-salvar").click();
  await t(bia, "ab-comentarios").click();
  await t(bia, "ab-comentar").fill("Amei esse cantinho!");
  await bia.page.getByRole("button", { name: "Enviar", exact: true }).click();
  ok(await aparece(t(bia, "ab-comentario")), "comentário aparece");
  ok(/♥ 1/.test(await t(bia, "ab-curtir").innerText()), "curtida contada");
  await foto(bia, "02-feed-celular");
  ok(await cabeNaTela(bia), "no celular tudo cabe na largura da tela");
  const tela = await bia.page.locator("main.ab").innerText();
  ok(!/Dona Admin|@exemplo/.test(tela), "a tela da joiner não mostra nome civil nem e-mail de outra pessoa");
  await t(bia, "ab-aba-salvos").click();
  ok(await aparece(t(bia, "ab-publicacao")), "publicação aparece em Salvos");

  // ── aviso e perfil ──
  await ir(dona, "/antibesties/avisos");
  ok(await aparece(t(dona, "ab-aviso")) && await t(dona, "ab-aviso").count() === 2, "administradora recebe o aviso da curtida e do comentário");
  await t(dona, "ab-aviso").first().click();
  ok(await aparece(t(dona, "ab-comentario")), "o aviso abre a publicação com os comentários");
  await dona.page.getByRole("button", { name: "Bia", exact: true }).first().click();
  ok(await aparece(t(dona, "ab-cartao")), "clicar no apelido abre o perfil");
  ok((await dona.page.getByRole("link", { name: /Instagram/ }).getAttribute("href")) === "https://instagram.com/biazinha.stay", "link da rede é montado pelo site");

  // ── denúncia e moderação ──
  await ir(bia, "/antibesties");
  await aparece(t(bia, "ab-publicacao"));
  await bia.page.getByRole("button", { name: "Mais opções" }).click();
  ok(await bia.page.getByRole("button", { name: "Bloquear pessoa" }).count() === 0, "publicação da moderação não tem “Bloquear”");
  await bia.page.getByRole("button", { name: "Denunciar" }).first().click();
  await t(bia, "ab-denuncia").locator("textarea").fill("teste de denúncia");
  await bia.page.getByRole("button", { name: "Enviar denúncia" }).click();
  ok(await aparece(bia.page.getByTestId("ab-recado")), "denúncia enviada");
  await ir(dona, "/antibesties/moderacao");
  ok(await aparece(t(dona, "ab-denuncia-item")), "denúncia chega na moderação");
  const desk = await pessoa("dona", { width: 1280, height: 900 });
  await ir(desk, "/antibesties/moderacao");
  await aparece(t(desk, "ab-denuncia-item"));
  await foto(desk, "03-moderacao-computador");
  await ir(desk, "/antibesties");
  await aparece(desk.page.getByAltText("Foto 1 de antiGOM"));
  await desk.page.waitForTimeout(400);
  await foto(desk, "04-feed-computador");
  await ir(dona, "/antibesties/moderacao");
  await dona.page.getByRole("button", { name: "Ocultar" }).click();
  ok(await aparece(dona.page.getByText("Nada para olhar.")), "ocultar encerra a denúncia");
  await ir(bia, "/antibesties");
  ok(await aparece(t(bia, "ab-vazio")), "publicação ocultada some para a joiner");

  // ── atualizar o feed e o link de cada publicação ──
  await ir(bia, "/antibesties");
  ok(await aparece(t(bia, "ab-vazio")), "a joiner está com o feed aberto, sem nada novo");
  await naFila(() => rpc(db, "dona", "ab_publicar", { p_texto: "Post para o link ☆" }));
  ok(await bia.page.getByText("Post para o link").count() === 0, "a publicação nova só chega quando a joiner atualiza");
  await t(bia, "ab-atualizar").click();
  ok(await aparece(t(bia, "ab-publicacao")), "o botão Atualizar traz a publicação nova sem recarregar a página");
  await bia.ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${PORTA}` });
  await t(bia, "ab-link").click();
  const link = await bia.page.evaluate(() => navigator.clipboard.readText());
  ok(new RegExp(`^http://localhost:${PORTA}/antibesties/post/[0-9a-f-]{36}$`).test(link), "o botão Link copia o endereço da publicação");
  ok(/só abre para quem tem conta/i.test(await bia.page.getByTestId("ab-recado").innerText()), "o aviso do link explica que só abre para quem tem conta");
  ok(await cabeNaTela(bia), "com o botão Link, no celular tudo continua cabendo");
  await foto(bia, "05-feed-com-atualizar-e-link");

  await bia.page.goto(link);
  ok(await aparece(t(bia, "ab-publicacao")) && await aparece(t(bia, "ab-comentar")), "o link abre a publicação com os comentários");
  ok(/Post para o link/.test(await t(bia, "ab-publicacao").innerText()), "e é a publicação certa");
  await t(bia, "ab-voltar").click();
  ok(await aparece(t(bia, "ab-atualizar")) && !/\/post\//.test(bia.page.url()), "o botão Ver o feed volta ao feed");
  await bia.page.goBack();
  ok(await aparece(t(bia, "ab-publicacao")) && /\/post\//.test(bia.page.url()), "o botão Voltar do navegador volta ao link");

  await ir(bia, "/antibesties/post/00000000-0000-0000-0000-000000000000");
  ok(await aparece(t(bia, "ab-vazio")), "link de publicação que não existe mostra aviso, sem erro");

  const ana = await pessoa("ana");   // dentro da área, mas sem perfil criado: não vê a publicação pelo link
  await ana.page.goto(link);
  ok(await aparece(t(ana, "ab-perfil-form")) && !/Post para o link/.test(await ana.page.locator("body").innerText()), "quem ainda não entrou na AntiBesties não vê a publicação, só a entrada");

  // visitante, sem conta: o link não mostra nada e nem chega a pedir dados
  const visitante = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pedidosAb = [];
  await visitante.route("**/*", route => {
    const u = route.request().url();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    if (/\/rpc\/ab_/.test(u)) pedidosAb.push(u);
    return route.fulfill({ status: u.includes("supabase.co") ? 200 : 204, contentType: "application/json", body: u.includes("supabase.co") ? "[]" : "", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
  });
  const vis = await visitante.newPage();
  await vis.goto(link);
  await vis.getByTestId("exige-conta").waitFor({ timeout: 8000 });
  await vis.getByText("Entre na sua conta").waitFor({ timeout: 8000 });   // a caixa nasce com "carregando…": espera o texto de verdade
  const textoVis = await vis.locator("body").innerText();
  ok(/Entre na sua conta/.test(textoVis) && !/AntiBesties/i.test(textoVis) && !/Post para o link/.test(textoVis), "visitante sem conta vê só o pedido para entrar (sem o nome da área nem o conteúdo)");
  ok(pedidosAb.length === 0, "e o site nem pede a publicação ao banco para o visitante");

  // ── aba no painel principal ──
  await ir(bia, "/");
  await bia.page.getByRole("button", { name: /Mais/ }).last().click().catch(() => {});
  ok(await aparece(bia.page.locator(".bottom-nav-mais-item", { hasText: "AntiBesties" })), "no celular a aba aparece em “Mais”");

  for (const p of [dona, bia, desk, ana]) ok(p.erros.length === 0, `sem erro de tela (${p.quem}) ${p.erros[0] || ""}`);
} catch (e) {
  falhas++; console.log("FALHA geral: " + String(e.message || e).split("\n").slice(0, 4).join(" | "));
} finally {
  await browser.close(); await servidor.close();
}
console.log(`\n${total - falhas} OK, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
