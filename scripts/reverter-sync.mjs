// REVERSÃO de uma execução do sync a partir dos dois registros PRIVADOS que ele grava (sync/<carimbo>_plano.json e sync/<carimbo>_resultado.json).
// NÃO conecta em banco nenhum e NÃO executa nada: só IMPRIME um SQL para a administradora revisar e rodar no SQL Editor.
// Uso: node scripts/reverter-sync.mjs <plano.json> <resultado.json> > reverter.sql
//
// O que o SQL faz (uma transação, com cópia de segurança antes):
//   1. cria a cópia das linhas afetadas em backup_manual (schema fechado ao público);
//   2. DESFAZ cada atualização que o sync aplicou, voltando os campos aos valores "antes" do plano — mas só se a linha ainda tem os valores que o sync gravou ("depois");
//      se alguém mexeu na linha depois, ela NÃO é tocada e aparece na conferência final;
//   3. APAGA cada linha que o sync inseriu (id devolvido pelo INSERT), mas só se ela ainda é a mesma (id + código + dono) e nada aponta para ela (claims, multas, demandas de pagamento);
//   4. mostra a conferência: quantas linhas voltaram ao estado anterior e quais não puderam ser revertidas.
import { readFileSync } from 'node:fs';

const [, , arqPlano, arqResultado] = process.argv;
if (!arqPlano || !arqResultado) { console.error('Uso: node scripts/reverter-sync.mjs <plano.json> <resultado.json>'); process.exit(2); }
const plano = JSON.parse(readFileSync(arqPlano, 'utf8')), resultado = JSON.parse(readFileSync(arqResultado, 'utf8'));
if (plano.tipo !== 'sync_plano' || resultado.tipo !== 'sync_resultado') { console.error('Os arquivos não são um plano e um resultado do sync.'); process.exit(2); }
if (!String(resultado.plano || '').endsWith(arqPlano.split(/[\\/]/).pop())) console.error('AVISO: o resultado aponta para outro plano (' + resultado.plano + '). Confira se são do mesmo run.');

const lit = v => v === null || v === undefined ? 'null' : typeof v === 'boolean' ? String(v) : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const ident = c => { if (!/^[a-z_][a-z0-9_]*$/.test(c)) throw new Error('nome de coluna inválido: ' + c); return c; };
const igual = (c, v) => v === null || v === undefined ? `${ident(c)} is null` : typeof v === 'number' ? `round(${ident(c)}::numeric, 2) = round(${v}::numeric, 2)` : typeof v === 'boolean' ? `${ident(c)} is not distinct from ${v}` : `${ident(c)}::text = ${lit(v)}`;

const aplicadas = new Set((resultado.atualizacoes || []).filter(r => r.resultado === 'aplicado').map(r => r.id));
const atualizacoes = (plano.atualizacoes || []).filter(u => aplicadas.has(u.id));
const inseridas = ((resultado.validacao || {}).insercoes || []).filter(i => i.id != null);
const ids = [...new Set([...atualizacoes.map(u => u.id), ...inseridas.map(i => i.id)])].sort((a, b) => a - b);
const stamp = String(resultado.plano || plano.quando || 'sync').replace(/[^0-9A-Za-z]/g, '').slice(-24) || 'sync';

const out = [];
out.push(`-- REVERSÃO do sync (run ${resultado.run ?? plano.run ?? '?'}, ${resultado.quando ?? plano.quando ?? ''}). Gerado por scripts/reverter-sync.mjs. NÃO foi executado: revise antes de rodar.`);
out.push(`-- Atualizações a desfazer: ${atualizacoes.length} · linhas inseridas a remover: ${inseridas.length}.`);
if (!ids.length) { out.push('-- Nada a reverter: o sync não aplicou atualização nem inseriu linha.'); console.log(out.join('\n')); process.exit(0); }
out.push('begin;', '', '-- 1) cópia de segurança das linhas afetadas (schema fechado ao público)',
  'create schema if not exists backup_manual;', 'revoke all on schema backup_manual from public, anon, authenticated;',
  `create table backup_manual.masterlist_antes_reversao_${stamp} as select * from public.masterlist where id in (${ids.join(', ')});`,
  `alter table backup_manual.masterlist_antes_reversao_${stamp} enable row level security;`,
  `revoke all on backup_manual.masterlist_antes_reversao_${stamp} from public, anon, authenticated;`, '');
out.push('-- 2) desfaz as atualizações (só onde a linha ainda tem os valores gravados pelo sync)');
for (const u of atualizacoes) {
  const cs = u.campos || Object.keys(u.antes || {});
  out.push(`update public.masterlist set ${cs.map(c => `${ident(c)} = ${lit(u.antes[c])}`).join(', ')} where id = ${Number(u.id)} and ${cs.map(c => igual(c, u.depois[c])).join(' and ')};`);
}
out.push('', '-- 3) remove as linhas inseridas (só se continuam iguais ao que foi inserido e nada aponta para elas)');
for (const i of inseridas) {
  out.push(`delete from public.masterlist m where m.id = ${Number(i.id)} and m.id_linha is not distinct from ${lit(i.codigo)}`
    + ` and not exists (select 1 from public.claims c where c.masterlist_id = m.id)`
    + ` and not exists (select 1 from public.multas_pagas p where p.masterlist_id = m.id)`
    + ` and not exists (select 1 from public.pagamento_demandas d where jsonb_path_exists(d.itens, '$[*] ? (@.id == ${Number(i.id)})'));`);
}
out.push('', '-- 4) conferência: linhas que NÃO voltaram ao estado anterior (vazio = tudo revertido)');
const naoVoltou = [
  ...atualizacoes.map(u => `select ${Number(u.id)} as id, 'atualização não revertida (a linha mudou depois do sync)' as situacao where exists (select 1 from public.masterlist where id = ${Number(u.id)} and not (${(u.campos || Object.keys(u.antes)).map(c => igual(c, u.antes[c])).join(' and ')}))`),
  ...inseridas.map(i => `select ${Number(i.id)}, 'linha inserida NÃO removida (mudou ou tem referência)' where exists (select 1 from public.masterlist where id = ${Number(i.id)})`),
];
out.push(naoVoltou.length ? naoVoltou.join('\nunion all\n') + '\norder by 1;' : "select 'nada a conferir';");
out.push('', 'commit;');
console.log(out.join('\n'));
