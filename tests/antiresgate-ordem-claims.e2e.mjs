// Teste de navegador: ORDEM DOS CLAIMS na página /antiresgate (10/12/2026, Brasília): a lista aparece inteira para todas, mas o botão "Dar claim" de cada grupo só libera no horário:
// Changbin 19h10 · Seungmin 19h15 · I.N 19h20 · demais membros 19h25 · itens/merchs/cacarecos 19h30 (= 22h10…22h30 UTC). API SIMULADA (Playwright): NÃO toca no Supabase real.
// Uso: node tests/antiresgate-ordem-claims.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5202, REF = "ghjfsmwwcfpfvrouyrka";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const ANA = { id: 7, cog: "ana", nome: "Ana Souza", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const DONA = { cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true, ativacao_liberada: true, twitter: "@nandaverseo_c", email: "dona@exemplo.com" };
const CAPA = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const u = (id, ceg, nome, valor) => ({ id, ceg, nome_do_item: nome, valor_item: valor, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" });
const TODOS = [
  u(1, "CEG A", "Changbin PHOTOCARD", 10), u(2, "CEG A", "Seungmin PHOTOCARD", 10), u(3, "CEG A", "I.N PHOTOCARD", 10),
  u(4, "CEG A", "Felix PHOTOCARD", 10), u(5, "CEG A", "Hyunjin PHOTOCARD", 10), u(6, "CEG B", "KEYRING SKZOO", 10), u(7, "CEG B", "OT8 SET", 10),
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// cen: { admin, comFoto: [nomes dos itens que têm capa], fotosErro: a consulta de item_fotos falha, galeria: também devolve linhas de galeria (ordem 1) }
async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  await ctx.clock.setFixedTime(new Date(cen.agora || "2026-12-10T22:00:00Z"));
  const uid = cen.admin ? "00000000-0000-0000-0000-0000000000aa" : "00000000-0000-0000-0000-000000000007";
  const email = cen.admin ? DONA.email : ANA.email;
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [cen.admin ? DONA : ANA, REF, sessaoDe(uid, email)]);
  const comFoto = new Set(TODOS.map(i => i.nome_do_item));
  const reg = { patches: [], posts: [], rpc: [], fotosBuscas: [], claims: [] };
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
    if (tabela === "claims" && m === "POST") { reg.claims.push(JSON.parse(req.postData() || "[]")[0]); return json(201, [{ id: 900 + reg.claims.length }]); }
    if (m === "POST") reg.posts.push({ tabela, busca });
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

const cartoes = page => page.locator("[data-testid=lojinha-item]");
const botaoDe = (page, nome) => cartoes(page).filter({ hasText: nome });
const travado = async (page, nome) => (await botaoDe(page, nome).getByTestId("antiresgate-claim-travado").count()) === 1;
const liberado = async (page, nome) => (await botaoDe(page, nome).getByRole("button", { name: "Dar claim →" }).count()) === 1;
const estado = async page => ({ Changbin: await liberado(page, "Changbin"), Seungmin: await liberado(page, "Seungmin"), IN: await liberado(page, "I.N PHOTOCARD"), Felix: await liberado(page, "Felix"), Hyunjin: await liberado(page, "Hyunjin"), Keyring: await liberado(page, "KEYRING"), OT8: await liberado(page, "OT8 SET") });
const libera = (e, ...nomes) => nomes.every(n => e[n]) && Object.keys(e).filter(k => !nomes.includes(k)).every(k => !e[k]);

// ── 1) antes das 19h10: a lista aparece inteira, nenhum botão de claim liberado, cada um diz a hora ─────────────────────
{
  const { ctx, page, erros } = await nova({ agora: "2026-12-10T22:00:00Z" });
  await abrir(page);
  ok((await nomesNaGrade(page)).length === 7, "às 19h00 a lista aparece inteira (7 itens)");
  ok(libera(await estado(page)), "nenhum botão 'Dar claim' liberado");
  const txt = async n => (await botaoDe(page, n).getByTestId("antiresgate-claim-travado").innerText()).trim();
  ok(/19h10/.test(await txt("Changbin")) && /19h15/.test(await txt("Seungmin")) && /19h20/.test(await txt("I.N PHOTOCARD")) && /19h25/.test(await txt("Felix")) && /19h25/.test(await txt("Hyunjin")) && /19h30/.test(await txt("KEYRING")) && /19h30/.test(await txt("OT8 SET")), "cada cartão mostra a hora do seu grupo (Changbin 19h10, Seungmin 19h15, I.N 19h20, demais 19h25, itens 19h30)");
  const ordem = await page.getByTestId("antiresgate-ordem").innerText();
  ok(/ORDEM DOS CLAIMS/.test(ordem) && await page.getByTestId("antiresgate-ordem-linha").count() === 5 && /Changbin: 19h10/.test(ordem) && /Itens\/Merchs\/Cacarecos: 19h30/.test(ordem), "o quadro 'ORDEM DOS CLAIMS' mostra os 5 horários");
  if (FOTOS) { await page.screenshot({ path: `${FOTOS}/antiresgate-ordem-antes.png` }); }
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

// ── 2) cada horário libera só o seu grupo (e os anteriores continuam liberados) ──────────────────────────────────────────
for (const [agora, rot, esperado] of [
  ["2026-12-10T22:10:00Z", "19h10", ["Changbin"]],
  ["2026-12-10T22:12:00Z", "19h12", ["Changbin"]],
  ["2026-12-10T22:15:00Z", "19h15", ["Changbin", "Seungmin"]],
  ["2026-12-10T22:20:00Z", "19h20", ["Changbin", "Seungmin", "IN"]],
  ["2026-12-10T22:25:00Z", "19h25", ["Changbin", "Seungmin", "IN", "Felix", "Hyunjin"]],
]) {
  const { ctx, page } = await nova({ agora });
  await abrir(page);
  const e = await estado(page);
  ok(libera(e, ...esperado), `às ${rot} estão liberados: ${esperado.join(", ")} (e só eles) ${JSON.stringify(e)}`);
  await ctx.close();
}

// ── 3) depois das 19h30: tudo liberado, sem cadeado e sem o quadro da ordem ────────────────────────────────────────────
{
  const { ctx, page } = await nova({ agora: "2026-12-10T22:30:00Z" });
  await abrir(page);
  const e = await estado(page);
  ok(Object.values(e).every(Boolean) && await page.getByTestId("antiresgate-claim-travado").count() === 0, "às 19h30 todos os botões estão liberados, sem cadeado");
  ok(await page.getByTestId("antiresgate-ordem").count() === 0 || /liberado/.test(await page.getByTestId("antiresgate-ordem").innerText()), "(às 19h30 em ponto o quadro ainda mostra tudo como liberado)");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ agora: "2026-12-10T22:31:00Z" });
  await abrir(page);
  ok(await page.getByTestId("antiresgate-ordem").count() === 0 && await page.getByTestId("antiresgate-claim-travado").count() === 0, "depois das 19h30 o quadro da ordem some");
  await ctx.close();
}

// ── 4) claim travado não passa nem pela foto ampliada, nem se o botão for forçado ─────────────────────────────────────────
{
  const { ctx, page, reg } = await nova({ agora: "2026-12-10T22:12:00Z" });
  await abrir(page);
  await botaoDe(page, "Seungmin").locator("div[style*='zoom-in']").click(); await page.waitForTimeout(200);
  ok(await page.getByTestId("antiresgate-claim-travado-ampliada").count() === 1 && /19h15/.test(await page.getByTestId("antiresgate-claim-travado-ampliada").innerText()), "na foto ampliada o botão do Seungmin também está travado (19h15)");
  await page.keyboard.press("Escape"); await page.mouse.click(5, 5); await page.waitForTimeout(150);
  ok(reg.claims.length === 0, "nenhuma claim foi enviada ao banco");
  await ctx.close();
}

// ── 5) o relógio anda: às 19h09m58s travado; poucos segundos depois (19h10) o Changbin libera sem recarregar ──────────────
{
  const { ctx, page } = await nova({ agora: "2026-12-10T22:09:58Z", tique: true });
  await page.clock.install({ time: new Date("2026-12-10T22:09:58Z") });
  await page.goto(`http://localhost:${PORTA}/antiresgate`, { waitUntil: "networkidle" });
  await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {});
  ok(await travado(page, "Changbin"), "às 19h09m58s o Changbin ainda está travado");
  await page.clock.runFor(4000); await page.waitForTimeout(300);
  ok(await liberado(page, "Changbin") && await travado(page, "Seungmin"), "4 segundos depois (19h10) o Changbin libera sozinho, sem recarregar; o Seungmin segue travado");
  await ctx.close();
}

// ── 6) liberado: a claim vai normalmente ──────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, reg } = await nova({ agora: "2026-12-10T22:11:00Z" });
  await abrir(page);
  await botaoDe(page, "Changbin").getByRole("button", { name: "Dar claim →" }).click();
  await page.getByRole("button", { name: "✓ Confirmar claim" }).click(); await page.waitForTimeout(400);
  ok(reg.claims.length === 1 && reg.claims[0].masterlist_id === 1 && reg.claims[0].origem === "antiresgate", "no horário, a claim do Changbin é enviada normalmente");
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DA ORDEM DOS CLAIMS PASSARAM");
process.exit(falhas ? 1 : 0);
