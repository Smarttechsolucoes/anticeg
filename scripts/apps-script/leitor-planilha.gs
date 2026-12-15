// ANTICEG — leitor da MASTERLIST para o sync. A planilha continua RESTRITA.
// Roda num projeto SEPARADO do Apps Script, na conta dona da planilha, e só entrega a aba
// para quem mandar a senha certa (guardada também como segredo no GitHub).
const PLANILHA_ID = "1jMwVDT1AQBJpvZP6kVhDD0z8zZxBrHU3KuyRA-G4HBs";
const ABA_ID = 2116437995; // MASTERLIST
const SENHA = "COLE_A_SENHA_AQUI";

function doPost(e) {
  let pedido = {};
  try { pedido = JSON.parse(e.postData.contents); } catch (erro) {}
  if (SENHA.length < 32 || pedido.senha !== SENHA) return ContentService.createTextOutput("negado");

  const aba = SpreadsheetApp.openById(PLANILHA_ID).getSheets().find(a => a.getSheetId() === ABA_ID);
  if (!aba) return ContentService.createTextOutput("aba nao encontrada");

  // valores como aparecem na tela (datas e reais já formatados), igual ao CSV que o Google exporta
  const csv = aba.getDataRange().getDisplayValues()
    .map(linha => linha.map(c => /[",\r\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c).join(","))
    .join("\n");
  return ContentService.createTextOutput(csv).setMimeType(ContentService.MimeType.CSV);
}

// Rode UMA vez no editor para autorizar o acesso à planilha.
function testar() {
  const aba = SpreadsheetApp.openById(PLANILHA_ID).getSheets().find(a => a.getSheetId() === ABA_ID);
  Logger.log("Aba %s: %s linhas", aba.getName(), aba.getLastRow());
}
