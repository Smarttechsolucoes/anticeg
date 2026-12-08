import { useEffect, useState } from "react";
import supabase from "./supabase.js";
import "./NaCoreia.css";
import "./Coolhunting.css";
import {
  COOLHUNTING_CFG, CORES_POSTIT, COR_PADRAO, corDoPostit, FONTES_POSTIT, FONTE_PADRAO, fonteDoPostit,
  limparTexto, tamanhoDoTexto, validarPostit, normalizarLink, dominioDoLink, ordenarMural,
  inclinacao, arrobaDoPostit, quandoFoiColado, mensagemDoErro,
} from "./coolhuntingDados.js";

const COLUNAS = "id,cog,texto,cor,fonte,link,curtidas,created_at";
const TABELA_CURTIDAS = "coolhunting_curtidas";
const mesmaPessoa = (a, b) => !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
const estiloDaLetra = f => ({ "--letra": f.familia, "--escala": f.escala, "--peso": f.peso });

function LinkDoPostit({ link }) {
  if (!link) return null;
  return (
    <a className="ch-link" href={link} target="_blank" rel="noopener noreferrer nofollow ugc" data-testid="ch-link" title={link}>
      ↗ {dominioDoLink(link)}
    </a>
  );
}

function Postit({ p, meu, podeTirar, onTirar, agora, novo, curti, onCurtir, curtindo }) {
  const c = corDoPostit(p.cor), f = fonteDoPostit(p.fonte);
  const arroba = arrobaDoPostit(p.cog);
  const n = Number(p.curtidas) || 0;
  return (
    <li className={`ch-postit${novo ? " novo" : ""}`} style={{ "--fundo": c.fundo, "--tinta": c.tinta, "--r": `${inclinacao(p.id)}deg`, ...estiloDaLetra(f) }}
      data-testid="ch-postit" data-cor={c.id} data-fonte={f.id}>
      <span className="ch-fita" aria-hidden="true" />
      <p className="ch-texto">{p.texto}</p>
      <LinkDoPostit link={p.link} />
      <div className="ch-assina">
        <div className="ch-quem">
          <span data-testid="ch-autor">{arroba || "joiner antiCEG"}{meu ? " · você" : ""}</span>
          <span>{quandoFoiColado(p.created_at, agora)}</span>
        </div>
        {meu
          ? (n > 0 && <span className="ch-quero meu" data-testid="ch-quero" title={`${n} ${n === 1 ? "pessoa quer" : "pessoas querem"} ir`}>♥ {n}</span>)
          : (
            <button type="button" className={`ch-quero${curti ? " curti" : ""}`} onClick={() => onCurtir(p)} disabled={curtindo}
              aria-pressed={curti} aria-label={`Quero ir${n ? ` (${n})` : ""}`} data-testid="ch-quero">
              {curti ? "♥" : "♡"} {n > 0 ? n : "quero ir"}
            </button>
          )}
      </div>
      {podeTirar && (
        <button type="button" className="ch-tirar" onClick={() => onTirar(p)} aria-label={`Tirar do mural o post-it “${p.texto}”`} data-testid="ch-tirar">×</button>
      )}
    </li>
  );
}

// Mural de post-its do SEOUL COOLHUNTING. A joiner escreve o lugar, escolhe a cor e a letra, põe um link se quiser e cola;
// o post-it entra na hora para todas. As outras dão "♥ quero ir" (o mural mostra só o número; ninguém vê quem curtiu).
// Quem escreve e quem curte é decidido pelo banco (meu_cog()); `meuCog` aqui só serve para marcar "você" e mostrar o × nos próprios post-its.
// A administradora vê o × em todos (moderação). `agora` só existe para os testes fixarem a hora.
export function CoolhuntingPage({ cabecalho, meuCog, ehAdmin = false, agora, cfg = COOLHUNTING_CFG }) {
  const [postits, setPostits] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erroMural, setErroMural] = useState(false);
  const [texto, setTexto] = useState("");
  const [cor, setCor] = useState(COR_PADRAO);
  const [fonte, setFonte] = useState(FONTE_PADRAO);
  const [link, setLink] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState(null);             // { tipo: "ok" | "erro", txt }
  const [novoId, setNovoId] = useState(null);       // o post-it que acabou de ser colado (animação)
  const [ordem, setOrdem] = useState("recentes");   // recentes | queridos
  const [minhas, setMinhas] = useState(() => new Set());       // ids dos post-its em que eu dei ♥
  const [curtindo, setCurtindo] = useState(() => new Set());   // ♥ indo para o banco (evita clique duplo)

  useEffect(() => {
    let vivo = true;
    supabase.from(cfg.tabela).select(COLUNAS).order("created_at", { ascending: false }).limit(cfg.limiteMural)
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error) setErroMural(true); else setPostits(data || []);
        setCarregando(false);
      });
    supabase.from(TABELA_CURTIDAS).select("postit_id")   // o banco só devolve os meus ♥
      .then(({ data, error }) => { if (vivo && !error) setMinhas(new Set((data || []).map(x => x.postit_id))); });
    return () => { vivo = false; };
  }, [cfg.tabela, cfg.limiteMural]);

  const hoje = agora || new Date();
  const n = tamanhoDoTexto(texto);
  const passou = n > cfg.textoMax;
  const linkLimpo = normalizarLink(link, cfg.linkMax);
  const linkRuim = linkLimpo === null;
  const corAtual = corDoPostit(cor), fonteAtual = fonteDoPostit(fonte);
  const visiveis = ordenarMural(postits, ordem);

  async function colar(e) {
    e?.preventDefault();
    if (enviando) return;
    const erro = validarPostit({ texto, cor, fonte, link }, cfg);
    if (erro) { setMsg({ tipo: "erro", txt: erro }); return; }
    setEnviando(true); setMsg(null);
    const { data, error } = await supabase.from(cfg.tabela).insert({ texto: limparTexto(texto), cor, fonte, link: linkLimpo || null }).select(COLUNAS).single();
    setEnviando(false);
    if (error || !data) { setMsg({ tipo: "erro", txt: mensagemDoErro(error, cfg) }); return; }
    setPostits(l => [data, ...l.filter(x => x.id !== data.id)]);
    setNovoId(data.id);
    setTexto(""); setLink("");
    setOrdem("recentes");
    setMsg({ tipo: "ok", txt: "Post-it colado no mural! ☆" });
  }

  async function tirar(p) {
    if (!window.confirm(`Tirar do mural o post-it “${p.texto}”?`)) return;
    const { data, error } = await supabase.from(cfg.tabela).delete().eq("id", p.id).select("id");
    if (error || !data?.length) { setMsg({ tipo: "erro", txt: "Não consegui tirar esse post-it. Atualize a página e tente de novo." }); return; }
    setPostits(l => l.filter(x => x.id !== p.id));
    setMsg({ tipo: "ok", txt: "Post-it tirado do mural." });
  }

  // ♥ quero ir: muda na tela na hora e desfaz se o banco recusar
  async function curtir(p) {
    if (curtindo.has(p.id)) return;
    const jaCurti = minhas.has(p.id);
    const marcar = (on, delta) => {
      setMinhas(s => { const nx = new Set(s); if (on) nx.add(p.id); else nx.delete(p.id); return nx; });
      setPostits(l => l.map(x => (x.id === p.id ? { ...x, curtidas: Math.max(0, (Number(x.curtidas) || 0) + delta) } : x)));
    };
    setCurtindo(s => new Set(s).add(p.id));
    marcar(!jaCurti, jaCurti ? -1 : 1);
    const { error } = jaCurti
      ? await supabase.from(TABELA_CURTIDAS).delete().eq("postit_id", p.id)
      : await supabase.from(TABELA_CURTIDAS).insert({ postit_id: p.id });
    if (error && !(error.code === "23505" && !jaCurti)) {   // 23505 = o ♥ já estava lá (outra aba): fica marcado
      marcar(jaCurti, jaCurti ? 1 : -1);
      setMsg({ tipo: "erro", txt: /curtida_propria/.test(error.message || "") ? mensagemDoErro(error, cfg) : "Não consegui registrar o ♥ agora. Tente de novo." });
    }
    setCurtindo(s => { const nx = new Set(s); nx.delete(p.id); return nx; });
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
            <form className="ch-novo" onSubmit={colar} noValidate data-testid="ch-form">
              <div className="ch-postit ch-rascunho" style={{ "--fundo": corAtual.fundo, "--tinta": corAtual.tinta, "--r": "-1.5deg", ...estiloDaLetra(fonteAtual) }}>
                <span className="ch-fita" aria-hidden="true" />
                <label htmlFor="ch-texto" className="ch-sr">Lugar para ir em Seoul</label>
                <textarea id="ch-texto" value={texto} onChange={e => { setTexto(e.target.value); if (msg) setMsg(null); }} onKeyDown={teclas}
                  maxLength={cfg.textoMax * 2} rows={4} placeholder="Ex.: Café Onion em Seongsu: pão incrível num prédio antigo" data-testid="ch-texto" />
                {linkLimpo && <LinkDoPostit link={linkLimpo} />}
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
                <fieldset className="ch-cores">
                  <legend>Letra</legend>
                  <div className="ch-letras">
                    {FONTES_POSTIT.map(f => (
                      <label key={f.id} className={`ch-letra${fonte === f.id ? " sel" : ""}`} style={estiloDaLetra(f)}>
                        <input type="radio" name="ch-fonte" value={f.id} checked={fonte === f.id} onChange={() => setFonte(f.id)} data-testid="ch-fonte" />
                        <span className="ch-letra-aa" aria-hidden="true">Aa</span>
                        <span className="ch-letra-nome">{f.nome}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="ch-campo">
                  <label htmlFor="ch-link-campo">Link <span>(opcional)</span></label>
                  <input id="ch-link-campo" type="text" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} value={link} onChange={e => { setLink(e.target.value); if (msg) setMsg(null); }}
                    placeholder="instagram.com/loja, naver.me/…, site do lugar" aria-invalid={linkRuim} aria-describedby="ch-link-ajuda" data-testid="ch-link-campo" />
                  <small id="ch-link-ajuda" className={linkRuim ? "erro" : ""}>
                    {linkRuim ? "Esse link não parece um endereço de site." : "Perfil, mapa ou site do lugar. Aparece no post-it para quem quiser abrir."}
                  </small>
                </div>
                <button type="submit" className="ch-colar" disabled={enviando || n < cfg.textoMin || passou || linkRuim} data-testid="ch-colar">
                  {enviando ? "COLANDO…" : "COLAR NO MURAL ☆"}
                </button>
                <div aria-live="polite">{msg && <p className={`ch-msg ${msg.tipo}`} data-testid="ch-msg">{msg.txt}</p>}</div>
                <p className="ch-nota">Seu @ aparece no post-it e você pode tirar os seus do mural quando quiser. Até {cfg.porDia} post-its por dia.</p>
              </div>
            </form>
          </section>

          <section className="nc-sec" aria-labelledby="ch-mural">
            <div className="nc-kicker" data-testid="ch-total">{carregando ? "carregando…" : `${postits.length} ${postits.length === 1 ? "post-it" : "post-its"}`}</div>
            <div className="ch-mural-topo">
              <h2 id="ch-mural">Mural</h2>
              {postits.length > 1 && (
                <div className="ch-ordem" role="group" aria-label="Ordem do mural">
                  {[["recentes", "Mais recentes"], ["queridos", "♥ Mais queridos"]].map(([id, nome]) => (
                    <button key={id} type="button" className={ordem === id ? "sel" : ""} aria-pressed={ordem === id} onClick={() => setOrdem(id)} data-testid={`ch-ordem-${id}`}>{nome}</button>
                  ))}
                </div>
              )}
            </div>
            {erroMural
              ? <p className="ch-vazio">Não consegui carregar o mural agora. Atualize a página em instantes.</p>
              : !carregando && postits.length === 0
                ? <p className="ch-vazio" data-testid="ch-vazio">O mural ainda está vazio. Cole o primeiro post-it!</p>
                : (
                  <ul className="ch-mural" data-testid="ch-mural">
                    {visiveis.map(p => {
                      const meu = mesmaPessoa(p.cog, meuCog);
                      return (
                        <Postit key={p.id} p={p} meu={meu} podeTirar={meu || ehAdmin} onTirar={tirar} agora={hoje} novo={p.id === novoId}
                          curti={minhas.has(p.id)} onCurtir={curtir} curtindo={curtindo.has(p.id)} />
                      );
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
