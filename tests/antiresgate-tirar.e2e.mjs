// Teste de navegador: a administração pode TIRAR itens da lista da página /antiresgate (e devolver), pelas funções do banco antiresgate_tirar / antiresgate_tirados
// (supabase/sql/antiresgate_tirar_da_lista.sql; a conta logada não grava oculto_joiner direto). API SIMULADA (Playwright): NÃO toca no Supabase real.
// Uso: node tests/antiresgate-tirar.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sessaoDe = (uid, email) => {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: uid, email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
  return { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r",
    user: { id: uid, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } };
};
const ANA = { id: 7, cog: "ana", nome: "Ana Souza", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const DONA = { cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", foto_perfil: null, confirmado: true, acesso_simples: false, conta_ativa: true, ativacao_liberada: true, twitter: "@nandaverseo_c", email: "dona@exemplo.com" };

const TODOS = [
  { id: 21, ceg: "CEG A", nome_do_item: "FELIX PHOTOCARD RESGATE", valor_item: 40, frete_inter: 5, taxa_rf: 2, info_adicionais: null, status: "No Brasil" },
  { id: 22, ceg: "CEG B", nome_do_item: "HAN PHOTOCARD RESGATE", valor_item: 30, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
  { id: 23, ceg: "CEG B", nome_do_item: "SKZOO KEYRING RESGATE", valor_item: 25, frete_inter: 0, taxa_rf: 0, info_adicionais: null, status: "Comprado" },
];

// a página só mostra itens que já têm foto de capa (item_fotos, ordem -1): aqui todos os itens têm
const CAPA = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// cen: { admin, negar: 'erro' (somente a administração) | 'naoexiste' | 'semsql' (função ainda não aplicada no banco) }
async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  await ctx.clock.setFixedTime(new Date("2026-12-10T22:50:00Z")); // depois da ordem dos claims (10/12 19h10–19h30): todos os botões liberados
  const uid = cen.admin ? "00000000-0000-0000-0000-0000000000aa" : "00000000-0000-0000-0000-000000000007";
  const email = cen.admin ? DONA.email : ANA.email;
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [cen.admin ? DONA : ANA, REF, sessaoDe(uid, email)]);
  const ocultos = new Set();                       // ids que o "banco" está escondendo (oculto_joiner = true)
  const reg = { patches: [], deletes: [], rpc: [], chamadas: [] };   // chamadas = antiresgate_tirar { n, corpo }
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
      if (n === "antiresgate_itens") return json(200, TODOS.filter(i => !ocultos.has(i.id)));
      if (n === "antiresgate_tirados") {
        if (cen.negar === "semsql") return json(404, { code: "PGRST202", message: "Could not find the function public.antiresgate_tirados without parameters in the schema cache" });
        return json(200, TODOS.filter(i => ocultos.has(i.id)));
      }
      if (n === "antiresgate_tirar") {
        const corpo = JSON.parse(req.postData() || "{}"); reg.chamadas.push({ n, corpo });
        if (cen.negar === "erro") return json(403, { code: "42501", message: "somente a administração" });
        if (cen.negar === "naoexiste") return json(400, { code: "P0002", message: "item não encontrado ou não é um item \"disponível\"" });
        if (cen.negar === "semsql") return json(404, { code: "PGRST202", message: "Could not find the function public.antiresgate_tirar(p_id, p_tirar) in the schema cache" });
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
    const url = new URL(u), tabela = url.pathname.split("/").pop(), busca = decodeURIComponent(url.search);
    if (m === "DELETE") { reg.deletes.push({ tabela, busca }); return json(200, []); }
    if (m === "PATCH") {
      const corpo = JSON.parse(req.postData() || "{}"); reg.patches.push({ tabela, busca, corpo });
      return json(200, [{ id: 1 }]);
    }
    if (tabela === "item_fotos") return json(200, TODOS.map(i => ({ ceg: i.ceg, nome_do_item: i.nome_do_item, foto_url: CAPA, ordem: -1 })), { "content-range": "*/0" });
    if (tabela === "masterlist") return json(200, [], { "content-range": "*/0" });
    if (tabela === "joiners") return json(200, objeto ? { bloqueado: false } : [], { "content-range": "*/0" });
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  const dialogos = []; let aceitar = true;
  page.on("dialog", d => { dialogos.push(d.message()); aceitar ? d.accept() : d.dismiss(); });
  return { ctx, page, erros, reg, dialogos, decidir: v => { aceitar = v; } };
}
const nomesNaGrade = page => page.locator("[data-testid=lojinha-item]").evaluateAll(l => l.map(x => x.querySelector("div[style*='-webkit-box']")?.textContent || ""));
const cartao = (page, nome) => page.locator("[data-testid=lojinha-item]").filter({ hasText: nome });
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const abrir = async page => { await page.goto(`http://localhost:${PORTA}/antiresgate`, { waitUntil: "networkidle" }); await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {}); };

// ── 1) administradora: tirar (cancelando e confirmando), ver em "Tirados", devolver ───────────────────────────────────
{
  const { ctx, page, erros, reg, dialogos, decidir } = await nova({ admin: true });
  await abrir(page);
  let nomes = await nomesNaGrade(page);
  ok(nomes.length === 3 && await page.getByTestId("antiresgate-tirar").count() === 3, "administradora vê um botão '🗑 tirar da lista' em cada um dos 3 itens");
  ok(/Tirados da lista \(0\)/.test(await page.getByTestId("antiresgate-tirados-toggle").innerText()), "a seção 'Tirados da lista' aparece no fim, com 0 itens");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antiresgate-tirar-admin.png`, fullPage: true });

  // cancelar a confirmação não muda nada
  decidir(false);
  await cartao(page, "HAN PHOTOCARD RESGATE").getByTestId("antiresgate-tirar").click(); await page.waitForTimeout(300);
  const dTirar = dialogos.filter(t => /Tirar "/.test(t));
  ok(dTirar.length === 1 && /Tirar "HAN PHOTOCARD RESGATE"/.test(dTirar[0]) && /Nada é apagado da masterlist nem da planilha/.test(dTirar[0]) && reg.chamadas.length === 0, "pede confirmação (e explica que nada é apagado); cancelando, nada é gravado");
  ok((await nomesNaGrade(page)).length === 3, "cancelando, o item continua na lista");

  // confirmar
  decidir(true);
  await cartao(page, "HAN PHOTOCARD RESGATE").getByTestId("antiresgate-tirar").click(); await page.waitForTimeout(400);
  const c1 = reg.chamadas.at(-1);
  ok(reg.chamadas.length === 1 && c1.corpo.p_id === 22 && c1.corpo.p_tirar === true && Object.keys(c1.corpo).sort().join() === "p_id,p_tirar", "confirmando: chama a função do banco antiresgate_tirar só com o item certo (id 22) e tirar = true");
  ok(reg.deletes.length === 0 && reg.patches.filter(x => x.tabela === "masterlist").length === 0, "nenhuma linha é APAGADA nem alterada direto pela página (só a função do banco)");
  nomes = await nomesNaGrade(page);
  ok(nomes.length === 2 && !nomes.some(n => /HAN/.test(n)), "o item sai da lista na hora");
  ok(/saiu da lista/.test(await page.getByTestId("antiresgate-aviso-admin").innerText()), "aviso de que saiu e onde devolver");
  ok(/Tirados da lista \(1\)/.test(await page.getByTestId("antiresgate-tirados-toggle").innerText()), "'Tirados da lista' passa para 1");
  await page.reload({ waitUntil: "networkidle" }); await page.getByTestId("antiresgate-regras").waitFor({ timeout: 10000 }).catch(() => {});
  ok((await nomesNaGrade(page)).length === 2, "depois de recarregar a página o item continua fora da lista");

  // devolver
  await page.getByTestId("antiresgate-tirados-toggle").click();
  ok(await page.getByTestId("antiresgate-tirado").count() === 1 && /HAN PHOTOCARD RESGATE/.test(await page.getByTestId("antiresgate-tirado").innerText()), "abrindo 'Tirados da lista' aparece o item tirado");
  if (FOTOS) await page.screenshot({ path: `${FOTOS}/antiresgate-tirar-tirados.png`, fullPage: true });
  await page.getByTestId("antiresgate-devolver").click(); await page.waitForTimeout(500);
  const c2 = reg.chamadas.at(-1);
  ok(reg.chamadas.length === 2 && c2.corpo.p_id === 22 && c2.corpo.p_tirar === false, "devolver chama a mesma função com tirar = false no mesmo item");
  nomes = await nomesNaGrade(page);
  ok(nomes.length === 3 && nomes.some(n => /HAN/.test(n)), "o item volta para a lista");
  ok(/voltou a ficar visível/.test(await page.getByTestId("antiresgate-aviso-admin").innerText()) && /Tirados da lista \(0\)/.test(await page.getByTestId("antiresgate-tirados-toggle").innerText()), "aviso de que voltou e 'Tirados da lista' volta a 0");
  ok(await semRolagemLateral(page), "no celular (390px) sem rolagem lateral");
  ok(erros.length === 0, "sem erro de script" + (erros.length ? ": " + erros.join(" | ") : ""));
  await ctx.close();
}

// ── 2) joiner comum: nada de administração ───────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ admin: false });
  await abrir(page);
  ok((await nomesNaGrade(page)).length === 3 && await page.getByTestId("antiresgate-tirar").count() === 0 && await page.getByTestId("antiresgate-tirados").count() === 0, "joiner comum: sem botão 'tirar da lista' e sem a seção 'Tirados'");
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

// ── 3) o banco recusa (sem permissão): nada muda e a mensagem aparece ────────────────────────────────────────────────
const rotuloModo = { erro: "função recusa: somente a administração", naoexiste: "função recusa: item não encontrado/não é disponível", semsql: "função ainda não aplicada no banco" };
const esperado = { erro: /somente a administração/, naoexiste: /item não encontrado/, semsql: /falta aplicar o SQL antiresgate_tirar_da_lista\.sql/ };
for (const modo of ["erro", "naoexiste", "semsql"]) {
  const { ctx, page, erros } = await nova({ admin: true, negar: modo });
  await abrir(page);
  await cartao(page, "HAN PHOTOCARD RESGATE").getByTestId("antiresgate-tirar").click(); await page.waitForTimeout(400);
  const corpo = await page.locator("body").innerText();
  ok(/Não consegui tirar da lista/.test(corpo) && esperado[modo].test(corpo) && /Nada foi alterado/.test(corpo) && (await nomesNaGrade(page)).length === 3 && /Tirados da lista \(0\)/.test(await page.getByTestId("antiresgate-tirados-toggle").innerText()), `${rotuloModo[modo]}: mensagem clara, o item continua na lista`);
  if (modo === "semsql") {
    await page.getByTestId("antiresgate-tirados-toggle").click();
    ok(/Não consegui carregar a lista de tirados/.test(await page.getByTestId("antiresgate-tirados-erro").innerText()), "sem a função: a seção 'Tirados' avisa que não conseguiu carregar (em vez de mostrar 'nenhum')");
  }
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DE TIRAR DA LISTA PASSARAM");
process.exit(falhas ? 1 : 0);
