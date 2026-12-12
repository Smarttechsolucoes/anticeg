// Caixinha Mercari no navegador: foto do anúncio obrigatória, cancelar/reativar um item e Storage Mercari.
// API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado. Uso: node tests/mercari-fotos.e2e.mjs [pasta-para-fotos]
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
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
  const reg = { autorizados: [], enviados: [], inseridos: [], patches: [], apagados: [], recusados: 0, falharFoto, falharUpdate: 0, publicas: [], assinadas: [], falharDeposito: 0 };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    if (u.startsWith("https://fotos.exemplo.test/")) return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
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
        const novos = linhas.map((l, i) => ({ created_at: "2026-12-12T06:00:00Z", ...l, id: 100 + reg.inseridos.length + i }));
        pedidos.push(...novos);
        return json(201, novos);
      }
      if (m === "PATCH") {
        if (reg.falharUpdate > 0) { reg.falharUpdate--; return json(500, { message: "falha de teste" }); }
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
// ── painel: cancelar um item, reativar, Storage Mercari
{
  const pedidos = [pedidoDoPrint()];
  const { ctx, page, reg, erros } = await nova({ cog: ADMIN, url: "/admin", tela: { width: 1100, height: 850 }, pedidos });
  await page.getByRole("button", { name: /Mercari/ }).first().click(); await page.waitForTimeout(600);
  await page.getByRole("button", { name: /^aprovado/i }).click(); await page.waitForTimeout(900);
  const itens = page.getByTestId("mc-admin-item");
  ok(await itens.count() === 5, "o painel lista os 5 itens do pedido");
  page.once("dialog", d => d.dismiss());
  await itens.nth(2).getByRole("button", { name: /cancelar item/ }).click(); await page.waitForTimeout(500);
  ok(reg.patches.length === 0, "desistir na confirmação não grava nada");
  page.once("dialog", d => d.accept());
  await itens.nth(2).getByRole("button", { name: /cancelar item/ }).click(); await page.waitForTimeout(1000);
  const x = reg.patches[0];
  ok(x && x.itens[2].cancelado === true && x.itens.filter(i => i.cancelado).length === 1 && x.status === undefined, "cancela só o item 3; o pedido continua aprovado");
  ok(x.valor_jpy_total === 2144 && x.valor_brl_total === 93.87, "total recalculado: ¥2.144 / R$ 93,87");
  const aviso = await page.locator(".mc-admin-cancelado").innerText();
  ok(aviso.includes("501,68") && aviso.includes("devolução"), "mostra quanto saiu e lembra da devolução");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/3-painel-item-cancelado.png`, fullPage: true });
  page.once("dialog", d => d.accept());
  await itens.nth(2).getByRole("button", { name: /reativar/ }).click(); await page.waitForTimeout(1000);
  ok(reg.patches[1]?.valor_brl_total === 595.55 && !reg.patches[1].itens[2].cancelado, "reativar volta ao total original");
  await page.getByRole("button", { name: /Storage Mercari/ }).click(); await page.waitForTimeout(1200);
  ok(await page.getByTestId("mc-storage-card").count() === 4, "Storage Mercari mostra as fotos (o item sem foto não entra)");
  ok(await page.locator(".mc-storage-foto img").count() === 4, "as fotos abrem por link assinado");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/4-storage-mercari.png`, fullPage: true });
  await page.locator(".mc-storage-busca").fill("hyunbini");
  ok(await page.getByTestId("mc-storage-card").count() === 2, "busca por nome do item");
  await page.locator(".mc-storage-busca").fill("@ninguem");
  ok(await page.getByTestId("mc-storage-card").count() === 0, "busca sem resultado");
  // cancelar todos os itens, um a um, cancela o pedido
  await page.getByRole("button", { name: "Pedidos", exact: true }).click(); await page.waitForTimeout(500);
  for (let i = 0; i < 5; i++) { page.once("dialog", d => d.accept()); await itens.nth(i).getByRole("button", { name: /cancelar item/ }).click(); await page.waitForTimeout(700); }
  ok(pedidos[0].status === "recusado" && reg.patches.at(-1).status === "recusado", "cancelado o último item, o pedido inteiro fica recusado");
  ok(!erros.length, "sem erro de página " + erros.join(" | "));
  await ctx.close();
}

// ── painel: separar um pedido agrupado em um por link
{
  const trio = (id, status) => ({ id, joiner_cog: "ali", joiner_nome: "Ali Teste", status, created_at: `2026-12-1${id % 2}T21:15:00Z`, metodo_pagamento: "pix", id_transacao: null, comprovante_url: publico("ali_1.jpg"), tem_comprovante: true,
    valor_jpy_total: 2923, valor_brl_total: 118.84, itens: [[1480, 58.25], [777, 32.35], [666, 28.24]].map(([valor_jpy, valor_brl], i) => ({ nome: "Photocard felix", link: `https://jp.mercari.com/item/m${id}${i}`, valor_jpy, valor_brl })) });
  const pedidos = [trio(51, "aprovado"), trio(52, "aprovado")];
  const { ctx, page, reg, erros } = await nova({ cog: ADMIN, url: "/admin", tela: { width: 1100, height: 850 }, pedidos });
  await page.getByRole("button", { name: /Mercari/ }).first().click(); await page.waitForTimeout(600);
  await page.getByRole("button", { name: /^aprovado/i }).click(); await page.waitForTimeout(700);
  const umDeles = () => page.getByRole("button", { name: "✂ Separar em 3 pedidos" }).first();
  page.once("dialog", d => d.dismiss());
  await umDeles().click(); await page.waitForTimeout(500);
  ok(reg.inseridos.length === 0 && reg.patches.length === 0, "desistir não separa nada");
  reg.falharUpdate = 1;
  const avisos = []; page.on("dialog", d => { avisos.push(d.message()); d.accept(); });
  await umDeles().click(); await page.waitForTimeout(1500);
  ok(reg.apagados.length === 2 && pedidos.length === 2 && pedidos.every(p => p.itens.length === 3), "se a gravação falha no meio, desfaz e nada duplica");
  ok(avisos.some(a => a.includes("Não consegui separar")), "e avisa");
  await page.getByRole("button", { name: /Separar os 2 pedidos agrupados/ }).click(); await page.waitForTimeout(2500);
  ok(reg.recusados === 0, "não tenta copiar colunas que são do banco");
  ok(pedidos.length === 6 && pedidos.every(p => p.itens.length === 1 && p.status === "aprovado"), "2 pedidos de 3 links viram 6 pedidos, todos ainda aprovados");
  ok(Math.abs(pedidos.reduce((s, p) => s + p.valor_brl_total, 0) - 237.68) < 0.001, "a soma dos valores não muda");
  ok(await page.getByTestId("mc-admin-item").count() === 6 && await page.getByRole("button", { name: /cancelar item/ }).count() === 0, "seis cartões, cada um com os botões do próprio pedido");
  ok((await page.locator(".mc-admin-compra").first().innerText()).includes("118,84"), "mostra o total do comprovante, que foi um só");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/5-separados.png`, fullPage: true });
  await page.getByRole("button", { name: /Cancelar pedido/ }).first().click(); await page.waitForTimeout(900);
  ok(pedidos.filter(p => p.status === "recusado").length === 1 && pedidos.filter(p => p.status === "aprovado").length === 5, "cancelar um não mexe nos outros");
  await page.getByRole("button", { name: /^recusado/i }).click(); await page.waitForTimeout(500);
  ok((await page.locator(".mc-admin-cancelado").innerText()).includes("devolução"), "o cancelado lembra da devolução");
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
  ok(await page.getByTestId("mc-admin-item").count() === 7, "filtro mostra só os pedidos com item sem foto");
  const avisos = []; page.on("dialog", d => { avisos.push(d.message()); d.accept(); });
  const anexar = async nome => { await page.getByTestId("mc-admin-item").filter({ hasText: nome }).getByTestId("mc-admin-foto").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: PNG }); await page.waitForTimeout(1200); };
  reg.falharDeposito = 1;
  await anexar("Antigo 61");
  ok(reg.patches.length === 0 && avisos.some(a => a.includes("Nada foi alterado")), "se o envio falha, avisa e não grava");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/6-antigos-sem-foto.png`, fullPage: true });
  await anexar("Antigo 61");
  const x = reg.patches[0];
  ok(x && Object.keys(x).join() === "itens" && /\/object\/public\/fotos-itens\/mercari-anuncios\/61-1-\d+-[a-z0-9]+\.jpg$/.test(x.itens[0].foto), "grava só a foto no item, sem mexer em situação nem valor");
  ok(reg.publicas.length === 1 && reg.publicas[0].startsWith("fotos-itens/mercari-anuncios/61-1-"), "a foto vai para o depósito de fotos de itens");
  ok(await page.getByTestId("mc-admin-item").filter({ hasText: "Antigo 61" }).count() === 0, "com a foto, o pedido sai do filtro");
  await page.getByRole("button", { name: /Mostrando só sem foto \(2\)/ }).click(); await page.waitForTimeout(700);
  const item61 = page.getByTestId("mc-admin-item").filter({ hasText: "Antigo 61" });
  ok(await item61.locator(".mc-thumb img").count() === 1 && (await item61.locator(".mc-espaco-trocar").innerText()).includes("trocar"), "mostra a miniatura e permite trocar");
  await anexar("Antigo 61");
  ok(reg.patches[1]?.itens[0].foto !== x.itens[0].foto, "trocar grava a foto nova");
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

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
