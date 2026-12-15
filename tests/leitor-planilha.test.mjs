// Leitor da planilha (scripts/apps-script/leitor-planilha.gs) com os serviços do Google trocados por dublês.
// Uso: node tests/leitor-planilha.test.mjs   (sem rede)
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { createRequire } from "node:module";

// csv-parse é dependência do sync (scripts/), não do site
const { parse } = createRequire(new URL("../scripts/package.json", import.meta.url))("csv-parse/sync");

let falhas = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALHA ") + m); if (!c) falhas++; };
const fonte = readFileSync(new URL("../scripts/apps-script/leitor-planilha.gs", import.meta.url), "utf8");
const SENHA = "s".repeat(43);
const LINHAS = [
  ["ABA / CEG", "NOME", "NOME DO ITEM", "PREÇO ITEM", "OBS"],
  ["CEG1", "Ana, a Fã", 'Card "raro"', "R$ 1.234,50", "linha 1\nlinha 2"],
  ["CEG2", "Bia", "Álbum", "", ""],
];

function carregar(senha, abas = [{ id: 1, linhas: [["outra"]] }, { id: 2116437995, linhas: LINHAS }]) {
  let abriu = 0;
  const ctx = createContext({
    ContentService: { MimeType: { CSV: "csv" }, createTextOutput: t => ({ texto: t, setMimeType() { return this; } }) },
    SpreadsheetApp: { openById: () => { abriu++; return { getSheets: () => abas.map(a => ({ getSheetId: () => a.id, getDataRange: () => ({ getDisplayValues: () => a.linhas }) })) }; } },
    Logger: { log() {} },
  });
  runInContext(senha ? fonte.replace('"COLE_A_SENHA_AQUI"', JSON.stringify(senha)) : fonte, ctx);
  const pedir = corpo => ctx.doPost(corpo === undefined ? undefined : { postData: { contents: corpo } }).texto;
  return { pedir, aberturas: () => abriu };
}

const l = carregar(SENHA);
for (const [nome, corpo] of [["sem corpo", undefined], ["corpo inválido", "x"], ["sem senha", "{}"], ["senha errada", JSON.stringify({ senha: "t".repeat(43) })]])
  ok(l.pedir(corpo) === "negado", `${nome} => negado`);
ok(l.aberturas() === 0, "sem a senha certa, a planilha nem é aberta");

const csv = l.pedir(JSON.stringify({ senha: SENHA }));
ok(JSON.stringify(parse(csv)) === JSON.stringify(LINHAS), "senha certa => devolve a aba MASTERLIST, com vírgula, aspas e quebra de linha preservadas");

ok(carregar(null).pedir(JSON.stringify({ senha: "COLE_A_SENHA_AQUI" })) === "negado", "modelo sem senha trocada não entrega nada");
ok(carregar(SENHA, [{ id: 1, linhas: LINHAS }]).pedir(JSON.stringify({ senha: SENHA })) === "aba nao encontrada", "sem a aba esperada não devolve outra aba");

console.log(falhas ? `${falhas} falha(s)` : "tudo certo"); process.exit(falhas ? 1 : 0);
