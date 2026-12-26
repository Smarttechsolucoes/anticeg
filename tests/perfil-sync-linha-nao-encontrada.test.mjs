// Guarda da E2b (linha não encontrada é tentada de novo, com espera longa). Não roda SQL: confere no texto que só a espera mudou em relação ao J6.
// Rodar: node --test tests/perfil-sync-linha-nao-encontrada.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOTIVOS_TENTAR_DE_NOVO } from "../supabase/functions/_shared/perfilsync.ts";

const j6 = readFileSync(new URL("../supabase/joiners-auth/J6_perfil_obrigatorio_aplicar.sql", import.meta.url), "utf8");
const e2b = readFileSync(new URL("../supabase/cadastro-tarefas/E2b_linha_nao_encontrada_tenta_de_novo.sql", import.meta.url), "utf8");
const corpo = (sql, de) => { const i = sql.indexOf(de); assert.ok(i >= 0, "não achei: " + de); const f = sql.indexOf("$$;", sql.indexOf("as $$", i)); assert.ok(f > i); return sql.slice(i, f); };
const f6 = corpo(j6, "create function public.perfil_sync_proximos(");
const f2 = corpo(e2b, "create or replace function public.perfil_sync_proximos(");

test("o motivo 'linha_nao_encontrada' é o único que o servidor trata como tentável de novo", () => {
  assert.deepEqual([...MOTIVOS_TENTAR_DE_NOVO], ["linha_nao_encontrada"]);
});

test("a espera dos outros erros continua 2 min x 2^tentativas; só 'linha_nao_encontrada' espera 30 min x 2^tentativas", () => {
  assert.ok(f6.includes("interval '2 minutes' * power(2, p.tentativas)"), "J6 mudou");
  assert.match(f2, /when p\.ultimo_erro like 'linha\\_nao\\_encontrada%' then interval '30 minutes' else interval '2 minutes' end/);
  assert.match(f2, /\* power\(2, p\.tentativas\)/);
});

test("o resto da função é o mesmo do J6: mesmas colunas, mesmo limite de 6 tentativas, mesma ordem e limite de lote", () => {
  for (const trecho of [
    "returns table (id bigint, joiner_id bigint, tipo text, dados jsonb, tentativas integer)",
    "where p.status in ('pendente', 'falhou') and p.tentativas < 6",
    "order by p.criado_em limit greatest(1, least(coalesce(p_limite, 10), 50))",
    "security definer set search_path = ''",
  ]) { assert.ok(f6.includes(trecho), "J6 mudou: " + trecho); assert.ok(f2.includes(trecho), "E2b perdeu: " + trecho); }
});

test("a E2b recusa rodar duas vezes, é transacional e fecha a função para anon/authenticated", () => {
  assert.match(e2b, /Esta alteração já foi aplicada\. Nada foi alterado\./);
  assert.match(e2b, /begin;/); assert.match(e2b, /commit;/);
  assert.match(e2b, /revoke all on function public\.perfil_sync_proximos\(integer\) from public, anon, authenticated;/);
  assert.match(e2b, /grant execute on function public\.perfil_sync_proximos\(integer\) to service_role;/);
});
