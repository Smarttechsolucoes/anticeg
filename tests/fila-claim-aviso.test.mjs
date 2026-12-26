// Aviso da fila de espera cancelada (claim) + guarda do SQL. Sem rede, sem Supabase. Rodar:  node --test tests/fila-claim-aviso.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { agruparAvisos, filtrarNaoVistos, textoAvisoFila, tituloAvisoFila } from "../src/filaClaimAviso.js";

const L = (reserva_id, evento_id, membro, cancelado_em = "2026-01-10T15:00:00Z", evento_nome = "EVENTO DE EXEMPLO") => ({ reserva_id, evento_id, evento_nome, membro, cancelado_em });

test("junta as vagas do mesmo evento num aviso só, com os membros sem repetir (os mesmos membros repetidos no mesmo evento)", () => {
  const g = agruparAvisos([L(101, 900, "Membro A"), L(102, 900, "Membro B"), L(103, 900, "Membro A")]);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].membros, ["Membro A", "Membro B"]);
  assert.deepEqual(g[0].ids, [101, 102, 103]);
});

test("eventos diferentes viram avisos diferentes, o mais recente primeiro", () => {
  const g = agruparAvisos([L(1, 899, "Membro B", "2026-01-09T15:00:00Z", "A"), L(2, 900, "Membro B", "2026-01-10T15:00:00Z", "B")]);
  assert.deepEqual(g.map(x => x.evento_nome), ["B", "A"]);
});

test("linhas inválidas e lista vazia não quebram", () => {
  assert.deepEqual(agruparAvisos(null), []);
  assert.deepEqual(agruparAvisos([null, {}, { evento_id: null }]), []);
});

test("depois do 'entendi' o aviso some; reserva nova cancelada faz o aviso voltar", () => {
  const g = agruparAvisos([L(101, 900, "Membro A")]);
  assert.equal(filtrarNaoVistos(g, []).length, 1);
  assert.equal(filtrarNaoVistos(g, [101]).length, 0);
  assert.equal(filtrarNaoVistos(g, ["101"]).length, 0, "ids guardados como texto também valem");
  assert.equal(filtrarNaoVistos(agruparAvisos([L(101, 900, "Membro A"), L(199, 900, "Membro B")]), [101]).length, 1);
  assert.equal(filtrarNaoVistos(g, "lixo").length, 1);
});

test("texto: diz o evento, a data, os membros, que a fila não vale mais e para quem falar", () => {
  const t = textoAvisoFila(agruparAvisos([L(101, 900, "Membro A")])[0]);
  assert.match(t, /fila de espera de EVENTO DE EXEMPLO foi encerrada pela administração em 10\/01/);
  assert.match(t, /Você estava na fila para: Membro A\./);
  assert.match(t, /Ela não vale mais para esse claim/);
  assert.match(t, /fale com a gente no grupo/);
});

test("texto sem data nem membro continua legível; título no singular e no plural", () => {
  const t = textoAvisoFila({ evento_nome: "X", em: null, membros: [], ids: [1] });
  assert.doesNotMatch(t, /undefined|null/);
  assert.match(t, /^A fila de espera de X foi encerrada pela administração\./);
  assert.equal(tituloAvisoFila([1]), "Sua vaga na fila de espera foi encerrada");
  assert.equal(tituloAvisoFila([1, 2]), "Suas vagas na fila de espera foram encerradas");
});

// ── guarda do SQL (não roda no banco: confere o texto)
const sql = readFileSync(new URL("../supabase/sql/claim_fila_cancelada_registro_e_aviso.sql", import.meta.url), "utf8");
test("SQL: o gatilho registra quem/quando/por quê em QUALQUER caminho e limpa na reabertura", () => {
  assert.match(sql, /before update of status on public\.claim_reservas/);
  assert.match(sql, /new\.status = 'cancelado' and old\.status is distinct from 'cancelado'/);
  assert.match(sql, /'admin:' \|\| v_uid::text/);
  assert.match(sql, /when old\.set_id is null and old\.status = 'standby' then 'fila_encerrada'/);
  assert.match(sql, /old\.status = 'cancelado' and new\.status is distinct from 'cancelado'/);
});
test("SQL: a joiner só lê as PRÓPRIAS vagas de fila canceladas pela administração (14 dias); visitante não executa", () => {
  assert.match(sql, /r\.joiner_cog = public\.meu_cog\(\)/);
  assert.match(sql, /r\.cancelado_por like 'admin:%'/);
  assert.match(sql, /interval '14 days'/);
  assert.match(sql, /revoke all on function public\.claim_minhas_filas_canceladas\(\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.claim_minhas_filas_canceladas\(\) to authenticated, service_role;/);
});
test("SQL: transacional, recusa rodar duas vezes e não mexe nas reservas existentes", () => {
  assert.match(sql, /begin;/); assert.match(sql, /commit;/);
  assert.match(sql, /Esta alteração já foi aplicada\. Nada foi alterado\./);
  assert.match(sql, /As reservas já existentes não deveriam ter sido marcadas/);
  assert.doesNotMatch(sql, /\bdelete\s+from\b/i);
});
