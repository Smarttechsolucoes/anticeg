// RECONCILIAÇÃO DE LINHAS SEM DONO (os "fantasmas" da masterlist) pelo CÓDIGO único da linha (coluna ID da planilha = masterlist.id_linha).
//
// Problema (01/12/2026): o sync insere a linha da planilha com cog = @ da linha, ou a parte local do e-mail, ou NULO (@ e e-mail em branco na hora). O nome vem cru, inclusive "#N/A" de fórmula.
// Depois a planilha ganha o @ certo, mas o pareamento por código (casar-itens.js) exige o MESMO dono nos dois lados: uma linha do banco sem dono nunca casa. Resultado: a linha continua sem dono
// (a joiner não a vê e o pagamento marcado na planilha não chega ao banco) e a linha da planilha cai em inserção e é RETIDA, junto com qualquer outra compra do mesmo CEG + item (impasse).
//
// Regra (só preenche dono VAZIO; nunca troca dono existente). Uma linha do banco sem dono é adotada pela linha da planilha quando TODAS as evidências batem:
//   1. o código é ÚNICO na planilha e exatamente UMA linha do banco o tem (e ela está sem dono);
//   2. o dono da linha da planilha é um cadastro que JÁ EXISTE (resolvido pelo @, pelo e-mail ou por @ antigo registrado), sem conflito de cadastros;
//   3. mesmo ITEM (nome do item igual, ignorando maiúsculas e espaços) e MESMO CEG (CEG diferente = revisão manual: a adoção não muda o CEG);
//   4. valores iguais: se a planilha traz preço do item, frete ou RF (> 0), o banco já tem exatamente esse valor (banco 0/desconhecido ou outro valor = revisão manual: a adoção não muda o que é cobrado);
//   5. o e-mail da linha da planilha, se houver, não contradiz o e-mail do cadastro.
// Pagamento (só liga), vencimento e nome seguem o fluxo normal de atualização da linha adotada.
// Qualquer outra situação NÃO é adotada e vai para REVISÃO MANUAL com o motivo. Nada é decidido pela ordem das linhas.
// A linha adotada segue o fluxo normal de atualização (pagamento só liga, status não anda para trás, preço em branco não apaga), sem regra nova de pagamento.

const norm = v => String(v ?? '').trim();
const txt = v => norm(v).toLowerCase().replace(/\s+/g, ' ');

const semAcento = v => norm(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ');

/**
 * Marcadores que a planilha usa no lugar do @ (não são pessoas): "disponível" = item sem comprador, "sem dono", "claim com erro".
 * O banco tem cadastros com esses nomes (criados a partir da planilha) e linhas cujo cog é um deles; para a reconciliação, a linha com marcador como dono é uma linha SEM comprador.
 * Medido em 02/12/2026: o item da Dani (DICO-ITE-9101) e dois do MERCARI (MERC-ITE-9201/8602) estavam com dono "disponível"/"disponivel" enquanto a planilha já mostrava a compradora.
 */
export const DONOS_MARCADOR = new Set(['disponivel', 'sem dono', 'claim com erro']);
export const ehMarcador = cog => DONOS_MARCADOR.has(semAcento(cog));

/** Dono vazio: nulo, em branco ou erro de fórmula da planilha ("#N/A", "#REF!"...). */
export const donoVazio = cog => { const c = norm(cog); return !c || c.startsWith('#'); };
/** Linha sem comprador de verdade: dono vazio OU um marcador ("disponível", "sem dono", "claim com erro"). */
export const semDono = cog => donoVazio(cog) || ehMarcador(cog);

export const MOTIVOS_REVISAO = {
  codigo_repetido_na_planilha: 'o código aparece mais de uma vez na planilha',
  codigo_repetido_no_banco: 'mais de uma linha do banco tem este código (todas sem dono)',
  codigo_tambem_em_linha_com_dono: 'o código também está em linha do banco que já tem dono',
  arroba_em_conflito: 'o @/e-mail da planilha pode ser de mais de um cadastro',
  planilha_sem_dono: 'a linha da planilha também está sem @ e sem e-mail',
  dono_marcador_na_planilha: 'o "@" da linha da planilha é um marcador ("disponível", "sem dono", "claim com erro"), não uma pessoa',
  dono_sem_cadastro: 'o @ da planilha não é de nenhum cadastro existente (ou não é um @: ex. "sem dono")',
  item_diferente: 'o nome do item na planilha não é o mesmo da linha do banco',
  preco_diferente: 'o preço do item na planilha difere do banco',
  ceg_mudaria: 'adotar também mudaria o CEG da linha (o CEG da planilha difere do banco)',
  valor_mudaria: 'adotar também mudaria um valor da linha (item, frete ou RF: o banco tem 0/desconhecido ou outro valor e a planilha traz um valor)',
  email_diferente_do_cadastro: 'o e-mail da linha da planilha contradiz o e-mail do cadastro',
};

/**
 * linhas: [{ indice, idLinha, ceg, item, cog, via, conflito, cadastroExiste, email, preco }] — só as linhas da planilha ainda SEM PAR depois do pareamento por código e dono.
 * existentes: [{ id, id_linha, ceg, nome_do_item, cog, valor_item }] — linhas do banco ainda NÃO reivindicadas.
 * opcoes.codigosPlanilha: Map código -> quantas vezes aparece na planilha inteira. opcoes.emailDoCog: Map cog (minúsculo) -> e-mail do cadastro.
 * Devolve { adocoes: Map<indice, linha do banco>, reivindicados: Set<id>, revisao: [{ motivo, codigo, indice, ids }], semCorrespondencia: [{ id, codigo, motivo }], totalSemDono, totalMarcador,
 *   trocasDeDono: [{ de, para, ids, codigos }] (levantamento: mesmo código, outro dono real na planilha; nada é alterado) }.
 */
export function reconciliarSemDono(linhas, existentes, { codigosPlanilha = new Map(), emailDoCog = new Map() } = {}) {
  const adocoes = new Map(), reivindicados = new Set(), revisao = [], tratados = new Set(), vistos = new Set(), trocas = new Map();
  const porCodigo = new Map();
  for (const e of existentes) { const c = norm(e.id_linha); if (c) { if (!porCodigo.has(c)) porCodigo.set(c, []); porCodigo.get(c).push(e); } }

  for (const l of linhas) {
    const c = norm(l.idLinha);
    if (!c) continue;
    const doBanco = porCodigo.get(c) || [];
    const fantasmas = doBanco.filter(e => semDono(e.cog));
    if (!fantasmas.length) {                               // nada a reconciliar aqui: segue o fluxo normal
      // Só levantamento (nada é alterado): o MESMO código aparece na planilha com OUTRO dono (pessoa real) que o da linha do banco. Pode ser troca de @ feita direto na planilha, correção de comprador ou erro.
      const reais = doBanco.filter(e => !semDono(e.cog));
      if (reais.length === 1 && (codigosPlanilha.get(c) || 0) === 1 && norm(l.cog) && !ehMarcador(l.cog) && txt(reais[0].cog) !== txt(l.cog)) {
        const k = txt(reais[0].cog) + '' + txt(l.cog);
        if (!trocas.has(k)) trocas.set(k, { de: reais[0].cog, para: l.cog, ids: [], codigos: [] });
        trocas.get(k).ids.push(reais[0].id); trocas.get(k).codigos.push(c);
      }
      continue;
    }
    const ids = doBanco.map(e => e.id).sort((a, b) => a - b);
    const rev = motivo => { if (!vistos.has(motivo + '|' + c)) { vistos.add(motivo + '|' + c); revisao.push({ motivo, codigo: c, indice: l.indice, ids }); } doBanco.forEach(e => tratados.add(e.id)); };   // código repetido na planilha: uma entrada só
    if ((codigosPlanilha.get(c) || 0) > 1) { rev('codigo_repetido_na_planilha'); continue; }
    if (doBanco.length > 1) { rev(fantasmas.length === doBanco.length ? 'codigo_repetido_no_banco' : 'codigo_tambem_em_linha_com_dono'); continue; }
    const e = fantasmas[0];
    if (l.conflito) { rev('arroba_em_conflito'); continue; }
    if (!norm(l.cog)) { rev('planilha_sem_dono'); continue; }
    if (ehMarcador(l.cog)) { rev('dono_marcador_na_planilha'); continue; }
    // dono resolvido por @/e-mail/@ antigo, ou "novo" mas já com cadastro de mesmo cog (o twitter do cadastro está escrito diferente do @ da planilha)
    if (!(['twitter', 'email', 'arroba_antigo'].includes(l.via) || (l.via === 'novo' && l.cadastroExiste))) { rev('dono_sem_cadastro'); continue; }
    if (txt(e.nome_do_item) !== txt(l.item)) { rev('item_diferente'); continue; }
    // A adoção só vale se for SÓ dono (e o que o fluxo normal faz com pagamento, vencimento e nome): se ela também mudaria o CEG ou um VALOR da linha, vai para revisão manual.
    if (norm(e.ceg) !== norm(l.ceg)) { rev('ceg_mudaria'); continue; }
    // valor (item, frete, RF): a planilha traz um valor conhecido (> 0) e o banco tem outro, inclusive "desconhecido" (0): adotar mudaria o que é cobrado
    const difere = (noBanco, naPlanilha) => Number(naPlanilha || 0) > 0 && Math.round(Number(noBanco || 0) * 100) !== Math.round(Number(naPlanilha) * 100);
    if (difere(e.valor_item, l.preco)) { rev(Number(e.valor_item || 0) > 0 ? 'preco_diferente' : 'valor_mudaria'); continue; }
    if (difere(e.frete_inter, l.frete) || difere(e.taxa_rf, l.rf)) { rev('valor_mudaria'); continue; }
    const emCadastro = txt(emailDoCog.get(norm(l.cog).toLowerCase()) || ''), emLinha = txt(l.email);
    if (emCadastro && emLinha && emCadastro !== emLinha) { rev('email_diferente_do_cadastro'); continue; }
    adocoes.set(l.indice, e);
    reivindicados.add(e.id);
    tratados.add(e.id);
  }

  // linhas do banco sem dono que ninguém adotou nem foi para revisão por código: ficam como estão e aparecem na lista
  const semCorrespondencia = existentes.filter(e => donoVazio(e.cog) && !tratados.has(e.id)).map(e => ({
    id: e.id, codigo: norm(e.id_linha) || null,
    motivo: !norm(e.id_linha) ? 'sem_codigo' : (codigosPlanilha.has(norm(e.id_linha)) ? 'sem_correspondencia' : 'codigo_nao_esta_na_planilha'),
  }));
  const trocasDeDono = [...trocas.values()].sort((a, b) => b.ids.length - a.ids.length);
  return { adocoes, reivindicados, revisao, semCorrespondencia, totalSemDono: existentes.filter(e => donoVazio(e.cog)).length, totalMarcador: existentes.filter(e => ehMarcador(e.cog)).length, trocasDeDono };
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
