import "./NaCoreia.css";
import { NA_COREIA_ITENS, situacaoDoItem, periodoCurto, PASSAPORTE, ACOMPANHE, AGENDA, AGENDA_AVISO, FAQ } from "./naCoreia.js";

const FAIXA = ["PERSONAL SHOPPER", "ENCOMENDAS", "CLAIMS AO VIVO", "PHOTOCARDS", "RUN IT TOUR · SEOUL"];
const num = i => String(i + 1).padStart(2, "0");

function CartaoAtivo({ p, i, item, agora }) {
  const s = situacaoDoItem(item, agora);
  return (
    <a className={`nc-card ativo ${p.cor}`} data-testid="na-coreia-item" href={item.caminho}>
      <span className="nc-num">{num(i)}</span>
      <span className={`nc-chip ${s.chave}`}>{s.rotulo}</span>
      <h3>{p.titulo}</h3>
      <p>{p.texto}</p>
      <span className="nc-quando">{periodoCurto(item.cfg)}</span>
      <span className="nc-ir">ABRIR →</span>
    </a>
  );
}

function CartaoEmBreve({ p, i }) {
  return (
    <div className={`nc-card apagado ${p.cor}`} data-testid="na-coreia-embreve">
      <span className="nc-num">{num(i)}</span>
      <span className="nc-chip neutro">Em breve</span>
      <h3>{p.titulo}</h3>
      <p>{p.texto}</p>
      <span className="nc-quando">{p.quando}</span>
    </div>
  );
}

// Página dos joiners: tudo o que está aberto (ou vai abrir) para compras na Coreia.
// O texto e a lista de cartões vêm de naCoreia.js; `agora` só existe para os testes simularem a data.
export function NaCoreiaPage({ agora }) {
  const hoje = agora || new Date();
  const principal = NA_COREIA_ITENS[0];
  const sp = principal ? situacaoDoItem(principal, hoje) : null;
  // 4 repetições: a animação anda metade (2 repetições) e recomeça, sem buraco nem em tela larga
  const faixa = FAIXA.map(t => `${t} ☆ `).join("").repeat(4);

  return (
    <div className="nc">
      <div className="nc-wrap">
        <header className="nc-top">
          <a className="nc-logo" href="/" aria-label="antiCEG, página inicial">ANTI<span>CEG</span> ☆</a>
          <small>South Korea · 2027</small>
        </header>

        <section className="nc-hero" aria-labelledby="nc-titulo">
          <div className="nc-eyebrow">antiCEG ☆ viagem à Coreia</div>
          <span className="nc-flag" aria-hidden="true">🇰🇷</span>
          <h1 id="nc-titulo"><i>Na</i> Coreia<span>antiCEG <b>Seoul Version</b></span></h1>
          <div className="nc-hangul" aria-hidden="true">대한민국 · SEOUL</div>
          <p>Wishlists, encomendas e achadinhos direto da Coreia do Sul. Tudo o que a gente abrir durante a viagem aparece aqui.</p>
          {principal && sp && sp.chave !== "encerrado" && (
            <a className="nc-cta" data-testid="na-coreia-cta" href={principal.caminho}>
              {sp.chave === "aberto" ? "MONTAR MINHA WISHLIST" : "CONHECER O PERSONAL SHOPPER"} →
              {sp.chave === "embreve" && <small>{sp.rotulo.replace("EM BREVE · ", "")}</small>}
            </a>
          )}
        </section>

        <div className="nc-faixa" aria-hidden="true"><div className="nc-trilho">{faixa}</div></div>

        <section className="nc-sec" aria-labelledby="nc-passaporte">
          <div className="nc-kicker">Passaporte da viagem</div>
          <h2 id="nc-passaporte">O que vem por aí</h2>
          <div className="nc-grid">
            {PASSAPORTE.map((p, i) => {
              const item = p.item && NA_COREIA_ITENS.find(x => x.id === p.item);
              return item
                ? <CartaoAtivo key={p.titulo} p={p} i={i} item={item} agora={hoje} />
                : <CartaoEmBreve key={p.titulo} p={p} i={i} />;
            })}
          </div>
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

        <section className="nc-sec" aria-labelledby="nc-agenda">
          <div className="nc-kicker">Na estrada</div>
          <h2 id="nc-agenda">Agenda</h2>
          {AGENDA.map(a => (
            <div key={a.titulo} className="nc-agenda">
              <div>
                <strong>{a.quando}</strong>
                <h3>{a.titulo}</h3>
                <p>{a.texto}</p>
              </div>
            </div>
          ))}
          <p className="nc-aviso">{AGENDA_AVISO}</p>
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
