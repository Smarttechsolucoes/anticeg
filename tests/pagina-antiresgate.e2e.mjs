// Teste de navegador da página AVULSA /antiresgate (fora da Lojinha). API SIMULADA (Playwright): NÃO toca no Supabase real.
// Uso: node tests/pagina-antiresgate.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5196, REF = "ghjfsmwwcfpfvrouyrka";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const ANA = { id: 7, cog: "ana", nome: "Ana Souza", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };

// vitrine da ANTICEG (na_loja = true): NÃO pode aparecer na página; o que a função do ANTIRESGATE devolve: é o que aparece
const LOJA = [{ id: 1, ceg: "CEG VITRINE", nome_do_item: "ITEM DA VITRINE UM", valor_item: 50, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "No Brasil" }];
const RESGATE = [
  { id: 21, ceg: "CEG A", nome_do_item: "FELIX PHOTOCARD RESGATE", valor_item: 40, frete_inter: 5, taxa_rf: 2, info_adicionais: "sem POB", status: "No Brasil" },
  { id: 22, ceg: "CEG B", nome_do_item: "HAN PHOTOCARD RESGATE", valor_item: 30, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
  { id: 23, ceg: "CEG B", nome_do_item: "SKZOO KEYRING RESGATE", valor_item: 25, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
  { id: 24, ceg: "CEG B", nome_do_item: "ITEM SO COM FRETE", valor_item: 0, frete_inter: 6, taxa_rf: 0, info_adicionais: null, status: "Comprado" },   // sem valor de item: não tem o que descontar
];
// claims dela já existentes: uma do ANTIRESGATE e uma da ANTICEG (só a primeira pode aparecer em "Meus claims" da página)
const MEUS_CLAIMS = [
  { id: 801, ceg: "CEG Z", nome_do_item: "ITEM JA RESGATADO POR ELA", valor: 10, status: "pendente", vencimento: "2026-12-25", created_at: "2026-12-08T10:00:00Z", origem: "antiresgate" },
  { id: 802, ceg: "CEG Y", nome_do_item: "ITEM DA ANTICEG ANTIGO", valor: 12, status: "aprovado", vencimento: "2026-11-25", created_at: "2026-11-01T10:00:00Z", origem: null },
];

// a página só mostra itens que já têm foto de capa (item_fotos, ordem -1): aqui todos os itens têm
const CAPA = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// cen: { semSql, semConta, respostas: [ 'ok' | 'conflito' | 'bloqueada' ] }
async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  await ctx.clock.setFixedTime(new Date("2026-12-10T22:35:00Z")); // depois da ordem dos claims (10/12 19h10–19h30): todos os botões liberados
  const uid = "00000000-0000-0000-0000-000000000007", email = ANA.email;
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessaoDe(uid, email)]);
  const reg = { posts: [], patches: [], rpc: [], masterlistBuscas: [] };
  const respostas = [...(cen.respostas || [])];
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url(), m = req.method();
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessaoDe(uid, email).user) : json(200, {}); }
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (rpc) {
      const n = rpc[1]; reg.rpc.push(n);
      if (n === "antiresgate_itens") return cen.semSql ? json(404, { code: "PGRST202", message: "Could not find the function public.antiresgate_itens without parameters in the schema cache" }) : json(200, RESGATE);
      if (n === "is_admin") return json(200, false);
      if (n === "meu_estado_conta") return json(200, cen.semConta
        ? { vinculada: false, concluido: false }
        : { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" });
      if (n === "meus_dados") return json(200, { cog: "ana", nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email });
      if (n === "meu_cog") return json(200, "ana");
      return json(200, null);
    }
    const url = new URL(u), tabela = url.pathname.split("/").pop(), busca = decodeURIComponent(url.search);
    if (tabela === "claims" && m === "POST") {
      const corpo = JSON.parse(req.postData() || "[]"); reg.posts.push(corpo[0]);
      const r = respostas.shift() || "ok";
      if (r === "conflito") return json(409, { code: "23505", message: 'duplicate key value violates unique constraint "claims_antiresgate_um_por_item"', details: null, hint: null });
      if (r === "bloqueada") return json(400, { code: "P0001", message: "ANTIRESGATE_BLOQUEADA: conta bloqueada por pagamentos em atraso", details: null, hint: null });
      return json(201, [{ id: 900 + reg.posts.length }]);
    }
    if (m === "PATCH") { reg.patches.push({ tabela, busca, corpo: JSON.parse(req.postData() || "{}") }); return json(200, [{ id: 1 }]); }
    if (tabela === "item_fotos") return json(200, RESGATE.map(i => ({ ceg: i.ceg, nome_do_item: i.nome_do_item, foto_url: CAPA, ordem: -1 })), { "content-range": "*/0" });
    if (tabela === "masterlist") {
      reg.masterlistBuscas.push(busca);
      if (/na_loja=eq\.true/.test(busca)) return json(200, LOJA, { "content-range": "*/0" });
      return json(200, [], { "content-range": "*/0" });
    }
    if (tabela === "claims") return json(200, /origem/.test(busca) ? MEUS_CLAIMS : MEUS_CLAIMS.map(({ origem, ...c }) => c), { "content-range": "*/0" });
    if (tabela === "joiners") return json(200, objeto ? { bloqueado: false } : [], { "content-range": "*/0" });
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  return { ctx, page, erros, reg };
}
const nomesNaGrade = page => page.locator("[data-testid=lojinha-item]").evaluateAll(l => l.map(x => x.querySelector("div[style*='-webkit-box']")?.textContent || ""));
const cartao = (page, nome) => page.locator("[data-testid=lojinha-item]").filter({ hasText: nome });
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const corpoDe = page => page.locator("body").innerText();

// ── 1) conta ativa: a página, as regras e os itens do ANTIRESGATE ────────────────────────────────────────────────────
{
  const { ctx, page, erros, reg } = await nova({ respostas: ["ok", "conflito", "bloqueada"] });
  await page.goto(`http://localhost:${PORTA}/antiresgate`, { waitUntil: "networkidle" });
  await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {});
  ok(await page.getByTestId("antiresgate-cabecalho").count() === 1 && /ANTIRESGATE/.test(await page.getByTestId("antiresgate-cabecalho").innerText()), "a página /antiresgate abre com o título ANTIRESGATE");
  ok(await page.locator("[data-testid^=lojinha-sub-]").count() === 0, "sem subabas da Lojinha (nada de ANTIJOINERS/Histórico/ANTICEG na página)");
  let corpo = await corpoDe(page);
  ok(!/Itens extras de sets fechados/.test(corpo) && !/ANTIJOINERS/.test(corpo), "sem o texto da Lojinha");
  ok(await page.getByTestId("site-topbar").count() === 1, "mantém a barra do topo do site");
  const regras = await page.getByTestId("antiresgate-regras").innerText();
  ok(/não têm dono/.test(regras) && !/vitrine da ANTICEG/.test(regras) && /LEIA ANTES DE FAZER CLAIM/.test(regras) && /A claim fica em análise até a aprovação da admin\./.test(regras) && /Aceito cartão com juros\./.test(regras) && /Repasse dos itens apenas após pagamento\./.test(regras), "texto de abertura (sem citar a vitrine da ANTICEG) e as regras da claim aparecem");
  ok(/Ao marcar sua claim você está ciente da compra do item/.test(regras), "o aviso vermelho da claim aparece");
  let nomes = await nomesNaGrade(page);
  ok(nomes.join("|") === "ITEM SO COM FRETE|SKZOO KEYRING RESGATE|HAN PHOTOCARD RESGATE|FELIX PHOTOCARD RESGATE", `grade com os 4 itens do ANTIRESGATE, mais novos primeiro (${nomes.join(" | ")})`);

  // desconto de 20% (só exibição): aviso no alto, preço cheio riscado, etiqueta e preço novo
  const aviso = await page.getByTestId("antiresgate-desconto-aviso").innerText();
  ok(/20% DE DESCONTO EM TODOS OS ITENS/.test(aviso) && /frete e taxa/.test(aviso), "aviso no alto: 20% de desconto em todos os itens (frete e taxa à parte)");
  const felix = cartao(page, "FELIX PHOTOCARD RESGATE");
  ok(/47,00/.test(await felix.getByTestId("antiresgate-preco-cheio").innerText()) && await felix.getByTestId("antiresgate-preco-cheio").evaluate(e => getComputedStyle(e).textDecorationLine) === "line-through", "FELIX: preço cheio (R$ 47,00 = 40 + 5 + 2) aparece riscado");
  ok(/20% OFF/.test(await felix.getByTestId("antiresgate-selo-desconto").innerText()), "FELIX: etiqueta 20% OFF");
  ok(/39,00/.test(await felix.getByTestId("antiresgate-preco-novo").innerText()), "FELIX: preço novo R$ 39,00 (item 40 − 20% = 32, + frete 5 + taxa 2)");
  ok(/24,00/.test(await cartao(page, "HAN PHOTOCARD RESGATE").getByTestId("antiresgate-preco-novo").innerText()) && /20,00/.test(await cartao(page, "SKZOO KEYRING RESGATE").getByTestId("antiresgate-preco-novo").innerText()), "HAN (30 → 24,00) e SKZOO (25 → 20,00) com o preço novo");
  const semValor = cartao(page, "ITEM SO COM FRETE");
  ok(await semValor.getByTestId("antiresgate-selo-desconto").count() === 0 && /6,00/.test(await semValor.innerText()), "item sem valor de item (só frete): sem etiqueta e sem preço riscado, mostra R$ 6,00");
  ok(!/ITEM DA VITRINE UM/.test(await corpoDe(page)) && !reg.masterlistBuscas.some(b => /na_loja=eq\.true/.test(b)), "a vitrine da ANTICEG não é buscada nem aparece");
  ok(new URL(page.url()).pathname === "/antiresgate", "o endereço continua /antiresgate");
  const meus = await corpoDe(page);
  ok(/ITEM JA RESGATADO POR ELA/.test(meus) && !/ITEM DA ANTICEG ANTIGO/.test(meus), "'Meus claims' mostra só a claim dela do ANTIRESGATE");
  ok(/R\$10,00/.test(meus), "claim antiga em 'Meus claims' continua com o valor gravado (R$ 10,00), sem desconto aplicado por cima");
  ok(await semRolagemLateral(page), "no celular (390px) sem rolagem lateral");
  if (FOTOS) { await page.screenshot({ path: `${FOTOS}/pagina-antiresgate-celular.png`, fullPage: true }); await cartao(page, "SKZOO KEYRING RESGATE").scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -120)); await page.screenshot({ path: `${FOTOS}/pagina-antiresgate-grade.png` }); }

  // filtro de CEG
  await page.getByRole("button", { name: "CEG B", exact: true }).click();
  nomes = await nomesNaGrade(page);
  ok(nomes.length === 3 && nomes.every(n => /HAN|SKZOO|FRETE/.test(n)), "filtro de CEG funciona (CEG B → 3 itens)");
  await page.getByRole("button", { name: "Todas", exact: true }).click();

  // ordenar por preço usa o preço já com desconto
  await page.getByRole("button", { name: "↑ preço" }).click();
  nomes = await nomesNaGrade(page);
  ok(nomes.join("|") === "ITEM SO COM FRETE|SKZOO KEYRING RESGATE|HAN PHOTOCARD RESGATE|FELIX PHOTOCARD RESGATE", `ordenar por preço (com desconto): 6 → 20 → 24 → 39 (${nomes.join(" | ")})`);
  await page.getByRole("button", { name: "↓ novidade" }).click();

  // claim que dá certo
  await cartao(page, "FELIX PHOTOCARD RESGATE").getByRole("button", { name: "Dar claim →" }).click();
  ok(await page.getByTestId("antiresgate-selo").count() === 1 && /ciente da compra do item/.test(await page.getByTestId("antiresgate-aviso-compra").innerText()), "a confirmação mostra o selo ANTIRESGATE e o aviso de compra");
  const conf = await page.getByTestId("antiresgate-confirmacao-preco").innerText();
  ok(/47,00/.test(conf) && /20% OFF/.test(conf) && /39,00/.test(conf), "a confirmação mostra o total JÁ com desconto (R$ 39,00), com o cheio riscado (R$ 47,00) e a etiqueta");
  ok(/R\$40,00 → R\$32,00/.test(conf) && /frete e taxa sem desconto/.test(conf), "a confirmação explica: 20% no valor do item (40 → 32) e frete/taxa sem desconto");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/pagina-antiresgate-confirmar.png` });
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  const p1 = reg.posts.at(-1);
  ok(p1 && p1.origem === "antiresgate" && p1.masterlist_id === 21 && p1.joiner_cog === "ana" && p1.status === "pendente" && Number(p1.valor) === 39 && /^\d{4}-\d{2}-\d{2}$/.test(p1.vencimento || ""), "a claim vai para claims com origem 'antiresgate', o item, a joiner, 'pendente', o valor e o vencimento");
  ok(!reg.patches.some(p => p.tabela === "masterlist"), "a claim NÃO mexe na masterlist (quem trava é o banco)");
  corpo = await corpoDe(page);
  ok(/Pedido enviado!/.test(corpo) && !(await nomesNaGrade(page)).some(n => /FELIX/.test(n)), "aviso de pedido enviado e o item sai da grade");
  ok(new URL(page.url()).pathname === "/antiresgate", "depois da claim o endereço continua /antiresgate");

  // alguém chegou primeiro
  await cartao(page, "HAN PHOTOCARD RESGATE").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(/Alguém chegou primeiro/.test(await corpoDe(page)) && !(await nomesNaGrade(page)).some(n => /HAN/.test(n)), "trava do banco (duplicate key): avisa que alguém chegou primeiro e tira o item da grade");

  // conta bloqueada
  await cartao(page, "SKZOO KEYRING RESGATE").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(/conta está bloqueada/.test(await corpoDe(page)) && (await nomesNaGrade(page)).some(n => /SKZOO KEYRING/.test(n)), "recusa por bloqueio: mensagem de conta bloqueada e o item continua na grade");
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

// ── 2) endereço com barra no fim abre igual ──────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova();
  await page.goto(`http://localhost:${PORTA}/antiresgate/`, { waitUntil: "networkidle" });
  await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {});
  ok((await nomesNaGrade(page)).length === 4, "/antiresgate/ (com barra no fim) abre a mesma página");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 2b) endereço em MAIÚSCULAS (link colado assim no grupo) abre igual ─────────────────────────────────────────────────
for (const caminho of ["/ANTIRESGATE", "/Antiresgate/"]) {
  const { ctx, page, erros } = await nova();
  await page.goto(`http://localhost:${PORTA}${caminho}`, { waitUntil: "networkidle" });
  await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {});
  ok((await nomesNaGrade(page)).length === 4 && await page.getByTestId("antiresgate-cabecalho").count() === 1, `${caminho} abre a mesma página do ANTIRESGATE`);
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 3) conta sem vínculo/ativação: não vê itens nem consegue claim ───────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova({ semConta: true });
  await page.goto(`http://localhost:${PORTA}/antiresgate`, { waitUntil: "networkidle" }); await page.waitForTimeout(400);
  ok(await page.getByTestId("exige-conta").count() === 1 && await page.locator("[data-testid=lojinha-item]").count() === 0, "sem conta ativada: pede para entrar na conta e não mostra item nenhum");
  ok(!reg.rpc.includes("antiresgate_itens"), "sem conta ativada a lista do ANTIRESGATE nem é pedida ao banco");
  await ctx.close();
}

// ── 4) sem a função no banco (SQL desfeito): mensagem simples, sem quebrar ───────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ semSql: true });
  await page.goto(`http://localhost:${PORTA}/antiresgate`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
  const corpo = await corpoDe(page);
  ok(/Nada para resgatar no momento/.test(corpo) && await page.locator("[data-testid=lojinha-item]").count() === 0 && !/ITEM DA VITRINE UM/.test(corpo), "sem a função no banco: 'Nada para resgatar no momento.' e nenhuma vitrine no lugar");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 5) a Lojinha continua sem ANTICEG/ANTIRESGATE ───────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova();
  await page.goto(`http://localhost:${PORTA}/disponiveis/antiresgate`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
  const abas = await page.locator("[data-testid^=lojinha-sub-]").evaluateAll(l => l.map(x => x.dataset.testid.replace("lojinha-sub-", "")));
  ok(abas.join(",") === "repasses,historico" && new URL(page.url()).pathname === "/disponiveis/antijoiner", "dentro da Lojinha segue só ANTIJOINERS e Histórico (o endereço antigo /disponiveis/antiresgate cai em ANTIJOINERS)");
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DA PÁGINA /antiresgate PASSARAM");
process.exit(falhas ? 1 : 0);
