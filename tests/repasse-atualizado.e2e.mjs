// Teste de navegador do formulário de REPASSE (Perfil › Repasse), com a API simulada (Playwright). Não toca no Supabase real.
// Garante que a lista de itens vem do banco sempre que a aba abre, quando a pessoa volta para a página e depois de cada envio.
// Uso:
//   VITE_JOINERS_AUTH=true npx vite --port 5197 --strictPort
// depois `node tests/repasse-atualizado.e2e.mjs`.
import { chromium } from "playwright";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5197;
const LINHA_COMPLETA = { id: 1, cog: "ana", nome: "Ana Fictícia", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", cpf: "000.000.000-01", rua: "Rua Falsa", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "00000000-0000-0000-0000-000000000002", email: "ana@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600, marca: "assinatura-joiner" })}.${Buffer.from("assinatura-valida").toString("base64url")}`;
const tokens = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-j" });
const sessao = () => ({ ...tokens(), user: { id: "00000000-0000-0000-0000-000000000002", aud: "authenticated", role: "authenticated", email: "ana@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });
function logada(h) { try { return JSON.parse(Buffer.from(String(h).replace(/^Bearer\s+/i, "").split(".")[1], "base64url").toString()).marca === "assinatura-joiner"; } catch { return false; } }

const item = (id, nome, status = "Comprado", extra = {}) => ({ id, ceg: "CEG FICTICIA", nome_do_item: nome, status, pago_item: true, pago_frete: false, pago_rf: false, valor_item: 50, frete_inter: 10, taxa_rf: 0, ...extra });

// "banco" simulado: o teste muda este objeto e a tela precisa acompanhar
const banco = { itens: [], repassos: [], falhaItens: false, leituras: { masterlist: 0, repassos: 0, joiners: 0 }, inserts: [] };

async function nova() {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1100, height: 1000 } });
  await ctx.addInitScript(() => { localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1"); sessionStorage.setItem("anticeg_ativacao_dispensada", "1"); });
  await ctx.route("**/*", route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, headers = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers });
    if (u.includes("/functions/v1/login-joiner")) { const c = JSON.parse(req.postData() || "{}"); return c.senha === "senha-boa-123" ? json(200, tokens()) : json(401, { error: "@ ou senha incorretos." }); }
    if (u.includes("supabase.co/auth/v1/")) {
      const p = new URL(u).pathname.replace("/auth/v1", "");
      if (p === "/user") return json(200, sessao().user);
      if (p === "/logout") return route.fulfill({ status: 204, body: "" });
      return json(200, {});
    }
    if (u.includes("/rest/v1/rpc/")) {
      const nome = new URL(u).pathname.split("/").pop();
      if (nome === "meu_cog") return json(200, logada(req.headers()["authorization"] || "") ? "ana" : null);
      if (nome === "meus_dados") return json(200, logada(req.headers()["authorization"] || "") ? LINHA_COMPLETA : null);
      return json(200, null);
    }
    if (u.includes("/functions/v1/comprovante-upload")) return json(200, { ok: true, path: "repassos/ana/1.png", token: "t", tipo: "image/png" });
    if (u.includes("supabase.co/storage/v1/")) return json(200, { Key: "comprovantes/repassos/ana/1.png", Id: "x" });
    if (u.includes("supabase.co/rest/v1/")) {
      const url = new URL(u), tabela = url.pathname.split("/").pop();
      const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
      if (m === "POST" && tabela === "repassos") {
        const linhas = JSON.parse(req.postData() || "[]"); banco.inserts.push(...linhas);
        const novas = linhas.map((l, k) => ({ id: 9000 + banco.repassos.length + k, created_at: new Date().toISOString(), status: "pendente", tem_comprovante: true, ...l, comprovacao_url: undefined }));
        banco.repassos.push(...novas);
        return json(201, novas);
      }
      if (m !== "GET") return json(200, []);
      if (tabela === "masterlist" && url.search.includes("cog=eq.")) {
        if (url.search.includes("or=")) return json(200, [], { "content-range": "*/0" });   // pendências de pagamento: nada
        banco.leituras.masterlist++;
        if (banco.falhaItens) return json(500, { message: "falha simulada" });
        return json(200, banco.itens, { "content-range": `0-${banco.itens.length}/${banco.itens.length}` });
      }
      if (tabela === "repassos") { banco.leituras.repassos++; return json(200, banco.repassos, { "content-range": `0-${banco.repassos.length}/${banco.repassos.length}` }); }
      if (tabela === "joiners_publico") { banco.leituras.joiners++; return json(200, [{ cog: "bia", nome_site: "Bia Fictícia", twitter: "@bia" }, { cog: "ana", nome_site: "Ana", twitter: "@ana" }]); }
      return route.fulfill({ status: 200, contentType: "application/json", body: objeto ? "{}" : "[]", headers: { "content-range": "*/0" } });
    }
    return route.fulfill({ status: 204, body: "" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  return { browser, page, erros };
}
const corpo = page => page.locator("body").innerText();
const nomesNaLista = async page => (await page.locator("button", { hasText: /CEG FICTICIA/ }).allInnerTexts()).map(t => t.split("\n")[0].trim());
const atualizar = async page => { await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); }); await page.waitForTimeout(700); };

{
  banco.itens = [item(1, "ITEM A"), item(2, "ITEM B ENVIADO", "Enviado Nacional"), item(3, "ITEM C", "Envio Liberado"), item(4, "ITEM D CANCELADO", "Cancelado")];
  banco.repassos = [{ id: 1, item_id: 3, status: "pendente", created_at: "2026-12-01T10:00:00Z", joiner_cog: "ana", nome_do_item: "ITEM C", ceg: "CEG FICTICIA", item_status: "Envio Liberado" }];
  const { browser, page, erros } = await nova();
  await page.goto(`http://localhost:${PORTA}/`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
  await page.getByPlaceholder("@ da rede social ou e-mail").fill("ana@exemplo.com"); await page.getByPlaceholder("senha", { exact: true }).fill("senha-boa-123");
  await page.getByRole("button", { name: /ENTRAR/ }).first().click(); await page.waitForTimeout(1500);
  await page.goto(`http://localhost:${PORTA}/perfil/repasse`, { waitUntil: "networkidle" }); await page.waitForTimeout(1500);
  ok(/item\(ns\) a repassar/i.test(await corpo(page)), "a aba Repasse abre");

  let lista = await nomesNaLista(page);
  ok(lista.some(n => n.includes("ITEM A")) && lista.some(n => n.includes("ITEM C")), "mostra os itens que podem ser repassados");
  ok(!lista.some(n => n.includes("ITEM B")) && !lista.some(n => n.includes("ITEM D")), "não mostra item já enviado nem cancelado");
  const itemC = page.locator("button", { hasText: "ITEM C" }).first();
  ok((await itemC.innerText()).includes("repasse em análise") && await itemC.isDisabled(), "item que já tem repasse pendente aparece 'em análise' e não pode ser escolhido de novo");

  // o banco muda e a pessoa NÃO recarrega a página: ao voltar para a página, a lista acompanha
  banco.itens = [item(1, "ITEM A", "Enviado Nacional"), item(3, "ITEM C", "Envio Liberado"), item(5, "ITEM E NOVO")];
  banco.repassos = [];
  const antes = banco.leituras.masterlist;
  await atualizar(page);
  lista = await nomesNaLista(page);
  ok(banco.leituras.masterlist > antes, "ao voltar para a página, a lista é lida de novo do banco");
  ok(!lista.some(n => n.includes("ITEM A")) && lista.some(n => n.includes("ITEM E NOVO")), "item novo aparece e o que foi enviado some, sem recarregar a página");
  ok(!(await page.locator("button", { hasText: "ITEM C" }).first().isDisabled()), "repasse que saiu de 'pendente' libera o item de novo");

  // seleção que deixa de existir: sai da seleção e a pessoa é avisada
  await page.locator("button", { hasText: "ITEM E NOVO" }).first().click();
  ok((await page.locator("button", { hasText: "ITEM E NOVO" }).first().innerText()).includes("✓"), "escolher um item marca o item");
  banco.itens = [item(3, "ITEM C", "Envio Liberado")];
  await atualizar(page);
  ok((await corpo(page)).includes("1 item que você tinha escolhido não está mais disponível") && !(await nomesNaLista(page)).some(n => n.includes("ITEM E NOVO")), "item escolhido que saiu da lista: some da seleção e a pessoa é avisada");

  // sair da aba e voltar: lê de novo; nunca mostra a lista velha
  banco.itens = [item(3, "ITEM C", "Envio Liberado"), item(6, "ITEM F")];
  const l0 = banco.leituras.masterlist;
  await page.locator(".admin-sidebar-item", { hasText: /Dados|Pagamentos/ }).first().click(); await page.waitForTimeout(500);
  await page.locator(".admin-sidebar-item", { hasText: /Repasse/ }).first().click(); await page.waitForTimeout(1200);
  ok(banco.leituras.masterlist > l0 && (await nomesNaLista(page)).some(n => n.includes("ITEM F")), "sair da aba e voltar lê o banco de novo e mostra o item novo");

  // falha ao ler: avisa e dá a chance de tentar de novo
  banco.falhaItens = true; await atualizar(page);
  ok((await corpo(page)).includes("Não foi possível atualizar a lista"), "se a leitura falhar, avisa em vez de mostrar silenciosamente uma lista velha");
  banco.falhaItens = false;
  await page.getByRole("button", { name: /tentar de novo/ }).click(); await page.waitForTimeout(800);
  ok(!(await corpo(page)).includes("Não foi possível atualizar a lista") && (await nomesNaLista(page)).some(n => n.includes("ITEM F")), "'tentar de novo' recarrega a lista");

  // envio: depois de enviar, o item já aparece 'em análise' na lista (sem recarregar a página)
  banco.itens = [item(3, "ITEM C", "Envio Liberado"), item(6, "ITEM F")]; banco.repassos = []; await atualizar(page);
  await page.locator("button", { hasText: "ITEM F" }).first().click();
  await page.getByPlaceholder("Buscar joiner por nome ou @...").fill("bia"); await page.waitForTimeout(500);
  await page.getByText("Bia Fictícia").first().click();
  await page.getByRole("button", { name: "Sim", exact: true }).click();
  await page.locator("input[type=file]").first().setInputFiles({ name: "print.png", mimeType: "image/png", buffer: Buffer.from("89504e470d0a1a0a", "hex") });
  await page.getByText(/Estou ciente de que o item será enviado/).first().click();
  const enviar = page.getByRole("button", { name: /enviar repasse|registrar repasse|enviar solicita/i }).first();
  if (await enviar.count()) { await enviar.click(); await page.waitForTimeout(1500); }
  if (process.env.DEPURAR) console.log("DEPURAR:", (await corpo(page)).split("\n").filter(l => /erro|enviando|enviado|recibo/i.test(l)).join(" / "), "| desabilitado:", await enviar.isDisabled().catch(() => "sem botão"));
  ok(banco.inserts.length === 1 && banco.inserts[0].item_id === 6, "o envio grava o repasse do item escolhido" + (banco.inserts.length ? "" : " (formulário não chegou ao envio no teste)"));
  if (banco.inserts.length) {
    await page.getByRole("button", { name: /Novo repasse/ }).click(); await page.waitForTimeout(800);
    const itemF = page.locator("button", { hasText: "ITEM F" }).first();
    ok((await itemF.innerText()).includes("repasse em análise") && await itemF.isDisabled(), "depois de enviar, o item já aparece 'em análise' (sem recarregar) e não dá para pedir o mesmo repasse duas vezes");
    ok(!(await corpo(page)).includes("não está mais disponível"), "o próprio envio não gera o aviso de 'item saiu da lista'");
  }
  ok(erros.length === 0, "nenhum erro de JavaScript" + (erros.length ? ": " + erros[0] : ""));
  await browser.close();
}
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo");
process.exit(falhas ? 1 : 0);
