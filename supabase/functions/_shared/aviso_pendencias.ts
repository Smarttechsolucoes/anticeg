// Modelo do e-mail de pagamentos em atraso. Função pura: recebe as linhas já conferidas e devolve assunto, HTML e texto simples.
// Quem escolhe destinatário e linhas é o servidor; nada aqui envia.

export interface LinhaAviso { ceg: string; item: string; parte: string; venc: string; valor: number; multa: number; multaCheia?: number }   // multaCheia > multa = há desconto
export interface DadosAviso { nome: string; arroba: string; linhas: LinhaAviso[]; prazo: string; calculadoEm: string; urlPagamento: string; teste?: boolean }

// contato para dúvidas sobre este aviso (o mesmo do aviso no site: src/avisoPendenciasPuro.js)
const CONTATO = { nome: "staff Nath", telefone: "+55 11 94506-4480", whatsapp: "5511945064480" };

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const brl = (n: number) => "R$ " + Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataBR = (iso: string) => String(iso).slice(0, 10).split("-").reverse().join("/");
const cent = (n: number) => Math.round(Number(n || 0) * 100);

// Comprovante enviado até o prazo: o item não é repassado enquanto está em análise. Se for recusado, há 48 horas para pagar
// (ou até o fim do prazo, o que terminar depois). Devolve esse limite, ou null quando a recusa não é de item da lista aprovada.
const PARTE_VALOR: Record<string, string> = { item: "valor_item", frete: "frete_inter", rf: "taxa_rf" };
export function limiteAposRecusa(configTexto: string | null | undefined, d: { created_at: string; itens: unknown }, agora: Date): { limite: Date; texto: string } | null {
  let c: { ativo?: unknown; prazo?: unknown; itens?: unknown } | null;
  try { c = JSON.parse(String(configTexto)); } catch { return null; }
  if (!c || c.ativo !== true || !/^\d{4}-\d{2}-\d{2}$/.test(String(c.prazo)) || !Array.isArray(c.itens)) return null;
  const fimDoPrazo = new Date(`${c.prazo}T23:59:59-03:00`);
  if (!(new Date(d.created_at) <= fimDoPrazo)) return null;
  const lista = new Set(c.itens.map(String));
  const daLista = (Array.isArray(d.itens) ? d.itens as Record<string, unknown>[] : []).some(it => Object.entries(PARTE_VALOR).some(([parte, valor]) => Number(it?.[valor]) > 0 && lista.has(`${it.id}:${parte}`)));
  if (!daLista) return null;
  const limite = new Date(Math.max(agora.getTime() + 48 * 3600_000, fimDoPrazo.getTime()));
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(limite);
  return { limite, texto: `${f({ day: "2-digit", month: "2-digit", year: "numeric" })} às ${f({ hour: "2-digit", minute: "2-digit" })}` };
}

export function montarAvisoPendencias(d: DadosAviso): { assunto: string; html: string; texto: string } {
  const base = d.linhas.reduce((s, l) => s + cent(l.valor), 0) / 100;
  const multa = d.linhas.reduce((s, l) => s + cent(l.multa), 0) / 100;
  const total = (cent(base) + cent(multa)) / 100;
  const cheia = d.linhas.reduce((s, l) => s + cent(l.multaCheia ?? l.multa), 0) / 100;
  const comDesconto = cheia > multa, economia = (cent(cheia) - cent(multa)) / 100;
  const prazo = dataBR(d.prazo), hoje = dataBR(d.calculadoEm);
  const nome = String(d.nome || "").trim() || d.arroba;
  const marca = d.teste ? "[TESTE] " : "";
  const assunto = `${marca}Pagamento em atraso: regularize até ${prazo}`;

  const intro = `Identificamos pagamentos em aberto no seu cadastro (@${d.arroba}) com vencimento entre 01/08/2026 e 15/11/2026:`;
  const jaPagou = `Se algum destes pagamentos já foi feito e não foi informado ou identificado, é necessário apresentar o comprovante. No aviso que aparece no site, toque em “Reportar erro: já paguei”, marque o que pagou e anexe o comprovante ou informe a transação. Se o comprovante for enviado até ${prazo}, o item não é repassado enquanto estiver em análise. Se for recusado, você terá 48 horas após a recusa para pagar (ou até ${prazo}, se isso for mais tarde).`;
  const alerta = `Após ${prazo}, todos os itens que permanecerem com pagamento em aberto serão considerados abandonados e repassados, sem possibilidade de recompra e sem devolução do que já foi pago por eles. Quem regularizar até essa data mantém o item.`;
  const desconto = `50% de desconto na multa para pagamentos até ${prazo}. Você economiza ${brl(economia)}.`;
  const rotuloMulta = `Multa por atraso até ${hoje}${comDesconto ? ", com desconto" : ""}`;
  const notaMulta = `A multa continua somando por dia até o pagamento.${comDesconto ? ` O desconto vale só até ${prazo}.` : ""}`;
  const antes = (valor: number, de?: number) => (de !== undefined && de > valor ? `<s style="color:#8d887e">${brl(de)}</s> ` : "");
  const comoPagar = "Para pagar, entre no site e abra Meu Perfil → Pagamentos. Se ainda não tem senha, use “Primeiro acesso” na tela inicial.";

  const C = "background:#111111;padding:";
  const P = "margin:0;font-family:'Courier New',Courier,monospace;";
  const bloco = (conteudo: string, espaco = "8px 22px") => `<tr><td style="${C}${espaco}">${conteudo}</td></tr>`;
  const par = (txt: string, extra = "") => `<p style="${P}font-size:13px;line-height:1.6;color:#cfc9bf;${extra}">${txt}</p>`;

  const linhas = d.linhas.map(l => `<tr>
<td valign="top" style="padding:12px 8px 12px 0;border-bottom:1px solid #2a2a26;font-family:'Courier New',Courier,monospace">
<div style="font-size:13px;font-weight:700;color:#F5F0E8;line-height:1.4;word-break:break-word">${esc(l.item)}</div>
<div style="font-size:11px;color:#8d887e;line-height:1.5">${esc(l.ceg)}</div>
<div style="font-size:11px;color:#bdb8ae;line-height:1.5">${esc(l.parte)} · venceu ${esc(dataBR(l.venc))}</div></td>
<td valign="top" align="right" style="padding:12px 0;border-bottom:1px solid #2a2a26;font-family:'Courier New',Courier,monospace;white-space:nowrap">
<div style="font-size:13px;font-weight:700;color:#F5F0E8">${brl(l.valor)}</div>${l.multa > 0 ? `<div style="font-size:11px;color:#bdb8ae">+ multa ${antes(l.multa, l.multaCheia)}${brl(l.multa)}</div>` : ""}</td></tr>`).join("");

  const somas = [
    `<tr><td style="font-size:12px;color:#bdb8ae;padding:3px 0">Em aberto</td><td align="right" style="font-size:12px;color:#bdb8ae">${brl(base)}</td></tr>`,
    multa > 0 ? `<tr><td style="font-size:12px;color:#bdb8ae;padding:3px 0">${rotuloMulta}</td><td align="right" style="font-size:12px;color:#bdb8ae;white-space:nowrap">${antes(multa, cheia)}${brl(multa)}</td></tr>` : "",
    `<tr><td style="font-size:16px;font-weight:700;color:#F5F0E8;padding:8px 0 0">Total em ${hoje}</td><td align="right" style="font-size:16px;font-weight:700;color:#F5F0E8;padding:8px 0 0">${brl(total)}</td></tr>`,
  ].join("");

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(assunto)}</title></head>
<body style="margin:0;padding:0;background:#1a1a1a">
<div style="display:none;max-height:0;overflow:hidden">Confira os itens pendentes. Prazo para regularizar: ${prazo}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#1a1a1a"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
${d.teste ? bloco(par("TESTE — dados fictícios. Nenhuma cobrança real.", "font-size:11px;color:#bdb8ae;text-align:center;font-weight:700"), "10px 22px") : ""}
${bloco(`<div style="${P}font-size:24px;font-weight:700;color:#F5F0E8;letter-spacing:2px">ANTI<span style="color:#FF5C1A">CEG</span></div>`, "24px 22px 6px")}
${bloco(`<h1 style="${P}font-size:19px;color:#F5F0E8;line-height:1.35">Você tem pagamentos em atraso</h1>`)}
${bloco(par(`Oi, <b style="color:#F5F0E8">${esc(nome)}</b>!`) + par(esc(intro), "margin-top:8px;"))}
${bloco(`<div style="border:1px solid #36342f;background:#191916;border-radius:8px;padding:14px 16px;font-family:'Courier New',Courier,monospace">
<div style="font-size:10px;letter-spacing:1.5px;color:#8d887e">PRAZO FINAL PARA REGULARIZAR</div>
<div style="font-size:28px;font-weight:700;color:#ffffff;padding-top:4px">${prazo}</div></div>`, "10px 22px")}
${comDesconto ? bloco(`<div style="border:1px solid #36342f;background:#191916;border-radius:8px;padding:12px 14px;font-family:'Courier New',Courier,monospace;font-size:13px;line-height:1.6;color:#cfc9bf">${esc(desconto)}</div>`, "0 22px 10px") : ""}
${bloco(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${linhas}</table>`, "4px 22px")}
${bloco(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:'Courier New',Courier,monospace">${somas}</table>${multa > 0 ? par(notaMulta, "font-size:11px;color:#8d887e;margin-top:6px;") : ""}`)}
${bloco(par(`<b style="color:#F5F0E8">Já pagou?</b> ${esc(jaPagou)}`), "14px 22px 6px")}
${bloco(`<div style="border-left:3px solid #FF5C1A;background:#191916;padding:12px 14px;font-family:'Courier New',Courier,monospace;font-size:13px;line-height:1.6;color:#F5F0E8"><b>Atenção:</b> ${esc(alerta)}</div>`)}
${bloco(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td style="background:#FF5C1A;border-radius:8px"><a href="${esc(d.urlPagamento)}" style="display:inline-block;padding:14px 26px;font-family:'Courier New',Courier,monospace;font-size:13px;font-weight:700;color:#111111;text-decoration:none">VER PENDÊNCIAS E PAGAR</a></td></tr></table>`, "14px 22px")}
${bloco(par(esc(comoPagar), "font-size:12px;"))}
${bloco(par(`<b style="color:#F5F0E8">Dúvidas?</b> Fale com a ${CONTATO.nome} pelo WhatsApp e aguarde o retorno.`, "font-size:12px;text-align:center;"), "14px 22px 8px")}
${bloco(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td style="border:1px solid #8d887e;border-radius:8px"><a href="https://wa.me/${CONTATO.whatsapp}" style="display:inline-block;padding:12px 22px;font-family:'Courier New',Courier,monospace;font-size:13px;font-weight:700;color:#F5F0E8;text-decoration:none">WhatsApp ${CONTATO.telefone}</a></td></tr></table>`, "0 22px 6px")}
${bloco(par("Esta é uma mensagem automática da Anti CEG.", "font-size:11px;color:#6f6a62;"), "16px 22px 24px")}
</table></td></tr></table></body></html>`;

  const texto = [
    d.teste ? "TESTE — dados fictícios. Nenhuma cobrança real.\n" : "",
    `Oi, ${nome}!`, "", intro, "",
    ...d.linhas.map(l => `- ${l.item} (${l.ceg}) · ${l.parte} · venceu ${dataBR(l.venc)} · ${brl(l.valor)}${l.multa > 0 ? ` + multa ${brl(l.multa)}` : ""}`),
    "", `Em aberto: ${brl(base)}`, ...(multa > 0 ? [`${rotuloMulta}: ${brl(multa)}${comDesconto ? ` (sem desconto seria ${brl(cheia)})` : ""}`, notaMulta] : []), `Total em ${hoje}: ${brl(total)}`,
    "", `PRAZO FINAL PARA REGULARIZAR: ${prazo}`, ...(comDesconto ? [desconto] : []), "", `Já pagou? ${jaPagou}`, "", `Atenção: ${alerta}`, "", comoPagar, d.urlPagamento, "",
    `Dúvidas? Fale com a ${CONTATO.nome} pelo WhatsApp ${CONTATO.telefone} (https://wa.me/${CONTATO.whatsapp}) e aguarde o retorno.`,
  ].join("\n").trim();

  return { assunto, html, texto };
}
