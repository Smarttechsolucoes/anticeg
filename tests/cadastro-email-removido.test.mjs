// Guarda da E2 (remoção de e-mail não cria tarefa pendente). Não roda SQL: confere, no texto, que a regra está onde deve e que o resto do gatilho de E1 foi mantido.
// Rodar: node --test tests/cadastro-email-removido.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const e1 = readFileSync(new URL("../supabase/cadastro-tarefas/E1_cadastro_tarefas_aplicar.sql", import.meta.url), "utf8");
const e2 = readFileSync(new URL("../supabase/cadastro-tarefas/E2_email_removido_sem_tarefa_pendente.sql", import.meta.url), "utf8");
const corpo = (sql, de) => { const i = sql.indexOf(de); assert.ok(i >= 0, "função não achada: " + de); const f = sql.indexOf("end $$;", i); assert.ok(f > i); return sql.slice(i, f); };
const f1 = corpo(e1, "create function emergencia.joiners_tarefa_cadastro()");
const f2 = corpo(e2, "create or replace function emergencia.joiners_tarefa_cadastro()");

test("e-mail vazio (e antes preenchido) não entra nos campos que vão para a planilha", () => {
  assert.match(f2, /v_removido := v_mudou_email and btrim\(coalesce\(new\.email, ''\)\) = ''/);
  assert.match(f2, /if v_mudou_email and not v_removido then v_campos := v_campos \|\| jsonb_build_object\('email'/);
});

test("remoção como única mudança: tarefa já resolvida, 'nao_se_aplica', e NADA vai para a fila", () => {
  const ramo = f2.slice(f2.indexOf("elsif v_removido"));
  assert.ok(ramo.length > 50);
  assert.match(ramo, /'nao_se_aplica'/);
  assert.match(ramo, /resolvida_em/);
  assert.doesNotMatch(ramo, /perfil_sync_pendente/, "o ramo da remoção não pode enfileirar");
});

test("o caminho normal (nome / troca de e-mail) continua igual ao de E1: tarefa + fila + mescla na mesma gravação", () => {
  for (const trecho of [
    "insert into public.perfil_sync_pendente (joiner_id, tipo, dados, tarefa_id) values (new.id, 'cadastro'",
    "update public.cadastro_tarefas set fila_id = v_fila where id = v_id;",
    "mais de uma atualização na mesma gravação: mantém o \"de\" do primeiro e acrescenta o \"para\" mais novo",
    "if new.nome is distinct from old.nome then v_campos := v_campos || jsonb_build_object('nome'",
    "case when coalesce(current_setting('anticeg.perfil_autorizado', true), '') = '1' then 'conta_verificada'",
  ]) { assert.ok(f1.includes(trecho), "E1 mudou: " + trecho); assert.ok(f2.includes(trecho), "E2 perdeu: " + trecho); }
});

test("a E2 confere o pré-requisito e recusa rodar duas vezes", () => {
  assert.match(e2, /E1 não está aplicado/);
  assert.match(e2, /Esta alteração já foi aplicada\. Nada foi alterado\./);
  assert.match(e2, /begin;/);
  assert.match(e2, /commit;/);
});
