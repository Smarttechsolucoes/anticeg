// Teste das regras da AntiBesties (supabase/sql/antibesties.sql e antibesties_reverter.sql) num Postgres de verdade (PGlite), com DADOS FICTÍCIOS.
// Uso: npm i --no-save @electric-sql/pglite && node tests/sql/antibesties.mjs
import { banco, como, rpc, enviarFoto, UID, REVERTER, SQL, CADASTRO } from "../helpers/antibesties-banco.mjs";

let falhas = 0, total = 0;
const ok = (c, m) => { total++; if (!c) { falhas++; console.log("FALHOU " + m); } else console.log("OK    " + m); };
const erro = async fn => { try { await fn(); return null; } catch (e) { return String(e.message || e); } };
const recusa = async (fn, trecho, m) => { const e = await erro(fn); ok(!!e && e.includes(trecho), `${m} (${e ? e.slice(0, 60) : "NÃO recusou"})`); };
const perfil = (apelido, extra = {}) => ({ p: { apelido, aceito: "true", ...extra } });

const db = await banco();
const f = (quem, nome, args) => rpc(db, quem, nome, args);

// ── como o SQL entrega: aberta para todas as contas ativas, nunca para visitante ──
{
  const novo = await banco({ fase: null });
  ok((await rpc(novo, "ana", "ab_estado")).pode === true, "o SQL entrega a área aberta para as joiners");
  ok((await rpc(novo, "bloq", "ab_estado")).pode === false && (await rpc(novo, "meio", "ab_estado")).pode === false, "mesmo aberta, cadastro bloqueado ou pela metade não entra");
  await recusa(() => como(novo, "anon", () => novo.query("select public.ab_estado()")), "permission denied", "mesmo aberta, visitante não entra");
}

// ── fechado para quem não é da fase ──
await recusa(() => como(db, "anon", () => db.query("select public.ab_estado()")), "permission denied", "visitante não chama a função");
await recusa(() => como(db, "ana", () => db.query("select * from public.ab_perfis")), "permission denied", "conta logada não lê a tabela direto");
await recusa(() => como(db, "ana", () => db.query("update public.ab_config set acesso = 'todas'")), "permission denied", "conta logada não abre a área por fora");
ok((await f("ana", "ab_estado")).pode === false, "fase admin: joiner comum não entra");
ok(!("regras" in (await f("ana", "ab_estado"))), "quem não entra não recebe nada da área");
await recusa(() => f("ana", "ab_salvar_perfil", perfil("Aninha")), "sem_acesso", "fase admin: não cria perfil");
await recusa(() => enviarFoto(db, "ana"), "row-level security", "fase admin: não envia foto (mesmo com regra ampla no Storage)");
ok((await f("dona", "ab_estado")).pode === true, "administradora entra");

// ── perfil ──
await recusa(() => f("dona", "ab_salvar_perfil", { p: { apelido: "Nanda" } }), "aceite_necessario", "perfil exige aceitar as regras");
await recusa(() => f("dona", "ab_feed"), "sem_perfil", "sem perfil não há feed");
await recusa(() => f("dona", "ab_salvar_perfil", perfil("x")), "apelido_invalido", "apelido curto recusado");
await recusa(() => f("dona", "ab_salvar_perfil", perfil("Nanda", { instagram: "https://mal.site/x" })), "rede_invalida", "rede social só aceita o nome de usuária, não link");
ok((await f("dona", "ab_salvar_perfil", perfil("antiGOM", { bio: "oi", instagram: "@anticeg", bias: "Lee Know" }))).instagram === "anticeg", "administradora pode usar antiGOM; @ da rede é limpo");

await recusa(() => f("dona", "ab_admin_convidar", { p_cog: "naoexiste", p_sim: true }), "arroba_nao_encontrada", "convite: @ inexistente");
ok(await f("dona", "ab_admin_convidar", { p_cog: "@ANA_C", p_sim: true }), "convite pelo @ (com @ e maiúsculas)");
await f("dona", "ab_admin_config", { p_acesso: "grupo", p_regras: null });
ok((await f("ana", "ab_estado")).pode === true && (await f("bia", "ab_estado")).pode === false, "fase grupo: só quem foi convidada");
await f("dona", "ab_admin_config", { p_acesso: "todas", p_regras: null });
ok((await f("bia", "ab_estado")).pode === true, "fase todas: joiner com conta ativa entra");
ok((await f("bloq", "ab_estado")).pode === false, "cadastro bloqueado não entra");
ok((await f("meio", "ab_estado")).pode === false, "cadastro pela metade não entra");

await recusa(() => f("ana", "ab_salvar_perfil", perfil("Anti Gom")), "apelido_reservado", "joiner não se passa pela administração");
await f("ana", "ab_salvar_perfil", perfil("Aninha"));
await recusa(() => f("bia", "ab_salvar_perfil", perfil("ANINHA")), "apelido_em_uso", "apelido não repete (nem mudando maiúsculas)");
await f("bia", "ab_salvar_perfil", perfil("Biazinha"));
await f("cami", "ab_salvar_perfil", perfil("Cami"));
await f("duda", "ab_salvar_perfil", perfil("Duda"));

// ── publicar ──
await recusa(() => f("ana", "ab_publicar", { p_texto: "   " }), "vazia", "publicação vazia");
await recusa(() => f("ana", "ab_publicar", { p_texto: "a".repeat(1001) }), "texto_longo", "texto longo demais");
const fotoAna = await enviarFoto(db, "ana", "a1.jpg");
await recusa(() => f("bia", "ab_publicar", { p_texto: "roubo", p_fotos: [fotoAna] }), "foto_invalida", "não publica foto de outra pessoa");
await recusa(() => f("ana", "ab_publicar", { p_texto: "x", p_fotos: [`${UID.ana}/nao-existe.jpg`] }), "foto_invalida", "não publica foto que não foi enviada");
await recusa(() => como(db, "bia", () => db.query("insert into storage.objects (bucket_id, name) values ('antibesties', $1)", [`${UID.ana}/invasao.jpg`])), "row-level security", "não grava na pasta de outra");
const p1 = await f("ana", "ab_publicar", { p_texto: "Meu binder está completo!", p_fotos: [fotoAna] });
ok(p1.autora.apelido === "Aninha" && p1.minha && p1.fotos.length === 1, "publica texto com foto");
await recusa(() => f("ana", "ab_publicar", { p_texto: "Meu binder está completo!" }), "repetida", "não repete o mesmo texto em seguida");
const p2 = await f("bia", "ab_publicar", { p_texto: "Procurando o PC do Felix" });
let feed = await f("cami", "ab_feed");
ok(feed.length === 2 && feed[0].id === p2.id && feed[1].id === p1.id, "feed em ordem de data, mais novo primeiro");
ok((await f("cami", "ab_feed", { p_antes: feed[0].ordem })).map(x => x.id).join() === p1.id, "página seguinte pelo horário");
const vazou = JSON.stringify(feed) + JSON.stringify(await f("cami", "ab_perfil", { p_id: p1.autora.id }));
ok(!/ana_c|bia_c|Ana Souza|Bia Lima|exemplo\.com|joiner_id|"cog"/.test(vazou), "feed e perfil não mostram @, nome civil, e-mail nem número do cadastro");

// ── curtir, salvar, comentar, avisos ──
ok((await f("bia", "ab_curtir", { p_id: p1.id, p_sim: true })) === 1, "curtir");
await f("bia", "ab_curtir", { p_id: p1.id, p_sim: false });
await f("bia", "ab_curtir", { p_id: p1.id, p_sim: true });
ok((await f("ana", "ab_curtir", { p_id: p1.id, p_sim: true })) === 2, "curtir a própria conta no número");
let avisos = await f("ana", "ab_meus_avisos");
ok(avisos.length === 1 && avisos[0].tipo === "curtida" && avisos[0].de.apelido === "Biazinha", "curtir de novo não repete aviso; a própria curtida não avisa");
await f("cami", "ab_salvar", { p_id: p1.id, p_sim: true });
ok((await f("cami", "ab_feed", { p_modo: "salvos" })).map(x => x.id).join() === p1.id && (await f("bia", "ab_feed", { p_modo: "salvos" })).length === 0, "salvos são de cada uma");
const c1 = await f("bia", "ab_comentar", { p_publicacao: p1.id, p_texto: "Que lindo!" });
const c2 = await f("ana", "ab_comentar", { p_publicacao: p1.id, p_texto: "Obrigada ♡", p_pai: c1 });
const c3 = await f("cami", "ab_comentar", { p_publicacao: p1.id, p_texto: "Também quero", p_pai: c2 });
let cs = await f("ana", "ab_comentarios_de", { p_publicacao: p1.id });
ok(cs.length === 3 && cs.find(x => x.id === c2).pai === c1 && cs.find(x => x.id === c3).pai === c1, "respostas ficam em um nível só");
ok((await f("bia", "ab_meus_avisos")).some(a => a.tipo === "resposta"), "quem comentou é avisada da resposta");
ok((await f("ana", "ab_estado")).avisos_novos === 3, "contador de avisos novos");
await f("ana", "ab_avisos_lidos");
ok((await f("ana", "ab_estado")).avisos_novos === 0, "marcar como lidos");
await recusa(() => f("bia", "ab_apagar_comentario", { p_id: c2 }), "nao_encontrada", "não apaga comentário de outra");
await recusa(() => f("bia", "ab_apagar_publicacao", { p_id: p1.id }), "nao_encontrada", "não apaga publicação de outra");

// ── denúncia e moderação ──
await recusa(() => f("ana", "ab_denunciar", { p_tipo: "publicacao", p_alvo: p1.id, p_motivo: "teste" }), "nao_encontrada", "não denuncia a si mesma");
await f("bia", "ab_denunciar", { p_tipo: "publicacao", p_alvo: p2.id === p1.id ? p2.id : p1.id, p_motivo: "venda no feed" });
await f("bia", "ab_denunciar", { p_tipo: "publicacao", p_alvo: p1.id, p_motivo: "de novo" });
await f("cami", "ab_denunciar", { p_tipo: "publicacao", p_alvo: p1.id, p_motivo: "venda" });
ok((await f("duda", "ab_feed")).some(x => x.id === p1.id), "com 2 pessoas (uma repetindo) continua no ar");
await f("duda", "ab_denunciar", { p_tipo: "publicacao", p_alvo: p1.id, p_motivo: "venda" });
ok(!(await f("cami", "ab_feed")).some(x => x.id === p1.id), "com 3 pessoas sai do ar");
const veFoto = quem => como(db, quem, async () => (await db.query("select 1 from storage.objects where bucket_id = 'antibesties' and name = $1", [fotoAna])).rows.length === 1);
ok(!(await veFoto("cami")) && (await veFoto("ana")) && (await veFoto("dona")), "foto de publicação oculta: só a autora e a moderação");
ok((await como(db, "ana", async () => (await db.query("delete from storage.objects where name = $1 returning 1", [fotoAna])).rows.length)) === 0, "autora não apaga a foto de publicação oculta");
ok((await f("ana", "ab_feed")).find(x => x.id === p1.id)?.oculta === true, "a autora vê que está oculta");
await recusa(() => f("ana", "ab_apagar_publicacao", { p_id: p1.id }), "nao_encontrada", "oculta fica guardada para a moderação");
await recusa(() => f("cami", "ab_comentarios_de", { p_publicacao: p1.id }), "nao_encontrada", "comentários da oculta também somem");
await recusa(() => f("cami", "ab_admin_painel"), "somente_admin", "joiner não abre a moderação");
await recusa(() => f("cami", "ab_admin_config", { p_acesso: "admin", p_regras: null }), "somente_admin", "joiner não muda a fase");
let painel = await f("dona", "ab_admin_painel");
ok(painel.denuncias.length === 1 && painel.denuncias[0].quantas === 3 && painel.denuncias[0].cog === "ana_c" && painel.denuncias[0].oculto === true && painel.denuncias[0].fotos.length === 1, "moderação vê a denúncia, quem publicou e a foto");
await f("dona", "ab_admin_moderar", { p_tipo: "publicacao", p_alvo: p1.id, p_acao: "restaurar" });
ok((await f("cami", "ab_feed")).some(x => x.id === p1.id) && (await f("dona", "ab_admin_painel")).denuncias.length === 0, "restaurar volta ao ar e encerra as denúncias");

// ── link de uma publicação (modo "uma"): vale só para quem está dentro e só para o que ela pode ver ──
const uma = (quem, id) => f(quem, "ab_feed", { p_modo: "uma", p_id: id });
ok((await uma("cami", p1.id)).map(x => x.id).join() === p1.id, "o link abre a publicação para quem está na área");
ok((await uma("cami", "00000000-0000-0000-0000-000000000000")).length === 0, "link de publicação que não existe volta vazio");
await recusa(() => como(db, "anon", () => db.query("select public.ab_feed('uma', null, null, $1::uuid)", [p1.id])), "permission denied", "visitante não abre o link");
await recusa(() => uma("meio", p1.id), "sem_acesso", "cadastro pela metade não abre o link");
await recusa(() => uma("bloq", p1.id), "sem_acesso", "cadastro bloqueado não abre o link");
await f("dona", "ab_admin_config", { p_acesso: "admin", p_regras: null });
await recusa(() => uma("cami", p1.id), "sem_acesso", "com a área fechada, o link também fecha");
await f("dona", "ab_admin_config", { p_acesso: "todas", p_regras: null });

// ── foto enviada e não publicada ──
const solta = await enviarFoto(db, "ana", "rascunho.jpg");
ok((await como(db, "cami", async () => (await db.query("select 1 from storage.objects where name = $1", [solta])).rows.length)) === 0, "foto ainda não publicada não aparece para as outras");
await como(db, "ana", () => db.query("delete from storage.objects where name = $1", [solta]));

// ── a publicação da moderação não sai do ar sozinha ──
const aviso = await f("dona", "ab_publicar", { p_texto: "recado da moderação" });
for (const q of ["ana", "bia", "cami"]) await f(q, "ab_denunciar", { p_tipo: "publicacao", p_alvo: aviso.id, p_motivo: "teste" });
ok((await f("duda", "ab_feed")).some(x => x.id === aviso.id), "3 denúncias não derrubam publicação da administração (fica na fila)");
await f("dona", "ab_admin_moderar", { p_tipo: "publicacao", p_alvo: aviso.id, p_acao: "ignorar" });
await f("dona", "ab_apagar_publicacao", { p_id: aviso.id });

// ── suspensão ──
await f("dona", "ab_admin_suspender", { p_perfil: p2.autora.id, p_dias: 7, p_motivo: "teste" });
await recusa(() => f("bia", "ab_publicar", { p_texto: "oi" }), "suspensa", "suspensa não publica");
await recusa(() => f("bia", "ab_comentar", { p_publicacao: p1.id, p_texto: "oi" }), "suspensa", "suspensa não comenta");
await recusa(() => f("bia", "ab_curtir", { p_id: p1.id, p_sim: true }), "suspensa", "suspensa não curte");
ok((await f("bia", "ab_feed")).length === 2 && (await f("bia", "ab_estado")).suspensa === true, "suspensa ainda lê e sabe que está suspensa");
await f("dona", "ab_admin_suspender", { p_perfil: p2.autora.id, p_dias: 0, p_motivo: "" });
ok((await f("bia", "ab_estado")).suspensa === false, "tirar a suspensão");

// ── bloqueio ──
const donaId = (await f("dona", "ab_estado")).perfil.id;
await recusa(() => f("ana", "ab_bloquear", { p_perfil: donaId, p_sim: true }), "bloqueio_da_moderacao", "não dá para bloquear a moderação");
await f("ana", "ab_bloquear", { p_perfil: p2.autora.id, p_sim: true });
ok(!(await f("ana", "ab_feed")).some(x => x.id === p2.id), "quem eu bloqueei some do meu feed");
ok(!(await f("bia", "ab_feed")).some(x => x.id === p1.id), "e eu sumo do feed dela");
await recusa(() => f("bia", "ab_comentar", { p_publicacao: p1.id, p_texto: "oi" }), "nao_encontrada", "bloqueada não comenta");
await recusa(() => f("bia", "ab_perfil", { p_id: p1.autora.id }), "perfil_indisponivel", "bloqueada não vê meu perfil");
ok((await uma("bia", p1.id)).length === 0 && (await uma("ana", p2.id)).length === 0, "o link não fura o bloqueio, nem de um lado nem do outro");
ok((await f("ana", "ab_perfil", { p_id: p2.autora.id })).eu_bloqueei === true && (await f("ana", "ab_bloqueadas")).length === 1, "eu vejo quem bloqueei para poder desfazer");
await f("ana", "ab_bloquear", { p_perfil: p2.autora.id, p_sim: false });
ok((await f("ana", "ab_feed")).some(x => x.id === p2.id), "desbloquear volta");

// ── limites ── (a cami já fez 1 comentário lá em cima)
for (let i = 0; i < 20; i++) await f("duda", "ab_publicar", { p_texto: "post " + i });
await recusa(() => f("duda", "ab_publicar", { p_texto: "mais um" }), "limite_publicacoes", "limite de 20 publicações por dia");
ok((await f("ana", "ab_feed")).length === 20, "feed vem de 20 em 20");
for (let i = 0; i < 39; i++) await f("cami", "ab_comentar", { p_publicacao: p2.id, p_texto: "c" + i });
await recusa(() => f("cami", "ab_comentar", { p_publicacao: p2.id, p_texto: "mais" }), "limite_comentarios", "limite de 40 comentários por hora");

// ── fotos ──
const lerFotos = quem => como(db, quem, async () => (await db.query("select name from storage.objects where bucket_id = 'antibesties'")).rows.length);
ok((await lerFotos("bia")) === 1, "quem está na área vê as fotos");
ok((await lerFotos("bloq")) === 0 && (await lerFotos("anon")) === 0, "quem não está na área não vê, mesmo com regra ampla no Storage");
ok((await como(db, "bia", async () => (await db.query("delete from storage.objects where name = $1 returning 1", [fotoAna])).rows.length)) === 0, "não apaga foto de outra");
ok(!!(await enviarFoto(db, "bloq", "x.jpg", "outro")), "os outros buckets continuam como antes");

// ── apagar a própria ──
const fotos = await f("ana", "ab_apagar_publicacao", { p_id: p1.id });
ok(fotos.length === 1 && !(await f("bia", "ab_feed")).some(x => x.id === p1.id), "apagar a própria devolve as fotos para o site remover");

// ── repetir e desfazer ──
await recusa(() => db.exec(SQL), "Nada foi alterado", "rodar duas vezes não passa");
await db.exec("rollback").catch(() => {});
await db.exec(REVERTER);
ok((await db.query("select count(*)::int as n from pg_class where relname like 'ab\\_%' and relkind = 'r'")).rows[0].n === 0, "reverter tira as tabelas");
ok((await db.query("select count(*)::int as n from pg_policies where policyname like 'ab\\_%'")).rows[0].n === 0, "reverter tira as regras das fotos");

// ── nome, @ e foto do cadastro (antibesties_dados_do_cadastro.sql) ──
{
  const d = await banco({ fase: null });
  const g = (quem, nome, args) => rpc(d, quem, nome, args);
  await d.query("update public.joiners set foto_perfil = 'https://exemplo.com/ana.jpg' where cog = 'ana_c'");
  await d.exec(CADASTRO);
  const e = await g("ana", "ab_estado");
  ok(e.eu.apelido === "Ana" && e.eu.arroba === "ana_c" && e.eu.foto_site.endsWith("ana.jpg") && e.perfil === null, "antes de entrar já mostra nome, @ e foto do cadastro");
  await recusa(() => g("ana", "ab_salvar_perfil", { p: {} }), "aceite_necessario", "continua exigindo o aceite das regras");
  const meu = await g("ana", "ab_salvar_perfil", { p: { aceito: "true" } });
  ok(meu.apelido === "Ana" && meu.arroba === "ana_c", "entra só aceitando as regras");
  await d.query("update public.joiners set nome_site = 'Ana Banana' where cog = 'ana_c'");
  const post = await g("ana", "ab_publicar", { p_texto: "oi" });
  ok(post.autora.apelido === "Ana Banana" && post.autora.arroba === "ana_c", "mudou no cadastro, mudou na AntiBesties");
  await d.query("update public.joiners set nome_site = '' where cog = 'bia_c'");
  await d.query("update public.joiners set nome_site = 'Anti GOM' where cog = 'cami_c'");
  await d.query("update public.joiners set nome_site = 'antiGOM' where cog = 'dona_c'");
  ok((await g("bia", "ab_salvar_perfil", { p: { aceito: "true" } })).apelido === "bia_c", "sem nome do site, aparece o @");
  ok((await g("cami", "ab_salvar_perfil", { p: { aceito: "true" } })).apelido === "cami_c", "nome que imita a administração aparece como @");
  ok((await g("dona", "ab_salvar_perfil", { p: { aceito: "true" } })).apelido === "antiGOM", "a administração mantém o nome dela");
  await d.query("update public.joiners set nome_site = 'Ana Banana' where cog = 'duda_c'");
  ok((await g("duda", "ab_salvar_perfil", { p: { aceito: "true" } })).apelido === "Ana Banana", "nomes iguais são permitidos: o @ distingue");
  const tudo = JSON.stringify([await g("bia", "ab_feed"), await g("bia", "ab_perfil", { p_id: post.autora.id }), await g("dona", "ab_admin_painel")]);
  ok(!/Ana Souza|Bia Lima|@exemplo\.com|joiner_id/.test(tudo), "continua sem nome civil, e-mail ou número do cadastro");
  await recusa(() => como(d, "ana", () => d.query("select public.ab_nome(2)")), "permission denied", "a função do nome é interna");
  await recusa(() => como(d, "anon", () => d.query("select public.ab_estado()")), "permission denied", "visitante continua sem acesso");
  await recusa(() => d.exec(CADASTRO), "Nada foi alterado", "o script do cadastro não roda duas vezes");
}

console.log(`\n${total - falhas} OK, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
