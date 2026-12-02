# Reconciliação de linhas sem dono no sync (laboratório, NÃO aplicada em produção)

## O problema
O sync insere a linha da planilha com `cog` = @ da linha, senão a parte local do e-mail, senão **nulo** (@ e e-mail em branco na hora), e copia o nome cru (inclusive `#N/A`).
Depois a planilha ganha o @ certo, mas o pareamento por código (`casar-itens.js`) exige o **mesmo dono** nos dois lados: a linha sem dono nunca casa. Ela fica sem dono (a joiner não vê o item e o pagamento
marcado na planilha não chega ao banco) e a linha da planilha cai em inserção e é **retida** junto com qualquer outra compra do mesmo CEG + item.

## O que a correção faz (`scripts/reconciliar-dono.js`, chamada em `sync-masterlist.js`)
Uma linha do banco **sem dono** é adotada pelo **código único** da linha da planilha quando todas as evidências batem: código único na planilha e em uma só linha do banco; dono = cadastro que já existe
(por @, e-mail ou @ antigo registrado), sem conflito; mesmo item; **mesmo CEG e mesmos valores** (item, frete e RF); e-mail da linha não contradiz o do cadastro. **Só preenche dono vazio, nunca troca dono.**
**Regra de 02/12/2026: se adotar também mudaria o CEG ou um valor da linha, NÃO adota: vai para revisão manual** (`ceg_mudaria`; `valor_mudaria` quando o banco tem 0/desconhecido e a planilha traz um valor; `preco_diferente` quando os dois conhecem o preço do item e diferem).
O CEG é comparado como texto (só espaços nas pontas são ignorados); no valor, a diferença só conta a partir de 1 centavo e só quando a planilha traz valor (> 0): planilha sem valor nunca muda o banco.
A linha adotada segue o fluxo normal (pagamento só liga, vencimento e nome vêm da planilha, status não anda para trás, preço em branco não apaga). Em seguida a linha da planilha que estava retida é inserida pela regra de sempre.
O plano de atualizações do log mostra, por linha, o **vencimento antes -> depois** e conta quantas linhas ganham vencimento, mudam de valor ou mudam de CEG.
**Marcadores contam como "sem comprador"** (medido em 02/12/2026 com dados reais): a planilha usa "disponível", "sem dono" e "claim com erro" no lugar do @, e o banco tem linhas e até cadastros com esses nomes.
Uma linha do banco cujo dono é um marcador (ex.: o item da Dani, DICO-ITE-9101, estava com dono "disponível" e a planilha já mostrava a compradora) é tratada como linha sem dono, com as mesmas evidências.
Já um marcador no lado da **planilha** nunca vira dono: vai para revisão manual (`dono_marcador_na_planilha`).
Um @ "novo" (o `twitter` do cadastro está escrito diferente do @ da planilha) vale quando já existe cadastro com esse mesmo `cog`.

**Levantamento de trocas de dono (só leitura, nada é alterado):** quando o mesmo código aparece na planilha com OUTRO dono (pessoa) que o do banco, o log mostra os pares "dono do banco → dono da planilha" (com marcas `h:xxxxxxxx`, sem @),
quantos itens cada cadastro tem hoje e um exemplo de código. Um par com a origem cheia e o destino vazio costuma ser troca de @ feita direto na planilha (caso arrobavelho → _arrobanovo, 120 itens): o dono do banco continua protegido.

Todo o resto vai para **revisão manual**, sem alteração: código repetido na planilha ou no banco, código também em linha com dono, @ em conflito, planilha sem dono, @ sem cadastro (pessoa que ainda não existe no site),
item, preço ou e-mail divergentes. Linhas sem dono sem código ou cujo código não está na planilha aparecem como "sem correspondência".

Também corrigido: a **validação posterior** conferia a linha inserida por CEG + item + dono e contava compras idênticas (códigos distintos) como "repetidas", derrubando o job (código 4) sem erro de gravação.
Agora confere a linha pelo id que o INSERT devolveu e, quando há código, que ele aparece UMA vez no banco inteiro (duplicação real continua derrubando o job). O log separa "erros por linha" de "validação posterior".
O log das retidas deixou de cortar em 80 (mostra até 400) e cada uma traz a classe de revisão.

## Interruptor
**A adoção vem DESLIGADA por padrão.** Só liga com `SYNC_RECONCILIAR_SEM_DONO=1`. Sem a variável (ou com `0`/vazio) o sync se comporta como antes: nenhuma linha sem dono é adotada.
O workflow "Sync Masterlist" só define `SYNC_RECONCILIAR_SEM_DONO=1` quando o disparo manual marca **simulacao** (para a prévia mostrar o que seria adotado); a execução agendada e a que grava ficam com ela desligada.
Para a adoção valer numa execução que grava, é preciso mudar o workflow de propósito (decisão explícita).

## Prévia (nada é gravado)
Rodar o workflow "Sync Masterlist" na branch com a opção **simulação** (`SYNC_DRY_RUN=1`). O log (público, sem @, e-mail ou nome) traz: `RECONCILIAÇÃO DE LINHAS SEM DONO` (quantas sem dono, adotadas com id | código | CEG | item,
revisão manual por motivo, sem correspondência), `INSERÇÕES RETIDAS` completas com classe, `PLANO DE ATUALIZAÇÕES` (campos, pagamento, status e "linhas em que o DONO mudaria") e `Linhas que seriam INSERIDAS`.
Essa execução precisa de pedido explícito (o CLAUDE.md não autoriza disparar o sync). Na simulação o script não faz nenhuma gravação (banco, registro privado, rede) além de ler a planilha e o banco; os testes
(`SIMULAÇÃO: ZERO gravações...`) auditam cada chamada de escrita.

## Validar depois de aplicar
1. `✓ Masterlist: … 0 erros`, `VALIDAÇÃO POSTERIOR: … N de N inserções aparecem UMA única vez` e o job verde.
2. 2ª execução seguida: `0 atualizados · 0 inseridos`, `0 ADOTADA(S)`.
3. Consulta de leitura: linhas sem dono (`cog` nulo/vazio/`#…`) devem cair para só as de revisão manual; nenhum código com mais de uma linha.

## Reverter
O sync grava no registro **privado** (`sync/<carimbo>_plano.json` e `_resultado.json`) os valores anteriores de cada atualização e o id de cada linha inserida.
`node scripts/reverter-sync.mjs <plano.json> <resultado.json> > reverter.sql` imprime um SQL (não executa nada): cópia de segurança em `backup_manual`, desfaz cada atualização só se a linha ainda tem os valores
gravados pelo sync, remove só as linhas inseridas que continuam iguais e sem referência (claims, multas, demandas), e mostra uma conferência com o que não pôde ser revertido.
Para parar de adotar daqui para frente: tirar `SYNC_RECONCILIAR_SEM_DONO=1` (o padrão é desligado).

## Testes
`tests/reconciliar-dono.test.mjs` (regras puras) e `tests/sync-reconciliar-dono.test.mjs` (script real do sync contra Postgres local, com as proteções do workflow): caso da Cora, compras idênticas com códigos
distintos, grupo de fantasmas, revisão manual, dono e pagamento que não andam para trás, simulação que não grava, duas execuções seguidas, duplicação real detectada, reversão.
Precisam de `@electric-sql/pglite` e `csv-parse` (agora em devDependencies).
