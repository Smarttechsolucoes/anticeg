// Teste de navegador: a página /antiresgate mostra SÓ os itens que já têm foto de capa (item_fotos, ordem -1). Item sem foto fica fora da lista sem mexer em dado nenhum
// e aparece sozinho quando ganha foto. A administração vê quantos ficaram de fora e pode espiar. API SIMULADA (Playwright): NÃO toca no Supabase real.
// Uso: node tests/antiresgate-so-com-foto.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5200, REF = "ghjfsmwwcfpfvrouyrka";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const ANA = { id: 7, cog: "ana", nome: "Ana Souza", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const DONA = { cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true, ativacao_liberada: true, twitter: "@nandaverseo_c", email: "dona@exemplo.com" };
const CAPA = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const TODOS = [
  { id: 21, ceg: "CEG A", nome_do_item: "FELIX PHOTOCARD RESGATE", valor_item: 40, frete_inter: 5, taxa_rf: 2, info_adicionais: null, status: "No Brasil" },
  { id: 22, ceg: "CEG B", nome_do_item: "HAN PHOTOCARD RESGATE", valor_item: 30, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
  { id: 23, ceg: "CEG B", nome_do_item: "SKZOO KEYRING RESGATE", valor_item: 25, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
  { id: 24, ceg: "CEG C", nome_do_item: "CHANGBIN SEM FOTO RESGATE", valor_item: 20, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// cen: { admin, comFoto: [nomes dos itens que têm capa], fotosErro: a consulta de item_fotos falha, galeria: também devolve linhas de galeria (ordem 1) }
async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  await ctx.clock.setFixedTime(new Date("2026-12-10T22:35:00Z")); // depois da ordem dos claims (10/12 19h10–19h30): todos os botões liberados
  const uid = cen.admin ? "00000000-0000-0000-0000-0000000000aa" : "00000000-0000-0000-0000-000000000007";
  const email = cen.admin ? DONA.email : ANA.email;
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [cen.admin ? DONA : ANA, REF, sessaoDe(uid, email)]);
  const comFoto = new Set(cen.comFoto || TODOS.slice(0, 3).map(i => i.nome_do_item));
  const reg = { patches: [], posts: [], rpc: [], fotosBuscas: [] };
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
      if (n === "antiresgate_itens") return json(200, TODOS);
      if (n === "antiresgate_tirados") return json(200, []);
      if (n === "is_admin") return json(200, !!cen.admin);
      if (n === "meu_estado_conta") return json(200, cen.admin
        ? { vinculada: true, concluido: true, joiner_id: 1, cog: DONA.cog, nome_site: "Dona", arroba: DONA.twitter, email_mascarado: "d***@exemplo.com" }
        : { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" });
      if (n === "meus_dados") return json(200, cen.admin ? DONA : { cog: "ana", nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter, email: ANA.email });
      if (n === "meu_cog") return json(200, cen.admin ? DONA.cog : "ana");
      return json(200, null);
    }
    const url = new URL(u), tabela = url.pathname.split("/").pop(), busca = decodeURIComponent(url.search);
    if (m === "PATCH") { reg.patches.push({ tabela, busca }); return json(200, [{ id: 1 }]); }
    if (m === "POST" && tabela !== "claims") reg.posts.push({ tabela, busca });
    if (tabela === "item_fotos") {
      reg.fotosBuscas.push(busca);
      if (cen.fotosErro) return json(500, { code: "XX000", message: "erro simulado", details: null, hint: null });
      const capas = TODOS.filter(i => comFoto.has(i.nome_do_item)).map(i => ({ ceg: i.ceg, nome_do_item: i.nome_do_item, foto_url: CAPA, ordem: -1 }));
      // linha de galeria (ordem 1) de um item SEM capa: a página não pode tratá-la como capa
      const galeria = cen.galeria ? [{ ceg: "CEG C", nome_do_item: "CHANGBIN SEM FOTO RESGATE", foto_url: CAPA, ordem: 1 }] : [];
      return json(200, [...capas, ...(/ordem=lte\.0/.test(busca) ? [] : galeria)], { "content-range": "*/0" });
    }
    if (tabela === "masterlist") return json(200, [], { "content-range": "*/0" });
    if (tabela === "joiners") return json(200, objeto ? { bloqueado: false } : [], { "content-range": "*/0" });
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  return { ctx, page, erros, reg };
}
// o site registra o último acesso da própria conta (joiners ?cog=...): isso não conta; qualquer outra escrita (masterlist, item_fotos, claims...) conta
const gravouAlgo = reg => [...reg.patches, ...reg.posts].filter(x => x.tabela !== "joiners").length;
const nomesNaGrade = page => page.locator("[data-testid=lojinha-item]").evaluateAll(l => l.map(x => x.querySelector("div[style*='-webkit-box']")?.textContent || ""));
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const abrir = async page => { await page.goto(`http://localhost:${PORTA}/antiresgate`, { waitUntil: "networkidle" }); await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {}); await page.waitForTimeout(300); };

// ── 1) joiner comum: só os 3 itens com foto; o sem foto não aparece, nem nos filtros, e nada de aviso de administração ──
{
  const { ctx, page, erros, reg } = await nova({ admin: false, galeria: true });
  await abrir(page);
  const nomes = await nomesNaGrade(page);
  ok(nomes.length === 3 && !nomes.some(n => /SEM FOTO/.test(n)), `a grade mostra só os 3 itens com foto (${nomes.join(" | ")})`);
  const corpo = await page.locator("body").innerText();
  ok(!/CHANGBIN SEM FOTO/.test(corpo), "o item sem foto não aparece em lugar nenhum da página");
  ok(await page.getByRole("button", { name: "CEG C", exact: true }).count() === 0 && await page.getByRole("button", { name: "CEG A", exact: true }).count() === 1, "o filtro de CEG só lista CEGs que têm item com foto (CEG C some)");
  ok(await page.getByTestId("antiresgate-sem-foto-aviso").count() === 0 && await page.getByTestId("antiresgate-ver-sem-foto").count() === 0, "joiner comum não vê o aviso nem o botão de espiar os itens sem foto");
  ok(!/sem foto/.test(await page.locator("[data-testid=lojinha-item]").first().innerText()), "nenhum cartão mostra o marcador 'sem foto'");
  ok(reg.fotosBuscas.length > 0 && reg.fotosBuscas.every(b => /ordem=lte\.0/.test(b)), "a consulta de fotos pede só capas (ordem <= 0); linha de galeria não conta como foto");
  ok(gravouAlgo(reg) === 0, "a página não grava nada nos itens, nas fotos nem nas claims (só o registro de acesso da própria conta)");
  ok(await semRolagemLateral(page), "no celular (390px) sem rolagem lateral");
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

// ── 2) administração: vê a mesma lista + aviso de quantos ficaram de fora; pode espiar e esconder de novo ──
{
  const { ctx, page, erros, reg } = await nova({ admin: true });
  await abrir(page);
  ok((await nomesNaGrade(page)).length === 3, "a administração começa vendo a mesma lista que as joiners (3 itens)");
  const aviso = await page.getByTestId("antiresgate-sem-foto-aviso").innerText().catch(() => "");
  ok(/1 item está fora da lista por não ter foto/.test(aviso), `aviso no singular: "${aviso.replace(/\s+/g, " ").trim()}"`);
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antiresgate-so-com-foto-admin.png`, fullPage: true });
  await page.getByTestId("antiresgate-ver-sem-foto").click(); await page.waitForTimeout(200);
  let nomes = await nomesNaGrade(page);
  ok(nomes.length === 4 && nomes.some(n => /CHANGBIN SEM FOTO/.test(n)), "'ver mesmo assim' mostra também o item sem foto (4 itens)");
  ok(/esconder de novo/.test(await page.getByTestId("antiresgate-ver-sem-foto").innerText()), "o botão passa a oferecer 'esconder de novo'");
  await page.getByTestId("antiresgate-ver-sem-foto").click(); await page.waitForTimeout(200);
  ok((await nomesNaGrade(page)).length === 3, "'esconder de novo' volta aos 3 itens com foto");
  ok(gravouAlgo(reg) === 0, "nada é gravado (é só uma visão)");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 3) vários sem foto: aviso no plural ─────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova({ admin: true, comFoto: ["FELIX PHOTOCARD RESGATE"] });
  await abrir(page);
  ok((await nomesNaGrade(page)).join("|") === "FELIX PHOTOCARD RESGATE", "só o item com foto aparece");
  ok(/3 itens estão fora da lista por não terem foto/.test(await page.getByTestId("antiresgate-sem-foto-aviso").innerText()), "aviso no plural (3 itens estão fora da lista por não terem foto)");
  await ctx.close();
}

// ── 4) nenhum item com foto: mensagem de lista vazia (não quebra) ────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ admin: false, comFoto: [] });
  await abrir(page);
  ok(await page.locator("[data-testid=lojinha-item]").count() === 0 && /Nada para resgatar no momento/.test(await page.locator("body").innerText()), "sem nenhuma foto: 'Nada para resgatar no momento.'");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 5) a consulta das fotos falha: não esconde a lista inteira por engano ───────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ admin: false, fotosErro: true });
  await abrir(page);
  ok((await nomesNaGrade(page)).length === 4, "se a consulta de fotos falhar, a lista aparece inteira (4 itens) em vez de vazia");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 6) o item que ganha foto entra sozinho (sem mexer em nada) ──────────────────────────────────────────────────────
{
  const { ctx, page } = await nova({ admin: false, comFoto: TODOS.map(i => i.nome_do_item) });
  await abrir(page);
  ok((await nomesNaGrade(page)).length === 4, "com foto em todos, os 4 itens aparecem (o sem foto entra assim que ganha capa)");
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DO FILTRO 'SÓ COM FOTO' PASSARAM");
process.exit(falhas ? 1 : 0);
