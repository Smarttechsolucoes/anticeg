// Teste de navegador: na página /antiresgate, unidades IGUAIS viram um cartão só ("N disponíveis"); a claim é de UMA unidade e, se ela acabou de sair, tenta a próxima do grupo.
// Cobre também a administração (tirar 1 unidade / tirar todas, inclusive falha no meio) e os preços exatamente como na planilha (desconto automático desligado). API SIMULADA (Playwright): NÃO toca no Supabase real.
// Uso: node tests/antiresgate-agrupar.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5201, REF = "ghjfsmwwcfpfvrouyrka";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const ANA = { id: 7, cog: "ana", nome: "Ana Souza", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const DONA = { cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true, ativacao_liberada: true, twitter: "@nandaverseo_c", email: "dona@exemplo.com" };
const CAPA = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const u = (id, ceg, nome, valor, extra = {}) => ({ id, ceg, nome_do_item: nome, valor_item: valor, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado", ...extra });
// 3 chaveiros IGUAIS (31,32,33) + 1 chaveiro com PREÇO diferente (34: não agrupa) + 1 item único (40) + 2 iguais em outra CEG com frete (50,51)
const TODOS = [
  u(31, "CEG A", "SKZOO KEYRING", 50), u(32, "CEG A", "SKZOO KEYRING", 50), u(33, "CEG A", "SKZOO KEYRING", 50),
  u(34, "CEG A", "SKZOO KEYRING", 60),
  u(40, "CEG B", "HAN PHOTOCARD", 30),
  u(50, "CEG C", "KNAPSACK", 100, { frete_inter: 10, taxa_rf: 5 }), u(51, "CEG C", "KNAPSACK", 100, { frete_inter: 10, taxa_rf: 5 }),
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// cen: { admin, claims: ["ok"|"conflito"|"bloqueada"...] (uma resposta por POST em claims, nessa ordem), tirarFalha: nº da chamada de antiresgate_tirar (1ª, 2ª...) que falha }
async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  await ctx.clock.setFixedTime(new Date("2026-12-10T22:50:00Z")); // depois da ordem dos claims (10/12 19h10–19h30): todos os botões liberados
  const uid = cen.admin ? "00000000-0000-0000-0000-0000000000aa" : "00000000-0000-0000-0000-000000000007";
  const email = cen.admin ? DONA.email : ANA.email;
  await ctx.addInitScript(([usr, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(usr));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [cen.admin ? DONA : ANA, REF, sessaoDe(uid, email)]);
  const ocultos = new Set();
  const respostas = [...(cen.claims || [])];
  const reg = { claims: [], tirar: [], patches: [], deletes: [] };
  await ctx.route("**/*", async route => {
    const req = route.request(), url0 = req.url(), m = req.method();
    if (url0.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (!url0.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    if (url0.includes("/auth/v1/")) { const p = new URL(url0).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessaoDe(uid, email).user) : json(200, {}); }
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(url0);
    if (rpc) {
      const n = rpc[1];
      if (n === "antiresgate_itens") return json(200, TODOS.filter(i => !ocultos.has(i.id)));
      if (n === "antiresgate_tirados") return json(200, TODOS.filter(i => ocultos.has(i.id)));
      if (n === "antiresgate_tirar") {
        const corpo = JSON.parse(req.postData() || "{}"); reg.tirar.push(corpo);
        if (cen.tirarFalha && reg.tirar.length === cen.tirarFalha) return json(400, { code: "P0002", message: "item não encontrado ou não é um item \"disponível\"" });
        if (corpo.p_tirar) ocultos.add(Number(corpo.p_id)); else ocultos.delete(Number(corpo.p_id));
        return json(200, true);
      }
      if (n === "is_admin") return json(200, !!cen.admin);
      if (n === "meu_estado_conta") return json(200, cen.admin
        ? { vinculada: true, concluido: true, joiner_id: 1, cog: DONA.cog, nome_site: "Dona", arroba: DONA.twitter, email_mascarado: "d***@exemplo.com" }
        : { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" });
      if (n === "meus_dados") return json(200, cen.admin ? DONA : { cog: "ana", nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email });
      if (n === "meu_cog") return json(200, cen.admin ? DONA.cog : "ana");
      return json(200, null);
    }
    const url = new URL(url0), tabela = url.pathname.split("/").pop();
    if (tabela === "claims" && m === "POST") {
      const corpo = JSON.parse(req.postData() || "[]")[0]; reg.claims.push(corpo);
      const r = respostas.shift() || "ok";
      if (r === "conflito") return json(409, { code: "23505", message: 'duplicate key value violates unique constraint "claims_antiresgate_um_por_item"', details: null, hint: null });
      if (r === "bloqueada") return json(400, { code: "P0001", message: "ANTIRESGATE_BLOQUEADA: conta bloqueada por pagamentos em atraso", details: null, hint: null });
      // a unidade "foi levada": sai da lista do banco
      if (r === "ok") ocultos.add(Number(corpo.masterlist_id));
      return json(201, [{ id: 900 + reg.claims.length }]);
    }
    if (m === "PATCH") { reg.patches.push({ tabela }); return json(200, [{ id: 1 }]); }
    if (m === "DELETE") { reg.deletes.push({ tabela }); return json(200, []); }
    if (tabela === "item_fotos") return json(200, [...new Map(TODOS.map(i => [`${i.ceg}||${i.nome_do_item}`, { ceg: i.ceg, nome_do_item: i.nome_do_item, foto_url: CAPA, ordem: -1 }])).values()], { "content-range": "*/0" });
    if (tabela === "masterlist") return json(200, [], { "content-range": "*/0" });
    if (tabela === "joiners") return json(200, objeto ? { bloqueado: false } : [], { "content-range": "*/0" });
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  const dialogos = []; let aceitar = true;
  page.on("dialog", d => { dialogos.push(d.message()); aceitar ? d.accept() : d.dismiss(); });
  return { ctx, page, erros, reg, dialogos, decidir: v => { aceitar = v; } };
}
const cartoes = page => page.locator("[data-testid=lojinha-item]");
const nomesNaGrade = page => cartoes(page).evaluateAll(l => l.map(x => x.querySelector("div[style*='-webkit-box']")?.textContent || ""));
const cartao = (page, nome, preco) => cartoes(page).filter({ hasText: nome }).filter({ hasText: preco || "" });
const qtdDe = async c => (await c.getByTestId("antiresgate-qtd").count()) ? (await c.getByTestId("antiresgate-qtd").innerText()).trim() : null;
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const corpoDe = page => page.locator("body").innerText();
const abrir = async page => { await page.goto(`http://localhost:${PORTA}/antiresgate`, { waitUntil: "networkidle" }); await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {}); await page.waitForTimeout(300); };
// escritas que não sejam o registro de último acesso da própria conta
const gravouAlgoAlemDe = reg => reg.patches.filter(x => x.tabela !== "joiners").length + reg.deletes.length;

// ── 1) a grade agrupa só o que é IGUAL ──────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({});
  await abrir(page);
  const nomes = await nomesNaGrade(page);
  ok(nomes.length === 4, `7 unidades viram 4 cartões (${nomes.length}): ${nomes.join(" | ")}`);
  const chaveiros = cartoes(page).filter({ hasText: "SKZOO KEYRING" });
  ok(await chaveiros.count() === 2, "o chaveiro de preço diferente (R$60) NÃO é agrupado com os de R$50: são 2 cartões");
  const qtds = []; for (let i = 0; i < await chaveiros.count(); i++) qtds.push(await qtdDe(chaveiros.nth(i)));
  ok(qtds.filter(Boolean).length === 1 && /3 disponíveis/.test(qtds.filter(Boolean)[0]), `um dos chaveiros mostra "3 disponíveis" e o de R$60 não mostra nada (${JSON.stringify(qtds)})`);
  ok(await qtdDe(cartao(page, "HAN PHOTOCARD")) === null, "item único não mostra selo de quantidade");
  ok(/2 disponíveis/.test(await qtdDe(cartao(page, "KNAPSACK"))), "KNAPSACK (2 iguais, com frete e taxa) mostra '2 disponíveis'");
  const corpo = await corpoDe(page);
  ok(/R\$\s*115,00/.test(corpo) && /R\$\s*50,00/.test(corpo) && /R\$\s*60,00/.test(corpo) && /R\$\s*30,00/.test(corpo), "preços exatamente como na planilha (sem desconto automático): KNAPSACK 100+10+5 → R$115,00; chaveiros R$50,00 e R$60,00; HAN R$30,00");
  ok(!/R\$\s*95,00/.test(corpo) && !/R\$\s*40,00/.test(corpo) && !/R\$\s*48,00/.test(corpo) && !/R\$\s*24,00/.test(corpo) && !/% OFF/.test(corpo), "nenhum preço com 20% a menos e nenhuma etiqueta '% OFF'");
  ok(await semRolagemLateral(page), "no celular (390px) sem rolagem lateral");
  if (FOTOS) { await cartoes(page).first().scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -90)); await page.screenshot({ path: `${FOTOS}/antiresgate-agrupado.png` }); }
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

// ── 2) claim: leva UMA unidade (a de menor id), o cartão passa de 3 para 2 e a página não dá erro ──────────────────────
{
  const { ctx, page, erros, reg } = await nova({ claims: ["ok"] });
  await abrir(page);
  const c = cartao(page, "SKZOO KEYRING", "3 disponíveis");
  await c.getByRole("button", { name: "Dar claim →" }).click();
  ok(/3 unidades disponíveis · seu claim é de 1 unidade/.test(await page.getByTestId("antiresgate-confirmacao-qtd").innerText()), "a confirmação explica: 3 unidades disponíveis, o claim é de 1");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antiresgate-agrupado-confirmar.png` });
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(reg.claims.length === 1 && reg.claims[0].masterlist_id === 31 && reg.claims[0].origem === "antiresgate" && reg.claims[0].status === "pendente" && reg.claims[0].joiner_cog === "ana", "uma única claim, da unidade de menor id (31), origem 'antiresgate', pendente, em nome dela");
  ok(Number(reg.claims[0].valor) === 50, `valor enviado = R$50,00 (o valor da planilha, sem desconto) (${reg.claims[0].valor})`);
  ok(/Pedido enviado!/.test(await corpoDe(page)), "aviso de pedido enviado");
  ok(/2 disponíveis/.test(await qtdDe(cartao(page, "SKZOO KEYRING", "2 disponíveis"))), "o cartão passa a mostrar '2 disponíveis'");
  ok(!/Alguém chegou primeiro|Erro ao enviar/.test(await corpoDe(page)), "nenhuma mensagem de erro na página");
  ok(gravouAlgoAlemDe(reg) === 0, "nada além da claim é gravado (a masterlist não é tocada)");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 3) a 1ª unidade acabou de sair (alguém chegou primeiro): tenta a 2ª SEM mostrar erro ─────────────────────────────────
{
  const { ctx, page, erros, reg } = await nova({ claims: ["conflito", "ok"] });
  await abrir(page);
  await cartao(page, "SKZOO KEYRING", "3 disponíveis").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(500);
  ok(reg.claims.map(x => x.masterlist_id).join(",") === "31,32", `tentou a 31 (conflito) e depois a 32 (${reg.claims.map(x => x.masterlist_id).join(",")})`);
  const corpo = await corpoDe(page);
  ok(/Pedido enviado!/.test(corpo) && !/Alguém chegou primeiro/.test(corpo), "deu certo na 2ª unidade, sem aviso de erro para ela");
  ok(await cartoes(page).filter({ hasText: "SKZOO KEYRING" }).count() === 2 && (await cartoes(page).filter({ hasText: "SKZOO KEYRING" }).getByTestId("antiresgate-qtd").count()) === 0, "sobrou 1 unidade de R$50 (sem selo de quantidade) + a de R$60: as unidades 31 e 32 saíram da grade");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 4) TODAS as unidades acabaram de sair: mensagem clara e o cartão some ─────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova({ claims: ["conflito", "conflito", "conflito"] });
  await abrir(page);
  await cartao(page, "SKZOO KEYRING", "3 disponíveis").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(600);
  ok(reg.claims.map(x => x.masterlist_id).join(",") === "31,32,33", "tentou as 3 unidades, uma de cada vez");
  const corpo = await corpoDe(page);
  ok(/Alguém chegou primeiro: as unidades deste item acabaram de ser resgatadas/.test(corpo) && !/Pedido enviado!/.test(corpo), "mostra 'Alguém chegou primeiro…' (nenhuma claim foi criada)");
  ok(await cartoes(page).filter({ hasText: "SKZOO KEYRING" }).count() === 1, "o cartão das 3 unidades some; sobra só o chaveiro de R$60");
  await ctx.close();
}

// ── 5) conta bloqueada: para na 1ª tentativa (não insiste nas outras) e o cartão continua com 3 ───────────────────────────
{
  const { ctx, page, reg } = await nova({ claims: ["bloqueada"] });
  await abrir(page);
  await cartao(page, "SKZOO KEYRING", "3 disponíveis").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(reg.claims.length === 1, "conta bloqueada: só 1 tentativa (não percorre as outras unidades)");
  ok(/conta está bloqueada/.test(await corpoDe(page)) && /3 disponíveis/.test(await qtdDe(cartao(page, "SKZOO KEYRING", "3 disponíveis"))), "mensagem de conta bloqueada e o cartão continua com 3 disponíveis");
  await ctx.close();
}

// ── 6) item único (sem grupo) continua igual: uma claim, sai da grade ───────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova({ claims: ["ok"] });
  await abrir(page);
  await cartao(page, "HAN PHOTOCARD").getByRole("button", { name: "Dar claim →" }).click();
  ok(await page.getByTestId("antiresgate-confirmacao-qtd").count() === 0, "item único: a confirmação não fala de quantidade");
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(reg.claims.length === 1 && reg.claims[0].masterlist_id === 40, "uma claim da unidade 40");
  ok(!(await nomesNaGrade(page)).some(n => /HAN PHOTOCARD/.test(n)), "o item sai da grade");
  await ctx.close();
}

// ── 7) administração: tirar 1 unidade, tirar todas, e falha no meio ──────────────────────────────────────────────────
{
  const { ctx, page, erros, reg, dialogos, decidir } = await nova({ admin: true });
  await abrir(page);
  const c = () => cartao(page, "SKZOO KEYRING", "disponíveis");
  ok(await c().getByTestId("antiresgate-tirar-uma").count() === 1 && /tirar as 3/.test(await c().getByTestId("antiresgate-tirar").innerText()), "cartão agrupado tem '🗑 tirar 1 unidade' e '🗑 tirar as 3'");
  ok(await cartao(page, "HAN PHOTOCARD").getByTestId("antiresgate-tirar-uma").count() === 0 && /tirar da lista/.test(await cartao(page, "HAN PHOTOCARD").getByTestId("antiresgate-tirar").innerText()), "item único segue com '🗑 tirar da lista' só");
  // cancelar
  decidir(false); await c().getByTestId("antiresgate-tirar-uma").click(); await page.waitForTimeout(200);
  ok(reg.tirar.length === 0 && /Tirar "SKZOO KEYRING"/.test(dialogos.at(-1)), "cancelando a confirmação, nada é chamado");
  // tirar 1 unidade
  decidir(true); await c().getByTestId("antiresgate-tirar-uma").click(); await page.waitForTimeout(400);
  ok(reg.tirar.length === 1 && reg.tirar[0].p_id === 31 && reg.tirar[0].p_tirar === true, "tirar 1 unidade chama a função só para a unidade 31");
  ok(/2 disponíveis/.test(await qtdDe(c())), "o cartão passa a '2 disponíveis'");
  // tirar as 2 restantes
  await c().getByTestId("antiresgate-tirar").click(); await page.waitForTimeout(500);
  ok(/as 2 unidades de "SKZOO KEYRING"/.test(dialogos.at(-1)), "a confirmação diz 'as 2 unidades de …'");
  ok(reg.tirar.slice(1).map(x => x.p_id).join(",") === "32,33", "tirar todas chama a função uma vez por unidade (32 e 33)");
  ok(/Tirados da lista \(3\)/.test(await page.getByTestId("antiresgate-tirados-toggle").innerText()), "'Tirados da lista' passa a ter as 3 unidades (cada uma pode ser devolvida)");
  ok(gravouAlgoAlemDe(reg) === 0, "nenhuma linha é alterada direto pela página (só a função do banco)");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}
{
  // falha na 2ª chamada ao tirar as 2 unidades do KNAPSACK: avisa quantas saíram e as outras continuam na lista
  const { ctx, page, reg } = await nova({ admin: true, tirarFalha: 2 });
  await abrir(page);
  await cartao(page, "KNAPSACK").getByTestId("antiresgate-tirar").click(); await page.waitForTimeout(500);
  ok(reg.tirar.length === 2, "parou na falha (2 chamadas: a 1ª deu certo, a 2ª falhou)");
  const corpo = await corpoDe(page);
  ok(/Tirei 1 de 2 unidades; parei porque deu erro/.test(corpo), "avisa 'Tirei 1 de 2 unidades; parei porque deu erro…'");
  const k = cartao(page, "KNAPSACK");
  ok(await k.count() === 1 && await qtdDe(k) === null, "sobrou 1 unidade do KNAPSACK na lista (sem selo de quantidade)");
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DO AGRUPAMENTO PASSARAM");
process.exit(falhas ? 1 : 0);
