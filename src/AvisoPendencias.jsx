// Aviso de pagamentos em atraso (só apresentação): faixa fixa enquanto houver pendência + janela com a lista.
// Não lê nem grava nada; quem decide O QUE mostrar é avisoPendenciasPuro.js.
import { useEffect, useRef } from "react";
import "./avisoPendencias.css";
import { totaisAviso, porItem, brl, dataBR, textoFaltam } from "./avisoPendenciasPuro.js";

export function FaixaAvisoPendencias({ linhas, prazo, onVer, teste = false, agora }) {
  const t = totaisAviso(linhas);
  if (!t.quantidade) return null;
  return (
    <div className="avp-faixa-caixa" role="region" aria-label="Pagamentos em atraso">
      <div className="avp-faixa">
        <span className="avp-faixa-icone" aria-hidden="true">!</span>
        <div className="avp-faixa-texto">
          <strong>{teste ? "[TESTE] " : ""}Você tem pagamentos em atraso</strong>
          <span>{t.quantidade} {t.quantidade === 1 ? "pendência" : "pendências"} · {brl(t.total)} · regularize até <b>{dataBR(prazo)}</b> ({textoFaltam(prazo, agora)})</span>
        </div>
        <button type="button" className="avp-botao" onClick={onVer}>Ver pendências</button>
      </div>
    </div>
  );
}

export function JanelaAvisoPendencias({ linhas, prazo, onFechar, onPagar, teste = false, agora }) {
  const caixa = useRef(null);
  useEffect(() => {
    caixa.current?.focus();
    const tecla = e => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar]);
  const t = totaisAviso(linhas);
  if (!t.quantidade) return null;
  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(agora || new Date());
  return (
    <div className="avp-fundo" onClick={onFechar}>
      <div className="avp-janela" role="dialog" aria-modal="true" aria-labelledby="avp-titulo" tabIndex={-1} ref={caixa} onClick={e => e.stopPropagation()}>
        <div className="avp-topo">
          <div>
            <div className="avp-sobretitulo">{teste ? "modo de teste · dados fictícios" : "anticeg · aviso importante"}</div>
            <h2 id="avp-titulo">Pagamentos em atraso</h2>
          </div>
          <button type="button" className="avp-fechar" onClick={onFechar} aria-label="Fechar aviso">✕</button>
        </div>

        <div className="avp-rolagem">
          <div className="avp-prazo">
            <span>Prazo final para regularizar</span>
            <strong>{dataBR(prazo)}</strong>
            <em>{textoFaltam(prazo, agora)}</em>
          </div>

          <ul className="avp-lista">
            {porItem(linhas).map(g => (
              <li key={g.id} className="avp-item">
                <div className="avp-item-nome">{g.item}</div>
                <div className="avp-item-ceg">{g.ceg}</div>
                {g.partes.map(l => (
                  <div key={l.parte} className="avp-parte">
                    <span className="avp-parte-nome">{l.parte}</span>
                    <span className="avp-parte-venc">venceu {dataBR(l.venc)}</span>
                    <span className="avp-parte-valor">{brl(l.valor)}{l.multa > 0 && <small>+ multa {brl(l.multa)}</small>}</span>
                  </div>
                ))}
              </li>
            ))}
          </ul>

          <dl className="avp-totais">
            <div><dt>Em aberto</dt><dd>{brl(t.base)}</dd></div>
            {t.multa > 0 && <div><dt>Multa por atraso até {hoje}</dt><dd>{brl(t.multa)}</dd></div>}
            <div className="avp-total"><dt>Total hoje</dt><dd>{brl(t.total)}</dd></div>
          </dl>
          {t.multa > 0 && <p className="avp-nota">A multa continua somando por dia até o pagamento.</p>}

          <div className="avp-texto">
            <p><strong>Já pagou?</strong> Se algum destes pagamentos já foi feito e não foi informado ou identificado, é necessário apresentar o comprovante.</p>
            <p className="avp-alerta">Após {dataBR(prazo)}, todos os itens que permanecerem com pagamento em aberto serão repassados, <strong>sem possibilidade de recompra</strong>.</p>
          </div>
        </div>

        <div className="avp-rodape">
          <button type="button" className="avp-botao" onClick={onPagar}>Pagar ou enviar comprovante</button>
          <button type="button" className="avp-botao avp-botao-leve" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
