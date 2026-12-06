-- Desfaz wrapped_twins.sql: apaga SÓ a função wrapped_claims_comunidade(). Nenhuma tabela, view ou dado é tocado.
-- Depois disto a story de Twins some do Wrapped sozinha (a tela trata a função ausente como "sem Twins").
begin;
drop function if exists public.wrapped_claims_comunidade();
commit;
