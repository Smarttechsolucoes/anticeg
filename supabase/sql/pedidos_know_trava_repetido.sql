-- KNOW · trava de pedido repetido (duplo clique / reenvio idêntico). NÃO APLICADO: só vale depois que a dona rodar no SQL Editor do Supabase.
-- Por quê: já aconteceu de uma joiner mandar o mesmo pedido mais de uma vez em sequência (uns minutos ou horas depois) e nada avisou nem barrou.
-- O que faz: um segundo gatilho BEFORE INSERT em public.pedidos_know recusa (erro 'pedido_repetido') um pedido com os MESMOS itens e quantidades, do MESMO e-mail,
--   enquanto o anterior (não cancelado) tiver menos de 3 minutos. É só a rede de segurança do duplo clique: o AVISO de confirmação para o pedido igual feito horas antes
--   fica na tela (src/pedidoRepetido.js) e deixa a pessoa decidir. A administradora (is_admin) nunca é barrada.
--   CONFIRMAÇÃO EXPLÍCITA PASSA: quem clica em "SIM, ENVIAR OUTRO IGUAL" manda confirmou_repetido = true (coluna nova, nula nos pedidos de hoje) e a trava deixa entrar,
--   mesmo dentro dos 3 minutos. A trava só pega o reenvio SEM confirmação (duplo clique).
-- O gatilho existente (confere_pedido) continua intacto e roda ANTES (ordem alfabética dos nomes): quando este roda, new.itens já está refeito pelo servidor (id e qtd do catálogo).
-- Nenhum pedido é alterado ou apagado; a tabela só ganha 1 coluna vazia (confirmou_repetido). Tudo em uma transação: se uma conferência falhar, aparece "Nada foi alterado.".
-- DESFAZER:  drop trigger trava_repetido on public.pedidos_know;  drop function public.pedidos_know_trava_repetido();  alter table public.pedidos_know drop column confirmou_repetido;
begin;

do $g$
begin
  if to_regclass('public.pedidos_know') is null then raise exception 'A tabela pedidos_know não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'A função is_admin() não existe. Nada foi alterado.'; end if;
  if to_regprocedure('public.pedidos_know_confere()') is null then raise exception 'O gatilho de conferência do KNOW não existe. Nada foi alterado.'; end if;
  if exists (select 1 from pg_trigger where tgrelid = 'public.pedidos_know'::regclass and tgname = 'trava_repetido' and not tgisinternal) then raise exception 'A trava já existe (este script já foi aplicado?). Nada foi alterado.'; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pedidos_know' and column_name = 'confirmou_repetido') then raise exception 'A coluna confirmou_repetido já existe. Nada foi alterado.'; end if;
end $g$;

-- coluna de confirmação: nula em todos os pedidos de hoje; o site só manda true quando a pessoa clica em "SIM, ENVIAR OUTRO IGUAL"
alter table public.pedidos_know add column confirmou_repetido boolean;

create function public.pedidos_know_trava_repetido() returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  v_sig text;
begin
  if coalesce(public.is_admin(), false) then return new; end if;
  if coalesce(new.confirmou_repetido, false) then return new; end if;   -- a pessoa confirmou na tela que quer outro igual
  -- "know-playback:1|know-you:2": o mesmo conjunto de itens dá sempre o mesmo texto, em qualquer ordem
  select string_agg((x ->> 'id') || ':' || coalesce(nullif(x ->> 'qtd', '')::int, 1)::text, '|' order by (x ->> 'id') || ':' || coalesce(nullif(x ->> 'qtd', '')::int, 1)::text)
    into v_sig from jsonb_array_elements(new.itens) x;
  if v_sig is null then return new; end if;
  if exists (
    select 1 from public.pedidos_know p
     where lower(btrim(p.email)) = lower(btrim(new.email))
       and p.status <> 'cancelado'
       and p.created_at > now() - interval '3 minutes'
       and (select string_agg((y ->> 'id') || ':' || coalesce(nullif(y ->> 'qtd', '')::int, 1)::text, '|' order by (y ->> 'id') || ':' || coalesce(nullif(y ->> 'qtd', '')::int, 1)::text)
              from jsonb_array_elements(p.itens) y) = v_sig
  ) then
    raise exception 'pedido_repetido';
  end if;
  return new;
end
$fn$;

revoke all on function public.pedidos_know_trava_repetido() from public, anon, authenticated;
create trigger trava_repetido before insert on public.pedidos_know for each row execute function public.pedidos_know_trava_repetido();

do $v$
begin
  if not exists (select 1 from pg_trigger where tgrelid = 'public.pedidos_know'::regclass and tgname = 'trava_repetido' and not tgisinternal) then raise exception 'A trava não ficou criada. Nada foi alterado.'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.pedidos_know'::regclass and tgname = 'confere_pedido' and not tgisinternal) then raise exception 'O gatilho confere_pedido sumiu. Nada foi alterado.'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pedidos_know' and column_name = 'confirmou_repetido' and data_type = 'boolean') then raise exception 'A coluna confirmou_repetido não ficou criada. Nada foi alterado.'; end if;
end $v$;

select 'trava de pedido repetido criada' as conferencia,
       (select count(*) from public.pedidos_know) as pedidos_no_banco_inalterados;

commit;
