import { useEffect, useState } from "react";
import supabase from "./supabase.js";
import "./NaCoreia.css";
import "./Coolhunting.css";
import {
  COOLHUNTING_CFG, CORES_POSTIT, COR_PADRAO, corDoPostit, limparTexto, tamanhoDoTexto, validarPostit,
  inclinacao, arrobaDoPostit, quandoFoiColado, mensagemDoErro,
} from "./coolhuntingDados.js";

const COLUNAS = "id,cog,texto,cor,created_at";
const mesmaPessoa = (a, b) => !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();

function Postit({ p, meu, podeTirar, onTirar, agora, novo }) {
  const c = corDoPostit(p.cor);
  const arroba = arrobaDoPostit(p.cog);
  return (
    <li className={`ch-postit${novo ? " novo" : ""}`} style={{ "--fundo": c.fundo, "--tinta": c.tinta, "--r": `${inclinacao(p.id)}deg` }}
      data-testid="ch-postit" data-cor={c.id}>
      <span className="ch-fita" aria-hidden="true" />
      <p className="ch-texto">{p.texto}</p>
      <div className="ch-assina">
        <span data-testid="ch-autor">{arroba || "joiner antiCEG"}{meu ? " · você" : ""}</span>
        <span>{quandoFoiColado(p.created_at, agora)}</span>
      </div>
      {podeTirar && (
        <button type="button" className="ch-tirar" onClick={() => onTirar(p)} aria-label={`Tirar do mural o post-it “${p.texto}”`} data-testid="ch-tirar">×</button>
      )}
    </li>
  );
}

// Mural de post-its do SEOUL COOLHUNTING. A joiner escreve o lugar, escolhe a cor e cola; o post-it entra na hora para todas.
// Quem escreve é decidido pelo banco (meu_cog()); `meuCog` aqui só serve para marcar "você" e mostrar o × nos próprios post-its.
// A administradora vê o × em todos (moderação). `agora` só existe para os testes fixarem a hora.
export function CoolhuntingPage({ cabecalho, meuCog, ehAdmin = false, agora, cfg = COOLHUNTING_CFG }) {
  const [postits, setPostits] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erroMural, setErroMural] = useState(false);
  const [texto, setTexto] = useState("");
  const [cor, setCor] = useState(COR_PADRAO);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState(null);           // { tipo: "ok" | "erro", txt }
  const [novoId, setNovoId] = useState(null);     // o post-it que acabou de ser colado (animação)

  useEffect(() => {
    let vivo = true;
    supabase.from(cfg.tabela).select(COLUNAS).order("created_at", { ascending: false }).limit(cfg.limiteMural)
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error) setErroMural(true); else setPostits(data || []);
        setCarregando(false);
      });
    return () => { vivo = false; };
  }, [cfg.tabela, cfg.limiteMural]);

  const hoje = agora || new Date();
  const n = tamanhoDoTexto(texto);
  const passou = n > cfg.textoMax;
  const corAtual = corDoPostit(cor);

  async function colar(e) {
    e?.preventDefault();
    if (enviando) return;
    const erro = validarPostit({ texto, cor }, cfg);
    if (erro) { setMsg({ tipo: "erro", txt: erro }); return; }
    setEnviando(true); setMsg(null);
    const { data, error } = await supabase.from(cfg.tabela).insert({ texto: limparTexto(texto), cor }).select(COLUNAS).single();
    setEnviando(false);
    if (error || !data) { setMsg({ tipo: "erro", txt: mensagemDoErro(error, cfg) }); return; }
    setPostits(l => [data, ...l.filter(x => x.id !== data.id)]);
    setNovoId(data.id);
    setTexto("");
    setMsg({ tipo: "ok", txt: "Post-it colado no mural! ☆" });
  }

  async function tirar(p) {
    if (!window.confirm(`Tirar do mural o post-it “${p.texto}”?`)) return;
    const { data, error } = await supabase.from(cfg.tabela).delete().eq("id", p.id).select("id");
    if (error || !data?.length) { setMsg({ tipo: "erro", txt: "Não consegui tirar esse post-it. Atualize a página e tente de novo." }); return; }
    setPostits(l => l.filter(x => x.id !== p.id));
    setMsg({ tipo: "ok", txt: "Post-it tirado do mural." });
  }

  function teclas(e) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); colar(); }   // o post-it é uma linha só; Enter cola
  }

  return (
    <>
      {cabecalho}
      <div className="nc ch">
        <div className="nc-wrap">
          <a className="ch-voltar" href="/na-coreia">← SEOUL VERSION</a>

          <section className="nc-hero" aria-labelledby="ch-titulo">
            <div className="nc-eyebrow">antiCEG Seoul Version ☆ mural colaborativo</div>
            <h1 id="ch-titulo">Seoul<span>Coolhunting</span></h1>
            <p>Indique lugares para ir, lojas para visitar e onde gastar em Seoul. Escreva no post-it, escolha a cor e cole no mural: você indica, a gente explora!</p>
          </section>

          <section className="nc-sec" aria-labelledby="ch-escrever">
            <div className="nc-kicker">Sua indicação</div>
            <h2 id="ch-escrever">Escreva um post-it</h2>
            <form className="ch-novo" onSubmit={colar} data-testid="ch-form">
              <div className="ch-postit ch-rascunho" style={{ "--fundo": corAtual.fundo, "--tinta": corAtual.tinta, "--r": "-1.5deg" }}>
                <span className="ch-fita" aria-hidden="true" />
                <label htmlFor="ch-texto" className="ch-sr">Lugar para ir em Seoul</label>
                <textarea id="ch-texto" value={texto} onChange={e => { setTexto(e.target.value); if (msg) setMsg(null); }} onKeyDown={teclas}
                  maxLength={cfg.textoMax * 2} rows={4} placeholder="Ex.: Café Onion em Seongsu: pão incrível num prédio antigo" data-testid="ch-texto" />
                <div className={`ch-contador${passou ? " passou" : ""}`} data-testid="ch-contador">{n}/{cfg.textoMax}</div>
              </div>

              <div className="ch-lado">
                <fieldset className="ch-cores">
                  <legend>Cor do post-it</legend>
                  <div className="ch-paleta">
                    {CORES_POSTIT.map(c => (
                      <label key={c.id} className={`ch-cor${cor === c.id ? " sel" : ""}`} style={{ "--fundo": c.fundo }} title={c.nome}>
                        <input type="radio" name="ch-cor" value={c.id} checked={cor === c.id} onChange={() => setCor(c.id)} data-testid="ch-cor" />
                        <span className="ch-sr">{c.nome}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <button type="submit" className="ch-colar" disabled={enviando || n < cfg.textoMin || passou} data-testid="ch-colar">
                  {enviando ? "COLANDO…" : "COLAR NO MURAL ☆"}
                </button>
                <div aria-live="polite">{msg && <p className={`ch-msg ${msg.tipo}`} data-testid="ch-msg">{msg.txt}</p>}</div>
                <p className="ch-nota">Seu @ aparece no post-it e você pode tirar os seus do mural quando quiser. Até {cfg.porDia} post-its por dia.</p>
              </div>
            </form>
          </section>

          <section className="nc-sec" aria-labelledby="ch-mural">
            <div className="nc-kicker" data-testid="ch-total">{carregando ? "carregando…" : `${postits.length} ${postits.length === 1 ? "post-it" : "post-its"}`}</div>
            <h2 id="ch-mural">Mural</h2>
            {erroMural
              ? <p className="ch-vazio">Não consegui carregar o mural agora. Atualize a página em instantes.</p>
              : !carregando && postits.length === 0
                ? <p className="ch-vazio" data-testid="ch-vazio">O mural ainda está vazio. Cole o primeiro post-it!</p>
                : (
                  <ul className="ch-mural" data-testid="ch-mural">
                    {postits.map(p => {
                      const meu = mesmaPessoa(p.cog, meuCog);
                      return <Postit key={p.id} p={p} meu={meu} podeTirar={meu || ehAdmin} onTirar={tirar} agora={hoje} novo={p.id === novoId} />;
                    })}
                  </ul>
                )}
          </section>

          <footer className="nc-rodape">
            ANTICEG ☆ SEOUL VERSION · <a href="/na-coreia" style={{ color: "inherit" }}>VOLTAR</a>
          </footer>
        </div>
      </div>
    </>
  );
}
