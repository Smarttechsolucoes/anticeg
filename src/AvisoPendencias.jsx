// Aviso de pagamentos em atraso (só apresentação): faixa fixa enquanto houver pendência + janela com a lista.
// Não lê nem grava nada; quem decide O QUE mostrar é avisoPendenciasPuro.js.
import { useEffect, useRef, useState } from "react";
import "./avisoPendencias.css";
import { MULTA_DESCONTO } from "./multa.js";
import { totaisAviso, porItem, brl, dataBR, textoFaltam, chaveLinha, validarReporte, CONTATO_AVISO, ARQUIVO_MAX_MB } from "./avisoPendenciasPuro.js";

function Duvidas() {
  return (
    <div className="avp-duvidas">
      <p><strong>Dúvidas?</strong> Fale com a {CONTATO_AVISO.nome} pelo WhatsApp e aguarde o retorno.</p>
      <a className="avp-whats" href={`https://wa.me/${CONTATO_AVISO.whatsapp}`} target="_blank" rel="noopener noreferrer">WhatsApp {CONTATO_AVISO.telefone}</a>
    </div>
  );
}

// "Reportar erro": a pessoa marca o que já pagou e anexa o comprovante (ou informa a transação)
function FormReporte({ linhas, onEnviar, onVoltar, onEnviado }) {
  const [marcadas, setMarcadas] = useState(() => new Set());
  const [arquivo, setArquivo] = useState(null);
  const [codigo, setCodigo] = useState("");
  const [dataPagamento, setDataPagamento] = useState("");
  const [observacao, setObservacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const alternar = k => setMarcadas(m => { const n = new Set(m); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    const selecionadas = linhas.filter(l => marcadas.has(chaveLinha(l)));
    const problema = validarReporte({ selecionadas, arquivo, codigo });
    if (problema) { setErro(problema); return; }
    setErro(""); setEnviando(true);
    let r;
    try { r = await onEnviar({ selecionadas, arquivo, codigo, dataPagamento, observacao }); }
    catch { r = { erro: "Não foi possível enviar. Confira a internet e tente de novo." }; }
    setEnviando(false);
    if (r?.erro) setErro(r.erro); else onEnviado();
  }

  return (
    <form className="avp-form" onSubmit={enviar}>
      <div className="avp-rolagem">
        <fieldset>
          <legend>Realizei o pagamento do item. Marque o que você já pagou:</legend>
          {linhas.map(l => (
            <label key={chaveLinha(l)} className="avp-marcar">
              <input type="checkbox" checked={marcadas.has(chaveLinha(l))} onChange={() => alternar(chaveLinha(l))} />
              <span><b>{l.item}</b><small>{l.ceg} · {l.parte} · venceu {dataBR(l.venc)}</small></span>
              <em>{brl(l.valor)}</em>
            </label>
          ))}
        </fieldset>

        <label className="avp-campo">Comprovante (foto ou PDF, até {ARQUIVO_MAX_MB} MB)
          <input type="file" accept="image/*,application/pdf" data-testid="avp-arquivo" onChange={e => { setArquivo(e.target.files?.[0] || null); setErro(""); }} />
        </label>
        <label className="avp-campo">Sem o arquivo? Código ou ID da transação
          <input type="text" value={codigo} maxLength={120} onChange={e => { setCodigo(e.target.value); setErro(""); }} />
        </label>
        <label className="avp-campo">Data do pagamento (ajuda a localizar)
          <input type="date" value={dataPagamento} onChange={e => setDataPagamento(e.target.value)} />
        </label>
        <label className="avp-campo">Observação (opcional)
          <textarea rows={3} maxLength={500} value={observacao} onChange={e => setObservacao(e.target.value)} />
        </label>
        <Duvidas />
      </div>
      {erro && <p className="avp-erro" role="alert">{erro}</p>}
      <div className="avp-rodape">
        <button type="submit" className="avp-botao" disabled={enviando}>{enviando ? "Enviando…" : "Enviar para análise"}</button>
        <button type="button" className="avp-botao avp-botao-leve" disabled={enviando} onClick={onVoltar}>Voltar</button>
      </div>
    </form>
  );
}

export function FaixaAvisoPendencias({ linhas, prazo, onVer, teste = false, agora }) {
  const t = totaisAviso(linhas);
  if (!t.quantidade) return null;
  return (
    <div className="avp-faixa-caixa" role="region" aria-label="Pagamentos em atraso">
      <div className="avp-faixa">
        <span className="avp-faixa-icone" aria-hidden="true">!</span>
        <div className="avp-faixa-texto">
          <strong>{teste ? "[TESTE] " : ""}Você tem pagamentos em atraso</strong>
          <span>{t.quantidade} {t.quantidade === 1 ? "pendência" : "pendências"} · {brl(t.total)} · regularize até <b>{dataBR(prazo)}</b> ({textoFaltam(prazo, agora)}){t.multaCheia > t.multa ? " · multa com 50% de desconto" : ""}</span>
        </div>
        <button type="button" className="avp-botao" onClick={onVer}>Ver pendências</button>
      </div>
    </div>
  );
}

// vista: "lista" | "reportar" | "enviado" (quem controla é quem abre a janela, para a confirmação não sumir quando os itens saem da lista)
export function JanelaAvisoPendencias({ linhas, prazo, vista = "lista", onVista, onEnviar, onFechar, onPagar, teste = false, agora }) {
  const caixa = useRef(null);
  useEffect(() => { caixa.current?.focus(); }, []);     // só ao abrir: não rouba o foco de quem está digitando
  useEffect(() => {
    const tecla = e => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar]);
  const t = totaisAviso(linhas);
  if (!t.quantidade && vista !== "enviado") return null;
  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(agora || new Date());
  const comDesconto = t.multaCheia > t.multa;
  const congelada = (linhas.find(l => l.congeladaEm) || {}).congeladaEm || null;   // multa congelada numa data (src/multa.js)
  return (
    <div className="avp-fundo" onClick={vista === "reportar" ? undefined : onFechar}>   {/* no formulário, um toque fora não apaga o que foi preenchido */}
      <div className="avp-janela" role="dialog" aria-modal="true" aria-labelledby="avp-titulo" tabIndex={-1} ref={caixa} onClick={e => e.stopPropagation()}>
        <div className="avp-topo">
          <div>
            <div className="avp-sobretitulo">{teste ? "modo de teste · dados fictícios" : "anticeg · aviso importante"}</div>
            <h2 id="avp-titulo">{vista === "reportar" ? "Reportar erro" : vista === "enviado" ? "Recebemos" : "Pagamentos em atraso"}</h2>
          </div>
          <button type="button" className="avp-fechar" onClick={onFechar} aria-label="Fechar aviso">✕</button>
        </div>

        {vista === "reportar" && <FormReporte linhas={linhas} onEnviar={onEnviar} onVoltar={() => onVista("lista")} onEnviado={() => onVista("enviado")} />}

        {vista === "enviado" && (
          <>
            <div className="avp-rolagem">
              <div className="avp-sucesso" role="status">
                <strong>Seu reporte foi enviado para análise.</strong>
                <p>Os pagamentos que você marcou saem do aviso enquanto a staff confere. Se não forem confirmados, voltam a aparecer.</p>
                {teste && <p><b>TESTE:</b> nada foi enviado nem gravado.</p>}
              </div>
              <Duvidas />
            </div>
            <div className="avp-rodape">
              <button type="button" className="avp-botao" onClick={t.quantidade ? () => onVista("lista") : onFechar}>{t.quantidade ? "Ver o que ainda falta" : "Fechar"}</button>
            </div>
          </>
        )}

        {vista === "lista" && <>
        <div className="avp-rolagem">
          <div className="avp-prazo">
            <span>Prazo final para regularizar</span>
            <strong>{dataBR(prazo)}</strong>
            <em>{textoFaltam(prazo, agora)}</em>
          </div>
          {comDesconto && (congelada
            ? <p className="avp-desconto"><strong>Multa congelada em {dataBR(congelada)}</strong>, já com os 50% de desconto. Você economiza {brl(t.multaCheia - t.multa)}.</p>
            : <p className="avp-desconto"><strong>50% de desconto na multa</strong> para pagamentos até {dataBR(MULTA_DESCONTO.ate)}. Você economiza {brl(t.multaCheia - t.multa)}.</p>
          )}

          <ul className="avp-lista">
            {porItem(linhas).map(g => (
              <li key={g.id} className="avp-item">
                <div className="avp-item-nome">{g.item}</div>
                <div className="avp-item-ceg">{g.ceg}</div>
                {g.partes.map(l => (
                  <div key={l.parte} className="avp-parte">
                    <span className="avp-parte-nome">{l.parte}</span>
                    <span className="avp-parte-venc">venceu {dataBR(l.venc)}</span>
                    <span className="avp-parte-valor">{brl(l.valor)}{l.multa > 0 && <small>+ multa {l.multaCheia > l.multa && <s>{brl(l.multaCheia)}</s>} {brl(l.multa)}</small>}</span>
                  </div>
                ))}
              </li>
            ))}
          </ul>

          <dl className="avp-totais">
            <div><dt>Em aberto</dt><dd>{brl(t.base)}</dd></div>
            {t.multa > 0 && <div><dt>Multa por atraso até {hoje}{comDesconto ? ", com desconto" : ""}</dt><dd>{comDesconto && <s>{brl(t.multaCheia)}</s>} {brl(t.multa)}</dd></div>}
            <div className="avp-total"><dt>Total hoje</dt><dd>{brl(t.total)}</dd></div>
          </dl>
          {t.multa > 0 && <p className="avp-nota">A multa continua somando por dia até o pagamento.{comDesconto ? ` O desconto vale só até ${dataBR(MULTA_DESCONTO.ate)}.` : ""}</p>}

          <div className="avp-texto">
            <p><strong>Já pagou?</strong> Se algum destes pagamentos já foi feito e não foi informado ou identificado, é necessário apresentar o comprovante. Se o comprovante for enviado até {dataBR(prazo)}, o item não é repassado enquanto estiver em análise. Se for recusado, você terá 48 horas após a recusa para pagar (ou até {dataBR(prazo)}, se isso for mais tarde).</p>
            <p className="avp-alerta">Após {dataBR(prazo)}, todos os itens que permanecerem com pagamento em aberto serão considerados <strong>abandonados</strong> e repassados, <strong>sem possibilidade de recompra</strong> e <strong>sem devolução do que já foi pago por eles</strong>. Quem regularizar até essa data mantém o item.</p>
          </div>
          <Duvidas />
        </div>

        <div className="avp-rodape">
          <button type="button" className="avp-botao" onClick={onPagar}>Pagar agora</button>
          <button type="button" className="avp-botao avp-botao-reportar" onClick={() => onVista("reportar")}>Reportar erro: já paguei</button>
          <button type="button" className="avp-botao avp-botao-leve" onClick={onFechar}>Fechar</button>
        </div>
        </>}
      </div>
    </div>
  );
}
