// Sync REAL lendo pelo leitor com senha (planilha restrita), contra PGlite e planilha fictícia. Sem rede.
// Uso: node tests/sync-leitor-planilha.test.mjs
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RAIZ = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const CAB = "ABA / CEG,NOME,@,EMAIL,NOME DO ITEM,ID,PREÇO ITEM,PREÇO FRETE,PREÇO RF,INFORMAÇÕES,ITEM,FRETE,RF,ITEM DATA,FRETE DATA,RF DATA,Chegou?,NACIONAL";
const csv = [CAB, "CEG1,Ana,@ana,,Item A,ABC-1,10,,,,TRUE,FALSE,FALSE,,,,FALSE,FALSE"].join("\n");
const setupSql = "insert into public.masterlist (id, ceg, cog, nome, nome_do_item, id_linha, valor_item, status, pago_item) values (1,'CEG1','ana','Ana','Item A','ABC-1',10,'Comprado',false);";
const dir = mkdtempSync(join(tmpdir(), "sync-leitor-"));
const leitor = { url: "https://script.google.com/macros/s/FICTICIO/exec", senha: "s".repeat(43), senhaDoSync: "s".repeat(43) };
// o script sai com process.exit(1) no erro; aqui vira exitCode (e a mensagem em texto) para o executor conseguir ler o banco depois
const original = readFileSync(join(RAIZ, "scripts/sync-masterlist.js"), "utf8");
const scriptSource = original.replace("main().catch(err => { console.error(err); process.exit(1); });", "main().catch(err => { console.error(err.message); process.exitCode = 1; });");
if (scriptSource === original) throw new Error("o final do sync mudou: ajuste o teste");
function rodar(mudanca, nome) {
  const arq = join(dir, `${nome}.json`); writeFileSync(arq, JSON.stringify({ csv, setupSql, scriptSource, leitor: { ...leitor, ...mudanca } }));
  const r = spawnSync(process.execPath, ["tests/helpers/sync-filho.mjs", arq], { cwd: RAIZ, encoding: "utf8", timeout: 120000 });
  const i = (r.stdout || "").lastIndexOf("@@RESULTADO@@");
  if (i < 0) return { erro: (r.stderr || r.stdout || "sem saída").slice(0, 800), log: "", masterlist: [], push: [] };
  const o = JSON.parse(r.stdout.slice(i + 13)); o.log = o.logs.join("\n"); return o;
}
const intacto = o => o.masterlist.length === 1 && o.masterlist[0].pago_item === false;

const certo = rodar({}, "certo");
ok(!certo.erro && certo.masterlist.length === 1 && certo.masterlist[0].pago_item === true, "senha certa: o sync lê pelo leitor e atualiza o pagamento" + (certo.erro ? " | " + certo.erro : ""));
ok(!certo.log.includes(leitor.senha) && !certo.log.includes(leitor.url), "o registro da execução não mostra senha nem endereço do leitor");
for (const [nome, mudanca] of [["senha-errada", { senhaDoSync: "t".repeat(43) }], ["tela-de-login", { resposta: "<!DOCTYPE html><html>ABA NOME DO ITEM</html>" }], ["erro-401", { status: 401 }]]) {
  const o = rodar(mudanca, nome);
  ok(!o.erro && o.exitCode === 1 && intacto(o) && /Nada foi gravado/.test(o.log), `${nome}: para com aviso e não grava nada`);
}
console.log(falhas ? `${falhas} falha(s)` : "tudo certo"); process.exit(falhas ? 1 : 0);
