// Caixinha Mercari no navegador: foto do anúncio obrigatória, cancelar/reativar um item e Storage Mercari.
// API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado. Uso: node tests/mercari-fotos.e2e.mjs [pasta-para-fotos]
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
process.env.VITE_MERCARI_TESTE_ABERTO = "true";   // este teste envia pedidos de verdade (simulados): a caixinha precisa estar aberta
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5199, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000005";
const ADMIN = /OWNER_COGS\s*=\s*\[\s*["']([^"']+)["']/.exec(readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8"))[1];
const usuario = cog => ({ id: 5, cog, nome: "Conta de Teste", nome_site: "Teste", email: "teste@exemplo.com", twitter: "@" + cog, confirmado: true });
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: "teste@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: "teste@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const publico = p => `https://${REF}.supabase.co/storage/v1/object/public/mercari-comprovantes/${p}`;

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// imagem de mentira (um "print de anúncio") para os envios e as miniaturas
const molde = await browser.newPage({ viewport: { width: 360, height: 420 } });
await molde.setContent(`<body style="margin:0;background:#e9e4da;font:700 26px sans-serif;color:#333"><div style="height:300px;background:linear-gradient(135deg,#ff5c1a,#7b3fe4)"></div><p style="padding:0 16px">¥ 13.500<br>anúncio de teste</p></body>`);
const PNG = await molde.screenshot(); await molde.close();

const PRINT = [["Duo Changbin Karma", 900, 36.88], ["Hyunbini Social Path", 300, 14.77], ["(Grupo) SET RUN IT POP UP", 13500, 501.68], ["Hyunbini the sound", 444, 20.08], ["Changbin Run It Pop up", 500, 22.14]];
const pedidoDoPrint = () => ({ id: 41, joiner_cog: "ana", joiner_nome: "Ana Teste", status: "aprovado", created_at: "2026-12-12T05:59:00Z", metodo_pagamento: "pix", id_transacao: null,
  comprovante_url: publico("ana_1.jpg"), valor_jpy_total: 15644, valor_brl_total: 595.55,
  itens: PRINT.map(([nome, valor_jpy, valor_brl], i) => ({ nome, valor_jpy, valor_brl, link: `https://jp.mercari.com/item/m1000000000${i}`, foto: i === 4 ? undefined : publico(`ana/anuncios/${i}.jpg`) })) });

async function nova({ cog, url, tela = { width: 390, height: 844 }, pedidos = [], falharFoto = 0 }) {
  const ctx = await browser.newContext({ viewport: tela });
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [usuario(cog), REF, sessao()]);
  const reg = { mercari: [], autorizados: [], enviados: [], inseridos: [],patches: [], apagados: [], recusados: 0, falharFoto, falharUpdate: 0, outraTela: false, publicas: [], assinadas: [], falharDeposito: 0 };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    if (u.startsWith("https://fotos.exemplo.test/")) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    if (u.startsWith("https://static.mercdn.net/")) {
      // só os anúncios "m3..." têm foto de mentira (os demais respondem 403, como um anúncio que não existe); "m39..." demora
      const anuncio = /photos\/(m\d+)_1\.jpg/.exec(u)[1]; reg.mercari.push(anuncio);
      if (anuncio.startsWith("m39")) await new Promise(r => setTimeout(r, 1500));
      const tem = anuncio.startsWith("m3");
      return route.fulfill({ status: tem ? 200 : 403, contentType: tem ? "image/png" : "text/plain", body: tem ? PNG : "negado", headers: { "access-control-allow-origin": "*" } }).catch(() => {});
    }
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (m === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { ...cors, ...extra } });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    const corpo = () => JSON.parse(req.postData() || "{}");
    if (u.includes("/functions/v1/comprovante-upload")) {
      const c = corpo(); reg.autorizados.push(c);
      if (c.path.includes("/anuncios/") && reg.falharFoto > 0) { reg.falharFoto--; return json(500, { error: "falha de teste" }); }
      return json(200, { ok: true, bucket: c.bucket, path: c.path, token: "t", tipo: c.tipo });
    }
    if (u.includes("/functions/v1/comprovante-url")) { reg.assinadas.push(corpo().path); return json(200, { ok: true, url: `https://fotos.exemplo.test/${encodeURIComponent(corpo().path)}` }); }
    if (u.includes("/storage/v1/object/public/fotos-itens/")) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
    if (u.includes("/storage/v1/object/fotos-itens/")) {
      if (reg.falharDeposito > 0) { reg.falharDeposito--; return json(500, { statusCode: "500", error: "falha", message: "falha de teste" }); }
      reg.publicas.push(decodeURIComponent(new URL(u).pathname.split("/object/")[1])); return json(200, { Key: "ok" });
    }
    if (u.includes("/storage/v1/object/upload/sign/")) { reg.enviados.push(decodeURIComponent(new URL(u).pathname.split("/upload/sign/")[1])); return json(200, { Key: "ok" }); }
    if (u.includes("/auth/v1/")) return new URL(u).pathname.endsWith("/user") ? json(200, sessao().user) : json(200, {});
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 5, cog, nome_site: "Teste", arroba: "@" + cog, email_mascarado: "t***@exemplo.com" } : rpc[1] === "meu_cog" ? cog : rpc[1] === "is_admin" ? cog === ADMIN : null);
    if (u.includes("/rest/v1/mercari_pedidos")) {
      const q = new URL(u).searchParams, id = q.get("id"), contem = q.get("itens");
      const alvo = id ? pedidos.find(p => `eq.${p.id}` === id) : null;
      if (m === "POST") {
        const linhas = [].concat(corpo());
        // como o banco: `id` e `tem_comprovante` são gerados por ele e não aceitam valor
        if (linhas.some(l => "id" in l || "tem_comprovante" in l)) { reg.recusados++; return json(400, { message: "cannot insert a non-DEFAULT value into column" }); }
        reg.inseridos.push(...linhas);
        if (reg.outraTela && linhas[0].itens[0].separado_de) {   // outra administradora acaba de separar o mesmo pedido
          reg.outraTela = false;
          const original = pedidos.find(p => p.id === linhas[0].itens[0].separado_de);
          pedidos.push(...linhas.map((l, i) => ({ ...JSON.parse(JSON.stringify(l)), id: 50 + i })));
          original.itens = [original.itens[0]];
        }
        const novos = linhas.map((l, i) => ({ created_at: "2026-12-12T06:00:00Z", ...l, id: 100 + reg.inseridos.length + i }));
        pedidos.push(...novos);
        return json(201, novos);
      }
      if (m === "PATCH") {
        if (reg.falharUpdate > 0) { reg.falharUpdate--; return json(500, { message: "falha de teste" }); }
        if (q.get("itens->1") && alvo.itens.length < 2) return json(200, []);
        reg.patches.push(corpo()); Object.assign(alvo, corpo()); return json(200, [{ id: alvo.id }]);
      }
      if (m === "DELETE") {
        const ids = /in\.\((.*)\)/.exec(id)[1].split(",").map(Number); reg.apagados.push(...ids);
        for (const x of ids) pedidos.splice(pedidos.findIndex(p => p.id === x), 1);
        return json(200, []);
      }
      if (contem) { const de = JSON.parse(contem.slice(3))[0].separado_de; return json(200, pedidos.filter(p => p.itens.some(i => i.separado_de === de))); }
      return json(200, objeto ? alvo : pedidos);
    }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}${url}`, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  return { ctx, page, reg, erros };
}
const foto = async (page, sel, i = 0, buffer = PNG, name = "anuncio.png", mimeType = "image/png") => { await page.locator(sel).nth(i).setInputFiles({ name, mimeType, buffer }); await page.waitForTimeout(400); };

// ── joiner: sem foto não envia; com foto, o pedido leva a foto de cada item
{
  const { ctx, page, reg, erros } = await nova({ cog: "ana", url: "/mercari", falharFoto: 1 });
  const enviar = page.locator(".mc-btn-primary");
  const preencher = async (i, jpy) => {
    const c = page.locator(".mc-item-card").nth(i);
    await c.locator('input[type="url"]').fill(`https://jp.mercari.com/item/m2000000000${i}`);
    await c.locator('input[type="number"]').fill(String(jpy));
  };
  await preencher(0, 900);
  await page.getByText("Adicionar outro item").click();
  await preencher(1, 300);
  for (const c of await page.locator(".mc-check-item").all()) await c.click();
  await foto(page, "#mc-f-comp");
  ok(await enviar.isDisabled(), "sem foto do anúncio o botão fica travado, mesmo com todo o resto preenchido");
  ok((await page.locator(".mc-foto-falta").innerText()).includes("1, 2"), "diz em quais itens falta a foto");
  await foto(page, '[data-testid="mc-foto-input"]', 0);
  ok(await enviar.isDisabled() && (await page.locator(".mc-foto-falta").innerText()).includes("item 2"), "uma foto só não basta para dois itens");
  await foto(page, '[data-testid="mc-foto-input"]', 1, Buffer.from("isto não é imagem"), "quebrada.png");
  ok(await enviar.isDisabled() && await page.locator(".mc-item-card").nth(1).locator(".mc-foto-erro").count() === 1, "arquivo que não abre é recusado no próprio item");
  await foto(page, '[data-testid="mc-foto-input"]', 1);
  ok(!(await enviar.isDisabled()) && await page.locator(".mc-foto img").count() === 2, "com as duas fotos o botão libera e mostra as miniaturas");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/1-formulario-celular.png`, fullPage: true });
  await enviar.click(); await page.waitForTimeout(1500);
  ok(reg.inseridos.length === 0 && (await page.locator(".mc-err").innerText()).includes("foto do item 1"), "se o envio de uma foto falha, o pedido não é criado");
  await enviar.click(); await page.locator(".mc-success-card").waitFor({ timeout: 10000 });
  const linhas = reg.inseridos;
  ok(linhas.length === 2 && linhas.every(l => l.itens.length === 1), "dois links viram dois pedidos separados");
  ok(linhas.every(l => /\/mercari-comprovantes\/ana\/anuncios\/\d+-\d-[a-z0-9]+\.jpg$/.test(l.itens[0].foto)), "cada pedido leva a foto do seu item, na pasta da própria joiner");
  ok(linhas[0].comprovante_url === linhas[1].comprovante_url && !!linhas[0].comprovante_url && linhas[0].itens[0].compra === linhas[1].itens[0].compra && linhas[0].itens[0].compra_qtd === 2, "os dois apontam para o mesmo comprovante e sabem que foram pagos juntos");
  ok(reg.autorizados.filter(a => a.path.includes("/anuncios/")).every(a => a.bucket === "mercari-comprovantes" && a.tipo === "image/jpeg"), "a foto sobe como JPEG para o depósito privado");
  ok(reg.enviados.length === 3, "duas fotos e um comprovante enviados (" + reg.enviados.length + ")");
  ok(linhas.map(l => l.valor_jpy_total).join() === "900,300" && linhas.every(l => l.status === "pendente"), "cada um com o seu valor, pendente");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}
// ── joiner: a foto vem sozinha pelo link
{
  const { ctx, page, reg, erros } = await nova({ cog: "ana", url: "/mercari" });
  const card = i => page.locator(".mc-item-card").nth(i);
  const link = async (i, id) => { await card(i).locator('input[type="url"]').fill(id ? `https://jp.mercari.com/item/${id}` : ""); await page.waitForTimeout(600); };
  const fotos = i => card(i).locator(".mc-foto img").count();
  const texto = i => card(i).locator(".mc-foto").innerText();
  const previa = i => card(i).locator(".mc-foto img").getAttribute("src");
  await link(0, "m30000000001");
  ok(await fotos(0) === 1 && (await texto(0)).includes("puxada do link"), "colou o link, a foto apareceu");
  const primeira = await previa(0);
  await link(0, "m30000000002");
  ok(await fotos(0) === 1 && await previa(0) !== primeira && reg.mercari.join() === "m30000000001,m30000000002", "link novo troca a foto");
  await link(0, "");
  ok(await fotos(0) === 0, "apagou o link, a foto que veio dele sai junto");
  await link(0, "m40000000000");
  ok(await fotos(0) === 0 && (await texto(0)).includes("Não consegui puxar"), "anúncio sem foto: avisa e pede o anexo");
  await foto(page, '[data-testid="mc-foto-input"]', 0);
  ok(await fotos(0) === 1 && (await texto(0)).includes("Foto adicionada"), "anexo na mão continua funcionando");
  const naMao = await previa(0), buscas = reg.mercari.length;
  await link(0, "m30000000003");
  ok(await previa(0) === naMao && reg.mercari.length === buscas, "foto escolhida na mão não é substituída pelo link");
  await page.getByText("Adicionar outro item").click();
  await card(1).locator('input[type="url"]').fill("https://jp.mercari.com/item/m39000000001");
  await page.waitForTimeout(300);
  ok((await texto(1)).includes("Puxando a foto") && await page.locator(".mc-foto-falta").count() === 0, "mostra que está puxando");
  await foto(page, '[data-testid="mc-foto-input"]', 1);
  const escolhida = await previa(1); await page.waitForTimeout(1800);
  ok(await previa(1) === escolhida && (await texto(1)).includes("Foto adicionada"), "quem escolhe a foto enquanto a busca demora fica com a própria");
  await page.getByText("Adicionar outro item").click();
  await link(2, "m30000000004");
  await card(2).locator('input[type="number"]').fill("700");
  await card(0).locator(".mc-btn-rm").click(); await card(0).locator(".mc-btn-rm").click();
  ok(await page.locator(".mc-item-card").count() === 1 && await fotos(0) === 1, "tirar outros itens não mexe na foto deste");
  for (const c of await page.locator(".mc-check-item").all()) await c.click();
  await foto(page, "#mc-f-comp");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/9-foto-pelo-link.png`, fullPage: true });
  await page.locator(".mc-btn-primary").click(); await page.locator(".mc-success-card").waitFor({ timeout: 10000 });
  const l = reg.inseridos;
  ok(l.length === 1 && /\/mercari-comprovantes\/ana\/anuncios\/\d+-1-[a-z0-9]+\.jpg$/.test(l[0].itens[0].foto) && reg.autorizados.some(a => a.path === l[0].itens[0].foto.split("/mercari-comprovantes/")[1] && a.tipo === "image/jpeg"),
    "o pedido guarda uma cópia da foto puxada no depósito, como JPEG");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}
// ── joiner: "Meus Pedidos" mostra a foto e o item cancelado
{
  const pedido = pedidoDoPrint(); pedido.itens[2] = { ...pedido.itens[2], cancelado: true }; pedido.valor_jpy_total = 2144; pedido.valor_brl_total = 93.87;
  const { ctx, page, erros } = await nova({ cog: "ana", url: "/mercari", pedidos: [pedido] });
  await page.getByRole("button", { name: /Meus Pedidos/ }).click(); await page.waitForTimeout(1200);
  ok(await page.locator(".mc-pedido-item.cancelado").count() === 1 && await page.locator(".mc-tag-cancelado").count() === 1, "o item cancelado aparece marcado");
  ok(await page.locator(".mc-pedido-item .mc-thumb").count() === 4, "miniatura em quem tem foto; pedido antigo sem foto não quebra");
  ok((await page.locator(".mc-pt-brl").innerText()).includes("93,87"), "total só dos itens que continuam");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/2-meus-pedidos-celular.png`, fullPage: true });
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}
// ── painel: ao abrir, o pedido de 5 links vira 5 pedidos; Storage Mercari
{
  const pedidos = [pedidoDoPrint()];
  const { ctx, page, reg, erros } = await nova({ cog: ADMIN, url: "/admin", tela: { width: 1100, height: 850 }, pedidos });
  ok(reg.inseridos.length === 0, "nada é separado enquanto a aba Mercari não é aberta");
  await page.getByRole("button", { name: /Mercari/ }).first().click(); await page.waitForTimeout(2000);
  await page.getByRole("button", { name: /^aprovado/i }).click(); await page.waitForTimeout(900);
  ok(pedidos.length === 5 && pedidos.every(p => p.itens.length === 1 && p.status === "aprovado"), "o pedido de 5 links vira 5, sozinho, sem clicar em nada");
  ok(Math.abs(pedidos.reduce((s, p) => s + p.valor_brl_total, 0) - 595.55) < 0.001 && reg.recusados === 0 && reg.apagados.length === 0, "a soma não muda e nada é apagado");
  ok(await page.getByRole("button", { name: /Separar/ }).count() === 0 && await page.getByRole("button", { name: /cancelar item/ }).count() === 0, "não sobra botão de separar nem de cancelar item");
  ok((await page.locator(".mc-admin-compra").first().innerText()).includes("595,55"), "cada um mostra o total do comprovante, que foi um só");
  await page.getByRole("button", { name: /Storage Mercari/ }).click(); await page.waitForTimeout(1200);
  ok(await page.getByTestId("mc-storage-card").count() === 4 && await page.locator(".mc-storage-foto img").count() === 4, "Storage Mercari mostra as fotos por link assinado (o item sem foto não entra)");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/4-storage-mercari.png`, fullPage: true });
  await page.locator(".mc-storage-busca").fill("hyunbini");
  ok(await page.getByTestId("mc-storage-card").count() === 2, "busca por nome do item");
  await page.locator(".mc-storage-busca").fill("@ninguem");
  ok(await page.getByTestId("mc-storage-card").count() === 0, "busca sem resultado");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}
// ── painel: separação automática com falha, outra tela ao mesmo tempo e pedido já cancelado
const trio = (id, status) => ({ id, joiner_cog: "ali", joiner_nome: "Ali Teste", status, created_at: `2026-12-1${id % 2}T21:15:00Z`, metodo_pagamento: "pix", id_transacao: null, comprovante_url: publico("ali_1.jpg"), tem_comprovante: true,
  valor_jpy_total: 2923, valor_brl_total: 118.84, itens: [[1480, 58.25], [777, 32.35], [666, 28.24]].map(([valor_jpy, valor_brl], i) => ({ nome: "Photocard felix", link: `https://jp.mercari.com/item/m${id}${i}`, valor_jpy, valor_brl })) });
const abrirMercari = async page => { await page.getByRole("button", { name: /Mercari/ }).first().click(); await page.waitForTimeout(2500); await page.getByRole("button", { name: /^aprovado/i }).click(); await page.waitForTimeout(700); };
{
  const pedidos = [trio(51, "aprovado"), trio(52, "aprovado"), trio(53, "recusado")];
  const { ctx, page, reg, erros } = await nova({ cog: ADMIN, url: "/admin", tela: { width: 1100, height: 850 }, pedidos });
  reg.falharUpdate = 1;
  await abrirMercari(page);
  ok(reg.apagados.length === 2 && pedidos.find(p => p.id === 51).itens.length === 3, "se a gravação de um falha, desfaz o que criou dele: nada duplica");
  ok(pedidos.filter(p => p.itens[0].link.includes("/m52")).length === 3, "e os outros são separados mesmo assim");
  ok((await page.locator(".mc-admin-cancelado").first().innerText()).includes("Não consegui separar 1"), "avisa o que ficou");
  await page.getByRole("button", { name: "Tentar de novo" }).click(); await page.waitForTimeout(2500);
  ok(pedidos.length === 7 && pedidos.filter(p => p.status === "aprovado").length === 6 && pedidos.filter(p => p.status === "aprovado").every(p => p.itens.length === 1), "tentar de novo termina o que faltou");
  ok(pedidos.find(p => p.id === 53).itens.length === 3, "pedido já cancelado fica como está");
  ok(await page.getByRole("button", { name: "Tentar de novo" }).count() === 0, "o aviso some");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/5-separados.png`, fullPage: true });
  await page.once("dialog", d => d.accept());
  await page.getByRole("button", { name: /Cancelar pedido/ }).first().click(); await page.waitForTimeout(900);
  ok(pedidos.filter(p => p.status === "recusado").length === 2 && pedidos.filter(p => p.status === "aprovado").length === 5, "cancelar um não mexe nos outros");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}
{
  const pedidos = [trio(71, "aprovado")];
  const { ctx, page, reg, erros } = await nova({ cog: ADMIN, url: "/admin", tela: { width: 1100, height: 850 }, pedidos });
  reg.outraTela = true;
  await abrirMercari(page);
  ok(pedidos.length === 3 && new Set(pedidos.map(p => p.itens[0].link)).size === 3, "duas telas separando juntas: sobra uma linha por link, sem duplicar");
  ok(reg.apagados.length === 2 && await page.getByTestId("mc-admin-item").count() === 3, "as cópias repetidas saem");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}

// ── painel: anexar a foto em pedidos antigos (sem foto), e a dona do pedido enxergar
{
  const antigo = (id, status) => ({ id, joiner_cog: "ana", joiner_nome: "Ana Teste", status, created_at: `2026-11-0${id - 60}T12:00:00Z`, metodo_pagamento: "pix", id_transacao: "x", comprovante_url: null,
    valor_jpy_total: 1500, valor_brl_total: 60, itens: [{ nome: `Antigo ${id}`, link: `https://jp.mercari.com/item/m${id}`, valor_jpy: 1500, valor_brl: 60 }] });
  const pedidos = [antigo(61, "finalizado"), antigo(62, "recusado"), pedidoDoPrint()];
  const { ctx, page, reg, erros } = await nova({ cog: ADMIN, url: "/admin", tela: { width: 1100, height: 850 }, pedidos });
  await page.getByRole("button", { name: /Mercari/ }).first().click(); await page.waitForTimeout(600);
  await page.getByRole("button", { name: /^todos$/i }).click(); await page.waitForTimeout(700);
  const vazios = page.locator(".mc-espaco-vazio");
  ok(await vazios.count() === 3, "todo item sem foto tem o espaço para anexar (inclusive em pedido cancelado)");
  await page.getByRole("button", { name: /Só sem foto \(3\)/ }).click();
  ok(await page.getByTestId("mc-admin-item").count() === 3, "filtro mostra só os pedidos sem foto");
  const avisos = []; page.on("dialog", d => { avisos.push(d.message()); d.accept(); });
  const antes = reg.patches.length;   // a separação automática já gravou ao abrir
  const anexar = async nome => { await page.getByTestId("mc-admin-item").filter({ hasText: nome }).getByTestId("mc-admin-foto").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: PNG }); await page.waitForTimeout(1200); };
  reg.falharDeposito = 1;
  await anexar("Antigo 61");
  ok(reg.patches.length === antes && avisos.some(a => a.includes("Nada foi alterado")), "se o envio falha, avisa e não grava");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/6-antigos-sem-foto.png`, fullPage: true });
  await anexar("Antigo 61");
  const x = reg.patches[antes];
  ok(x && Object.keys(x).join() === "itens" && /\/object\/public\/fotos-itens\/mercari-anuncios\/61-1-\d+-[a-z0-9]+\.jpg$/.test(x.itens[0].foto), "grava só a foto no item, sem mexer em situação nem valor");
  ok(reg.publicas.length === 1 && reg.publicas[0].startsWith("fotos-itens/mercari-anuncios/61-1-"), "a foto vai para o depósito de fotos de itens");
  ok(await page.getByTestId("mc-admin-item").filter({ hasText: "Antigo 61" }).count() === 0, "com a foto, o pedido sai do filtro");
  await page.getByRole("button", { name: /Mostrando só sem foto \(2\)/ }).click(); await page.waitForTimeout(700);
  const item61 = page.getByTestId("mc-admin-item").filter({ hasText: "Antigo 61" });
  ok(await item61.locator(".mc-thumb img").count() === 1 && (await item61.locator(".mc-espaco-trocar").innerText()).includes("trocar"), "mostra a miniatura e permite trocar");
  await anexar("Antigo 61");
  ok(reg.patches[antes + 1]?.itens[0].foto !== x.itens[0].foto, "trocar grava a foto nova");
  await page.getByRole("button", { name: /Storage Mercari/ }).click(); await page.waitForTimeout(900);
  ok(await page.getByTestId("mc-storage-card").count() === 5, "a foto anexada entra no Storage Mercari");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();

  const joiner = await nova({ cog: "ana", url: "/mercari", pedidos: [pedidos[0]] });
  await joiner.page.getByRole("button", { name: /Meus Pedidos/ }).click(); await joiner.page.waitForTimeout(1200);
  ok(await joiner.page.locator(".mc-pedido-item .mc-thumb img").count() === 1 && joiner.reg.assinadas.length === 0, "a dona do pedido vê a foto anexada em Meus Pedidos");
  ok(await joiner.page.locator('[data-testid="mc-admin-foto"]').count() === 0, "e não tem botão de anexar nem trocar");
  if (FOTOS) await joiner.page.screenshot({ path: `${FOTOS}/7-joiner-ve-a-foto.png` });
  await joiner.ctx.close();
}

// ── joiner: Meu Storage (individual, no celular)
{
  const um = (id, status, nome, foto) => ({ id, joiner_cog: "ana", joiner_nome: "Ana Teste", status, created_at: `2026-12-0${id - 80}T12:00:00Z`, valor_jpy_total: 900, valor_brl_total: 36.88,
    itens: [{ nome, link: `https://jp.mercari.com/item/m${id}`, valor_jpy: 900, valor_brl: 36.88, ...(foto ? { foto: publico(`ana/anuncios/${id}.jpg`) } : {}) }] });
  const meus = [um(81, "finalizado", "Comprado com foto", true), um(82, "finalizado", "Comprado sem foto", false), um(83, "recusado", "Cancelado", true), um(84, "aprovado", "Aprovado com foto", true)];
  const { ctx, page, reg, erros } = await nova({ cog: "ana", url: "/mercari", pedidos: meus });
  await page.getByRole("button", { name: /Meu Storage/ }).click(); await page.waitForTimeout(1200);
  const cartoes = page.getByTestId("mc-meu-storage-card");
  ok(await cartoes.count() === 3 && !(await page.locator(".mc-storage-grade").innerText()).includes("Cancelado"), "mostra os itens dela, sem os cancelados");
  ok(await page.locator(".mc-storage-foto img").count() === 2 && await page.locator(".mc-storage-semfoto").count() === 1, "com foto aparece a imagem; sem foto, o aviso");
  ok((await cartoes.filter({ hasText: "Comprado com foto" }).innerText()).includes("comprado") && (await cartoes.first().innerText()).includes("Aprovado com foto"), "diz a situação, mais novos primeiro");
  ok(await page.locator('[data-testid="mc-admin-foto"]').count() === 0 && reg.patches.length === 0, "só para ver: nada de anexar ou gravar");
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "as quatro abas cabem na tela do celular");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/8-meu-storage.png` });
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
  const vazio = await nova({ cog: "ana", url: "/mercari", pedidos: [] });
  await vazio.page.getByRole("button", { name: /Meu Storage/ }).click(); await vazio.page.waitForTimeout(900);
  ok((await vazio.page.locator(".mc-pedidos-empty").innerText()).includes("vazio"), "sem pedidos, explica que está vazio");
  await vazio.ctx.close();
}

// ── painel: pedidos que vieram do antiSETS aparecem com a etiqueta e podem ser filtrados
{
  const um = (id, nome, extra = {}) => ({ id, joiner_cog: "ana", joiner_nome: "Ana Teste", status: "pendente", created_at: `2026-12-1${id - 90}T12:00:00Z`, metodo_pagamento: "pix", id_transacao: "x", comprovante_url: null, valor_jpy_total: 1000, valor_brl_total: 43.86,
    itens: [{ nome, link: `https://jp.mercari.com/item/m${id}`, valor_jpy: 1000, valor_brl: 43.86, foto: publico(`ana/anuncios/${id}.jpg`), ...extra }] });
  const pedidos = [um(91, "antiSETS · CLAIM TESTE", { antiset: "3841a6e7-0000-4000-8000-000000000001" }), um(92, "Pedido comum"), um(93, "antiSETS · OUTRO SET", { antiset: "3841a6e7-0000-4000-8000-000000000002" })];
  const { ctx, page, erros } = await nova({ cog: ADMIN, url: "/admin", tela: { width: 1100, height: 850 }, pedidos });   // (o servidor de teste é o de desenvolvimento, que roda os efeitos 2x e volta ao início; no site publicado /admin/mercari abre direto na aba)
  await page.getByRole("button", { name: /Mercari/ }).first().click();
  await page.getByTestId("mc-admin-item").first().waitFor({ timeout: 10000 });
  ok(await page.getByTestId("mc-admin-item").count() === 3 && await page.getByTestId("mc-admin-tag-antiset").count() === 2, "no painel do Mercari os pedidos do antiSETS aparecem com a etiqueta (2 de 3)");
  ok(/antiSETS · CLAIM TESTE/.test(await page.getByTestId("mc-admin-item").filter({ has: page.locator("text=antiSETS · CLAIM TESTE") }).innerText()), "e o nome do item deixa claro de qual set veio");
  const filtro = page.getByTestId("mc-admin-filtro-antiset");
  ok(/Só antiSETS \(2\)/.test(await filtro.innerText()), `o botão do filtro mostra quantos são (${await filtro.innerText()})`);
  await filtro.click();
  ok(await page.getByTestId("mc-admin-item").count() === 2 && !(await page.locator("body").innerText()).includes("Pedido comum"), "o filtro mostra só os pedidos do antiSETS");
  await filtro.click();
  ok(await page.getByTestId("mc-admin-item").count() === 3, "desligar o filtro traz todos de volta");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
