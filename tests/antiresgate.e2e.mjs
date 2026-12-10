// ATENÇÃO (10/12/2026): as partes 1 e 2 deste teste só valem com LOJINHA_VITRINE_ATIVA = true em src/App.jsx (as subabas ANTICEG e ANTIRESGATE estão desligadas da tela). Com a constante em false, rode tests/lojinha-sem-vitrine.e2e.mjs. A parte 3 (painel › Loja) não depende da constante.
// Teste de navegador do ANTIRESGATE (Lojinha › /disponiveis/antiresgate e o painel › Loja). API SIMULADA (Playwright): NÃO toca no Supabase real.
// Uso: node tests/antiresgate.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5194, REF = "ghjfsmwwcfpfvrouyrka";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const ANA = { id: 7, cog: "ana", nome: "Ana Souza", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
// o painel abre para o cadastro da administradora (o mesmo perfil fictício do teste admin-coreia)
const DONA = { cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true, ativacao_liberada: true, twitter: "@nandaverseo_c", email: "dona@exemplo.com" };

// vitrine da ANTICEG (na_loja = true) e o que a função do ANTIRESGATE devolve (fora da vitrine, sem pagamento, sem claim ativa)
const LOJA = [
  { id: 1, ceg: "CEG VITRINE", nome_do_item: "ITEM DA VITRINE UM", valor_item: 50, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "No Brasil" },
];
const RESGATE = [
  { id: 21, ceg: "CEG A", nome_do_item: "FELIX PHOTOCARD RESGATE", valor_item: 40, frete_inter: 5, taxa_rf: 2, info_adicionais: "sem POB", status: "No Brasil" },
  { id: 22, ceg: "CEG B", nome_do_item: "HAN PHOTOCARD RESGATE", valor_item: 30, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
  { id: 23, ceg: "CEG B", nome_do_item: "SKZOO KEYRING RESGATE", valor_item: 25, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// cen: { semSql, admin, respostas: [ 'ok' | 'conflito' | 'bloqueada' ] (uma por claim do ANTIRESGATE), itensAdmin, pendentes, tela }
async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: "dark", permissions: ["clipboard-read", "clipboard-write"] });
  const uid = cen.admin ? "00000000-0000-0000-0000-0000000000aa" : "00000000-0000-0000-0000-000000000007";
  const email = cen.admin ? DONA.email : ANA.email;
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [cen.admin ? DONA : ANA, REF, sessaoDe(uid, email)]);
  const reg = { posts: [], patches: [], rpc: [] };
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
      if (n === "antiresgate_itens") return cen.semSql ? json(404, { code: "PGRST202", message: "Could not find the function public.antiresgate_itens without parameters in the schema cache" }) : json(200, cen.admin ? RESGATE.slice(0, 2) : RESGATE);
      if (n === "is_admin") return json(200, !!cen.admin);
      if (n === "meu_estado_conta") return json(200, cen.admin
        ? { vinculada: true, concluido: true, joiner_id: 1, cog: DONA.cog, nome_site: "Dona", arroba: DONA.twitter, email_mascarado: "d***@exemplo.com" }
        : { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" });
      if (n === "meus_dados") return json(200, cen.admin ? DONA : { cog: "ana", nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email });
      if (n === "meu_cog") return json(200, cen.admin ? DONA.cog : "ana");
      return json(200, null);
    }
    const url = new URL(u), tabela = url.pathname.split("/").pop(), busca = decodeURIComponent(url.search);
    if (tabela === "claims" && m === "POST") {
      const corpo = JSON.parse(req.postData() || "[]"); reg.posts.push(corpo[0]);
      if (corpo[0]?.origem === "antiresgate") {
        const r = respostas.shift() || "ok";
        if (r === "conflito") return json(409, { code: "23505", message: 'duplicate key value violates unique constraint "claims_antiresgate_um_por_item"', details: null, hint: null });
        if (r === "bloqueada") return json(400, { code: "P0001", message: "ANTIRESGATE_BLOQUEADA: conta bloqueada por pagamentos em atraso", details: null, hint: null });
      }
      return json(201, [{ id: 900 + reg.posts.length }]);
    }
    if (m === "PATCH") { reg.patches.push({ tabela, busca, corpo: JSON.parse(req.postData() || "{}") }); return json(200, [{ id: 1 }]); }
    if (tabela === "masterlist") {
      if (/na_loja=eq\.true/.test(busca)) return json(200, LOJA, { "content-range": "*/0" });
      if (cen.admin && /nome\.ilike\.disponivel/.test(busca)) return json(200, cen.itensAdmin || [], { "content-range": "*/0" });
      return json(200, [], { "content-range": "*/0" });
    }
    if (tabela === "claims") {
      if (cen.admin && /status=eq\.pendente/.test(busca)) return json(200, cen.pendentes || [], { "content-range": "*/0" });
      return json(200, [], { "content-range": "*/0" });
    }
    if (tabela === "joiners") return json(200, objeto ? { bloqueado: false } : [], { "content-range": "*/0" });
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  return { ctx, page, erros, reg };
}
const nomesNaGrade = page => page.locator("[data-testid=lojinha-item]").evaluateAll(l => l.map(x => x.querySelector("div[style*='-webkit-box']")?.textContent || ""));
const cartao = (page, nome) => page.locator("[data-testid=lojinha-item]").filter({ hasText: nome });
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// ── 1) joiner com o SQL aplicado ───────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros, reg } = await nova({ respostas: ["ok", "conflito", "bloqueada"] });
  await page.goto(`http://localhost:${PORTA}/disponiveis/antiresgate`, { waitUntil: "networkidle" });
  await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {});
  const aba = page.getByTestId("lojinha-sub-antiresgate");
  ok(await aba.count() === 1 && /ANTIRESGATE\s*3/.test(await aba.innerText()), "a subaba ANTIRESGATE aparece na Lojinha, com a contagem de itens (3)");
  const abas = await page.locator("[data-testid^=lojinha-sub-]").evaluateAll(l => l.map(x => x.dataset.testid.replace("lojinha-sub-", "")));
  ok(abas.join(",") === "loja,antiresgate,repasses,historico", `ordem das subabas: ANTICEG, ANTIRESGATE, ANTIJOINERS, Histórico (${abas.join(",")})`);
  ok(await aba.evaluate(e => getComputedStyle(e).fontWeight) === "700", "abrir /disponiveis/antiresgate já deixa a subaba ANTIRESGATE marcada");
  const regras = await page.getByTestId("antiresgate-regras").innerText();
  ok(/fora da vitrine da ANTICEG/.test(regras) && /LEIA ANTES DE FAZER CLAIM/.test(regras) && /A claim fica em análise até a aprovação da admin\./.test(regras) && /Aceito cartão com juros\./.test(regras) && /Repasse dos itens apenas após pagamento\./.test(regras), "explicação e as regras da claim aparecem no alto");
  ok(/Ao marcar sua claim você está ciente da compra do item, erros de marcação não serão aceitos\./.test(regras) && !/quando fechar o set|mais de 1 item/.test(regras), "o aviso vermelho da claim aparece; as regras só de set (fechar o set, mais de 1 item) ficam de fora");
  let nomes = await nomesNaGrade(page);
  ok(nomes.join("|") === "SKZOO KEYRING RESGATE|HAN PHOTOCARD RESGATE|FELIX PHOTOCARD RESGATE", `grade com os 3 itens do ANTIRESGATE, mais novos primeiro (${nomes.join(" | ")})`);
  ok(!nomes.some(n => /VITRINE/.test(n)), "os itens da vitrine ANTICEG não aparecem no ANTIRESGATE");
  ok(await semRolagemLateral(page), "no celular (390px) as 4 subabas quebram linha sem rolagem lateral");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antiresgate-celular.png`, fullPage: true });

  // filtros usam a lista do ANTIRESGATE
  await page.getByRole("button", { name: "CEG B", exact: true }).click();
  nomes = await nomesNaGrade(page);
  ok(nomes.length === 2 && nomes.every(n => /HAN|SKZOO/.test(n)), "filtro de CEG funciona com os itens do ANTIRESGATE (CEG B → 2 itens)");

  // trocar de subaba muda o endereço, a lista e limpa os filtros
  await page.getByTestId("lojinha-sub-loja").click();
  nomes = await nomesNaGrade(page);
  ok(new URL(page.url()).pathname === "/disponiveis/anticeg" && nomes.join("|") === "ITEM DA VITRINE UM" && await page.getByTestId("antiresgate-regras").count() === 0, "ANTICEG: endereço /disponiveis/anticeg, só a vitrine, sem as regras do ANTIRESGATE");
  await page.goBack(); await page.waitForTimeout(300);
  nomes = await nomesNaGrade(page);
  ok(new URL(page.url()).pathname === "/disponiveis/antiresgate" && nomes.length === 3, "voltar no navegador volta para o ANTIRESGATE, com o filtro limpo (3 itens)");

  // claim que dá certo
  await cartao(page, "FELIX PHOTOCARD RESGATE").getByRole("button", { name: "Dar claim →" }).click();
  ok(await page.getByTestId("antiresgate-selo").count() === 1 && /ciente da compra do item/.test(await page.getByTestId("antiresgate-aviso-compra").innerText()), "a confirmação mostra o selo ANTIRESGATE e o aviso de compra");
  ok(/R\$\s*47,00/.test(await page.locator("body").innerText()), "a confirmação mostra o total (40 + 5 + 2 = R$ 47,00)");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antiresgate-confirmar.png` });
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  const p1 = reg.posts.at(-1);
  ok(p1 && p1.origem === "antiresgate" && p1.masterlist_id === 21 && p1.joiner_cog === "ana" && p1.status === "pendente" && Number(p1.valor) === 47 && /^\d{4}-\d{2}-\d{2}$/.test(p1.vencimento || ""), "a claim vai para claims com origem 'antiresgate', o item, a joiner, 'pendente', o valor e o vencimento");
  ok(!reg.patches.some(p => p.tabela === "masterlist"), "a claim do ANTIRESGATE NÃO mexe na masterlist (quem trava é o banco)");
  ok(/Pedido enviado!/.test(await page.locator("body").innerText()) && !(await nomesNaGrade(page)).some(n => /FELIX/.test(n)) && /ANTIRESGATE\s*2/.test(await aba.innerText()), "aviso de pedido enviado, o item sai da grade e a contagem cai para 2");

  // alguém chegou primeiro (trava do banco)
  await cartao(page, "HAN PHOTOCARD RESGATE").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(/Alguém chegou primeiro/.test(await page.locator("body").innerText()) && !(await nomesNaGrade(page)).some(n => /HAN/.test(n)), "trava do banco (duplicate key): avisa que alguém chegou primeiro e tira o item da grade");

  // conta bloqueada (gatilho do banco)
  await cartao(page, "SKZOO KEYRING RESGATE").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(/conta está bloqueada/.test(await page.locator("body").innerText()) && (await nomesNaGrade(page)).some(n => /SKZOO KEYRING/.test(n)), "recusa por bloqueio: mensagem de conta bloqueada e o item continua na grade");

  // a ANTICEG continua exatamente como antes
  await page.getByTestId("lojinha-sub-loja").click();
  ok(await page.getByText("Alguém chegou primeiro").count() === 0 && await page.getByText(/conta está bloqueada/).count() === 0, "ao trocar de subaba as mensagens antigas somem");
  await cartao(page, "ITEM DA VITRINE UM").getByRole("button", { name: "Dar claim →" }).click();
  ok(await page.getByTestId("antiresgate-selo").count() === 0 && await page.getByTestId("antiresgate-aviso-compra").count() === 0, "claim da ANTICEG: sem selo nem aviso do ANTIRESGATE");
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  const p4 = reg.posts.at(-1), trava = reg.patches.find(p => p.tabela === "masterlist");
  ok(p4 && !("origem" in p4) && p4.masterlist_id === 1 && Number(p4.valor) === 50, "claim da ANTICEG continua sem origem (igual a antes)");
  ok(trava && /id=eq\.1/.test(trava.busca) && /na_loja=eq\.true/.test(trava.busca) && trava.corpo.na_loja === false, "e continua travando o item tirando da vitrine (na_loja true → false), como antes");
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

// ── 2) joiner SEM o SQL aplicado: nada muda na Lojinha ────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros, reg } = await nova({ semSql: true });
  await page.goto(`http://localhost:${PORTA}/disponiveis/antiresgate`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
  ok(reg.rpc.includes("antiresgate_itens") && await page.getByTestId("lojinha-sub-antiresgate").count() === 0, "sem a função no banco a subaba ANTIRESGATE não aparece");
  const nomes = await nomesNaGrade(page);
  ok(nomes.join("|") === "ITEM DA VITRINE UM" && await page.getByTestId("antiresgate-regras").count() === 0 && await page.getByTestId("lojinha-sub-loja").evaluate(e => getComputedStyle(e).fontWeight) === "700", "o endereço /disponiveis/antiresgate cai na vitrine da ANTICEG (marcada), sem as regras");
  const abas = await page.locator("[data-testid^=lojinha-sub-]").evaluateAll(l => l.map(x => x.dataset.testid.replace("lojinha-sub-", "")));
  ok(abas.join(",") === "loja,repasses,historico", "as subabas ficam como hoje (ANTICEG, ANTIJOINERS, Histórico)");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 3) painel › Loja: claims e itens do ANTIRESGATE ───────────────────────────────────────────────────────────────────
{
  const base = { cog: "disponivel", nome: "disponivel", status: "Comprado", frete_inter: 0, taxa_rf: 0, pago_item: false, pago_frete: false, pago_rf: false, info_adicionais: null };
  const itensAdmin = [
    { ...base, id: 1,  ceg: "CEG VITRINE", nome_do_item: "ITEM DA VITRINE UM", valor_item: 50, na_loja: true },
    { ...base, id: 21, ceg: "CEG A", nome_do_item: "FELIX PHOTOCARD RESGATE", valor_item: 40, na_loja: false },
    { ...base, id: 22, ceg: "CEG B", nome_do_item: "HAN PHOTOCARD RESGATE", valor_item: 30, na_loja: null },
    { ...base, id: 30, ceg: "CEG C", nome_do_item: "ITEM PAGO FORA DA VITRINE", valor_item: 60, na_loja: false, pago_item: true },
    { ...base, id: 31, ceg: "CEG C", nome_do_item: "ITEM COM CLAIM DO RESGATE", valor_item: 20, na_loja: false },
    { ...base, id: 32, ceg: "CEG C", nome_do_item: "ITEM COM CLAIM DA ANTICEG", valor_item: 20, na_loja: false },
  ];
  const pendentes = [
    { id: 501, joiner_cog: "bia", joiner_nome: "Bia", joiner_email: "bia@exemplo.com", masterlist_id: 31, ceg: "CEG C", nome_do_item: "ITEM COM CLAIM DO RESGATE", valor: 20, vencimento: "2026-12-20", status: "pendente", origem: "antiresgate", created_at: "2026-12-07T10:00:00Z" },
    { id: 502, joiner_cog: "cris", joiner_nome: "Cris", joiner_email: "cris@exemplo.com", masterlist_id: 32, ceg: "CEG C", nome_do_item: "ITEM COM CLAIM DA ANTICEG", valor: 20, vencimento: "2026-12-21", status: "pendente", origem: null, created_at: "2026-12-07T09:00:00Z" },
  ];
  const { ctx, page, erros, reg } = await nova({ admin: true, itensAdmin, pendentes, tela: { width: 1200, height: 900 } });
  const dialogos = []; let aceitar = false;
  page.on("dialog", d => { dialogos.push(d.message()); aceitar ? d.accept() : d.dismiss(); });
  await page.goto(`http://localhost:${PORTA}/admin`, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
  if (process.env.DEBUG_AR) console.log("DEBUG", JSON.stringify(await page.locator(".admin-sidebar-item").allInnerTexts()), (await page.locator("body").innerText()).slice(0, 400).replace(/\s+/g, " "));
  await page.locator(".admin-sidebar-item", { hasText: /^\s*◱\s*Loja/ }).first().click(); await page.waitForTimeout(800);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antiresgate-admin.png`, fullPage: true });
  const selosClaim = page.getByTestId("admin-claim-antiresgate");
  ok(await selosClaim.count() === 1, "claims pendentes: só a claim do ANTIRESGATE ganha o selo ⟲ ANTIRESGATE");
  const selosItem = await page.getByTestId("admin-selo-antiresgate").evaluateAll(l => l.map(x => x.closest("div[style*='border-radius: 10px']")?.innerText || ""));
  ok(selosItem.length === 2 && selosItem.some(t => /FELIX PHOTOCARD RESGATE/.test(t)) && selosItem.some(t => /HAN PHOTOCARD RESGATE/.test(t)), "itens ocultos: só os que a função devolve ganham '⟲ NO ANTIRESGATE' (o pago e os com claim, não)");
  ok(/2 de 5 ocultos aparecem para as joiners no ANTIRESGATE/.test(await page.getByTestId("admin-resumo-antiresgate").innerText()), "resumo: 2 de 5 ocultos aparecem no ANTIRESGATE, com o motivo de quem fica de fora");

  await page.locator("div", { hasText: "ITEM COM CLAIM DO RESGATE" }).filter({ has: page.getByTestId("admin-claim-antiresgate") }).last().getByRole("button", { name: "📋 copiar" }).click();
  ok(/Origem: ANTIRESGATE/.test(await page.evaluate(() => navigator.clipboard.readText())), "copiar a claim inclui 'Origem: ANTIRESGATE'");

  // publicar um item que tem claim em análise pede confirmação (e cancelar não publica)
  const nPatches = reg.patches.length;
  await page.locator("div[style*='border-radius: 10px']", { hasText: "ITEM COM CLAIM DO RESGATE" }).filter({ has: page.getByRole("button", { name: "Publicar na loja →" }) }).last().getByRole("button", { name: "Publicar na loja →" }).click();
  await page.waitForTimeout(300);
  ok(dialogos.some(t => /claim em análise/.test(t) && /@bia/.test(t) && /ANTIRESGATE/.test(t)) && reg.patches.length === nPatches, "publicar item com claim em análise pede confirmação; cancelando, nada é gravado");

  // publicar todos pula os itens com claim em análise
  aceitar = true;
  await page.getByRole("button", { name: "Publicar todos →" }).click(); await page.waitForTimeout(400);
  const lote = reg.patches.at(-1);
  ok(lote && lote.tabela === "masterlist" && lote.corpo.na_loja === true && /id=in\.\(21,22,30\)/.test(lote.busca), `publicar todos: só os ocultos SEM claim em análise (21, 22, 30) — ${lote?.busca}`);
  ok(dialogos.some(t => /3 publicados\. 2 ficaram ocultos porque têm claim em análise/.test(t)), "e avisa quantos ficaram de fora");

  // rejeitar: ANTIRESGATE não publica; ANTICEG continua publicando como antes
  const antes = reg.patches.length;
  await page.locator("div", { hasText: "ITEM COM CLAIM DO RESGATE" }).filter({ has: page.getByTestId("admin-claim-antiresgate") }).last().getByRole("button", { name: "✕ Rejeitar" }).click(); await page.waitForTimeout(400);
  const depoisResgate = reg.patches.slice(antes);
  ok(depoisResgate.length === 1 && depoisResgate[0].tabela === "claims" && /id=eq\.501/.test(depoisResgate[0].busca) && depoisResgate[0].corpo.status === "rejeitado", "rejeitar a claim do ANTIRESGATE só marca a claim como rejeitada: o item NÃO vai para a vitrine (volta para o ANTIRESGATE)");
  const antes2 = reg.patches.length;
  await page.locator("div[style*='border-radius: 10px']", { hasText: "ITEM COM CLAIM DA ANTICEG" }).filter({ has: page.getByRole("button", { name: "✕ Rejeitar" }) }).last().getByRole("button", { name: "✕ Rejeitar" }).click(); await page.waitForTimeout(400);
  const depoisAnticeg = reg.patches.slice(antes2);
  ok(depoisAnticeg.some(p => p.tabela === "claims" && /id=eq\.502/.test(p.busca)) && depoisAnticeg.some(p => p.tabela === "masterlist" && /id=eq\.32/.test(p.busca) && p.corpo.na_loja === true), "rejeitar a claim da ANTICEG continua devolvendo o item para a vitrine, como antes");
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DO ANTIRESGATE PASSARAM");
process.exit(falhas ? 1 : 0);
