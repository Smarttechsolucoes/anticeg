import { useRef, useState } from "react";
import "./NaCoreia.css";
import { NA_COREIA_ITENS, situacaoDoItem, periodoCurto, rotuloCurtoDoItem, EXPLORAR, LINHA_DO_TEMPO, linhaDoTempo, ACOMPANHE, AGENDA_AVISO } from "./naCoreia.js";
import { FAQ_GRUPOS, buscarNaFaq } from "./naCoreiaFaq.js";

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
            ? <><span className={`nc-chip ${situacao.chave}`}>{situacao.rotulo}</span>{item.cfg && <span className="nc-quando">{periodoCurto(item.cfg)}</span>}</>
            : <span className="nc-chip neutro">{atual.quando}</span>}
        </div>
        <h3>{atual.titulo}</h3>
        <p className="nc-resumo">{atual.resumo}</p>
        {atual.paradas && (
          <div className="nc-paradas" data-testid="na-coreia-paradas">
            <p className="nc-paradas-titulo">{atual.paradas.titulo}</p>
            <ul className="nc-passos">
              {atual.paradas.itens.map(p => <li key={p.nome}><strong>{p.href ? <a href={p.href}>{p.nome}</a> : p.nome}</strong> {p.quando}{p.obs && <span className="nc-paradas-obs"> ({p.obs})</span>}</li>)}
            </ul>
          </div>
        )}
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
    <ol className="nc-tempo" data-testid="na-coreia-tempo" style={{ "--marcos": LINHA_DO_TEMPO.length }}>
      {linhaDoTempo(agora).map(m => (
        <li key={m.id} className={`nc-marco ${m.estado} ${m.cor}`} data-estado={m.estado}>
          <span className="nc-marco-quando">{m.estado === "passado" ? "✓ " : ""}{m.quando}</span>
          {m.estado === "proximo" && <span className="nc-marco-tag">{m.faltam}</span>}
          {m.estado === "agora" && <span className="nc-marco-tag agora">ACONTECENDO</span>}
          <h3>{m.titulo}</h3>
          {m.texto && <p>{m.texto}</p>}
        </li>
      ))}
    </ol>
  );
}

// Perguntas frequentes: categorias (no celular, uma fileira que rola para o lado) e busca que olha todas as categorias.
function Resposta({ r }) {
  return r.map((b, i) => (Array.isArray(b)
    ? <ul key={i}>{b.map(t => <li key={t}>{t}</li>)}</ul>
    : <p key={i}>{b}</p>));
}

function Faq() {
  const [cat, setCat] = useState(FAQ_GRUPOS[0].id);
  const [busca, setBusca] = useState("");
  const grupo = FAQ_GRUPOS.find(g => g.id === cat) || FAQ_GRUPOS[0];
  const buscando = busca.trim().length >= 2;
  const itens = buscando ? buscarNaFaq(busca) : grupo.perguntas.map(q => ({ ...q, grupoId: grupo.id, grupoTitulo: grupo.titulo }));
  const escolher = id => { setBusca(""); setCat(id); };

  return (
    <>
      <div className="nc-faq-barra">
        <input type="search" className="nc-busca" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nas perguntas…" aria-label="Buscar nas perguntas" data-testid="na-coreia-busca" />
        <div className="nc-cats" role="group" aria-label="Categorias das perguntas">
          {FAQ_GRUPOS.map(g => (
            <button key={g.id} type="button" className={`nc-cat${!buscando && g.id === grupo.id ? " sel" : ""}`} aria-pressed={!buscando && g.id === grupo.id} onClick={() => escolher(g.id)} data-testid="na-coreia-cat">
              {g.titulo} <span>{g.perguntas.length}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="nc-faq-cont" aria-live="polite" data-testid="na-coreia-faq-cont">
        {buscando ? `${itens.length} ${itens.length === 1 ? "resultado" : "resultados"} para “${busca.trim()}”` : `${itens.length} perguntas em ${grupo.titulo}`}
      </div>
      {itens.length === 0 && <p className="nc-faq-vazio">Nenhuma pergunta encontrada. Tente outra palavra ou confira as novidades no grupo de avisos da comunidade antiCEG.</p>}
      {itens.map(q => (
        <details key={q.id} data-testid="na-coreia-faq-item">
          <summary>
            <span>{buscando && <small className="nc-faq-tag">{q.grupoTitulo}</small>}<span className="nc-faq-q">{q.p}</span></span>
          </summary>
          <div className="nc-faq-r"><Resposta r={q.r} /></div>
        </details>
      ))}
    </>
  );
}

// Tela de quem não é administradora enquanto a página principal está bloqueada (NA_COREIA_SO_ADMIN em naCoreia.js).
export function NaCoreiaEmBreve({ cabecalho }) {
  return (
    <>
    {cabecalho}
    <div className="nc">
      <div className="nc-wrap">
        <section className="nc-hero" aria-labelledby="nc-titulo" data-testid="na-coreia-embreve">
          <div className="nc-eyebrow">antiCEG ☆ viagem à Coreia</div>
          <h1 id="nc-titulo">antiCEG<span>Seoul Version</span></h1>
          <div className="nc-hangul" aria-hidden="true">대한민국 · SEOUL</div>
          <span className="nc-chip embreve">Em breve</span>
          <p>Estamos preparando tudo por aqui. As novidades aparecem nesta página e no grupo de avisos da comunidade antiCEG.</p>
        </section>
        <footer className="nc-rodape">
          ANTICEG ☆ NA COREIA · <a href="/" style={{ color: "inherit" }}>VOLTAR AO SITE</a>
        </footer>
      </div>
    </div>
    </>
  );
}

// Página dos joiners: tudo o que está aberto (ou vai abrir) para compras na Coreia.
// Os textos e as abas vêm de naCoreia.js; `agora` só existe para os testes simularem a data.
// `cabecalho` = a barra do topo e as abas do painel (CabecalhoSite), montada pelo App com o usuário logado.
export function NaCoreiaPage({ agora, cabecalho, avisoBloqueio = false }) {
  const hoje = agora || new Date();

  return (
    <>
    {cabecalho}
    <div className="nc">
      <div className="nc-wrap">
        {avisoBloqueio && <p className="nc-bloqueio" role="note" data-testid="na-coreia-bloqueio">🔒 Página bloqueada: só administradoras veem esta página por enquanto. As demais pessoas veem "Em breve".</p>}
        <section className="nc-hero" aria-labelledby="nc-titulo">
          <div className="nc-eyebrow">antiCEG ☆ viagem à Coreia</div>
          <h1 id="nc-titulo">antiCEG<span>Seoul Version</span></h1>
          <div className="nc-hangul" aria-hidden="true">대한민국 · SEOUL</div>
          <p>Wishlists, dicas de Seoul e achadinhos direto da Coreia do Sul. Tudo o que a gente abrir durante a viagem aparece aqui.</p>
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
          <div className="nc-kicker">FAQ · ANTIGOM Seoul ver.</div>
          <h2 id="nc-duvidas">Perguntas frequentes</h2>
          <Faq />
        </section>

        <footer className="nc-rodape">
          ANTICEG ☆ NA COREIA · <a href="/" style={{ color: "inherit" }}>VOLTAR AO SITE</a>
        </footer>
      </div>
    </div>
    </>
  );
}
