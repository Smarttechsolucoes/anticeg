// Laboratório (PGlite, dados fictícios) do SQL P1: supabase/privacidade/P1_aplicar.sql e P1_reverter.sql.
// Uso: node tests/privacidade-p1.mjs
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const sql = f => readFileSync(new URL("../supabase/privacidade/" + f, import.meta.url), "utf8");

async function montar({ semPolitica = false } = {}) {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema storage; grant usage on schema storage, public to anon, authenticated;
    create table storage.objects (id serial primary key, bucket_id text, name text, created_at timestamptz default now());
    grant select on storage.objects to anon, authenticated; alter table storage.objects enable row level security;
    create function public.is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('app.admin', true), '') = '1' $$;
    create function public.meu_cog() returns text language sql stable as $$ select nullif(current_setting('app.cog', true), '') $$;
    grant execute on all functions in schema public to anon, authenticated;
    create table public.joiners (id bigint primary key, cog text, nome_site text, twitter text, foto_perfil text, recrutador text, email text);
    insert into public.joiners values (1,'ana','Ana','@ana','f1',null,'a@x.com'),(2,'bia','Bia Silva','@bia',null,'ana','b@x.com'),
      (3,'fulano@exemplo.com',null,'@fulano@exemplo.com',null,null,'f@x.com'),(4,'cris','Cris',null,null,'sicrano@exemplo.com','c@x.com');
    create view public.joiners_publico as select j.cog, j.nome_site, j.twitter, j.foto_perfil, j.recrutador from public.joiners j;
    grant select on public.joiners_publico to anon, authenticated;
    insert into storage.objects (bucket_id, name, created_at) select b, n, now() - interval '1 day' from (values ('storage-itens','ana/1.jpg'),('storage-itens','ana/2.jpg'),('storage-itens','bia/1.jpg'),('storage-itens','caixas/9.jpg'),('avatars','ana/avatar.jpg'),('fotos-itens','x/1.jpg')) v(b, n);
    ${semPolitica ? "" : `create policy "allow select storage-itens" on storage.objects for select to anon using (bucket_id = 'storage-itens'::text);
    create policy "storage_itens_ver_logada" on storage.objects for select to authenticated using (bucket_id = 'storage-itens'::text);`}
    create policy "storage-itens ver recem enviado autenticado" on storage.objects for select to authenticated using (bucket_id = 'storage-itens'::text and created_at > now() - interval '1 minute');
    create policy "storage_itens_apagar" on storage.objects for delete to authenticated using (bucket_id = 'storage-itens'::text);
    create policy "allow upload" on storage.objects for insert to authenticated with check (bucket_id <> 'anti-store');
    create policy "avatars_ver" on storage.objects for select to anon, authenticated using (bucket_id = 'avatars'::text);
    create policy "leitura publica fotos-itens" on storage.objects for select to public using (bucket_id = 'fotos-itens'::text);
  `);
  return db;
}
const como = async (db, papel, { cog = "", admin = "" } = {}, q) => {
  await db.exec(`select set_config('app.cog', '${cog}', false), set_config('app.admin', '${admin}', false); set role ${papel};`);
  try { return (await db.query(q)).rows; } finally { await db.exec("reset role"); }
};
const itens = (db, ...a) => como(db, a[0], a[1], "select name from storage.objects where bucket_id = 'storage-itens' order by name").then(r => r.map(x => x.name));
const nPub = db => como(db, "anon", {}, "select count(*)::int n from public.joiners_publico").then(r => r[0].n);
const estado = async db => JSON.stringify([(await db.query("select policyname, cmd, roles::text, qual from pg_policies where schemaname='storage' order by 1")).rows, (await db.query("select pg_get_viewdef('public.joiners_publico'::regclass) v")).rows]);

{
  const db = await montar(); const antes = await estado(db);
  ok((await itens(db, "anon")).length === 4 && (await nPub(db)) === 4, "ANTES: visitante lista as 4 fotos de storage-itens e a lista pública mostra 4 cadastros");
  await db.exec(sql("P1_aplicar.sql"));
  ok((await itens(db, "anon")).length === 0, "DEPOIS: visitante sem login não lista mais nada em storage-itens");
  ok(JSON.stringify(await itens(db, "authenticated", { cog: "ana" })) === '["ana/1.jpg","ana/2.jpg"]', "joiner logada vê só a própria pasta");
  ok((await itens(db, "authenticated", { cog: "bia" })).join() === "bia/1.jpg", "outra joiner vê só a dela (não a da ana)");
  ok((await itens(db, "authenticated", { admin: "1" })).length === 4, "admin continua listando tudo");
  ok((await itens(db, "authenticated", {})).length === 0, "conta sem cadastro de joiner e sem ser admin não lista nada");
  ok((await como(db, "anon", {}, "select name from storage.objects where bucket_id = 'avatars'")).length === 1 && (await como(db, "anon", {}, "select name from storage.objects where bucket_id = 'fotos-itens'")).length === 1, "avatares e fotos-itens continuam legíveis (outros buckets intactos)");
  ok((await db.query("select count(*)::int n from pg_policies where schemaname='storage' and policyname in ('storage_itens_apagar','allow upload','storage-itens ver recem enviado autenticado')")).rows[0].n === 3, "regras de enviar/apagar não foram tocadas");
  ok((await nPub(db)) === 2, "lista pública: some quem digitou e-mail no cog/@ e no recrutador (4 → 2)");
  ok((await como(db, "anon", {}, "select cog from public.joiners_publico order by 1")).map(x => x.cog).join() === "ana,bia", "ficaram os cadastros normais");
  ok((await db.query("select count(*)::int n from public.joiners")).rows[0].n === 4, "nenhum cadastro foi apagado ou alterado");
  let msg = ""; try { await db.exec(sql("P1_aplicar.sql")); } catch (e) { msg = e.message; await db.exec("rollback"); }
  ok(/não estão como esperado|já foi aplicado/.test(msg), "rodar de novo é recusado, sem mudar nada");
  await db.exec(sql("P1_reverter.sql"));
  ok((await estado(db)) === antes, "REVERTER devolve exatamente o estado de antes (regras e definição da lista)");
  ok((await itens(db, "anon")).length === 4 && (await nPub(db)) === 4, "depois de reverter: tudo como antes");
}
{
  const db = await montar({ semPolitica: true }); const antes = await estado(db); let msg = "";
  try { await db.exec(sql("P1_aplicar.sql")); } catch (e) { msg = e.message; await db.exec("rollback"); }
  ok(/não estão como esperado/.test(msg) && (await estado(db)) === antes, "se as regras de partida forem outras, o SQL recusa e não altera nada");
}
console.log(falhas ? `${falhas} falha(s)` : "TODOS OS TESTES PASSARAM"); process.exit(falhas ? 1 : 0);
