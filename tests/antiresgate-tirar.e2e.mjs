// Teste de navegador: a administração pode TIRAR itens da lista da página /antiresgate (e devolver). API SIMULADA (Playwright): NÃO toca no Supabase real.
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

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

// cen: { admin, negar: 'vazio' | 'erro' (o banco recusa a mudança) }
async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const uid = cen.admin ? "00000000-0000-0000-0000-0000000000aa" : "00000000-0000-0000-0000-000000000007";
  const email = cen.admin ? DONA.email : ANA.email;
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [cen.admin ? DONA : ANA, REF, sessaoDe(uid, email)]);
  const ocultos = new Set();                       // ids que o "banco" está escondendo (oculto_joiner = true)
  const reg = { patches: [], deletes: [], rpc: [] };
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
      if (tabela === "masterlist" && "oculto_joiner" in corpo) {
        if (cen.negar === "erro") return json(403, { code: "42501", message: "new row violates row-level security policy for table \"masterlist\"" });
        if (cen.negar === "vazio") return json(200, []);                  // RLS silenciosa: nenhuma linha atingida
        const id = Number((/id=eq\.(\d+)/.exec(busca) || [])[1]);
        if (corpo.oculto_joiner) ocultos.add(id); else ocultos.delete(id);
        return json(200, [{ id }]);
      }
      return json(200, [{ id: 1 }]);
    }
    if (tabela === "masterlist") {
      if (/oculto_joiner=eq\.true/.test(busca)) return json(200, TODOS.filter(i => ocultos.has(i.id)), { "content-range": "*/0" });
      return json(200, [], { "content-range": "*/0" });
    }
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
  ok(dTirar.length === 1 && /Tirar "HAN PHOTOCARD RESGATE"/.test(dTirar[0]) && /Nada é apagado da masterlist nem da planilha/.test(dTirar[0]) && reg.patches.filter(x => x.tabela === "masterlist").length === 0, "pede confirmação (e explica que nada é apagado); cancelando, nada é gravado");
  ok((await nomesNaGrade(page)).length === 3, "cancelando, o item continua na lista");

  // confirmar
  decidir(true);
  await cartao(page, "HAN PHOTOCARD RESGATE").getByTestId("antiresgate-tirar").click(); await page.waitForTimeout(400);
  const p = reg.patches.at(-1);
  ok(p && p.tabela === "masterlist" && /id=eq\.22/.test(p.busca) && Object.keys(p.corpo).join() === "oculto_joiner" && p.corpo.oculto_joiner === true, "confirmando: só grava oculto_joiner = true no item certo (id 22), nenhum outro campo");
  ok(reg.deletes.length === 0, "nenhuma linha é APAGADA (só ocultada)");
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
  const d = reg.patches.at(-1);
  ok(d && /id=eq\.22/.test(d.busca) && Object.keys(d.corpo).join() === "oculto_joiner" && d.corpo.oculto_joiner === false, "devolver grava só oculto_joiner = false no mesmo item");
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
for (const modo of ["vazio", "erro"]) {
  const { ctx, page, erros } = await nova({ admin: true, negar: modo });
  await abrir(page);
  await cartao(page, "HAN PHOTOCARD RESGATE").getByTestId("antiresgate-tirar").click(); await page.waitForTimeout(400);
  const corpo = await page.locator("body").innerText();
  ok(/Não consegui tirar da lista/.test(corpo) && /Nada foi alterado/.test(corpo) && (await nomesNaGrade(page)).length === 3 && /Tirados da lista \(0\)/.test(await page.getByTestId("antiresgate-tirados-toggle").innerText()), `banco recusa (${modo === "vazio" ? "0 linhas atingidas" : "erro de permissão"}): mensagem clara, o item continua na lista`);
  ok(erros.length === 0, "sem erro de script");
  await ctx.close();
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES DE TIRAR DA LISTA PASSARAM");
process.exit(falhas ? 1 : 0);
