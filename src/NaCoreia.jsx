import { useEffect, useRef, useState } from "react";
import "./NaCoreia.css";
import { NA_COREIA_ITENS, situacaoDoItem, periodoCurto, rotuloCurtoDoItem, EXPLORAR, linhaDoTempo, contagem, alvoDaContagem, ACOMPANHE, AGENDA_AVISO, FAQ } from "./naCoreia.js";

const dois = n => String(n).padStart(2, "0");

// Relógio que anda de 1 em 1 segundo. Com `fixo` (só nos testes) fica parado naquela data.
function useRelogio(fixo) {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    if (fixo) return undefined;
    const id = setInterval(() => setT(Date.now()), 1000);
    return () => clearInterval(id);
  }, [fixo]);
  return fixo || new Date(t);
}

// Contagem regressiva da capa: "abre em" antes de 15/12, "fecha em" até 03/01, some depois.
function Contagem({ item, agora }) {
  const relogio = useRelogio(agora);
  const alvo = alvoDaContagem(item, relogio);
  if (!alvo) return null;
  const c = contagem(alvo.alvo, relogio);
  return (
    <div className="nc-conta" data-testid="na-coreia-contagem" role="group" aria-label={`${alvo.rotulo} ${c.d} dias`}>
      <span className="nc-conta-rot">{alvo.rotulo}</span>
      <div className="nc-conta-cx" aria-hidden="true">
        {[["dias", c.d], ["horas", c.h], ["min", c.m], ["seg", c.s]].map(([r, n]) => (
          <div key={r}><b>{dois(n)}</b><small>{r}</small></div>
        ))}
      </div>
    </div>
  );
}

// "O que vem por aí": abas à esquerda (2x2 no celular) e o detalhe da aba escolhida ao lado (embaixo no celular).
function Explorar({ agora }) {
  const [sel, setSel] = useState(EXPLORAR[0].id);
  const abas = useRef({});
  const atual = EXPLORAR.find(e => e.id === sel) || EXPLORAR[0];
  const item = atual.item ? NA_COREIA_ITENS.find(x => x.id === atual.item) : null;
  const situacao = item ? situacaoDoItem(item, agora) : null;

  function teclado(e, i) {
    const n = EXPLORAR.length;
    const destino = { ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i + n - 1) % n, ArrowUp: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    setSel(EXPLORAR[destino].id);
    abas.current[EXPLORAR[destino].id]?.focus();
  }

  return (
    <div className="nc-explorar">
      <div className="nc-abas" role="tablist" aria-label="O que vem por aí">
        {EXPLORAR.map((e, i) => {
          const it = e.item ? NA_COREIA_ITENS.find(x => x.id === e.item) : null;
          const ativa = e.id === sel;
          return (
            <button key={e.id} type="button" role="tab" id={`nc-aba-${e.id}`} aria-selected={ativa} aria-controls="nc-painel" tabIndex={ativa ? 0 : -1}
              ref={el => { abas.current[e.id] = el; }} onClick={() => setSel(e.id)} onKeyDown={ev => teclado(ev, i)}
              data-testid="na-coreia-aba" className={`nc-aba ${e.cor}${ativa ? " sel" : ""}`}>
              <span className="nc-glifo" aria-hidden="true">{e.glifo}</span>
              <span className="nc-aba-tit">{e.titulo}</span>
              <span className={`nc-chip mini ${it ? situacaoDoItem(it, agora).chave : "neutro"}`}>{it ? rotuloCurtoDoItem(it, agora) : "Em breve"}</span>
            </button>
          );
        })}
      </div>

      <div className={`nc-painel ${atual.cor}`} role="tabpanel" id="nc-painel" aria-labelledby={`nc-aba-${atual.id}`} key={atual.id} data-testid="na-coreia-painel">
        <div className="nc-painel-topo">
          <span className="nc-glifo grande" aria-hidden="true">{atual.glifo}</span>
          {situacao
            ? <><span className={`nc-chip ${situacao.chave}`}>{situacao.rotulo}</span><span className="nc-quando">{periodoCurto(item.cfg)}</span></>
            : <span className="nc-chip neutro">{atual.quando}</span>}
        </div>
        <h3>{atual.titulo}</h3>
        <p className="nc-resumo">{atual.resumo}</p>
        {item && atual.passos && <ul className="nc-passos">{atual.passos(item.cfg).map(t => <li key={t}>{t}</li>)}</ul>}
        {atual.tags && <div className="nc-tags">{atual.tags.map(t => <span key={t}>{t}</span>)}</div>}
        {atual.nota && <p className="nc-nota">{atual.nota}</p>}
        {item && <a className="nc-abrir" data-testid="na-coreia-item" href={item.caminho}>ABRIR {atual.titulo.toUpperCase()} →</a>}
      </div>
    </div>
  );
}

// Linha do tempo: o próximo marco pisca, o que já passou fica apagado com ✓.
function LinhaDoTempo({ agora }) {
  return (
    <ol className="nc-tempo" data-testid="na-coreia-tempo">
      {linhaDoTempo(agora).map(m => (
        <li key={m.id} className={`nc-marco ${m.estado} ${m.cor}`} data-estado={m.estado}>
          <span className="nc-marco-quando">{m.estado === "passado" ? "✓ " : ""}{m.quando}</span>
          {m.estado === "proximo" && <span className="nc-marco-tag">{m.faltam}</span>}
          {m.estado === "agora" && <span className="nc-marco-tag agora">ACONTECENDO</span>}
          <h3>{m.titulo}</h3>
          <p>{m.texto}</p>
        </li>
      ))}
    </ol>
  );
}

// Página dos joiners: tudo o que está aberto (ou vai abrir) para compras na Coreia.
// Os textos e as abas vêm de naCoreia.js; `agora` só existe para os testes simularem a data.
export function NaCoreiaPage({ agora }) {
  const hoje = agora || new Date();
  const principal = NA_COREIA_ITENS[0];

  return (
    <div className="nc">
      <div className="nc-wrap">
        <header className="nc-top">
          <a className="nc-logo" href="/" aria-label="antiCEG, página inicial">ANTI<span>CEG</span> ☆</a>
          <small>South Korea · 2027</small>
        </header>

        <section className="nc-hero" aria-labelledby="nc-titulo">
          <div className="nc-eyebrow">antiCEG ☆ viagem à Coreia</div>
          <h1 id="nc-titulo">antiCEG<span>Seoul Version</span></h1>
          <div className="nc-hangul" aria-hidden="true">대한민국 · SEOUL</div>
          <p>Wishlists, dicas de Seoul e achadinhos direto da Coreia do Sul. Tudo o que a gente abrir durante a viagem aparece aqui.</p>
          {principal && <Contagem item={principal} agora={agora} />}
        </section>

        <section className="nc-sec" aria-labelledby="nc-passaporte">
          <div className="nc-kicker">Passaporte da viagem</div>
          <h2 id="nc-passaporte">O que vem por aí</h2>
          <Explorar agora={hoje} />
        </section>

        <section className="nc-sec" aria-labelledby="nc-tempo">
          <div className="nc-kicker">Na estrada</div>
          <h2 id="nc-tempo">Linha do tempo</h2>
          <LinhaDoTempo agora={hoje} />
          <p className="nc-aviso">{AGENDA_AVISO}</p>
        </section>

        <section className="nc-sec" aria-labelledby="nc-acompanhe">
          <div className="nc-kicker">Fique por dentro</div>
          <h2 id="nc-acompanhe">Acompanhe</h2>
          <div className="nc-grid">
            {ACOMPANHE.map(a => (
              <div key={a.titulo} className="nc-card simples offwhite">
                <h3>{a.titulo}</h3>
                <p>{a.texto}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="nc-sec nc-faq" aria-labelledby="nc-duvidas">
          <div className="nc-kicker">Antes de começar</div>
          <h2 id="nc-duvidas">Dúvidas rápidas</h2>
          {FAQ.map(f => (
            <details key={f.p}>
              <summary>{f.p}</summary>
              <p>{f.r}</p>
            </details>
          ))}
        </section>

        <footer className="nc-rodape">
          ANTICEG ☆ NA COREIA · <a href="/" style={{ color: "inherit" }}>VOLTAR AO SITE</a>
        </footer>
      </div>
    </div>
  );
}
