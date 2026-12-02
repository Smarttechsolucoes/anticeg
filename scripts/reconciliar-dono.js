// RECONCILIAÇÃO DE LINHAS SEM DONO (os "fantasmas" da masterlist) pelo CÓDIGO único da linha (coluna ID da planilha = masterlist.id_linha).
//
// Problema (01/12/2026): o sync insere a linha da planilha com cog = @ da linha, ou a parte local do e-mail, ou NULO (@ e e-mail em branco na hora). O nome vem cru, inclusive "#N/A" de fórmula.
// Depois a planilha ganha o @ certo, mas o pareamento por código (casar-itens.js) exige o MESMO dono nos dois lados: uma linha do banco sem dono nunca casa. Resultado: a linha continua sem dono
// (a joiner não a vê e o pagamento marcado na planilha não chega ao banco) e a linha da planilha cai em inserção e é RETIDA, junto com qualquer outra compra do mesmo CEG + item (impasse).
//
// Regra (só preenche dono VAZIO; nunca troca dono existente). Uma linha do banco sem dono é adotada pela linha da planilha quando TODAS as evidências batem:
//   1. o código é ÚNICO na planilha e exatamente UMA linha do banco o tem (e ela está sem dono);
//   2. o dono da linha da planilha é um cadastro que JÁ EXISTE (resolvido pelo @, pelo e-mail ou por @ antigo registrado), sem conflito de cadastros;
//   3. mesmo ITEM (nome do item igual, ignorando maiúsculas e espaços); se o CEG mudou, vale o mesmo item, como no pareamento por código;
//   4. preço do item igual quando os dois lados o conhecem (> 0);
//   5. o e-mail da linha da planilha, se houver, não contradiz o e-mail do cadastro.
// Qualquer outra situação NÃO é adotada e vai para REVISÃO MANUAL com o motivo. Nada é decidido pela ordem das linhas.
// A linha adotada segue o fluxo normal de atualização (pagamento só liga, status não anda para trás, preço em branco não apaga), sem regra nova de pagamento.

const norm = v => String(v ?? '').trim();
const txt = v => norm(v).toLowerCase().replace(/\s+/g, ' ');

/** Dono vazio: nulo, em branco ou erro de fórmula da planilha ("#N/A", "#REF!"...). */
export const semDono = cog => { const c = norm(cog); return !c || c.startsWith('#'); };

export const MOTIVOS_REVISAO = {
  codigo_repetido_na_planilha: 'o código aparece mais de uma vez na planilha',
  codigo_repetido_no_banco: 'mais de uma linha do banco tem este código (todas sem dono)',
  codigo_tambem_em_linha_com_dono: 'o código também está em linha do banco que já tem dono',
  arroba_em_conflito: 'o @/e-mail da planilha pode ser de mais de um cadastro',
  planilha_sem_dono: 'a linha da planilha também está sem @ e sem e-mail',
  dono_sem_cadastro: 'o @ da planilha não é de nenhum cadastro existente (ou não é um @: ex. "sem dono")',
  item_diferente: 'o nome do item na planilha não é o mesmo da linha do banco',
  preco_diferente: 'o preço do item na planilha difere do banco',
  email_diferente_do_cadastro: 'o e-mail da linha da planilha contradiz o e-mail do cadastro',
};

/**
 * linhas: [{ indice, idLinha, ceg, item, cog, via, conflito, email, preco }] — só as linhas da planilha ainda SEM PAR depois do pareamento por código e dono.
 * existentes: [{ id, id_linha, ceg, nome_do_item, cog, valor_item }] — linhas do banco ainda NÃO reivindicadas.
 * opcoes.codigosPlanilha: Map código -> quantas vezes aparece na planilha inteira. opcoes.emailDoCog: Map cog (minúsculo) -> e-mail do cadastro.
 * Devolve { adocoes: Map<indice, linha do banco>, reivindicados: Set<id>, revisao: [{ motivo, codigo, indice, ids }], semCorrespondencia: [{ id, codigo, motivo }], totalSemDono }.
 */
export function reconciliarSemDono(linhas, existentes, { codigosPlanilha = new Map(), emailDoCog = new Map() } = {}) {
  const adocoes = new Map(), reivindicados = new Set(), revisao = [], tratados = new Set(), vistos = new Set();
  const porCodigo = new Map();
  for (const e of existentes) { const c = norm(e.id_linha); if (c) { if (!porCodigo.has(c)) porCodigo.set(c, []); porCodigo.get(c).push(e); } }

  for (const l of linhas) {
    const c = norm(l.idLinha);
    if (!c) continue;
    const doBanco = porCodigo.get(c) || [];
    const fantasmas = doBanco.filter(e => semDono(e.cog));
    if (!fantasmas.length) continue;                       // nada a reconciliar aqui: segue o fluxo normal
    const ids = doBanco.map(e => e.id).sort((a, b) => a - b);
    const rev = motivo => { if (!vistos.has(motivo + '|' + c)) { vistos.add(motivo + '|' + c); revisao.push({ motivo, codigo: c, indice: l.indice, ids }); } doBanco.forEach(e => tratados.add(e.id)); };   // código repetido na planilha: uma entrada só
    if ((codigosPlanilha.get(c) || 0) > 1) { rev('codigo_repetido_na_planilha'); continue; }
    if (doBanco.length > 1) { rev(fantasmas.length === doBanco.length ? 'codigo_repetido_no_banco' : 'codigo_tambem_em_linha_com_dono'); continue; }
    const e = fantasmas[0];
    if (l.conflito) { rev('arroba_em_conflito'); continue; }
    if (!norm(l.cog)) { rev('planilha_sem_dono'); continue; }
    if (!['twitter', 'email', 'arroba_antigo'].includes(l.via)) { rev('dono_sem_cadastro'); continue; }
    if (txt(e.nome_do_item) !== txt(l.item)) { rev('item_diferente'); continue; }
    const pb = Number(e.valor_item || 0), pp = Number(l.preco || 0);
    if (pb > 0 && pp > 0 && Math.round(pb * 100) !== Math.round(pp * 100)) { rev('preco_diferente'); continue; }
    const emCadastro = txt(emailDoCog.get(norm(l.cog).toLowerCase()) || ''), emLinha = txt(l.email);
    if (emCadastro && emLinha && emCadastro !== emLinha) { rev('email_diferente_do_cadastro'); continue; }
    adocoes.set(l.indice, e);
    reivindicados.add(e.id);
    tratados.add(e.id);
  }

  // linhas do banco sem dono que ninguém adotou nem foi para revisão por código: ficam como estão e aparecem na lista
  const semCorrespondencia = existentes.filter(e => semDono(e.cog) && !tratados.has(e.id)).map(e => ({
    id: e.id, codigo: norm(e.id_linha) || null,
    motivo: !norm(e.id_linha) ? 'sem_codigo' : (codigosPlanilha.has(norm(e.id_linha)) ? 'sem_correspondencia' : 'codigo_nao_esta_na_planilha'),
  }));
  return { adocoes, reivindicados, revisao, semCorrespondencia, totalSemDono: existentes.filter(e => semDono(e.cog)).length };
}

/** Classe (para o log e a revisão manual) de uma inserção RETIDA, a partir das linhas do banco com que ela colide. */
export function classeDaRetida({ codigo, qtdCodigoNaPlanilha, relacionadas, donoDaLinha }) {
  if (qtdCodigoNaPlanilha > 1) return 'revisão: código repetido na planilha';
  const porCodigo = codigo ? relacionadas.filter(x => norm(x.id_linha) === norm(codigo)) : [];
  if (porCodigo.length > 1) return 'revisão: código repetido no banco';
  if (relacionadas.some(x => semDono(x.cog))) return 'revisão: linha do banco sem dono não adotada';
  if (relacionadas.some(x => norm(x.cog) && norm(donoDaLinha) && norm(x.cog) !== norm(donoDaLinha))) return porCodigo.length ? 'revisão: o código está em linha do banco de OUTRO dono' : 'revisão: compra nova ou troca de dono';
  return 'revisão: ambígua';
}
