// Teste de navegador do aviso de pagamentos em atraso e do "Reportar erro: já paguei". API SIMULADA (Playwright): NÃO toca no Supabase real, nada é enviado.
// Uso: node tests/aviso-pendencias.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";
import { multaDoItem, temDescontoMulta } from "../src/multa.js";
import { brl } from "../src/avisoPendenciasPuro.js";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000005";
const ANA = { id: 5, cog: "ana", nome: "Ana Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const item = (id, nome, extra) => ({ id, cog: "ana", nome: "Ana", id_linha: `TESTE-${id}`, ceg: "CEG DE TESTE", nome_do_item: nome, status: "Comprado", valor_item: 40, frete_inter: 10, taxa_rf: 0, pago_item: false, pago_frete: false, pago_rf: false, venc_item: "2026-10-31", venc_frete: "2026-11-10", venc_rf: null, ...extra });
const ITENS = [item(1, "Card de teste A"), item(2, "Card de teste B", { frete_inter: 0 })];
const PRAZO = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);
const CONFIG = JSON.stringify({ ativo: true, prazo: PRAZO, ate: "2026-11-15", itens: ["1:item", "1:frete", "2:item"] });

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 } });
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao()]);
  const reg = { insert: [], upload: [], put: 0, email: [], escritas: [] };
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    if (m !== "GET" && m !== "OPTIONS" && m !== "HEAD" && u.includes("/rest/v1/") && !u.includes("/rpc/")) reg.escritas.push(`${m} ${new URL(u).pathname.split("/").pop()}`);
    if (u.includes("/functions/v1/comprovante-upload")) { const c = JSON.parse(req.postData() || "{}"); reg.upload.push(c); return cen.uploadErro ? json(400, { error: "arquivo não permitido" }) : json(200, { ok: true, bucket: c.bucket, path: c.path, token: "tok", tipo: "image/png" }); }
    if (u.includes("/functions/v1/email-evento")) { reg.email.push(JSON.parse(req.postData() || "{}")); return json(200, { ok: true }); }
    if (u.includes("/storage/v1/object/upload/sign")) { reg.put++; return json(200, { Key: "comprovantes/x" }); }
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc) return json(200, rpc[1] === "meu_estado_conta" ? { vinculada: true, concluido: true, joiner_id: 5, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" } : rpc[1] === "meu_cog" ? "ana" : rpc[1] === "is_admin" ? false : null);
    if (u.includes("/rest/v1/config") && u.includes("key=eq.aviso_pendencias")) { const l = cen.desligado ? [] : [{ value: CONFIG }]; return json(200, objeto ? l[0] ?? null : l); }
    if (u.includes("/rest/v1/masterlist")) return json(200, cen.itens || ITENS, { "content-range": "0-1/2" });
    if (u.includes("/rest/v1/pagamento_demandas")) {
      if (m === "POST") { const corpo = JSON.parse(req.postData() || "[]"); reg.insert.push(Array.isArray(corpo) ? corpo[0] : corpo); return cen.insertErro ? json(400, { message: "falha" }) : json(201, objeto ? { id: 55 } : [{ id: 55 }]); }
      return json(200, cen.demandas || []);
    }
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}/masterlist`, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
  return { ctx, page, reg, erros };
}
const reportar = page => page.getByRole("button", { name: "Reportar erro: já paguei" }).click();
const enviar = page => page.getByRole("button", { name: "Enviar para análise" }).click();
const marcar = (page, nome, parte) => page.locator(".avp-marcar", { hasText: nome }).filter({ hasText: parte }).locator("input").check();
const erroTexto = page => page.locator(".avp-erro").innerText();

{
  const { ctx, page, erros } = await nova({ desligado: true });
  ok(await page.locator(".avp-faixa").count() === 0 && await page.locator(".avp-janela").count() === 0, "aviso desligado: nada aparece");
  ok(!erros.length, "sem erro de página (desligado)"); await ctx.close();
}
{
  const { ctx, page, reg, erros } = await nova();
  ok(await page.locator(".avp-janela").count() === 1, "aviso ligado: a janela abre");
  ok((await page.locator(".avp-janela").innerText()).includes("+55 11 94506-4480"), "mostra o contato da STAFF NATH");
  ok(await page.getByRole("link", { name: "+55 11 94506-4480" }).getAttribute("href") === "https://wa.me/5511945064480", "link do WhatsApp correto");
  await reportar(page);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/reportar-celular.png` });
  await enviar(page); ok(/Marque/.test(await erroTexto(page)), "sem marcar nada não envia");
  await marcar(page, "Card de teste A", "Frete");
  await enviar(page); ok(/comprovante ou/.test(await erroTexto(page)), "sem comprovante nem código não envia");
  ok(reg.insert.length === 0, "nada foi gravado até aqui");
  await page.locator(".avp-janela input[type=file]").setInputFiles({ name: "pix.png", mimeType: "image/png", buffer: PNG });
  await page.locator(".avp-janela input[type=date]").fill("2026-11-09");
  if (FOTOS) { await page.locator(".avp-form .avp-rolagem").evaluate(e => (e.scrollTop = e.scrollHeight)); await page.screenshot({ path: `${FOTOS}/reportar-fim-celular.png` }); }
  await enviar(page); await page.locator(".avp-sucesso").waitFor({ timeout: 8000 });
  ok(reg.upload.length === 1 && reg.upload[0].bucket === "comprovantes" && /^ana\/\d+\.png$/.test(reg.upload[0].path) && reg.put === 1, "arquivo enviado para a pasta da própria pessoa");
  const d = reg.insert[0] || {};
  ok(reg.insert.length === 1 && d.joiner_cog === "ana" && d.valor_total === 10 && d.itens.length === 1 && d.itens[0].frete_inter === 10 && d.itens[0].valor_item === 0 && d.itens[0].multa === 0, "registra só a parte marcada, sem multa");
  ok(!("status" in d) && /comprovantes\/ana\//.test(d.comprovante_url) && d.obs.startsWith("JÁ PAGUEI") && d.obs.includes("09/11/2026"), "vai como comprovante em análise, com anexo e data");
  for (let n = 0; n < 50 && !reg.email.length; n++) await page.waitForTimeout(100);   // o pedido do e-mail sai sem esperar resposta
  ok(reg.email.length === 1 && reg.email[0].evento === "comprovante_recebido" && reg.email[0].demanda_id === 55, "pede a mesma confirmação de comprovante de hoje");
  ok(reg.escritas.filter(e => /masterlist|multas/.test(e)).length === 0, "não marca pagamento nem mexe na masterlist");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/reportar-enviado-celular.png` });
  await page.getByRole("button", { name: "Ver o que ainda falta" }).click();
  const resto = await page.locator(".avp-lista").innerText();
  const itemA = page.locator(".avp-item", { hasText: "Card de teste A" });
  ok(await itemA.locator(".avp-parte", { hasText: "Frete" }).count() === 0 && await itemA.locator(".avp-parte", { hasText: "Item" }).count() === 1 && resto.includes("Card de teste B"), "só a parte reportada sai do aviso; o resto continua");
  ok(!erros.length, "sem erro de página (envio com arquivo) " + erros.join(" | ")); await ctx.close();
}
{
  const { ctx, page, reg } = await nova();
  await reportar(page); await marcar(page, "Card de teste A", "Item"); await marcar(page, "Card de teste A", "Frete"); await marcar(page, "Card de teste B", "Item");
  await page.getByLabel("Sem o arquivo? Código ou ID da transação").fill("E2E-123");
  await enviar(page); await page.locator(".avp-sucesso").waitFor({ timeout: 8000 });
  const d = reg.insert[0] || {};
  ok(reg.upload.length === 0 && d.comprovante_url === null && d.valor_total === 90 && d.obs.includes("E2E-123"), "só com o código da transação também envia");
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  ok(await page.locator(".avp-janela").count() === 0 && await page.locator(".avp-faixa").count() === 0, "com tudo em análise, o aviso some");
  await ctx.close();
}
for (const [cen, texto, nomeCaso] of [[{ uploadErro: true }, /Erro ao enviar o arquivo/, "falha no arquivo"], [{ insertErro: true }, /Não foi possível registrar/, "falha ao registrar"]]) {
  const { ctx, page, reg } = await nova(cen);
  await reportar(page); await marcar(page, "Card de teste B", "Item");
  await page.locator(".avp-janela input[type=file]").setInputFiles({ name: "pix.png", mimeType: "image/png", buffer: PNG });
  await enviar(page); await page.locator(".avp-erro").waitFor({ timeout: 15000 });
  ok(texto.test(await erroTexto(page)) && await page.locator(".avp-sucesso").count() === 0 && reg.email.length === 0, `${nomeCaso}: mostra o erro e não finge sucesso`);
  if (cen.uploadErro) ok(reg.insert.length === 0, "falha no arquivo: nada é registrado");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ tela: { width: 1280, height: 900 } });
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/aviso-real-computador.png` });
  await reportar(page);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/reportar-computador.png` });
  await ctx.close();
}

// desconto de 50% na multa (vale até 10/12/2026): o aviso e a tela de pagamento têm de mostrar o MESMO valor
if (temDescontoMulta("2026-10-31")) {
  const esperado = ITENS.reduce((s, i) => s + i.valor_item + i.frete_inter + multaDoItem(i, i.venc_item) + (i.frete_inter ? multaDoItem(i, i.venc_frete) : 0), 0);
  const { ctx, page, erros } = await nova({ tela: { width: 390, height: 844 } });
  const janela = await page.locator(".avp-janela").innerText();
  ok(janela.includes("50% de desconto na multa") && janela.includes("abandonados"), "aviso mostra o desconto e o abandono depois do prazo");
  ok(janela.includes("sem devolução do que já foi pago") && janela.includes("mantém o item"), "aviso diz que o já pago não é devolvido e que quem regulariza fica com o item");
  ok(janela.includes("48 horas após a recusa"), "aviso explica o comprovante em análise e as 48 horas");
  ok(janela.includes(brl(esperado)), `total do aviso com desconto: ${brl(esperado)}`);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/desconto-aviso-celular.png` });
  await page.getByRole("button", { name: "Pagar agora" }).click();
  await page.getByText("Total em aberto").waitFor({ timeout: 10000 });
  const tela = await page.locator("body").innerText();
  ok(tela.includes("50% de desconto na multa"), "tela de pagamento avisa do desconto");
  const caixa = await page.getByText("Total em aberto").locator("xpath=../..").innerText();   // só o quadro do total: a faixa do aviso não pode contar
  ok(caixa.replace(/\s/g, "").includes(brl(esperado).replace(/\s/g, "")), "tela de pagamento cobra o mesmo total do aviso");
  if (FOTOS) { await page.getByText("Total em aberto").scrollIntoViewIfNeeded(); await page.screenshot({ path: `${FOTOS}/desconto-pagamento-celular.png`, fullPage: true }); }
  ok(!erros.length, "sem erro de página (desconto) " + erros.join(" | "));
  await ctx.close();
}

// dois itens IGUAIS, um já pago por comprovante aprovado: o outro tem de aparecer no formulário de pagamento
{
  const iguais = [item(1, "Card repetido", { pago_item: true, pago_frete: true }), item(2, "Card repetido")];
  const aprovada = { id: 9, status: "pago", created_at: "2026-11-01T12:00:00Z", valor_total: 50, itens: [{ id: 1, ceg: "CEG DE TESTE", nome_do_item: "Card repetido", valor_item: 40, frete_inter: 10, taxa_rf: 0 }] };
  const { ctx, page, erros } = await nova({ itens: iguais, demandas: [aprovada] });
  await page.getByRole("button", { name: "Pagar agora" }).click();
  await page.getByText("Total em aberto").waitFor({ timeout: 10000 });
  const caixa = await page.getByText("Total em aberto").locator("xpath=../..").innerText();
  const total = 50 + multaDoItem(iguais[1], "2026-10-31") + multaDoItem(iguais[1], "2026-11-10");
  ok(caixa.replace(/\s/g, "").includes(brl(total).replace(/\s/g, "")), `unidade igual ainda não paga aparece para pagar: ${brl(total)}`);
  ok(!erros.length, "sem erro de página (itens iguais) " + erros.join(" | "));
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `${falhas} FALHA(S)` : "tudo certo");
process.exit(falhas ? 1 : 0);
