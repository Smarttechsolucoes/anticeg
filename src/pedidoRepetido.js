// Pedido repetido nos formulários (hoje só o KNOW liga isso, com cfg.avisarRepetido): antes de enviar, o site olha se a PRÓPRIA pessoa já tem um pedido
// igual (mesmos itens e quantidades, não cancelado) e pede confirmação. Funções puras: sem rede e sem React, para testar com `node --test`.

// "know-set:1|know-you:2": o mesmo conjunto de itens dá sempre o mesmo texto, em qualquer ordem
export function assinaturaItens(itens) {
  return (Array.isArray(itens) ? itens : [])
    .filter(i => i && i.id != null)
    .map(i => `${i.id}:${Number(i.qtd) > 0 ? Number(i.qtd) : 1}`)
    .sort()
    .join("|");
}

// Entre os pedidos da pessoa, devolve o MAIS RECENTE que não está cancelado e tem os mesmos itens e quantidades (ou null).
export function acharPedidoRepetido(pedidos, itens) {
  const alvo = assinaturaItens(itens);
  if (!alvo) return null;
  const iguais = (Array.isArray(pedidos) ? pedidos : [])
    .filter(p => p && String(p.status || "").toLowerCase() !== "cancelado" && assinaturaItens(p.itens) === alvo)
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  return iguais[0] || null;
}

const SITUACAO = {
  aguardando: "aguardando a conferência do PIX",
  cartao: "aguardando a conferência do cartão",
  pendente: "sem pagamento ainda (pagar depois)",
  confirmado: "pagamento confirmado",
};

const dataHora = iso => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).replace(",", " às");
};

// Texto mostrado na caixa de confirmação (a pessoa já tem o primeiro pedido; só vale outro se ela quiser mesmo).
export function avisoPedidoRepetido(p, fmtReais = v => "R$ " + Number(v).toFixed(2).replace(".", ",")) {
  const num = String(p.id || "").slice(0, 8).toUpperCase();
  const quando = dataHora(p.created_at);
  const situacao = SITUACAO[String(p.status || "").toLowerCase()] || String(p.status || "");
  return `Você já enviou um pedido igual a este: nº ${num}${quando ? `, em ${quando}` : ""}, ${fmtReais(p.valor_total)}${situacao ? ` (${situacao})` : ""}. `
    + "Se foi sem querer, não precisa fazer nada: o primeiro pedido continua valendo. Só envie outro se quiser mesmo receber mais uma unidade de cada item.";
}

// Mensagem quando o servidor barra o duplo clique (o mesmo pedido chegando duas vezes em poucos minutos).
export const MSG_PEDIDO_REPETIDO_SERVIDOR = "Seu pedido já foi enviado agora há pouco, então não precisa enviar de novo. Confira em \"meus pedidos\"; se não aparecer, fale com a gente no grupo.";

// Para quem está logada, o pedido passa por uma função do servidor que devolve só "não foi possível registrar" (o motivo exato do gatilho se perde).
// Então, depois de um erro, o site olha se o pedido igual JÁ entrou há instantes (janela da trava + 1 minuto de folga) e, se sim, mostra a mensagem certa.
export const JANELA_TRAVA_MS = 3 * 60 * 1000;
export function pedidoFeitoAgora(p, agoraMs = Date.now(), folgaMs = 60 * 1000) {
  const t = Date.parse(p?.created_at);
  return Number.isFinite(t) && agoraMs - t <= JANELA_TRAVA_MS + folgaMs && agoraMs - t > -folgaMs;
}

export const erroEhPedidoRepetido = erro => /pedido_repetido/.test(String(erro?.message || erro || ""));
