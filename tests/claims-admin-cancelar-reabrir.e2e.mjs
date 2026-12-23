// Teste de navegador do painel Admin > Claims: cancelar um claim e reabrir um set JÁ CONFIRMADO. API SIMULADA (Playwright): não toca no Supabase real.
// Uso: node tests/claims-admin-cancelar-reabrir.e2e.mjs [pasta-para-capturas-de-tela]
import { chromium } from "playwright";
import { createServer } from "vite";

process.env.VITE_JOINERS_AUTH = "true";
const TELAS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const REF = "ghjfsmwwcfpfvrouyrka", PORTA = 5193;
const OWNER = { id: 1, cog: "nandaverseo_c", nome: "Dona", nome_site: "Dona", email: "dona@exemplo.com", twitter: "@nandaverseo_c", confirmado: true };
const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = () => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: ADMIN_ID, email: "dona@exemplo.com", role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(Date.now() / 1000) + 3600 })}.assinatura`;
const sessao = () => ({ access_token: jwt(), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-1",
  user: { id: ADMIN_ID, aud: "authenticated", role: "authenticated", email: "dona@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const EV = (id, nome, membros) => ({ id, nome, valor: 130, prazo: "28/DEZEMBRO", abertura: "2026-12-09T14:00:00Z", membros, sets_iniciais: 1, status: "ativo", foto_url: null, limite_por_joiner: 5, sem_novos_sets: false, created_at: "2026-12-09T13:00:00Z" });
const R = (id, evento, set, cog, nome, membro, status = "pendente") => ({ id, evento_id: evento, set_id: set, joiner_cog: cog, joiner_nome: nome, membro, status, is_admin: false, created_at: `2026-12-09T14:${String(id).padStart(2, "0")}:00Z` });
const estado = () => ({
  eventos: [EV(71, "SKZOO MUSIC BOX TESTE", ["Unidade"]), EV(72, "EVENTO DOIS MEMBROS", ["Han", "Felix"])],
  sets: [
    { id: 10, evento_id: 71, numero: 1, status: "confirmado" }, { id: 11, evento_id: 71, numero: 2, status: "confirmado" },
    { id: 12, evento_id: 72, numero: 1, status: "confirmado" },
  ],
  reservas: [R(1, 71, 10, "edl", "Edleia Maria", "Unidade"), R(2, 71, 11, "lud", "Lu Velho", "Unidade"), R(3, 72, 12, "ana", "Ana", "Han")],
});

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1200, height: 1300 } });
await ctx.addInitScript(([u, sess, ref]) => {
  localStorage.setItem("anticeg_user_v2", JSON.stringify(u)); localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
  localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
  localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sess));
}, [OWNER, sessao(), REF]);
let est = estado(); const reg = { patches: [], externos: [] }; let recusarSets = false;
await ctx.route("**/*", route => {
  const req = route.request(), u = req.url(), m = req.method(); const url = decodeURIComponent(u);
  if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
  const json = (status, body, h = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...h } });
  if (u.includes("supabase.co/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); if (p === "/user") return json(200, sessao().user); if (p === "/logout") return route.fulfill({ status: 204, body: "" }); return json(200, sessao()); }
  const rpc = (u.match(/\/rest\/v1\/rpc\/([a-z_0-9]+)/) || [])[1];
  if (rpc) return rpc === "is_admin" ? json(200, true) : json(200, []);
  if (m === "PATCH") {
    const t = /\/rest\/v1\/(claim_sets|claim_reservas)\?/.exec(url); const corpo = JSON.parse(req.postData() || "{}");
    if (t) {
      reg.patches.push({ tabela: t[1], url, corpo });
      if (t[1] === "claim_sets" && recusarSets) return json(403, { message: "permission denied for table claim_sets", code: "42501" });
      const id = /[?&]id=eq\.(\d+)/.exec(url)?.[1]; const eq = /[?&]status=eq\.([a-z_]+)/.exec(url)?.[1]; const inn = /[?&]status=in\.\(([^)]*)\)/.exec(url)?.[1]?.split(",").map(s => s.replace(/"/g, ""));
      (t[1] === "claim_sets" ? est.sets : est.reservas).forEach(x => { if ((id == null || x.id === Number(id)) && (!eq || x.status === eq) && (!inn || inn.includes(x.status))) Object.assign(x, corpo); });
    }
    return route.fulfill({ status: 204, body: "" });
  }
  if (m === "POST") return json(201, []);
  if (u.includes("/rest/v1/claim_eventos")) return json(200, est.eventos);
  if (u.includes("/rest/v1/claim_sets")) return json(200, est.sets);
  if (u.includes("/rest/v1/claim_reservas")) {
    let lista = est.reservas.filter(x => x.status !== "cancelado");
    if (/set_id=is\.null/.test(url)) lista = lista.filter(x => x.set_id == null); else if (/set_id=in\./.test(url) || /set_id=eq\./.test(url)) lista = lista.filter(x => x.set_id != null);
    const cog = /joiner_cog=eq\.([^&]+)/.exec(url); if (cog) lista = lista.filter(x => x.joiner_cog === cog[1]);
    const mb = /membro=eq\.([^&]+)/.exec(url); if (mb) lista = lista.filter(x => x.membro === mb[1]);
    const sid = /set_id=eq\.(\d+)/.exec(url); if (sid) lista = lista.filter(x => x.set_id === Number(sid[1]));
    return json(200, lista);
  }
  if (u.includes("supabase.co/rest/v1/")) { const objeto = (req.headers()["accept"] || "").includes("pgrst.object"); if (u.includes("/rest/v1/joiners") && objeto) return json(200, OWNER); return json(200, objeto ? {} : [], { "content-range": "*/0" }); }
  if (!/^(data|blob):/.test(u) && !/fonts\.(googleapis|gstatic)\.com/.test(u)) reg.externos.push(u);
  return route.fulfill({ status: 204, body: "" });
});
const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
const dialogos = []; let aceitar = true;
page.on("dialog", async d => { dialogos.push({ tipo: d.type(), msg: d.message() }); if (aceitar || d.type() === "alert") await d.accept(); else await d.dismiss(); });
const corpo = () => page.locator("body").innerText();
const setTxt = async (nomeEv, n) => { const t = await corpo(); const i = t.indexOf(nomeEv); const resto = t.slice(i); const m = new RegExp(`SET ${n}\\b[\\s\\S]*?(?=SET ${n + 1}\\b|STANDBY|\\+ NOVO SET|$)`).exec(resto); return m ? m[0] : ""; };

await page.goto(`http://localhost:${PORTA}/admin`, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
const modal = page.getByTestId("ativacao-modal");
if (await modal.count()) { await modal.getByTestId("fechar-acesso").click().catch(() => {}); await page.waitForTimeout(1200); await page.goto(`http://localhost:${PORTA}/admin`, { waitUntil: "networkidle" }); await page.waitForTimeout(900); }
await page.waitForSelector(".admin-sidebar-group", { timeout: 15000 }).catch(() => {});
await page.locator("button.admin-sidebar-item", { hasText: /Claims/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(1200);
await page.getByText("SKZOO MUSIC BOX TESTE", { exact: true }).click(); await page.waitForTimeout(600);

// 1) set confirmado: aparece "reabrir" e o × de cancelar claim
ok(/✓ confirmado · 1\/1 claims/.test(await setTxt("SKZOO MUSIC BOX TESTE", 1)), "o set 1 aparece como confirmado, 1/1 claims");
ok(await page.getByTestId("reabrir-set").count() === 2 && await page.getByTestId("cancelar-claim").count() === 2, "nos sets confirmados há o botão 'reabrir' e o × de cancelar claim");
if (TELAS) await page.screenshot({ path: `${TELAS}/claims-confirmado.png`, fullPage: true });

// 2) cancelar o claim: se dizer NÃO, nada é gravado
aceitar = false; dialogos.length = 0;
await page.getByTestId("cancelar-claim").first().click(); await page.waitForTimeout(500);
ok(dialogos.length === 1 && /CONFIRMADO/.test(dialogos[0].msg) && /Edleia Maria/.test(dialogos[0].msg) && reg.patches.length === 0, "cancelar claim de set confirmado PERGUNTA antes (cita o nome e que o set está confirmado); dizendo não, nada é gravado");

// 3) dizendo SIM: o claim é cancelado e o set é reaberto
aceitar = true; dialogos.length = 0;
await page.getByTestId("cancelar-claim").first().click(); await page.waitForTimeout(1000);
const cancel = reg.patches.find(p => p.tabela === "claim_reservas" && p.corpo.status === "cancelado");
const reab = reg.patches.find(p => p.tabela === "claim_sets" && p.corpo.status === "aberto");
ok(!!cancel && /id=eq\.1\b/.test(cancel.url), "a reserva da Edleia (id 1) vira 'cancelado'");
ok(!!reab && /id=eq\.10\b/.test(reab.url) && reab.corpo.closed_at === null && /status=in\./.test(reab.url), "o set 1 volta para 'aberto' (closed_at vazio), só se estava fechado/confirmado");
const s1 = await setTxt("SKZOO MUSIC BOX TESTE", 1);
ok(/aberto · 0\/1 claims/.test(s1) && /\+ vaga/.test(s1), "na tela: set 1 aberto, 0/1 claims e o botão '+ vaga'");
ok(/removido de Edleia Maria/.test(await corpo()) && await page.getByRole("button", { name: /desfazer/ }).count() === 1, "aparece o aviso 'removido de Edleia Maria' com o botão desfazer");
ok(/✓ confirmado · 1\/1 claims/.test(await setTxt("SKZOO MUSIC BOX TESTE", 2)), "o set 2 não foi mexido (continua confirmado)");

// 4) desfazer: a reserva volta e o set volta a CONFIRMADO (não só fechado)
await page.getByRole("button", { name: /desfazer/ }).click(); await page.waitForTimeout(1000);
const volta = reg.patches.filter(p => p.tabela === "claim_sets" && p.corpo.status === "confirmado");
ok(est.reservas.find(x => x.id === 1).status === "pendente" && volta.length === 1, "desfazer: a reserva volta a 'pendente' e o set volta a 'confirmado'");
ok(/✓ confirmado · 1\/1 claims/.test(await setTxt("SKZOO MUSIC BOX TESTE", 1)), "na tela: set 1 de novo confirmado, 1/1");

// 5) reabrir um set confirmado CHEIO: vai para fechado
reg.patches.length = 0; dialogos.length = 0;
await page.getByTestId("reabrir-set").nth(1).click(); await page.waitForTimeout(900);
const pf = reg.patches.find(p => p.tabela === "claim_sets");
ok(dialogos.length === 1 && /Reabrir o SET 2/.test(dialogos[0].msg) && /fechado/.test(dialogos[0].msg), "reabrir pergunta antes e explica que o set cheio volta para 'fechado'");
ok(!!pf && pf.corpo.status === "fechado" && /id=eq\.11\b/.test(pf.url) && /status=eq\.confirmado/.test(pf.url), "o set 2 vira 'fechado' (só se ainda estava confirmado)");
const s2 = await setTxt("SKZOO MUSIC BOX TESTE", 2);
ok(/✓ fechado · 1\/1 claims/.test(s2) && /CONFIRMAR SET/i.test(await corpo()), "na tela: set 2 fechado, com o botão de confirmar de novo");
await page.screenshot({ path: TELAS ? `${TELAS}/claims-reaberto.png` : undefined, fullPage: true }).catch(() => {});

// 6) cancelar claim num set FECHADO continua sem perguntar (comportamento de antes)
dialogos.length = 0; reg.patches.length = 0;
await page.getByTestId("cancelar-claim").nth(1).click(); await page.waitForTimeout(900);
ok(dialogos.length === 0 && reg.patches.some(p => p.tabela === "claim_reservas" && p.corpo.status === "cancelado"), "cancelar claim de set só fechado continua direto, como antes");

// 7) reabrir um set confirmado com VAGA: vai para aberto
await page.getByText("EVENTO DOIS MEMBROS", { exact: true }).click(); await page.waitForTimeout(600);
reg.patches.length = 0; dialogos.length = 0;
await page.getByTestId("reabrir-set").last().click(); await page.waitForTimeout(900);
const pa = reg.patches.find(p => p.tabela === "claim_sets" && /id=eq\.12\b/.test(p.url));
ok(/"aberto"/.test(dialogos[0]?.msg || "") && !!pa && pa.corpo.status === "aberto" && pa.corpo.closed_at === null, "set confirmado com vaga livre volta para 'aberto'");

// 8) o banco recusa: avisa em vez de fingir que deu certo
est = estado(); await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(1500);
await page.locator("button.admin-sidebar-item", { hasText: /Claims/ }).first().click().catch(() => {}); await page.waitForTimeout(1000);
await page.getByText("EVENTO DOIS MEMBROS", { exact: true }).click(); await page.waitForTimeout(600);
recusarSets = true; dialogos.length = 0;
await page.getByTestId("reabrir-set").last().click(); await page.waitForTimeout(900);
ok(dialogos.some(d => d.tipo === "alert" && /Não consegui reabrir o set/.test(d.msg) && /permission denied/.test(d.msg)), "se o banco recusar, aparece o aviso 'Não consegui reabrir o set' com o motivo");
ok(est.sets.find(x => x.id === 12).status === "confirmado", "e o set continua confirmado");

ok(reg.externos.length === 0, "nenhuma chamada fora do site e do Supabase simulado");
ok(erros.length === 0, "nenhum erro de JavaScript" + (erros.length ? ": " + erros[0] : ""));
await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo."); process.exit(falhas ? 1 : 0);
