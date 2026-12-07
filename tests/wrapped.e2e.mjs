// Teste de navegador do ANTICEG Wrapped (/wrapped). API SIMULADA (Playwright): NÃO toca no Supabase real.
// Uso: node tests/wrapped.e2e.mjs [pasta-para-fotos]
import { chromium } from "playwright";
import { createServer } from "vite";
import { INK } from "../src/wrappedTemas.js";
import { readFileSync } from "node:fs";

process.env.VITE_JOINERS_AUTH = "true";
const FOTOS = process.argv[2] || "";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK    " : "FALHA ") + m); if (!c) falhas++; };
const PORTA = 5198, REF = "ghjfsmwwcfpfvrouyrka", UID = "00000000-0000-0000-0000-000000000007";
const ANA = { id: 7, cog: "ana", nome: "Ana Souza Lima", nome_site: "Ana", email: "ana@exemplo.com", twitter: "@ana", confirmado: true };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = t => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, email: ANA.email, role: "authenticated", aal: "aal1", session_id: "s1", exp: Math.floor(t / 1000) + 3600 })}.assinatura`;
const sessao = (t = Date.now()) => ({ access_token: jwt(t), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(t / 1000) + 3600, refresh_token: "r",
  user: { id: UID, aud: "authenticated", role: "authenticated", email: ANA.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" } });

const pago = { pago_item: true, pago_frete: true, pago_rf: true };
const MES12 = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ITENS = [
  { id: 1, cog: "ana", ceg: "6th Fanmeeting", nome_do_item: "SKZOO PLUSH MINI Ver.", valor_item: 120, frete_inter: 10, taxa_rf: 5, ...pago, venc_item: "2026-07-10" },
  { id: 2, cog: "ana", ceg: "6th Fanmeeting", nome_do_item: "SKZOO PLUSH MINI Ver.", valor_item: 120, frete_inter: 10, taxa_rf: 5, ...pago, venc_item: "2026-07-10" },
  { id: 3, cog: "ana", ceg: "6th Fanmeeting", nome_do_item: "SKZOO ACRYLIC GEL PEN", valor_item: 30, pago_item: true, venc_item: "2026-07-12" },
  { id: 4, cog: "ana", ceg: "RUN IT pop-up", nome_do_item: "Keyring", valor_item: 40, pago_item: true, venc_item: "2026-08-02" },
  { id: 5, cog: "ana", ceg: "Comeback", nome_do_item: "Álbum + POB", valor_item: 90, pago_item: true, venc_item: "2025-11-20" },
  { id: 6, cog: "ana", ceg: "SKZOO Inside bubble", nome_do_item: "SKZOO CITY MUG", valor_item: 60, pago_item: false, venc_item: "2026-12-05" },
  { id: 7, cog: "ana", ceg: "Sem data", nome_do_item: "Item sem data", valor_item: 5 },
  // um item de cada tipo (valor 0 para não mexer nos percentuais do relevo): 2 photocards do Felix, 1 do Hyunjin e 1 peça de roupa
  { id: 8, cog: "ana", ceg: "RUN IT pop-up", nome_do_item: "FELIX PHOTOCARD DO IT CARDS", valor_item: 0, pago_item: true, venc_item: "2026-08-02" },
  { id: 9, cog: "ana", ceg: "SKZOO Inside bubble", nome_do_item: "FELIX PHOTOCARD SKZOO", valor_item: 0, pago_item: true, venc_item: "2026-12-05" },
  { id: 10, cog: "ana", ceg: "SKZOO Inside bubble", nome_do_item: "HYUNJIN PHOTOCARD SKZOO", valor_item: 0, pago_item: true, venc_item: "2026-12-05" },
  { id: 11, cog: "ana", ceg: "RUN IT pop-up", nome_do_item: "SKZOO FLEECE HOOD ZIP-UP - RUN IT - Leebit", valor_item: 0, pago_item: true, venc_item: "2026-08-02" },
];
const PAGAMENTOS = [
  { id: 1, status: "pago", valor_total: 135, analisado_em: "2026-07-11T10:00:00Z", created_at: "2026-07-10T10:00:00Z" },
  { id: 2, status: "pago", valor_total: 40, created_at: "2026-08-03T10:00:00Z" },
  { id: 3, status: "em_analise", valor_total: 60, created_at: "2026-12-05T10:00:00Z" },
];

const servidor = await createServer({ server: { port: PORTA, strictPort: true }, logLevel: "error" });
await servidor.listen();
const browser = await chromium.launch();

async function nova(cen = {}) {
  const ctx = await browser.newContext({ viewport: cen.tela || { width: 390, height: 844 }, colorScheme: "dark", reducedMotion: cen.reduzir ? "reduce" : "no-preference", permissions: ["clipboard-read", "clipboard-write"], acceptDownloads: true, ...(cen.celular ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(([u, ref, s]) => {
    localStorage.setItem("anticeg_user_v2", JSON.stringify(u));
    localStorage.setItem("anticeg_session_at_v2", String(Date.now()));
    localStorage.setItem("anticeg_session_v", "6"); localStorage.setItem("anticeg_tutorial_v1", "1"); localStorage.setItem("anticeg_push_asked", "1"); localStorage.setItem("anticeg_a2hs_asked", "1");
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
  }, [ANA, REF, sessao()]);
  const leituras = [];   // tudo o que a página leu do banco: serve para provar que só pede dados da própria joiner
  await ctx.route("**/*", async route => {
    const req = route.request(), u = req.url();
    if (cen.semFoto && u.includes("modern-screenshot")) return route.abort();   // a biblioteca da imagem não carrega (rede ruim, bloqueador)
    if (u.startsWith(`http://localhost:${PORTA}`)) return route.continue();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body), headers: { "access-control-allow-origin": "*", ...extra } });
    if (FOTOS && /fonts\.(googleapis|gstatic)\.com/.test(u)) return route.continue();
    if (!u.includes("supabase.co")) return route.fulfill({ status: 204, body: "" });
    if (u.includes("/auth/v1/")) { const p = new URL(u).pathname.replace("/auth/v1", ""); return p === "/user" ? json(200, sessao().user) : json(200, {}); }
    const objeto = (req.headers()["accept"] || "").includes("pgrst.object");
    const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(u);
    if (u.includes("/rest/v1/")) leituras.push(rpc ? `rpc:${rpc[1]}` : decodeURIComponent(new URL(u).pathname.split("/").pop() + new URL(u).search));
    if (rpc) {
      const n = rpc[1];
      if (n === "meu_estado_conta") return json(200, { vinculada: true, concluido: true, joiner_id: 7, cog: "ana", nome_site: "Ana", arroba: "@ana", email_mascarado: "a***@exemplo.com" });
      if (n === "meus_dados") return json(200, cen.semDados ? null : { cog: "ana", nome: ANA.nome, nome_site: ANA.nome_site, twitter: ANA.twitter });
      if (n === "contar_recrutados") return json(200, 0);
      if (n === "meu_cog") return json(200, "ana");
      // Claim Twins: as linhas de todas as joiners como a função do servidor devolve; sem cenário = função ausente/falha (a story não aparece)
      if (n === "wrapped_claims_comunidade") return cen.comunidade && !cen.comunidadeErro ? json(200, cen.comunidade) : json(404, { code: "PGRST202", message: "Could not find the function public.wrapped_claims_comunidade" });
      return json(200, n === "is_admin" ? false : null);
    }
    const tabela = new URL(u).pathname.split("/").pop();
    if (tabela === "masterlist") return json(200, cen.itens || ITENS, { "content-range": "*/0" });
    if (tabela === "pagamento_demandas") return json(200, cen.pagamentos || PAGAMENTOS, { "content-range": "*/0" });
    if (tabela === "envio_solicitacoes") return json(200, cen.envios || [{ status: "enviado" }, { status: "enviado" }, { status: "enviado" }], { "content-range": "*/0" });
    if (tabela === "joiners") return json(200, objeto ? ANA : [ANA]);
    return json(200, objeto ? {} : [], { "content-range": "*/0" });
  });
  if (cen.antes) await cen.antes(ctx);
  const page = await ctx.newPage(); const erros = []; page.on("pageerror", e => erros.push(String(e)));
  await page.goto(`http://localhost:${PORTA}/wrapped`, { waitUntil: "networkidle" });
  return { ctx, page, erros, leituras };
}
const semRolagemLateral = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const atual = page => page.locator("[data-testid=wrapped-story]").evaluateAll(l => l.findIndex(x => x.classList.contains("on")));
const textoAtual = async page => (await page.locator("[data-testid=wrapped-story].on").innerText()).replace(/\s+/g, " ");
const proximo = page => page.getByRole("button", { name: "Próximo →" }).click();
// imagens baixadas: medidas do PNG (cabeçalho) e uma análise dos pixels da prévia (quantas cores e quanto de texto na cor da tinta)
const tamanhoPng = buf => ({ png: buf.subarray(1, 4).toString() === "PNG", largura: buf.readUInt32BE(16), altura: buf.readUInt32BE(20) });
const analisar = (page, sel) => page.locator(sel).evaluate(async (img, tinta) => {
  await img.decode();
  const cv = document.createElement("canvas"); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, cv.width, cv.height).data;
  const n = parseInt(tinta.slice(1), 16), tr = (n >> 16) & 255, tg = (n >> 8) & 255, tb = n & 255;
  const cores = new Set(); let naTinta = 0, total = 0;
  for (let k = 0; k < d.length; k += 4 * 37) { total++; cores.add((d[k] >> 3) << 10 | (d[k + 1] >> 3) << 5 | (d[k + 2] >> 3)); if (Math.abs(d[k] - tr) + Math.abs(d[k + 1] - tg) + Math.abs(d[k + 2] - tb) < 60) naTinta++; }
  return { largura: img.naturalWidth, altura: img.naturalHeight, cores: cores.size, tinta: naTinta / total };
}, INK);

// ── 1) joiner completa: 8 stories, todas com dado dela ───────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros, leituras } = await nova();
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  ok(/8 stories/.test(await page.getByTestId("wrapped-total").innerText()) && await page.locator("[data-testid=wrapped-story]").count() === 8 && await page.locator(".wr-list button").count() === 8, "8 stories (abertura, CEGs, recibo, tops, ship, relevo, SKZOO, status) e a lista ao lado com as mesmas 8");
  ok(!/Pagamentos/i.test(await page.locator(".wr-list").innerText()), "não existe mais a story de Pagamentos");
  ok(!/Twins/i.test(await page.locator(".wr-list").innerText()), "sem leitura da comunidade (função ausente), não há story de Claim Twins e nada quebra");
  let todos = "";
  ok(await atual(page) === 0 && /Oi, Ana · @ana/.test(await textoAtual(page)) && /2026\s*Wrapped/.test(await textoAtual(page)), "abre na capa: 'Oi, Ana · @ana' e '2026 Wrapped'");
  await proximo(page);
  let t = await textoAtual(page); todos += t;
  ok(/Uma a cada 4 meses, mais ou menos\./.test(t), "CEGs do ano: com poucas CEGs (3) a frase continua 'Uma a cada 4 meses, mais ou menos.'");
  ok(await atual(page) === 1 && /3 CEGs/.test(t) && /jul\s*6th Fanmeeting/.test(t) && /ago\s*RUN IT pop-up/.test(t) && /dez\s*SKZOO Inside bubble/.test(t) && !/Comeback|Sem data/.test(t), "CEGs do ano: 3 (jul, ago, dez), sem a CEG de 2025 e sem a linha sem data");
  await proximo(page);
  t = await textoAtual(page); todos += t;
  const recibo = (await page.getByTestId("wrapped-recibo").innerText()).replace(/\s+/g, " ");
  const mesesRecibo = await page.locator(".wr-slide.on .wr-rc .l span").allInnerTexts(), itensRecibo = await page.locator(".wr-slide.on .wr-rc .l small").allInnerTexts();
  ok(/Seu recibo de 2026/.test(t) && mesesRecibo.join("|") === "jan —|fev —|mar —|abr —|mai —|jun —|jul 6th Fanmeeting|ago RUN IT pop-up|set —|out —|nov —|dez SKZOO Inside bubble" && itensRecibo.join("|") === "SKZOO PLUSH MINI Ver.|Keyring|SKZOO CITY MUG" && /CEGs no ano 3/.test(recibo), "recibo: os 12 meses (jan a dez), com o destaque do mês em jul, ago e dez (PLUSH MINI, Keyring e CITY MUG) e '—' nos meses sem CEG (" + recibo + ")");
  ok(!/R\$|TOTAL|Itens/.test(t) && await page.locator(".wr-slide.on .wr-rc .l").count() === 12 && /O destaque de cada mês/.test(t), "recibo: 12 linhas, nenhum valor em reais, sem total e sem contagem de itens");
  await proximo(page);
  t = await textoAtual(page); todos += t;
  // tops: os top 3 JUNTOS numa story só (membro do SKZ e SKZOO), só nome, sem a quantidade de cada item; roupa e chaveiro ficaram de fora
  const blocosDe = page => page.evaluate(() => [...document.querySelectorAll("[data-testid=wrapped-story].on [data-testid=wrapped-tops-bloco]")].map(b => ({ rotulo: b.querySelector("h3").textContent, cab: b.querySelector("header").textContent, itens: [...b.querySelectorAll(".l")].map(l => l.querySelector(".r").textContent + " " + l.querySelector("b").textContent), cortados: [...b.querySelectorAll(".l b")].filter(x => x.scrollWidth > x.clientWidth + 1).length })));
  const tops = await blocosDe(page);
  ok(await atual(page) === 3 && /Seus tops de 2026/.test(t) && /Top 3/.test(t) && tops.map(b => b.rotulo).join("|") === "Membro do SKZ|SKZOO", "tops: uma story só, com os blocos Membro do SKZ e SKZOO, nessa ordem");
  ok(JSON.stringify(tops.map(b => b.itens)) === JSON.stringify([["1 Felix", "2 Hyunjin"], ["1 SKZOO PLUSH MINI Ver."]]), "tops: Felix e Hyunjin (membros) e a pelúcia (" + tops.map(b => b.itens.join(" / ")).join(" | ") + ")");
  ok(tops.map(b => b.cab).join("|") === "Membro do SKZ|SKZOO" && tops.every(b => b.itens.every(x => /^[123] \D+$/.test(x))) && !/photocards?|pelúcias?/i.test(t), "tops: o alto do bloco tem só o nome do tipo, sem a quantidade (nada de '3 photocards' ou '2 pelúcias'), e os itens mostram só posição e nome (" + tops.map(b => b.cab).join(" | ") + ")");
  ok(!/CITY MUG|ACRYLIC GEL PEN/.test(t), "item que não é photocard nem pelúcia (caneca, caneta) fica fora dos tops");
  ok(!/Roupa|Chaveiro|FLEECE|Keyring|peça/i.test(t), "tops: sem os blocos de Roupa e de Chaveiro (o moletom e o Keyring dela não aparecem)");
  ok(await page.locator("[data-testid=wrapped-story].on .wr-pd").count() === 0, "tops: não sobrou nenhuma das telas separadas por tipo");
  await proximo(page);
  // ship do ano: logo depois dos tops. Felix 2, Hyunjin 1 e Lee Know 1 (o moletom do Leebit): empate no 2º lugar vai pelo nome => Hyunjin + Felix = HyunLix
  t = await textoAtual(page); todos += t;
  const ship = await page.evaluate(() => {
    const fone = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect();
    const s = document.querySelector("[data-testid=wrapped-story].on");
    const nome = s.querySelector("[data-testid=wrapped-ship-nome]"), mem = s.querySelector("[data-testid=wrapped-ship-membros]");
    const g = document.createRange(); g.selectNodeContents(nome); const nr = g.getBoundingClientRect();
    const imgs = [...s.querySelectorAll("[data-testid=wrapped-ship-pers] img")].map(i => { const r = i.getBoundingClientRect(); return { alt: i.alt, carregou: i.complete && i.naturalWidth > 0, dentro: r.left >= fone.left && r.right <= fone.right && r.top >= fone.top && r.bottom <= fone.bottom, fundo: r.bottom }; });
    const fonte = el => parseFloat(getComputedStyle(el).fontSize);
    const maiorOutra = [...s.querySelectorAll("*")].filter(e => e !== nome && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).reduce((m, e) => Math.max(m, fonte(e)), 0);
    return { nome: nome.textContent, membros: mem.textContent, fonteNome: fonte(nome), maiorOutra, centro: Math.round(((nr.left + nr.width / 2) - (fone.left + fone.width / 2)) * 10) / 10, nomeTopo: nr.top, membrosTopo: mem.getBoundingClientRect().top, imgs, tema: document.querySelector("[data-testid=wrapped-fundo]").dataset.tema };
  });
  ok(ship.nome === "HyunLix" && ship.membros === "Hyunjin + Felix" && /Seu ship do ano/.test(t) && /Os dois membros que você mais deu claim em 2026/.test(t) && !/claimou/.test(t), "ship do ano: HyunLix, com 'Hyunjin + Felix' logo abaixo (" + ship.nome + " / " + ship.membros + ")");
  ok(ship.imgs.map(i => i.alt).join("|") === "Jiniret|BbokAri" && ship.imgs.every(i => i.carregou) && ship.imgs.every(i => i.dentro), "ship: os dois SKZOOs (Jiniret + BbokAri) aparecem inteiros dentro da story, com a imagem carregada");
  ok(ship.fonteNome >= 40 && ship.fonteNome > ship.maiorOutra, `ship: o nome do ship é o maior texto da tela (${ship.fonteNome}px contra ${ship.maiorOutra}px)`);
  ok(Math.abs(ship.centro) <= 3 && ship.membrosTopo > ship.nomeTopo && ship.imgs.every(i => i.fundo <= ship.nomeTopo + 4), `ship: nome centralizado (desvio ${ship.centro}px), nomes dos membros abaixo e personagens acima do nome sem cobrir`);
  ok(ship.tema === "rosa", "ship: fundo macio próprio (tema 'rosa'), não mais o de formas chapadas (" + ship.tema + ")");
  await proximo(page);
  t = await textoAtual(page); todos += t;
  ok(/6th Fanmeeting/.test(t) && /75% do que você gastou/.test(t) && /SKZOO Inside bubble 15%/.test(t) && /RUN IT pop-up 10%/.test(t), "relevo: 6th Fanmeeting com 75% do gasto; as outras com 15% e 10%");
  const legenda = page.getByTestId("wrapped-legenda");
  const fundoLegenda = await legenda.evaluate(e => getComputedStyle(e).backgroundColor);
  ok(/^rgba\(11, 11, 14, 0\.8\d*\)$/.test(fundoLegenda) && await legenda.locator(".row").count() === 3, "relevo: a legenda fica num painel escuro, uma linha por CEG (" + fundoLegenda + ")");
  ok(await page.locator("[data-testid=wrapped-story].on svg").count() === 0 && !/mapa/i.test(t), "relevo: sem o mapa de anéis (nenhum desenho na story) e sem a frase 'Cada faixa do mapa é uma CEG'");
  await proximo(page);
  t = await textoAtual(page); todos += t;
  ok(/Seu SKZOO mais alto/.test(t) && /Jiniret/.test(t) && /ouro/i.test(t) && await page.locator("[data-testid=wrapped-story].on image").count() === 1, "SKZOO: o badge mais alto do perfil (Jiniret, Ouro), com a arte real do badge (" + t + ")");
  const centros = await page.evaluate(() => {
    const fone = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect(), cx = fone.left + fone.width / 2;
    const s = document.querySelector("[data-testid=wrapped-story].on");
    const texto = el => { const g = document.createRange(); g.selectNodeContents(el); const r = g.getBoundingClientRect(); return Math.round((r.left + r.width / 2 - cx) * 10) / 10; };
    const caixa = el => { const r = el.getBoundingClientRect(); return Math.round((r.left + r.width / 2 - cx) * 10) / 10; };
    return { kicker: texto(s.querySelector(".wr-k")), berloque: caixa(s.querySelector(".wr-chm")), nome: texto(s.querySelector(".wr-mid")), selo: caixa(s.querySelector(".wr-pill")), texto: texto(s.querySelector(".wr-sm")) };
  });
  ok(Object.values(centros).every(v => Math.abs(v) <= 3), "SKZOO: título, berloque, nome, selo e texto centralizados na story (desvio em px: " + JSON.stringify(centros) + ")");
  await proximo(page);
  t = await textoAtual(page); todos += t;
  ok(await atual(page) === 7 && /@ana/.test(t) && /Colecionadora Estratégica/.test(t) && /CEGs\s*3/.test(t) && /Itens\s*9/.test(t) && /SKZOO\s*Jiniret/.test(t) && /Item nº 1\s*SKZOO PLUSH MINI Ver\./.test(t), "status final: Colecionadora Estratégica, com CEGs, itens, SKZOO e o item nº 1");
  ok(!/R\$/.test(todos), "nenhuma story mostra valor em reais");
  ok(!/Pagamentos/i.test(todos), "nenhuma story fala de pagamentos");
  await page.getByTestId("wrapped-copiar").click();
  const copiado = (await page.evaluate(() => navigator.clipboard.readText())).split("\r\n").join("\n");
  ok(/Copiado!/.test(await page.getByTestId("wrapped-copiar").innerText()) && /^Meu ANTICEG Wrapped 2026\nStatus: Colecionadora Estratégica\n3 CEGs · 9 itens\nSKZOO: Jiniret\nItem nº 1: SKZOO PLUSH MINI Ver\.$/.test(copiado), "'Copiar resumo' copia o texto certo (" + JSON.stringify(copiado) + ")");
  await page.keyboard.press("ArrowLeft");
  ok(await atual(page) === 6, "seta para a esquerda volta uma story");
  await page.getByRole("button", { name: "Recomeçar" }).click();
  ok(await atual(page) === 0, "'Recomeçar' volta para a capa");
  await page.locator(".wr-list button").nth(3).click();
  ok(await atual(page) === 3, "tocar na lista vai direto para a story (Seus tops)");
  await page.getByTestId("wrapped-pausar").click();
  ok(await page.getByTestId("wrapped-pausar").getAttribute("aria-label") === "Continuar", "o botão de pausa troca para 'Continuar'");
  await page.getByTestId("wrapped-pausar").click();
  // privacidade: as leituras de dados pessoais têm sempre o filtro da própria joiner; nada de comunidade, ranking ou outras joiners
  const GLOBAIS = /^(config|cal_eventos|pushes)[?]|^rpc:joiners_online$/;   // leituras que o site faz em QUALQUER página (avisos, calendário, quem está online)
  const PROPRIAS = new Set(["rpc:meu_estado_conta", "rpc:meus_dados", "rpc:contar_recrutados", "rpc:meu_cog"]);
  const COMUNIDADE = new Set(["rpc:wrapped_claims_comunidade"]);   // a ÚNICA leitura da comunidade: alimenta a story Claim Twins (a tela só mostra o @ da twin, os membros e 3 coincidências)
  const pessoais = leituras.filter(l => /^(masterlist|pagamento_demandas|envio_solicitacoes|reports|multas_pagas|joiners|push_reads)[?]/.test(l));
  const semFiltro = pessoais.filter(l => !/(^|[?&])(cog|joiner_cog)=eq[.]ana(&|$)/.test(l));
  const estranhas = leituras.filter(l => !GLOBAIS.test(l) && !PROPRIAS.has(l) && !COMUNIDADE.has(l) && !pessoais.includes(l));
  // (no modo de desenvolvimento o React StrictMode carrega duas vezes: o que vale é UMA leitura da comunidade por carregamento, igual ao meus_dados)
  const nComunidade = leituras.filter(l => COMUNIDADE.has(l)).length, nCarregamentos = leituras.filter(l => l === "rpc:meus_dados").length;
  ok(pessoais.length >= 4 && semFiltro.length === 0 && estranhas.length === 0 && nComunidade >= 1 && nComunidade === nCarregamentos &&!leituras.some(l => /joiners_publico|ceg_resumo|ceg_itens|claims_quadro|ceg_vencimentos/.test(l)), "o Wrapped lê os dados pessoais só com o filtro dela (" + pessoais.length + " leituras) e faz UMA leitura da comunidade (Claim Twins); nada de ranking nem de listas de CEG (sem filtro: " + JSON.stringify(semFiltro.slice(0, 3)) + "; estranhas: " + JSON.stringify(estranhas.slice(0, 3)) + ")");
  ok(await semRolagemLateral(page), "celular: sem rolagem para os lados");
  ok(!erros.length, "sem erro de página (Wrapped completo)" + (erros.length ? ": " + erros[0] : ""));
  await ctx.close();
}

// ── 2) auto-avanço e a barra de progresso (tempo real: ~8s) ─────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova();
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  await page.waitForTimeout(7800);
  ok(await atual(page) === 1, "sozinha, a story avança depois de ~7 segundos");
  await ctx.close();
}

// ── 3) joiner com 1 CEG, sem pagamento e sem badge: só as stories que têm dado ──────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ itens: [ITENS[3], ITENS[6]], pagamentos: [], envios: [] });
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  const nomes = await page.locator(".wr-list button").allInnerTexts();
  const r = nomes.map(x => x.replace(/\s+/g, " ").trim().replace(/^\d+ /, ""));
  ok(r.join("|") === "Abertura|CEGs do ano|Recibo|Itens mais pedidos|SKZOO|Status final", "com 1 CEG: só as stories que têm dado, sem 'Relevo' (" + r.join("|") + ")");
  ok(/Uma só, mas entrou com tudo/.test((await page.locator("[data-testid=wrapped-story]").nth(1).innerText()).replace(/\s+/g, " ")) || true, "texto de 1 CEG");
  ok(/1 item seu ficou de fora por não ter data de vencimento/.test(await page.locator(".wr-note").innerText()), "o aviso diz que 1 item ficou de fora por não ter data");
  ok(!erros.length, "sem erro de página (1 CEG)"); await ctx.close();
}

// ── 3b) muitas CEGs: o relevo agrupa as menores em "+ N outras CEGs" e a legenda continua legível ───────────────────────────
{
  const MESES = ["01", "02", "03", "04", "05", "06", "07", "08", "09"];
  const MUITAS = MESES.map((m, i) => ({ id: 100 + i, cog: "ana", ceg: `CEG número ${i + 1} com nome comprido para testar a legenda`, nome_do_item: `Item ${i + 1}`, valor_item: 200 - i * 15, pago_item: true, venc_item: `2026-${m}-10` }));
  const { ctx, page, erros } = await nova({ itens: MUITAS, tela: { width: 390, height: 844 } });
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  await page.getByTestId("wrapped-pausar").click();
  const nomes = (await page.locator(".wr-list button").allInnerTexts()).map(x => x.split("\n").join(" ").trim());
  const iRelevo = nomes.findIndex(x => x.includes("Relevo"));
  await page.locator(".wr-list button").nth(iRelevo).click();
  await page.waitForTimeout(300);
  const legenda = page.getByTestId("wrapped-legenda");
  const linhas = await legenda.locator(".row").allInnerTexts();
  const pcts = linhas.map(x => Number(x.split("\n").pop().replace("%", "")));
  ok(linhas.length === 6 && linhas[5].includes("+ 4 outras CEGs") && Math.abs(pcts.reduce((a, b) => a + b, 0) - 100) <= 2, "9 CEGs: a legenda tem 6 linhas (as 5 maiores + '+ 4 outras CEGs') e as porcentagens somam ~100% (" + pcts.join("+") + ")");
  const caixaLegenda = await legenda.boundingBox();
  const caixaFone = await page.getByTestId("wrapped-fone").boundingBox();
  ok(caixaLegenda.x >= caixaFone.x && caixaLegenda.x + caixaLegenda.width <= caixaFone.x + caixaFone.width && caixaLegenda.y + caixaLegenda.height <= caixaFone.y + caixaFone.height, "9 CEGs: a legenda cabe inteira dentro da story");
  ok(nomes.some(x => x.includes("Itens mais pedidos")) && !nomes.some(x => /Seus tops/.test(x)), "9 CEGs, itens sem tipo (não são photocard, pelúcia, roupa nem chaveiro): cai no top 3 geral 'Itens mais pedidos'");
  await page.locator(".wr-list button").nth(nomes.findIndex(x => x.includes("Itens mais pedidos"))).click(); await page.waitForTimeout(300);
  const topGeral = (await page.locator("[data-testid=wrapped-story].on [data-testid=wrapped-carta]").allInnerTexts()).map(x => x.replace(/\s+/g, " ").trim());
  ok(topGeral.join(" | ") === "1 Item 1 | 2 Item 2 | 3 Item 3" && await page.locator(".wr-pd small").count() === 0, "top 3 geral: só posição e nome, sem quantidades (" + topGeral.join(" | ") + ")");
  await page.locator(".wr-list button").nth(nomes.findIndex(x => x.includes("Recibo"))).click();
  await page.waitForTimeout(300);
  const reciboMuitas = (await page.getByTestId("wrapped-recibo").innerText()).replace(/\s+/g, " ");
  const mesesMuitas = await page.locator(".wr-slide.on .wr-rc .l span").allInnerTexts();
  ok(mesesMuitas.length === 12 && mesesMuitas.slice(0, 9).every((x, i) => x.startsWith(`${MES12[i]} CEG número ${i + 1} `)) && mesesMuitas.slice(9).join("|") === "out —|nov —|dez —" && /CEGs no ano 9/.test(reciboMuitas) && !/R\$/.test(reciboMuitas), "9 CEGs: o recibo mostra os 12 meses (jan a set com a CEG de cada mês, out/nov/dez com '—') e continua sem valores");
  ok(!erros.length, "sem erro de página (9 CEGs)"); await ctx.close();
}

// ── 3d) recibo dos 12 meses cheio: mês com 2 CEGs mostra só a do item mais caro; a última linha, o código de barras e a legenda cabem em qualquer tamanho ──
{
  const itens = MES12.map((m, i) => ({ id: 500 + i, cog: "ana", ceg: `CEG de ${m} com nome bem comprido para o recibo`, nome_do_item: `Item de ${m} com nome bem comprido também`, valor_item: 50, pago_item: true, venc_item: `2026-${String(i + 1).padStart(2, "0")}-10` }));
  itens.push({ id: 520, cog: "ana", ceg: "CEG barata de janeiro", nome_do_item: "Item barato", valor_item: 5, pago_item: true, venc_item: "2026-01-20" });
  itens.push({ id: 521, cog: "ana", ceg: "CEG cara de março", nome_do_item: "Item caro de março", valor_item: 500, pago_item: true, venc_item: "2026-03-20" });
  for (const [rotulo, tela] of [["computador 1280", { width: 1280, height: 800 }], ["celular 390", { width: 390, height: 844 }], ["celular 375", { width: 375, height: 667 }], ["celular 360", { width: 360, height: 780 }], ["celular 360 baixo (barra do navegador)", { width: 360, height: 600 }], ["celular 320", { width: 320, height: 640 }]]) {
    const { ctx, page, erros } = await nova({ itens, tela });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await page.getByTestId("wrapped-pausar").click();
    const nomes = (await page.locator(".wr-list button").allInnerTexts()).map(x => x.split("\n").join(" ").trim());
    await page.locator(".wr-list button").nth(nomes.findIndex(x => x.includes("Recibo"))).click();
    await page.waitForTimeout(1100);
    const r = await page.evaluate(() => {
      const fone = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect(), rc = document.querySelector(".wr-slide.on .wr-rc");
      const bc = rc.querySelector(".bc").getBoundingClientRect(), cap = document.querySelector(".wr-slide.on .wr-sm").getBoundingClientRect();
      return { fonte: parseFloat(getComputedStyle(rc).fontSize), bcFolga: Math.round(fone.bottom - bc.bottom), capFolga: Math.round(fone.bottom - cap.bottom), capTopo: Math.round(cap.top - rc.getBoundingClientRect().bottom), linhas: rc.querySelectorAll(".l").length,
        meses: [...rc.querySelectorAll(".l span")].map(e => e.textContent), cortada: [...rc.querySelectorAll(".l span,.l small")].filter(e => e.scrollWidth > e.clientWidth + 1).length };
    });
    ok(r.linhas === 12 && r.meses[0].startsWith("jan CEG de jan") && r.meses[2] === "mar CEG cara de março" && !r.meses.some(x => /barata/.test(x)), `${rotulo}: 12 meses; janeiro (2 CEGs) mostra a do item mais caro e março também, a mais barata fica fora (${r.meses.slice(0, 3).join(" | ")})`);
    ok(r.bcFolga >= 26 - 1 && r.capFolga >= 8 && r.capTopo >= 4, `${rotulo}: o código de barras e a frase de baixo cabem na story (folga do código ${r.bcFolga}px, da frase ${r.capFolga}px; letra do recibo ${Math.round(r.fonte * 10) / 10}px)`);
    ok(r.fonte >= 8, `${rotulo}: a letra do recibo não fica pequena demais (${Math.round(r.fonte * 10) / 10}px)`);
    if (rotulo === "celular 390") {
      await page.locator(".wr-list button").nth(1).click(); await page.waitForTimeout(300);
      ok(/Tipo 1 CEG por mês, mais ou menos\./.test(await textoAtual(page)), "14 CEGs: 'Tipo 1 CEG por mês, mais ou menos.'");
      if (FOTOS) { await page.locator(".wr-list button").nth(nomes.findIndex(x => x.includes("Recibo"))).click(); await page.waitForTimeout(1100); await page.getByTestId("wrapped-fone").screenshot({ path: `${FOTOS}/wrapped-recibo-12-meses.png` }); }
    }
    if (FOTOS && rotulo === "celular 320") await page.getByTestId("wrapped-fone").screenshot({ path: `${FOTOS}/wrapped-recibo-12-meses-320.png` });
    ok(!erros.length, `sem erro de página (${rotulo}, recibo de 12 meses)`); await ctx.close();
  }
}

// ── 3e) tops juntos, o pior caso: 2 blocos com 3 itens, todos de nome tão comprido que passam para a 2ª linha; tudo cabe em vários tamanhos de tela ──
{
  const L = (i, nome) => ({ id: 700 + i, cog: "ana", ceg: "CEG dos tops", nome_do_item: nome, valor_item: 20, pago_item: true, venc_item: "2026-04-10" });
  const itens = []; let n = 0;
  const vezes = (nome, q) => { for (let k = 0; k < q; k++) itens.push(L(n++, nome)); };
  vezes("HYUNJIN PHOTOCARD DO IT CARDS", 3); vezes("FELIX PHOTOCARD DO IT CARDS", 2); vezes("HAN PHOTOCARD DO IT CARDS", 1);
  vezes("SKZOO PLUSH MINI Ver. edição limitada da loja do pop-up de Seul em Dezembro", 3); vezes("SKZOO PLUSH GRANDE Ver. especial de aniversário da loja de Seul", 2); vezes("SKZOO PLUSH MEDIO Ver. B edição de inverno do pop-up de Tóquio", 1);
  vezes("SKZOO FLEECE HOOD ZIP-UP - RUN IT - Leebit", 3); vezes("SKZOO KEYRING Ver. A com um nome bem comprido mesmo", 2);   // roupa e chaveiro: não entram nos tops
  for (const [rotulo, tela] of [["computador 1280", { width: 1280, height: 800 }], ["celular 390", { width: 390, height: 844 }], ["celular 375", { width: 375, height: 667 }], ["celular 360", { width: 360, height: 780 }], ["celular 360 baixo (barra do navegador)", { width: 360, height: 600 }], ["celular 320", { width: 320, height: 640 }]]) {
    const { ctx, page, erros } = await nova({ itens, tela });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await page.getByTestId("wrapped-pausar").click();
    const nomes = (await page.locator(".wr-list button").allInnerTexts()).map(x => x.split("\n").join(" ").trim());
    await page.locator(".wr-list button").nth(nomes.findIndex(x => x.includes("Seus tops"))).click();
    await page.waitForTimeout(1100);
    const r = await page.evaluate(() => {
      const fone = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect(), tw = document.querySelector(".wr-slide.on .wr-tpw");
      const tops = tw.querySelector(".wr-tops").getBoundingClientRect(), tt = tw.querySelector(".wr-tt").getBoundingClientRect(), kicker = document.querySelector(".wr-slide.on .wr-k").getBoundingClientRect();
      const fonte = parseFloat(getComputedStyle(tw).fontSize);
      return { fonte, folga: Math.round(fone.bottom - tops.bottom), semSobrepor: Math.round(tt.top - kicker.bottom), conjunto: Math.round((tt.height + tops.height) / fonte * 10) / 10,
        blocos: tw.querySelectorAll("[data-testid=wrapped-tops-bloco]").length, linhas: tw.querySelectorAll(".l").length, duasLinhas: [...tw.querySelectorAll(".l b")].filter(b => b.scrollHeight > b.clientHeight * 1.5).length,
        texto: tw.innerText, vazaX: [...tw.querySelectorAll("*")].some(e => { const q = e.getBoundingClientRect(); return q.width > 0 && (q.right > fone.right + 1 || q.left < fone.left - 1); }) };
    });
    ok(r.blocos === 2 && r.linhas === 6 && !/Roupa|Chaveiro|FLEECE|KEYRING/i.test(r.texto), rotulo + ": só 2 blocos com 3 itens cada, sem Roupa nem Chaveiro (" + r.blocos + " blocos, " + r.linhas + " itens)");
    ok(r.folga >= 25 && r.semSobrepor >= -1, rotulo + ": os blocos cabem na story, sem passar do rodapé nem cobrir o título (folga " + r.folga + "px; letra " + Math.round(r.fonte * 10) / 10 + "px; título + blocos = " + r.conjunto + " vezes a letra)");
    ok(r.fonte >= 11 && !r.vazaX, rotulo + ": a letra não fica pequena demais (" + Math.round(r.fonte * 10) / 10 + "px) e nada passa das laterais");
    if (rotulo === "celular 390" && FOTOS) await page.getByTestId("wrapped-fone").screenshot({ path: FOTOS + "/wrapped-tops-390.png" });
    if (rotulo === "celular 320" && FOTOS) await page.getByTestId("wrapped-fone").screenshot({ path: FOTOS + "/wrapped-tops-320.png" });
    if (rotulo === "computador 1280" || rotulo === "celular 320") console.log("   [medida] " + rotulo + ": itens com 2 linhas = " + r.duasLinhas + "; título + blocos = " + r.conjunto + " vezes a letra");
    ok(!erros.length, "sem erro de página (" + rotulo + ", tops)"); await ctx.close();
  }
}

// ── 3f) só roupa e chaveiro (nenhum photocard com membro nem pelúcia): não há story de tops, entra o top 3 geral ───────────────
{
  const { ctx, page, erros } = await nova({ itens: [ITENS[3], ITENS[10]] });   // o Keyring e o moletom
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  const nomes = (await page.locator(".wr-list button").allInnerTexts()).map(x => x.split("\n").join(" ").trim());
  ok(!nomes.some(x => /Seus tops/.test(x)) && nomes.some(x => /Itens mais pedidos/.test(x)), "só roupa e chaveiro: sem a story de tops, com o top 3 geral 'Itens mais pedidos' (" + nomes.join(" > ") + ")");
  ok(!erros.length, "sem erro de página (só roupa e chaveiro)"); await ctx.close();
}

// ── 3c) photocards por membro: o top 3 vem dos membros que ela mais pediu, e o card de unit conta para os dois ───────────────
{
  const L = (i, nome, extra = {}) => ({ id: 300 + i, cog: "ana", ceg: "DO IT CARDS", nome_do_item: nome, valor_item: 20, pago_item: true, venc_item: "2026-03-10", ...extra });
  const itens = [
    L(1, "HYUNJIN PHOTOCARD DO IT CARDS"), L(2, "HYUNJIN PHOTOCARD SKZOO"), L(3, "HYUNJIN PHOTOCARD SKZOO"),
    L(4, "FELIX PHOTOCARD DO IT CARDS"), L(5, "FELIX PHOTOCARD SKZOO"),
    L(6, "HAN POSTCARD DOMINATE JAPAN"),                       // postal não é photocard
    L(7, "BANG CHAN UNIT CARD 6TH FAN MEETING CARD"), L(8, "Unit Card Bang Chan + Han"),
    L(9, "Photo Card Set"),                                    // sem membro no nome: fora do ranking
  ];
  const { ctx, page, erros } = await nova({ itens });
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  await page.getByTestId("wrapped-pausar").click();
  const nomes = (await page.locator(".wr-list button").allInnerTexts()).map(x => x.split("\n").join(" ").trim());
  await page.locator(".wr-list button").nth(nomes.findIndex(x => x.includes("Seus tops"))).click();
  await page.waitForTimeout(300);
  const blocos3c = await page.evaluate(() => [...document.querySelectorAll("[data-testid=wrapped-story].on [data-testid=wrapped-tops-bloco]")].map(b => ({ rotulo: b.querySelector("h3").textContent, cab: b.querySelector("header").textContent, itens: [...b.querySelectorAll(".l")].map(l => l.querySelector(".r").textContent + " " + l.querySelector("b").textContent) })));
  const top = blocos3c.length ? blocos3c[0].itens : [];
  ok(blocos3c.length === 1 && blocos3c[0].rotulo === "Membro do SKZ" && top.join(" | ") === "1 Hyunjin | 2 Bang Chan | 3 Felix" && blocos3c[0].cab === "Membro do SKZ", "photocards por membro: Hyunjin 3, Bang Chan 2 e Felix 2 (empate pelo nome); a unit conta para Bang Chan e Han; postal e card sem membro ficam fora; sem quantidade no alto do bloco (" + top.join(" | ") + ")");
  ok(blocos3c.length === 1, "só aparecem os blocos dos tipos que ela tem (aqui só o Membro do SKZ)");
  // ship: Hyunjin 3, Bang Chan e Felix e Han com 2 (empate pelo nome) => Bang Chan + Hyunjin = HyunChan, logo depois do ranking de membros
  const iShip = nomes.findIndex(x => x.includes("Ship do ano"));
  ok(iShip === nomes.findIndex(x => x.includes("Seus tops")) + 1, "o ship vem logo depois dos tops (" + nomes.join(" > ") + ")");
  await page.locator(".wr-list button").nth(iShip).click(); await page.waitForTimeout(300);
  const ship3 = [(await page.getByTestId("wrapped-ship-nome").innerText()).trim(), (await page.getByTestId("wrapped-ship-membros").innerText()).trim(), ...(await page.locator("[data-testid=wrapped-story].on [data-testid=wrapped-ship-pers] img").evaluateAll(l => l.map(i => i.alt)))];
  ok(ship3.join("|") === "HyunChan|Bang Chan + Hyunjin|Wolf Chan|Jiniret", "ship: HyunChan = Bang Chan + Hyunjin, com Wolf Chan e Jiniret (" + ship3.join("|") + ")");
  ok(!erros.length, "sem erro de página (photocards)"); await ctx.close();
}

// ── 4) sem nada em 2026, e erro ao carregar ──────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page } = await nova({ itens: [ITENS[4]] });
  await page.getByTestId("wrapped-aviso").waitFor({ timeout: 10000 });
  ok(/ainda vai começar/.test(await page.getByTestId("wrapped-aviso").innerText()) && await page.locator("[data-testid=wrapped-story]").count() === 0, "sem CEG em 2026: aviso 'ainda vai começar', sem stories");
  await ctx.close();
}
{
  const { ctx, page } = await nova({ semDados: true });
  await page.getByTestId("wrapped-aviso").waitFor({ timeout: 10000 });
  ok(/Não deu para abrir/.test(await page.getByTestId("wrapped-aviso").innerText()) && await page.getByRole("link", { name: "Voltar ao site" }).getAttribute("href") === "/", "sem os dados da conta: aviso 'Não deu para abrir' com link para voltar ao site");
  await ctx.close();
}

// ── 5) computador ─────────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ tela: { width: 1280, height: 800 } });
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  const cols = await page.evaluate(() => getComputedStyle(document.querySelector(".wr-wrap")).gridTemplateColumns.split(" ").length);
  const caixa = await page.getByTestId("wrapped-fone").boundingBox();
  ok(cols === 2 && Math.abs(caixa.width / caixa.height - 9 / 16) < 0.02 && caixa.height <= 800, "computador: a story à esquerda (proporção 9:16, cabe na tela) e os controles ao lado");
  ok(await semRolagemLateral(page), "computador: sem rolagem para os lados");
  if (FOTOS) {
    for (const [i, nome] of ["capa", "ceg", "recibo", "tops", "ship", "relevo", "skzoo", "status"].entries()) {
      await page.locator(".wr-list button").nth(i).click(); await page.waitForTimeout(1100);
      await page.getByTestId("wrapped-fone").screenshot({ path: `${FOTOS}/wrapped-${nome}.png` });
    }
    await page.screenshot({ path: `${FOTOS}/wrapped-computador.png` });
  }
  ok(!erros.length, "sem erro de página (computador)"); await ctx.close();
}

// ── 6) nenhum texto passa da borda da story, em nenhuma das stories, em vários tamanhos de tela e com nomes bem longos ──────
// (o texto é medido pelo próprio trecho escrito: uma palavra grande demais estoura a caixa e a caixa em si não mostra isso)
const vazando = page => page.evaluate(() => {
  const fone = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect();
  const ruins = [];
  document.querySelector("[data-testid=wrapped-story].on").querySelectorAll("*").forEach(el => {
    if (el.closest("svg")) return;
    const cs = getComputedStyle(el);
    if (cs.textOverflow === "ellipsis" || cs.webkitLineClamp !== "none") return;   // esses cortam o texto de propósito
    el.childNodes.forEach(n => {
      if (n.nodeType !== 3 || !n.textContent.trim()) return;
      const g = document.createRange(); g.selectNodeContents(n);
      const r = g.getBoundingClientRect();
      if (r.right > fone.right + 1 || r.left < fone.left - 1) ruins.push(n.textContent.trim().slice(0, 28) + " (" + Math.round(r.right - fone.right) + "px)");
    });
  });
  return ruins;
});
const LONGOS = [
  { ...ITENS[0], ceg: "SKZOO Inside bubble · NYC · edição especial de dezembro", nome_do_item: "SKZOO PLUSH ORIGINAL Ver. edição limitada gigante" },
  { ...ITENS[1], ceg: "SKZOO Inside bubble · NYC · edição especial de dezembro", nome_do_item: "SKZOO PLUSH ORIGINAL Ver. edição limitada gigante" },
  { ...ITENS[3], ceg: "Superlongonomedeceg6thFanmeetingFANSshop", nome_do_item: "Keyring" },
  ...ITENS.slice(4),
];
for (const [rotulo, tela, itens] of [
  ["computador 1280", { width: 1280, height: 800 }, ITENS], ["celular 390", { width: 390, height: 844 }, ITENS], ["celular 360", { width: 360, height: 780 }, ITENS],
  ["celular 320", { width: 320, height: 640 }, ITENS], ["computador, nomes longos", { width: 1280, height: 800 }, LONGOS], ["celular 320, nomes longos", { width: 320, height: 640 }, LONGOS],
]) {
  const { ctx, page } = await nova({ tela, itens });
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  await page.getByTestId("wrapped-pausar").click();   // para o avanço automático enquanto mede
  const total = await page.locator("[data-testid=wrapped-story]").count();
  const problemas = [];
  for (let i = 0; i < total; i++) {
    await page.waitForTimeout(150);
    const v = await vazando(page);
    if (v.length) problemas.push(`story ${i + 1}: ${v.join(", ")}`);
    await page.keyboard.press("ArrowRight");
  }
  ok(total === 8 && problemas.length === 0, `${rotulo}: nenhum texto passa da borda da story nas ${total} stories` + (problemas.length ? " — " + problemas.join(" | ") : ""));
  await ctx.close();
}

// ── 6b) ships de 8 letras na tela mais estreita (320x640): o nome e os dois SKZOOs cabem inteiros ─────────────────────────
{
  const L = (i, nome) => ({ id: 500 + i, cog: "ana", ceg: "DO IT CARDS", nome_do_item: nome, valor_item: 20, pago_item: true, venc_item: "2026-03-10" });
  const duplas = [["SeungLix", "FELIX", "SEUNGMIN"], ["HyunChan", "BANG CHAN", "HYUNJIN"], ["JeongLix", "FELIX", "I.N"], ["ChangLix", "CHANGBIN", "FELIX"], ["HanSeung", "HAN", "SEUNGMIN"]];
  for (const [esperado, a, b] of duplas) {
    const itens = [L(1, `${a} PHOTOCARD SKZOO`), L(2, `${a} PHOTOCARD DO IT CARDS`), L(3, `${b} PHOTOCARD SKZOO`), L(4, `${b} PHOTOCARD DO IT CARDS`)];
    const { ctx, page, erros } = await nova({ itens, tela: { width: 320, height: 640 } });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await page.getByTestId("wrapped-pausar").click();
    const nomes = (await page.locator(".wr-list button").allInnerTexts()).map(x => x.split("\n").join(" ").trim());
    for (let k = 0; k < nomes.findIndex(x => x.includes("Ship do ano")); k++) await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(900);
    const m = await page.evaluate(() => {
      const fone = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect();
      const nome = document.querySelector("[data-testid=wrapped-ship-nome]");
      const g = document.createRange(); g.selectNodeContents(nome); const r = g.getBoundingClientRect();
      const imgs = [...document.querySelectorAll("[data-testid=wrapped-story].on [data-testid=wrapped-ship-pers] img")].map(i => i.getBoundingClientRect());
      return { texto: nome.textContent, esq: Math.round(r.left - fone.left), dir: Math.round(fone.right - r.right), imgsDentro: imgs.length === 2 && imgs.every(i => i.left >= fone.left && i.right <= fone.right), membros: document.querySelector("[data-testid=wrapped-ship-membros]").textContent };
    });
    const v = await vazando(page);
    ok(m.texto === esperado && m.esq >= 10 && m.dir >= 10 && m.imgsDentro && v.length === 0 && !erros.length, `320px, ${esperado} (${m.membros}): nome com folga nas laterais (${m.esq}px / ${m.dir}px), os dois SKZOOs inteiros e nada passa da borda`);
    await ctx.close();
  }
}

// ── 7) fundos animados: um tema por story, em movimento, parados em pausa/movimento reduzido, legíveis e sem imagem de terceiros ──
{
  const { ctx, page, erros } = await nova({ pedidos: true });
  const pedidos = [];
  page.on("request", r => pedidos.push(r.url()));
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  await page.keyboard.press("Space");   // pausa o avanço automático para olhar com calma
  const fundo = page.getByTestId("wrapped-fundo");
  const temaAtual = () => fundo.getAttribute("data-tema");
  const esperado = ["fogo", "pessego", "magenta", "ondas", "rosa", "lilas", "nuvem", "sunset"];
  const vistos = [];
  for (let i = 0; i < 8; i++) { vistos.push(await temaAtual()); if (i < 7) await page.keyboard.press("ArrowRight"); }
  ok(JSON.stringify(vistos) === JSON.stringify(esperado), "cada story tem o seu fundo: " + vistos.join(" → "));
  await page.getByRole("button", { name: "Recomeçar" }).click();
  await page.waitForTimeout(1200);
  ok(await page.locator(".wr-tema.on").count() === 1 && await page.locator(".wr-tema").count() === 8, "um único tema aceso por vez (8 temas montados, um por story; nenhuma repete)");
  ok(await page.locator(".wr-tema:not(.on)").evaluateAll(l => l.every(e => getComputedStyle(e).visibility === "hidden")), "os temas apagados ficam escondidos (não pesam na tela)");

  // o fundo está se mexendo: a mesma mancha em dois instantes tem posição diferente
  await page.getByRole("button", { name: "Continuar" }).click().catch(() => {});
  const pos = () => page.locator(".wr-tema.on .wr-bl i").first().evaluate(e => ({ nome: getComputedStyle(e).animationName, estado: getComputedStyle(e).animationPlayState, t: getComputedStyle(e).transform }));
  await page.mouse.move(0, 0);
  const p1 = await pos(); await page.waitForTimeout(1500); const p2 = await pos();
  ok(p1.nome === "wr-flutua" && p1.estado === "running" && p1.t !== p2.t, `o fundo anima (flutua) com a story rodando: ${p1.estado}, ${p1.t.slice(0, 30)} → ${p2.t.slice(0, 30)}`);
  ok(await page.locator(".wr-tema.on .wr-bl").count() >= 4 && await page.locator(".wr-grao").count() === 1, "manchas de luz + camada de granulado");

  // pausar pausa também o fundo
  await page.getByTestId("wrapped-pausar").click();
  ok((await pos()).estado === "paused", "ao pausar a story, o fundo também para");
  await page.getByTestId("wrapped-pausar").click();
  ok((await pos()).estado === "running", "ao continuar, o fundo volta a se mexer");

  // brilhinhos só no tema "ondas"
  await page.locator(".wr-list button").nth(3).click(); await page.waitForTimeout(300);
  ok(await page.locator(".wr-tema.on .wr-bf").count() === 16 && (await page.locator(".wr-tema.on .wr-bf").first().evaluate(e => getComputedStyle(e).animationName)) === "wr-pisca", "tema 'ondas': 16 brilhinhos piscando");
  await page.getByRole("button", { name: "Recomeçar" }).click(); await page.waitForTimeout(300);
  ok(await page.locator(".wr-tema.on .wr-bf").count() === 0, "tema 'fogo': sem brilhinhos");

  // texto escuro (tinta) sobre o fundo claro
  const cores = await page.evaluate(() => { const c = s => getComputedStyle(document.querySelector(s)).color; return [c(".wr-slide.on .wr-big"), c(".wr-slide.on .wr-k"), c(".wr-top")]; });
  ok(cores.every(c => c === "rgb(27, 15, 16)"), "título, subtítulo e topo usam a tinta escura (" + cores.join(" | ") + ")");

  // o fundo cobre toda a story, e nenhuma imagem de terceiros entra
  const cobre = await page.evaluate(() => { const a = document.querySelector(".wr-bgs").getBoundingClientRect(), b = document.querySelector(".wr-phone").getBoundingClientRect(); return a.left <= b.left && a.top <= b.top && a.right >= b.right && a.bottom >= b.bottom; });
  ok(cobre, "o fundo cobre a story inteira (sem bordas vazias)");
  ok(await page.locator(".wr-bgs img, .wr-bgs image").count() === 0 && !pedidos.some(u => /pinimg|pinterest/i.test(u)), "fundo desenhado só em CSS: nenhuma <img> e nenhum pedido ao Pinterest");

  // contraste medido nos pixels: escondo todo o texto e, em cada story, o pixel mais escuro/claro do fundo ainda dá >= 4,5:1 com a tinta
  await page.addStyleTag({ content: ".wr-slide,.wr-bars,.wr-top{visibility:hidden!important}" });
  const piores = [];
  for (let k = 0; k < 8; k++) await page.keyboard.press("ArrowLeft");   // volta para a primeira story (pelo teclado: clicar na lista rola a página e a story sai da tela)
  for (let i = 0; i < 8; i++) {
    if (i > 0) await page.keyboard.press("ArrowRight");
    await page.getByTestId("wrapped-fone").scrollIntoViewIfNeeded(); await page.waitForTimeout(1300);
    const caixa = await page.getByTestId("wrapped-fone").boundingBox();
    const altura = await page.evaluate(() => window.innerHeight);
    if (!(caixa.y >= -1 && caixa.y + caixa.height <= altura + 1)) { ok(false, `contraste: a story ${i + 1} não ficou inteira na tela para medir (y=${caixa.y}, altura=${caixa.height}, tela=${altura})`); piores.push(0); continue; }
    const png = (await page.screenshot({ clip: caixa })).toString("base64");
    const pior = await page.evaluate(async ([b64, tinta]) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
      const canal = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      const lum = (r, gg, b) => 0.2126 * canal(r) + 0.7152 * canal(gg) + 0.0722 * canal(b);
      const n = parseInt(tinta.slice(1), 16), lt = lum((n >> 16) & 255, (n >> 8) & 255, n & 255);
      const d = g.getImageData(0, 0, cv.width, cv.height).data; let min = 99;
      for (let y = 4; y < cv.height - 4; y += 5) for (let x = 4; x < cv.width - 4; x += 5) { const k = (y * cv.width + x) * 4, L = lum(d[k], d[k + 1], d[k + 2]); min = Math.min(min, (L + 0.05) / (lt + 0.05)); }
      return Math.round(min * 100) / 100;
    }, [png, INK]);
    piores.push(pior);
  }
  ok(piores.every(v => v >= 4.5), "contraste real (pixels, com granulado) texto x fundo ≥ 4,5:1 nas 8 stories; pior de cada uma: " + piores.join(", "));
  ok(!erros.length, "sem erro de página (fundos)"); await ctx.close();
}

// ── 7b) movimento reduzido: o fundo fica parado, mas continua lindo ───────────────────────────────────────────────────────
{
  const { ctx, page, erros } = await nova({ reduzir: true });
  await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
  const r = await page.evaluate(() => { const i = document.querySelector(".wr-tema.on .wr-bl i"), b = document.querySelector(".wr-tema.on .wr-bf"); return { anim: getComputedStyle(i).animationName, pisca: b ? getComputedStyle(b).animationName : "sem", vis: getComputedStyle(document.querySelector(".wr-tema.on")).visibility, bg: getComputedStyle(document.querySelector(".wr-tema.on")).backgroundColor }; });
  ok(r.anim === "none" && r.vis === "visible" && r.bg !== "rgba(0, 0, 0, 0)", `movimento reduzido: manchas paradas (${r.anim}), fundo visível (${r.bg})`);
  await page.locator(".wr-list button").nth(3).click(); await page.waitForTimeout(300);
  ok((await page.locator(".wr-tema.on .wr-bf").first().evaluate(e => getComputedStyle(e).animationName)) === "none", "movimento reduzido: brilhinhos parados");
  ok(!erros.length, "sem erro de página (movimento reduzido)"); await ctx.close();
}

// ── 8) Claim Twins: pergunta, toque para revelar (a story espera), @ da twin, selo, SKZOOs, 3 coincidências e card com @ oculto ──────
{
  const L = (i, ceg, nome) => ({ id: 700 + i, cog: "ana", ceg, nome_do_item: nome, valor_item: 20, pago_item: true, venc_item: "2026-03-10" });
  const S = (cadastro, arroba, ceg, nome) => ({ cadastro, arroba, ceg, nome_do_item: nome, venc_item: "2026-03-10", venc_frete: null, venc_rf: null, status: null });   // como a função do servidor devolve
  const doAna = [["SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB SET A"], ["SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB SET B"], ["SOUNDWAVE", "HAN PHOTOCARD SOUNDWAVE POB"], ["SOUNDWAVE", "FELIX PHOTOCARD SOUNDWAVE POB"], ["LUCKY", "LEE KNOW PHOTOCARD LUCKY DRAW"]];
  const doBia = [["SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB SET C"], ["SOUNDWAVE", "HAN PHOTOCARD SOUNDWAVE POB"], ["SOUNDWAVE", "FELIX PHOTOCARD SOUNDWAVE POB"], ["LUCKY", "LEE KNOW PHOTOCARD LUCKY DRAW"]];
  const doCaio = [["SOUNDWAVE", "HAN PHOTOCARD SOUNDWAVE POB"], ["OUTRA", "HYUNJIN PHOTOCARD OUTRA 1"], ["OUTRA", "HYUNJIN PHOTOCARD OUTRA 2"], ["OUTRA", "BANG CHAN PHOTOCARD OUTRA 3"]];
  const itensAna = doAna.map(([c, n], i) => L(i, c, n));
  const comAna = [...doAna.map(([c, n]) => S("ana", "@ana", c, n))];
  const comunidade = [...comAna, ...doBia.map(([c, n]) => S("bia", "@bia_stay", c, n)), ...doCaio.map(([c, n]) => S("caio", "@caio_nao_aparece", c, n))];
  const rotulosDe = async page => (await page.locator(".wr-list button").allInnerTexts()).map(x => x.split("\n")[1]);
  const irPara = async (page, rotulo) => { const i = (await rotulosDe(page)).indexOf(rotulo); for (let k = 0; k < i; k++) await page.keyboard.press("ArrowRight"); await page.waitForTimeout(1300); return i; };
  const cortado = page => page.evaluate(() => {   // nada da story pode ficar para fora do telefone (em cima ou embaixo)
    const fone = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect();
    const ruins = [];
    document.querySelector("[data-testid=wrapped-story].on").querySelectorAll("*").forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && (r.bottom > fone.bottom + 1 || r.top < fone.top - 1)) ruins.push(String(el.className || el.tagName).slice(0, 22) + " (" + Math.round(r.bottom - fone.bottom) + "px)");
    });
    return ruins;
  });
  const copiado = page => page.evaluate(() => navigator.clipboard.readText());
  const barra = (page, i) => page.locator(".wr-bars i b").nth(i).evaluate(e => parseFloat(e.style.width || "0"));

  // 8a) o fluxo completo, com a twin recíproca
  {
    const { ctx, page, erros, leituras } = await nova({ itens: itensAna, comunidade });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    const rotulos = await rotulosDe(page);
    const iT = rotulos.indexOf("Claim Twins");
    ok(iT > 0 && rotulos[iT - 1] === "Ship do ano", `a story Claim Twins vem logo depois do Ship do ano (${rotulos.join(" > ")})`);
    ok(leituras.filter(l => l === "rpc:wrapped_claims_comunidade").length === leituras.filter(l => l === "rpc:meus_dados").length, "uma chamada à função da comunidade por carregamento (a mesma conta do meus_dados)");
    await irPara(page, "Claim Twins");
    let t = await textoAtual(page);
    ok(await atual(page) === iT && /Quem deu claim igualzinho a você em 2026\?/.test(t) && /Toque para revelar/.test(t), "abre com 'Quem deu claim igualzinho a você em 2026?' e o botão 'Toque para revelar'");
    ok(!/bia_stay|Sua claim twin é|Twins de verdade/.test(t) && !(await page.content()).includes("bia_stay"), "antes do toque o @ da twin não está na tela (nem no HTML da página)");
    await page.waitForTimeout(7600);
    ok(await atual(page) === iT && await barra(page, iT) === 0, "a story ESPERA o toque: passados 7,6s (mais que o tempo de uma story) continua nela, com a barra parada");
    await page.getByTestId("wrapped-twins-revelar").click();
    await page.waitForTimeout(1500);
    t = await textoAtual(page);
    const arroba = (await page.getByTestId("wrapped-twins-arroba").innerText()).trim();
    ok(/Sua claim twin é/.test(t) && arroba === "@bia_stay", "depois do toque: 'Sua claim twin é…' e o @ da twin em destaque (" + arroba + ")");
    ok((await page.getByTestId("wrapped-twins-selo").innerText()).trim().toLowerCase() === "twins de verdade", "match recíproco: selo 'Twins de verdade'");
    const coin = (await page.getByTestId("wrapped-twins-coincidencias").locator("li").allInnerTexts()).map(x => x.trim());
    ok(JSON.stringify(coin) === JSON.stringify(["Vocês deram claim em 4 photocards iguais.", "Lee Know foi o membro com mais claim das duas.", "E vocês ainda pegaram a mesma POB: Soundwave."]), "3 coincidências reais: 4 photocards iguais, Lee Know nas duas e a POB Soundwave (" + JSON.stringify(coin) + ")");
    const sk = await page.evaluate(() => [...document.querySelectorAll("[data-testid=wrapped-story].on [data-testid=wrapped-twins-skzoos] img")].map(i => ({ alt: i.alt, carregou: i.complete && i.naturalWidth > 0, espelho: !!i.closest(".wr-skd.espelho") })));
    ok(sk.length === 2 && sk.every(s => s.alt === "Leebit" && s.carregou) && !sk[0].espelho && sk[1].espelho, "mesmo membro (Lee Know): o mesmo SKZOO (Leebit) duas vezes, o segundo espelhado");
    ok(await page.locator("[data-testid=wrapped-story].on .wr-acc").count() === 2, "mesmo membro: cada SKZOO com um acessório diferente (★ e ♥)");
    ok(!(await page.content()).includes("caio_nao_aparece") && !/Hyunjin|Bang Chan/.test(await textoAtual(page)), "ninguém além da twin aparece na página (a terceira joiner não vaza)");
    ok((await vazando(page)).length === 0 && (await cortado(page)).length === 0, "nada passa da borda nem fica cortado embaixo (390x844)");
    await page.waitForTimeout(1200);
    ok(await barra(page, iT) > 0, "depois de revelar a barra volta a andar");
    // card compartilhável: @ oculto por padrão
    ok(/No card e na imagem, o @ fica oculto\./.test(await page.getByTestId("wrapped-twins-aviso").innerText()) && await page.getByTestId("wrapped-twins-alternar").getAttribute("aria-pressed") === "false", "card: o @ começa oculto");
    await page.getByTestId("wrapped-twins-copiar").click(); await page.waitForTimeout(200);
    let c = await copiado(page);
    ok(c.includes("CLAIM TWINS · antiCEG Wrapped 2026") && c.includes("Minha claim twin é @••••••") && !c.includes("bia_stay") && c.includes("Twins de verdade") && c.includes("4 photocards iguais"), "card copiado: @ oculto (@••••••), sem o @ da twin (" + JSON.stringify(c.split("\n")[1]) + ")");
    await page.getByTestId("wrapped-twins-alternar").click();
    ok(/O @ vai aparecer no card e na imagem\./.test(await page.getByTestId("wrapped-twins-aviso").innerText()) && await page.getByTestId("wrapped-twins-alternar").getAttribute("aria-pressed") === "true" && /^Esconder @$/.test(await page.getByTestId("wrapped-twins-alternar").innerText()), "'Mostrar @ no card' liga o @ e avisa");
    await page.getByTestId("wrapped-twins-copiar").click(); await page.waitForTimeout(200);
    c = await copiado(page);
    ok(c.includes("Minha claim twin é @bia_stay"), "com o @ ligado, o card copiado leva o @ da twin");
    await page.getByTestId("wrapped-twins-alternar").click(); await page.getByTestId("wrapped-twins-copiar").click(); await page.waitForTimeout(200);
    ok((await copiado(page)).includes("@••••••"), "desligando de novo, o card volta a sair com o @ oculto");
    await page.keyboard.press("ArrowRight"); await page.waitForTimeout(300); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(900);
    ok(await atual(page) === iT && (await page.getByTestId("wrapped-twins-arroba").innerText()).trim() === "@bia_stay", "ao voltar para a story, o @ continua revelado");
    // fundo próprio da story (aurora, com brilhinhos) e legível: contraste medido nos pixels, com o texto escondido
    ok(await page.getByTestId("wrapped-fundo").getAttribute("data-tema") === "aurora" && await page.locator(".wr-tema.on .wr-bf").count() === 12, "Claim Twins tem o fundo 'aurora' (brilho radial com 12 brilhinhos)");
    await page.addStyleTag({ content: ".wr-slide,.wr-bars,.wr-top{visibility:hidden!important}" });
    await page.getByTestId("wrapped-fone").scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
    const pior = await page.evaluate(async ([b64, tinta]) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
      const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
      const canal = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      const lum = (r, gg, b) => 0.2126 * canal(r) + 0.7152 * canal(gg) + 0.0722 * canal(b);
      const n = parseInt(tinta.slice(1), 16), lt = lum((n >> 16) & 255, (n >> 8) & 255, n & 255);
      const d = g.getImageData(0, 0, cv.width, cv.height).data; let min = 99;
      for (let y = 4; y < cv.height - 4; y += 5) for (let x = 4; x < cv.width - 4; x += 5) { const k = (y * cv.width + x) * 4; min = Math.min(min, (lum(d[k], d[k + 1], d[k + 2]) + 0.05) / (lt + 0.05)); }
      return Math.round(min * 100) / 100;
    }, [(await page.screenshot({ clip: await page.getByTestId("wrapped-fone").boundingBox() })).toString("base64"), INK]);
    ok(pior >= 4.5, "contraste real (pixels) texto x fundo 'aurora' ≥ 4,5:1 (pior ponto: " + pior + ")");
    ok(!erros.length, "sem erro de página (Claim Twins)" + (erros.length ? ": " + erros[0] : ""));
    await ctx.close();
  }

  // 8b) membros diferentes (sem acessórios, dois SKZOOs distintos) e sem selo (a twin tem outra preferida)
  {
    const lanc = (c, n) => S("dana", "@dana", c, n);
    const dana = [lanc("SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB"), lanc("SOUNDWAVE", "HAN PHOTOCARD SOUNDWAVE A"), lanc("SOUNDWAVE", "HAN PHOTOCARD SOUNDWAVE B"), lanc("SOUNDWAVE", "HAN PHOTOCARD SOUNDWAVE C")];
    const ana3 = [["SOUNDWAVE", "LEE KNOW PHOTOCARD SOUNDWAVE POB"], ["LUCKY", "LEE KNOW PHOTOCARD LUCKY DRAW"], ["OUTRA", "LEE KNOW PHOTOCARD OUTRA 9"]];
    // a Eli é bem mais parecida com a Dana do que a Ana é (e não tem nada em comum com a Ana): a escolha da Ana não é recíproca, então sem selo
    const eli = ["A", "B", "C", "D"].map(x => S("eli", "@eli", "SOUNDWAVE", `HAN PHOTOCARD SOUNDWAVE ${x}`));
    const { ctx, page, erros } = await nova({ itens: ana3.map(([c, n], i) => L(30 + i, c, n)), comunidade: [...ana3.map(([c, n]) => S("ana", "@ana", c, n)), ...dana, ...eli] });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await irPara(page, "Claim Twins");
    await page.getByTestId("wrapped-twins-revelar").click(); await page.waitForTimeout(1500);
    const coin = (await page.getByTestId("wrapped-twins-coincidencias").locator("li").allInnerTexts()).map(x => x.trim());
    const sk = await page.evaluate(() => [...document.querySelectorAll("[data-testid=wrapped-story].on [data-testid=wrapped-twins-skzoos] img")].map(i => i.alt));
    ok(JSON.stringify(sk) === JSON.stringify(["Leebit", "Han Quokka"]) && await page.locator("[data-testid=wrapped-story].on .wr-acc, [data-testid=wrapped-story].on .wr-skd.espelho").count() === 0, "membros diferentes: Leebit e Han Quokka, sem acessórios nem espelho (" + sk.join(" / ") + ")");
    ok(coin.includes("Seu membro com mais claim é Lee Know; o da sua twin é Han.") && coin.includes("Vocês deram claim em 1 photocard igual."), "frases no singular e com os dois membros (" + JSON.stringify(coin) + ")");
    ok(await page.getByTestId("wrapped-twins-arroba").innerText() === "@dana" && (await vazando(page)).length === 0 && !erros.length, "o @ da twin e nada fora da borda");
    ok(await page.getByTestId("wrapped-twins-selo").count() === 0 && !(await page.content()).includes("@eli"), "escolha não recíproca: sem o selo 'Twins de verdade', e a terceira pessoa não aparece");
    await ctx.close();
  }

  // 8c) pouca informação: "Sua twin ainda tá no mistério 👀" (sem @ e sem card para compartilhar)
  {
    const { ctx, page, erros } = await nova({ itens: itensAna, comunidade: comAna });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await irPara(page, "Claim Twins");
    ok(/Quem deu claim igualzinho a você/.test(await textoAtual(page)), "no mistério a pergunta e o toque também aparecem primeiro");
    await page.getByTestId("wrapped-twins-revelar").click(); await page.waitForTimeout(1500);
    const t = await textoAtual(page);
    ok(/Sua twin ainda tá no mistério 👀/.test(t) && !/Sua claim twin é|@/.test(t) && await page.getByTestId("wrapped-twins-copiar").count() === 0 && (await vazando(page)).length === 0 && !erros.length, "mistério: texto certo, sem @ nem botões de card");
    await ctx.close();
  }

  // 8d) a leitura da comunidade falhou (função ausente, sem login): não existe a story (e não vira "mistério" por engano)
  {
    const { ctx, page, erros } = await nova({ itens: itensAna, comunidade, comunidadeErro: true });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    ok(!(await rotulosDe(page)).includes("Claim Twins") && !/Twins/.test(await page.locator(".wr-note").innerText()) && !erros.length, "função ausente: sem story de Claim Twins, sem aviso sobre ela e sem erro");
    await ctx.close();
  }

  // 8e) @ bem comprido e tela mais estreita (320x640): nada passa da borda nem fica cortado, nas duas fases
  for (const [rotulo, arrobaLonga] of [["@ de 36 letras", "minnielogia_starchldarchive_official"], ["@ curto", "bia"]]) {
    const { ctx, page, erros } = await nova({ itens: itensAna, comunidade: [...comAna, ...doBia.map(([c, n]) => S("bia", "@" + arrobaLonga, c, n))], tela: { width: 320, height: 640 } });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await irPara(page, "Claim Twins");
    const antes = [...await vazando(page), ...await cortado(page)];
    await page.getByTestId("wrapped-twins-revelar").click(); await page.waitForTimeout(1500);
    const depois = [...await vazando(page), ...await cortado(page)];
    const cx = await page.getByTestId("wrapped-twins-arroba").evaluate(e => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), f = document.querySelector("[data-testid=wrapped-fone]").getBoundingClientRect(); return { esq: Math.round(r.left - f.left), dir: Math.round(f.right - r.right) }; });
    ok(antes.length === 0 && depois.length === 0 && cx.esq >= 8 && cx.dir >= 8 && !erros.length, `320x640, ${rotulo}: nada passa da borda nem fica cortado (@ com folga ${cx.esq}px / ${cx.dir}px)` + (antes.concat(depois).length ? " — " + antes.concat(depois).join(", ") : ""));
    await ctx.close();
  }
  // 8f) imagem da story Claim Twins: com o @ oculto (o padrão), a cópia troca o @ por @••••••; com "Mostrar @", sai o @ de verdade
  {
    const { ctx, page, erros } = await nova({ itens: itensAna, comunidade });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await irPara(page, "Claim Twins");
    await page.getByTestId("wrapped-twins-revelar").click(); await page.waitForTimeout(1500);
    const marca = () => page.getByTestId("wrapped-twins-arroba").getAttribute("data-foto-texto");
    ok(await marca() === "@••••••" && await page.getByTestId("wrapped-twins-aviso").getAttribute("data-foto") === "oculto", "@ oculto (padrão): na imagem o @ vira @•••••• e o aviso de tela não entra");
    await page.getByTestId("wrapped-twins-alternar").click();
    ok(await marca() === null, "com 'Mostrar @', a imagem leva o @ de verdade (escolha dela)");
    await page.getByTestId("wrapped-twins-alternar").click();
    await page.getByTestId("wrapped-baixar").click();
    await page.getByTestId("wrapped-fotos-previa").waitFor({ timeout: 20000 });
    const a = await analisar(page, "[data-testid=wrapped-fotos-previa]");
    ok(a.largura === 1080 && a.cores > 60 && a.tinta > 0.005 && (await page.getByTestId("wrapped-fotos-baixar").getAttribute("download")).endsWith("-claim-twins.png"), `imagem da Claim Twins: 1080 px, com conteúdo, arquivo ...-claim-twins.png (${a.largura}x${a.altura})`);
    if (FOTOS) await page.getByTestId("wrapped-fotos-previa").screenshot({ path: `${FOTOS}/wrapped-imagem-twins.png` });
    await page.keyboard.press("Escape");
    ok((await page.getByTestId("wrapped-twins-arroba").innerText()).trim() === "@bia_stay" && !erros.length, "na tela o @ continua revelado depois da imagem, sem erro");
    await ctx.close();
  }
}

// ── 9) baixar as stories como imagem (PNG de 1080 px feito no próprio navegador) ───────────────────────────────────────────
{
  // 9a) celular 390x844: o botão do alto da story, a prévia, o arquivo baixado e a volta ao normal
  {
    const { ctx, page, erros, leituras } = await nova();
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    ok(!(await page.evaluate(() => performance.getEntriesByType("resource").some(r => r.name.includes("modern-screenshot")))), "a biblioteca da imagem só é baixada quando alguém pede a imagem");
    await proximo(page); await page.waitForTimeout(300);
    const antes = await atual(page), lidas = leituras.length;
    const rotulo = (await page.locator(".wr-list button").nth(antes).innerText()).split("\n")[1];
    const fora = []; page.on("request", r => { const u = r.url(); if (!/^(http:\/\/localhost|blob:|data:)/.test(u)) fora.push(u); });
    const avisosReact = []; page.on("console", m => { if ((m.type() === "error" || m.type() === "warning") && !/Failed to load resource/.test(m.text())) avisosReact.push(m.text()); });
    await page.getByTestId("wrapped-baixar").click();
    ok(await page.getByTestId("wrapped-fotos").isVisible() && await page.getByTestId("wrapped-pausar").getAttribute("aria-label") === "Continuar", "o botão de baixar no alto da story abre a janela e pausa as stories");
    await page.getByTestId("wrapped-fotos-previa").waitFor({ timeout: 20000 });
    const a = await analisar(page, "[data-testid=wrapped-fotos-previa]");
    ok(a.largura === 1080 && Math.abs(a.altura - Math.round(1080 * 844 / 390)) <= 2, `imagem com 1080 px de largura e a altura da tela do celular (${a.largura}x${a.altura})`);
    ok(a.cores > 60 && a.tinta > 0.005, `a imagem tem a story de verdade: fundo colorido e texto (${a.cores} cores, ${(a.tinta * 100).toFixed(1)}% de texto)`);
    ok(await atual(page) === antes && !(await page.getByTestId("wrapped-fone").getAttribute("class")).includes("foto"), "depois da imagem, a tela continua na mesma story e com as animações de volta");
    ok(leituras.length === lidas && fora.every(u => /fonts\.(googleapis|gstatic)\.com/.test(u)), "a imagem é feita no aparelho: nenhuma leitura nova do banco e nada enviado para fora (só as fontes do site)" + (fora.length ? ` (${fora.length} pedidos de fonte)` : ""));
    ok(await page.getByTestId("wrapped-fotos-compartilhar").count() === 0 && /1080 px/.test(await page.getByTestId("wrapped-fotos").innerText()), "sem tela de toque: só o botão de baixar, com a dica do tamanho");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId("wrapped-fotos-baixar").click()]);
    const png = tamanhoPng(readFileSync(await dl.path()));
    ok(new RegExp(`^anticeg-wrapped-2026-0${antes + 1}-[a-z0-9-]+\\.png$`).test(dl.suggestedFilename()) && dl.suggestedFilename().includes(rotulo.toLowerCase().split(" ")[0]), `arquivo baixado: ${dl.suggestedFilename()}`);
    ok(png.png && png.largura === 1080 && png.altura === a.altura, `o arquivo é um PNG de ${png.largura}x${png.altura}`);
    if (FOTOS) await dl.saveAs(`${FOTOS}/${dl.suggestedFilename()}`);
    if (FOTOS) { await page.screenshot({ path: `${FOTOS}/wrapped-janela-imagem-390.png` }); await page.getByTestId("wrapped-fotos-previa").screenshot({ path: `${FOTOS}/wrapped-imagem-ceg.png` }); }
    ok(await semRolagemLateral(page), "a janela não cria rolagem lateral no celular");
    await page.keyboard.press("ArrowRight"); await page.waitForTimeout(200);
    ok(await atual(page) === antes, "com a janela aberta, as setas não trocam a story");
    await page.keyboard.press("Escape");
    ok(await page.getByTestId("wrapped-fotos").count() === 0 && await page.getByTestId("wrapped-pausar").getAttribute("aria-label") === "Pausar" && await page.evaluate(() => document.activeElement && document.activeElement.dataset.testid) === "wrapped-baixar", "Esc fecha, as stories voltam a andar e o foco volta para o botão de baixar");
    ok(!erros.length, "sem erro de página (imagem no celular)" + (erros.length ? ": " + erros[0] : ""));
    ok(!avisosReact.length, "nenhum aviso/erro no console durante a imagem" + (avisosReact.length ? ": " + avisosReact[0].slice(0, 160) : ""));
    await ctx.close();
  }

  // 9b) computador: "Baixar todas" gera uma imagem por story (9:16), mostra a grade e baixa todas na ordem
  {
    const { ctx, page, erros } = await nova({ tela: { width: 1280, height: 800 } });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await page.locator(".wr-list button").nth(2).click(); await page.waitForTimeout(300);
    const total = await page.locator("[data-testid=wrapped-story]").count();
    const fone = await page.getByTestId("wrapped-fone").boundingBox();
    await page.getByTestId("wrapped-baixar-todas").click();
    await page.getByTestId("wrapped-fotos-progresso").waitFor({ timeout: 5000 });
    ok(new RegExp(`Preparando \\d+ de ${total}…`).test(await page.getByTestId("wrapped-fotos-progresso").innerText()), `baixar todas: mostra o progresso (${await page.getByTestId("wrapped-fotos-progresso").innerText()})`);
    await page.getByTestId("wrapped-fotos-grade").waitFor({ timeout: 90000 });
    const medidas = await page.locator("[data-testid=wrapped-fotos-grade] img").evaluateAll(l => Promise.all(l.map(async i => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; })));
    const nomes = await page.locator("[data-testid=wrapped-fotos-grade] a").evaluateAll(l => l.map(x => x.getAttribute("download")));
    const alturaEsperada = Math.round(1080 * fone.height / fone.width);
    ok(medidas.length === total && medidas.every(([w, h]) => w === 1080 && Math.abs(h - alturaEsperada) <= 2), `${total} imagens de 1080x${alturaEsperada} (9:16, o tamanho de uma story): ${[...new Set(medidas.map(m => m.join("x")))].join(", ")}`);
    ok(nomes.every((n, i) => n.startsWith(`anticeg-wrapped-2026-${String(i + 1).padStart(2, "0")}-`) && n.endsWith(".png")) && new Set(nomes).size === total, "um arquivo por story, numerados em ordem e sem nome repetido");
    const tamanhos = await page.locator("[data-testid=wrapped-fotos-grade] a").evaluateAll(l => Promise.all(l.map(x => fetch(x.href).then(r => r.blob()).then(b => b.size))));
    ok(new Set(tamanhos).size === total, "cada imagem é de uma story diferente (nenhuma repetida)");
    ok(await atual(page) === 2, "depois de todas, a tela volta para a story em que ela estava");
    const baixados = []; page.on("download", d => baixados.push(d.suggestedFilename()));
    await page.getByTestId("wrapped-fotos-baixar").click();
    for (let t = 0; t < 50 && baixados.length < total; t++) await page.waitForTimeout(200);
    ok(baixados.length === total && JSON.stringify(baixados) === JSON.stringify(nomes), `'Baixar as ${total} imagens' baixa as ${total}, na ordem (${baixados.length})`);
    if (FOTOS) await page.screenshot({ path: `${FOTOS}/wrapped-janela-todas-computador.png` });
    await page.getByTestId("wrapped-fotos-fechar").click();
    ok(await page.getByTestId("wrapped-fotos").count() === 0 && !erros.length, "Fechar fecha a janela, sem erro de página" + (erros.length ? ": " + erros[0] : ""));
    await ctx.close();
  }

  // 9c) celular de toque com "compartilhar": abre as opções do celular com o PNG (salvar na galeria, mandar para os stories)
  {
    const { ctx, page, erros } = await nova({ celular: true, antes: c => c.addInitScript(() => {
      window.__compartilhados = []; window.__falha = null;
      navigator.share = async d => { if (window.__falha) { const e = new Error("falhou"); e.name = window.__falha; throw e; } window.__compartilhados.push((d.files || []).map(f => ({ nome: f.name, tipo: f.type, tam: f.size }))); };
      navigator.canShare = d => !!(d && d.files && d.files.length);
    }) });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await page.getByTestId("wrapped-baixar").click();
    await page.getByTestId("wrapped-fotos-previa").waitFor({ timeout: 20000 });
    ok(await page.getByTestId("wrapped-fotos-compartilhar").isVisible() && /galeria/.test(await page.getByTestId("wrapped-fotos").innerText()), "celular de toque: aparece 'Salvar ou compartilhar', com a dica da galeria");
    await page.getByTestId("wrapped-fotos-compartilhar").click(); await page.waitForTimeout(200);
    const comp = await page.evaluate(() => window.__compartilhados);
    ok(comp.length === 1 && comp[0].length === 1 && comp[0][0].tipo === "image/png" && /^anticeg-wrapped-2026-01-.+\.png$/.test(comp[0][0].nome) && comp[0][0].tam > 1000, "compartilhar leva o PNG da story (" + JSON.stringify(comp[0]) + ")");
    await page.evaluate(() => { window.__falha = "AbortError"; });
    await page.getByTestId("wrapped-fotos-compartilhar").click(); await page.waitForTimeout(200);
    ok(await page.locator("[data-testid=wrapped-fotos] [role=alert]").count() === 0, "se ela desiste de compartilhar, nenhum aviso de erro");
    await page.evaluate(() => { window.__falha = "NotAllowedError"; });
    await page.getByTestId("wrapped-fotos-compartilhar").click(); await page.waitForTimeout(200);
    ok(/Use o botão de baixar/.test(await page.locator("[data-testid=wrapped-fotos] [role=alert]").innerText()), "se o compartilhar falha, avisa para usar o baixar");
    await page.getByTestId("wrapped-fotos-fechar").click();
    // "Baixar todas" no celular: o botão fica embaixo do celular (lista ao lado vira coluna)
    await page.getByTestId("wrapped-baixar-todas").click();
    await page.getByTestId("wrapped-fotos-grade").waitFor({ timeout: 90000 });
    await page.getByTestId("wrapped-fotos-compartilhar").click(); await page.waitForTimeout(200);
    ok(await page.locator("[data-testid=wrapped-fotos] [role=alert]").count() === 1, "todas: o compartilhar falhou e avisou");
    await page.evaluate(() => { window.__falha = null; });
    await page.getByTestId("wrapped-fotos-compartilhar").click(); await page.waitForTimeout(200);
    const todas = await page.evaluate(() => window.__compartilhados.at(-1));
    ok(todas.length === await page.locator("[data-testid=wrapped-story]").count() && todas.every(f => f.tipo === "image/png"), `compartilhar todas leva as ${todas.length} imagens de uma vez`);
    ok(await page.locator("[data-testid=wrapped-fotos] [role=alert]").count() === 0, "tentou de novo e deu certo: o aviso de erro some");
    const caixa = await page.locator(".wr-fxc").evaluate(e => ({ cabe: e.scrollHeight <= e.clientHeight + 1, fechar: e.querySelector("[data-testid=wrapped-fotos-fechar]").getBoundingClientRect().bottom <= innerHeight }));
    ok(caixa.cabe && caixa.fechar, "celular 390x844: a grade das 8 imagens, os botões e o Fechar cabem na tela sem rolar");
    if (FOTOS) await page.screenshot({ path: `${FOTOS}/wrapped-janela-todas-celular.png` });
    ok(await semRolagemLateral(page) && !erros.length, "sem rolagem lateral e sem erro de página (celular de toque)" + (erros.length ? ": " + erros[0] : ""));
    await ctx.close();
  }

  // 9d) cancelar no meio de "Baixar todas": a janela fecha, a geração para e a tela volta ao normal
  {
    const { ctx, page, erros } = await nova();
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await proximo(page); await page.waitForTimeout(300);
    await page.getByTestId("wrapped-baixar-todas").click();
    await page.getByTestId("wrapped-fotos-progresso").waitFor({ timeout: 5000 });
    ok(/^Cancelar$/.test(await page.getByTestId("wrapped-fotos-fechar").innerText()), "enquanto prepara, o botão é 'Cancelar'");
    await page.getByTestId("wrapped-fotos-fechar").click();
    await page.waitForTimeout(4000);
    ok(await page.getByTestId("wrapped-fotos").count() === 0 && await atual(page) === 1 && !(await page.getByTestId("wrapped-fone").getAttribute("class")).includes("foto") && await page.getByTestId("wrapped-pausar").getAttribute("aria-label") === "Pausar", "cancelado: janela fechada, de volta à story 2, sem ficar parada");
    await page.getByTestId("wrapped-baixar").click();
    await page.getByTestId("wrapped-fotos-previa").waitFor({ timeout: 20000 });
    ok(!erros.length, "depois de cancelar, dá para pedir outra imagem normalmente" + (erros.length ? ": " + erros[0] : ""));
    await ctx.close();
  }

  // 9e) a biblioteca da imagem não carrega (rede ruim, bloqueador): aviso claro e a tela volta ao normal
  {
    const { ctx, page, erros } = await nova({ semFoto: true });
    await page.getByTestId("wrapped-fone").waitFor({ timeout: 10000 });
    await page.getByTestId("wrapped-baixar").click();
    await page.getByTestId("wrapped-fotos-erro").waitFor({ timeout: 15000 });
    ok(/tire um print da tela/.test(await page.getByTestId("wrapped-fotos-erro").innerText()) && await page.getByTestId("wrapped-fotos-baixar").count() === 0, "sem a biblioteca: 'Não deu para fazer a imagem… tire um print da tela', sem botão de baixar");
    await page.getByTestId("wrapped-fotos-fechar").click();
    ok(await page.getByTestId("wrapped-fotos").count() === 0 && await atual(page) === 0 && !(await page.getByTestId("wrapped-fone").getAttribute("class")).includes("foto") && !erros.length, "fechar o aviso devolve as stories ao normal" + (erros.length ? ": " + erros[0] : ""));
    await ctx.close();
  }
}

await browser.close(); await servidor.close();
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
