// Formulário ESQUIRE HAN (/esquire-han): coerência entre o SQL e o que o site grava (3 capas, R$ 70, pagamento imediato). Só lê arquivos; não toca em nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const SQL = fs.readFileSync(new URL("../supabase/sql/pedidos_esquire_han.sql", import.meta.url), "utf8");
const APP = fs.readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("Esquire Han: a tabela nasce fechada, só com as colunas das 3 capas, e entra na lista da função", () => {
  assert.match(SQL, /create table public\.pedidos_esquire_han \(/);
  for (const c of ["capa_a", "capa_b", "capa_c"]) assert.match(SQL, new RegExp(`${c} +int not null default 0`));
  assert.ok(!/capa_[de]\b/.test(SQL), "não existem capas D e E");
  assert.match(SQL, /revoke all on table public\.pedidos_esquire_han from anon, public;/, "fechada para o visitante");
  assert.match(SQL, /create policy admin_tudo on public\.pedidos_esquire_han/);
  assert.match(SQL, /create policy le_proprios_por_email on public\.pedidos_esquire_han for select/);
  assert.match(SQL, /array\['pedidos_esquire_han','/, "entra na lista de lojas da função pedido_loja_criar");
  assert.match(SQL, /status +text not null default 'aguardando'/);
  assert.match(SQL, /R\$ 70 por unidade/);
  assert.ok(!/drop table|delete from|truncate/i.test(SQL), "não apaga nada");
  assert.ok(!/marie|claire|felix/i.test(SQL), "não sobrou nome do formulário usado de molde");
  assert.equal((SQL.match(/^begin;$/gm) || []).length, 1);
  assert.equal((SQL.match(/^commit;$/gm) || []).length, 1);
});

test("Esquire Han: a configuração do site bate com o combinado (R$ 70, 20/12 às 23h59, pagamento imediato)", () => {
  const cfg = /const ESQUIRE_HAN_CFG = \{([\s\S]*?)\n\};/.exec(APP)?.[1] || "";
  assert.match(cfg, /tabela: "pedidos_esquire_han"/);
  assert.match(cfg, /preco: 70\b/);
  assert.match(cfg, /deadline: new Date\("2026-12-20T23:59:59-03:00"\)/);
  assert.match(cfg, /pagamentoImediato: true/);
  assert.ok(cfg.includes('grupoWpp: "https://chat.whatsapp.com/EIsVZIvTU817HMwvN44nKz"'), "o botão do fim do pedido leva ao grupo certo do WhatsApp");
  assert.match(APP, /window\.location\.pathname === "\/esquire-han"\) return <ExigeContaAtiva><WMagFormPage cfg=\{ESQUIRE_HAN_CFG\}/, "a rota só abre para conta ativada");
  assert.match(APP, /"esquire-han": \{ tabela:"pedidos_esquire_han"/, "a exportação do painel conhece a tabela");
  const capas = /const ESQUIRE_HAN_CAPAS = \[([\s\S]*?)\];/.exec(APP)?.[1] || "";
  assert.equal((capas.match(/id:"/g) || []).length, 3);
  assert.ok(!/R\$ ?60\b/.test(cfg), "nenhum R$ 60 na configuração");
});
