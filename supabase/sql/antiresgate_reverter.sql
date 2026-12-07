-- Desfaz antiresgate.sql: tira o gatilho, as duas funções e a trava (índice). A subaba ANTIRESGATE some do site sozinha (a tela trata a função ausente como "fechado").
-- NÃO apaga a coluna claims.origem de propósito: as claims já feitas pelo ANTIRESGATE continuam marcadas, e o painel continua sabendo que, ao rejeitar
-- uma delas, o item NÃO deve ir para a vitrine da ANTICEG. Nenhum item, dono, pagamento ou claim é alterado.
begin;
drop trigger if exists antiresgate_antes_da_claim on public.claims;
drop function if exists public.antiresgate_antes_da_claim();
drop function if exists public.antiresgate_itens();
drop function if exists public.antiresgate_elegiveis();
drop index if exists public.claims_antiresgate_um_por_item;
commit;

notify pgrst, 'reload schema';

-- Só se NUNCA houve claim pelo ANTIRESGATE (confira antes: select count(*) from public.claims where origem is not null; tem de dar 0), dá para tirar também a coluna:
--   alter table public.claims drop constraint if exists claims_origem_valida;
--   alter table public.claims drop column if exists origem;
