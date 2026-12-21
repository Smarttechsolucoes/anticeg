// AntiBesties (/antibesties), etapa 1: perfil social, feed, comentários, salvos, avisos, denúncia, bloqueio e moderação.
// Quem é a pessoa, o que ela vê e o que pode fazer é decidido pelo banco (supabase/sql/antibesties.sql); a tela só mostra.
import { useCallback, useEffect, useRef, useState } from "react";
import { apagarFotos, assinar, chamar, enviarFoto } from "./api.js";
import {
  ABAS, MAX_COMENTARIO, MAX_FOTOS, MAX_TEXTO, REDES, abaDoEndereco, emConversas, enderecoDaAba, enderecoDoPost, idDoEndereco, linkDaRede, quando, textoDoAviso, textoDoErro,
} from "./puro.js";
import "./AntiBesties.css";

// endereços temporários das fotos privadas, pedidos uma vez para cada caminho
function useFotos(caminhos) {
  const [urls, setUrls] = useState({});
  const pedidos = useRef(new Set());
  const chave = caminhos.filter(Boolean).join("|");
  useEffect(() => {
    const faltam = [...new Set(chave.split("|").filter(c => c && !pedidos.current.has(c)))];
    if (!faltam.length) return;
    faltam.forEach(c => pedidos.current.add(c));
    assinar(faltam).then(novas => setUrls(u => ({ ...u, ...novas })));
  }, [chave]);
  return urls;
}

function Avatar({ pessoa, urls, grande }) {
  const src = (pessoa?.foto && urls[pessoa.foto]) || pessoa?.foto_site || "";
  return (
    <span className={`ab-avatar${grande ? " grande" : ""}`} aria-hidden="true">
      {src ? <img src={src} alt="" /> : String(pessoa?.apelido || "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

function Denunciar({ alvo, onFechar, onFeito }) {
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState("");
  const [indo, setIndo] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    setIndo(true); setErro("");
    try { await chamar("ab_denunciar", { p_tipo: alvo.tipo, p_alvo: alvo.id, p_motivo: motivo }); onFeito("Denúncia enviada para a moderação."); }
    catch (x) { setErro(textoDoErro(x)); setIndo(false); }
  }
  return (
    <div className="ab-fundo" onClick={onFechar}>
      <form className="ab-caixa" onClick={e => e.stopPropagation()} onSubmit={enviar} data-testid="ab-denuncia">
        <h2>Denunciar {alvo.tipo === "perfil" ? "perfil" : alvo.tipo === "comentario" ? "comentário" : "publicação"}</h2>
        <label>O que aconteceu?<textarea value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={300} rows={3} autoFocus /></label>
        {erro && <p className="ab-msg erro">{erro}</p>}
        <div className="ab-linha">
          <button type="button" onClick={onFechar}>Cancelar</button>
          <button type="submit" className="ab-principal" disabled={indo || motivo.trim().length < 3}>Enviar denúncia</button>
        </div>
      </form>
    </div>
  );
}

function Compor({ eu, urls, onPublicou, avisar }) {
  const [texto, setTexto] = useState("");
  const [fotos, setFotos] = useState([]);   // { caminho, previa }
  const [ocupado, setOcupado] = useState("");

  async function escolher(e) {
    const arquivos = [...e.target.files].slice(0, MAX_FOTOS - fotos.length);
    e.target.value = "";
    if (!arquivos.length) return;
    setOcupado("foto");
    try {
      for (const a of arquivos) {
        const caminho = await enviarFoto(a);
        setFotos(f => [...f, { caminho, previa: URL.createObjectURL(a) }]);
      }
    } catch (x) { avisar(textoDoErro(x), "erro"); }
    setOcupado("");
  }
  async function tirar(f) {
    setFotos(l => l.filter(x => x.caminho !== f.caminho));
    await apagarFotos([f.caminho]);
  }
  async function publicar(e) {
    e.preventDefault();
    setOcupado("publicar");
    try {
      const nova = await chamar("ab_publicar", { p_texto: texto, p_fotos: fotos.map(f => f.caminho) });
      setTexto(""); setFotos([]);
      onPublicou(nova);
    } catch (x) { avisar(textoDoErro(x), "erro"); }
    setOcupado("");
  }

  return (
    <form className="ab-painel ab-compor" onSubmit={publicar}>
      <div className="ab-quem"><Avatar pessoa={eu} urls={urls} /><div><strong>{eu.apelido}</strong><span>Compartilhe com suas besties</span></div></div>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} maxLength={MAX_TEXTO} rows={3} placeholder="O que está acontecendo na sua coleção?" aria-label="Sua publicação" data-testid="ab-texto" />
      {fotos.length > 0 && (
        <div className="ab-previas">
          {fotos.map(f => (
            <span key={f.caminho}><img src={f.previa} alt="Foto escolhida" /><button type="button" onClick={() => tirar(f)} aria-label="Tirar foto">×</button></span>
          ))}
        </div>
      )}
      <div className="ab-linha entre">
        <label className={`ab-foto-botao${fotos.length >= MAX_FOTOS ? " cheio" : ""}`}>
          {ocupado === "foto" ? "Enviando…" : "+ Foto"}
          <input type="file" accept="image/*" multiple onChange={escolher} disabled={!!ocupado || fotos.length >= MAX_FOTOS} data-testid="ab-arquivo" />
        </label>
        <button type="submit" className="ab-principal" disabled={!!ocupado || (!texto.trim() && !fotos.length)}>{ocupado === "publicar" ? "Publicando…" : "Publicar →"}</button>
      </div>
    </form>
  );
}

function Comentarios({ publicacao, versao, suspensa, urlsDe, avisar, onDenunciar, onMudou, verPerfil }) {
  const [lista, setLista] = useState(null);
  const [texto, setTexto] = useState("");
  const [pai, setPai] = useState(null);
  const [indo, setIndo] = useState(false);
  const carregar = useCallback(
    () => chamar("ab_comentarios_de", { p_publicacao: publicacao }).then(l => { setLista(l); onMudou(l.length); }).catch(x => { setLista([]); avisar(textoDoErro(x), "erro"); }),
    [publicacao, avisar, onMudou],
  );
  useEffect(() => { carregar(); }, [carregar, versao]);   // versão nova (botão Atualizar) busca os comentários de novo
  const urls = useFotos((lista || []).map(c => c.autora?.foto));

  async function enviar(e) {
    e.preventDefault();
    setIndo(true);
    try { await chamar("ab_comentar", { p_publicacao: publicacao, p_texto: texto, p_pai: pai?.id || null }); setTexto(""); setPai(null); await carregar(); }
    catch (x) { avisar(textoDoErro(x), "erro"); }
    setIndo(false);
  }
  async function apagar(c) {
    if (!window.confirm("Apagar este comentário?")) return;
    try { await chamar("ab_apagar_comentario", { p_id: c.id }); await carregar(); } catch (x) { avisar(textoDoErro(x), "erro"); }
  }
  const linha = (c, resposta) => (
    <div className={`ab-comentario${resposta ? " resposta" : ""}`} key={c.id} data-testid="ab-comentario">
      <Avatar pessoa={c.autora} urls={{ ...urlsDe, ...urls }} />
      <div>
        <button type="button" className="ab-nome" onClick={() => verPerfil(c.autora.id)}>{c.autora.apelido}</button>{c.autora.gom && <span className="ab-tag">GOM</span>}
        <p>{c.texto}</p>
        <div className="ab-miudo">
          <span>{quando(c.criado)}</span>
          {!suspensa && <button type="button" onClick={() => setPai({ id: c.id, apelido: c.autora.apelido })}>Responder</button>}
          {c.meu ? <button type="button" onClick={() => apagar(c)}>Apagar</button> : <button type="button" onClick={() => onDenunciar({ tipo: "comentario", id: c.id })}>Denunciar</button>}
        </div>
      </div>
    </div>
  );

  if (!lista) return <p className="ab-fraco">Carregando comentários…</p>;
  return (
    <div className="ab-comentarios">
      {emConversas(lista).map(c => (
        <div key={c.id}>{linha(c, false)}{c.respostas.map(r => linha(r, true))}</div>
      ))}
      {!suspensa && (
        <form onSubmit={enviar}>
          {pai && <p className="ab-fraco">Respondendo {pai.apelido} · <button type="button" className="ab-nome" onClick={() => setPai(null)}>cancelar</button></p>}
          <div className="ab-linha">
            <input value={texto} onChange={e => setTexto(e.target.value)} maxLength={MAX_COMENTARIO} placeholder={pai ? "Sua resposta" : "Comentar…"} aria-label="Seu comentário" data-testid="ab-comentar" />
            <button type="submit" disabled={indo || !texto.trim()}>Enviar</button>
          </div>
        </form>
      )}
    </div>
  );
}

function Publicacao({ p, urls, versao, suspensa, aberta, onMudar, onSumir, onDenunciar, avisar, verPerfil }) {
  const [comentando, setComentando] = useState(!!aberta);
  const [menu, setMenu] = useState(false);
  const aoContar = useCallback(n => onMudar(p.id, { comentarios: n }), [onMudar, p.id]);

  // muda na tela na hora e desfaz se o banco recusar
  async function alternar(campo, funcao, extra) {
    const novo = !p[campo];
    onMudar(p.id, { [campo]: novo, ...extra?.(novo) });
    try { await chamar(funcao, { p_id: p.id, p_sim: novo }); }
    catch (x) { onMudar(p.id, { [campo]: !novo, ...extra?.(!novo) }); avisar(textoDoErro(x), "erro"); }
  }
  async function apagar() {
    setMenu(false);
    if (!window.confirm("Apagar esta publicação? Os comentários vão junto.")) return;
    try { const fotos = await chamar("ab_apagar_publicacao", { p_id: p.id }); await apagarFotos(fotos); onSumir(p.id); }
    catch (x) { avisar(textoDoErro(x), "erro"); }
  }
  async function copiarLink() {
    const url = `${window.location.origin}${enderecoDoPost(p.id)}`;
    try { await navigator.clipboard.writeText(url); avisar("Link copiado. Só abre para quem tem conta ativa na antiCEG."); }
    catch { window.prompt("Copie o link desta publicação:", url); }
  }
  async function bloquear() {
    setMenu(false);
    if (!window.confirm(`Bloquear ${p.autora.apelido}? Vocês deixam de ver o que a outra publica.`)) return;
    try { await chamar("ab_bloquear", { p_perfil: p.autora.id, p_sim: true }); onSumir(null, p.autora.id); avisar(`${p.autora.apelido} bloqueada.`); }
    catch (x) { avisar(textoDoErro(x), "erro"); }
  }

  return (
    <article className="ab-painel" data-testid="ab-publicacao">
      <div className="ab-quem">
        <Avatar pessoa={p.autora} urls={urls} />
        <div>
          <strong><button type="button" className="ab-nome" onClick={() => verPerfil(p.autora.id)}>{p.autora.apelido}</button>{p.autora.gom && <span className="ab-tag">GOM</span>}</strong>
          <span>{p.autora.arroba ? `@${p.autora.arroba} · ` : ""}{quando(p.criado)}</span>
        </div>
        {!(p.minha && p.oculta) && <button type="button" className="ab-mais" aria-label="Mais opções" aria-expanded={menu} onClick={() => setMenu(v => !v)}>···</button>}
        {menu && (
          <div className="ab-menu">
            {p.minha ? <button type="button" onClick={apagar}>Apagar</button> : (
              <>
                <button type="button" onClick={() => { setMenu(false); onDenunciar({ tipo: "publicacao", id: p.id }); }}>Denunciar</button>
                {!p.autora.gom && <button type="button" onClick={bloquear}>Bloquear pessoa</button>}
              </>
            )}
          </div>
        )}
      </div>
      {p.oculta && <p className="ab-msg erro">Oculta pela moderação. Só você vê.</p>}
      {p.texto && <p className="ab-texto">{p.texto}</p>}
      {p.fotos.length > 0 && (
        <div className={`ab-fotos n${p.fotos.length}`}>
          {p.fotos.map((f, i) => (urls[f]
            ? <a key={f} href={urls[f]} target="_blank" rel="noopener noreferrer"><img src={urls[f]} alt={`Foto ${i + 1} de ${p.autora.apelido}`} loading="lazy" /></a>
            : <span key={f} className="ab-foto-vazia" />))}
        </div>
      )}
      <div className="ab-acoes">
        <button type="button" className={p.curti ? "sel" : ""} aria-pressed={p.curti} disabled={suspensa} data-testid="ab-curtir"
          onClick={() => alternar("curti", "ab_curtir", on => ({ curtidas: p.curtidas + (on ? 1 : -1) }))}>{p.curti ? "♥" : "♡"} {p.curtidas}</button>
        <button type="button" aria-expanded={comentando} onClick={() => setComentando(v => !v)} data-testid="ab-comentarios">▤ {p.comentarios} {p.comentarios === 1 ? "comentário" : "comentários"}</button>
        <button type="button" onClick={copiarLink} data-testid="ab-link" aria-label="Copiar o link desta publicação">↗ Link</button>
        <button type="button" className={p.salvei ? "sel" : ""} aria-pressed={p.salvei} onClick={() => alternar("salvei", "ab_salvar")} data-testid="ab-salvar">{p.salvei ? "◆ Salvo" : "◇ Salvar"}</button>
      </div>
      {comentando && <Comentarios publicacao={p.id} versao={versao} suspensa={suspensa} urlsDe={urls} avisar={avisar} onDenunciar={onDenunciar} onMudou={aoContar} verPerfil={verPerfil} />}
    </article>
  );
}

// lista de publicações: feed, salvos, de uma pessoa, ou uma só (a que veio de um aviso)
function Lista({ modo, perfil, uma, titulo, onAtualizar, eu, suspensa, urlsMeus, avisar, onDenunciar, verPerfil, compor }) {
  const [itens, setItens] = useState(null);
  const [mais, setMais] = useState(false);
  const [versao, setVersao] = useState(0);
  const [atualizando, setAtualizando] = useState(false);
  const buscar = useCallback(antes => chamar("ab_feed", { p_modo: modo, p_antes: antes || null, p_perfil: perfil || null, p_id: uma || null }), [modo, perfil, uma]);
  useEffect(() => {
    let vivo = true;
    // ao atualizar, a lista que já está na tela fica até a nova chegar (e se falhar, continua)
    buscar().then(l => { if (vivo) { setItens(l); setMais(l.length === 20); setAtualizando(false); } })
      .catch(x => { if (vivo) { setItens(a => a || []); setAtualizando(false); avisar(textoDoErro(x), "erro"); } });
    return () => { vivo = false; };
  }, [buscar, avisar, versao]);
  function atualizar() { setAtualizando(true); setVersao(v => v + 1); onAtualizar?.(); }
  const urls = useFotos((itens || []).flatMap(p => [...p.fotos, p.autora?.foto]));
  const todas = { ...urlsMeus, ...urls };
  const mudar = useCallback((id, campos) => setItens(l => l.map(p => (p.id === id ? { ...p, ...campos } : p))), []);
  const sumir = (id, autora) => setItens(l => l.filter(p => p.id !== id && p.autora.id !== autora));
  async function carregarMais() {
    try { const l = await buscar(itens[itens.length - 1].ordem); setItens(a => [...a, ...l]); setMais(l.length === 20); }
    catch (x) { avisar(textoDoErro(x), "erro"); }
  }

  return (
    <>
      {titulo && (
        <div className="ab-titulo-linha">
          <h2>{titulo}</h2>
          {onAtualizar && <button type="button" onClick={atualizar} disabled={atualizando} data-testid="ab-atualizar">{atualizando ? "Atualizando…" : "↻ Atualizar"}</button>}
        </div>
      )}
      {compor && !suspensa && <Compor eu={eu} urls={todas} avisar={avisar} onPublicou={nova => setItens(l => [{ ...nova, ordem: nova.criado }, ...(l || [])])} />}
      {!itens && <p className="ab-fraco">Carregando…</p>}
      {itens?.length === 0 && (
        <div className="ab-painel ab-fraco" data-testid="ab-vazio">
          {modo === "salvos" ? "Você ainda não salvou nenhuma publicação." : uma ? "Essa publicação não está mais disponível." : "Nenhuma publicação aqui ainda."}
        </div>
      )}
      {itens?.map(p => (
        <Publicacao key={p.id} p={p} urls={todas} versao={versao} suspensa={suspensa} aberta={!!uma} onMudar={mudar} onSumir={sumir} onDenunciar={onDenunciar} avisar={avisar} verPerfil={verPerfil} />
      ))}
      {mais && <button type="button" className="ab-carregar" onClick={carregarMais}>Ver mais antigas</button>}
    </>
  );
}

// nome, @ e foto vêm do cadastro que a comunidade já usa: aqui só se muda o que é extra
const CAMPOS = [["grupos", "Grupos favoritos", 80], ["bias", "Bias", 40], ["wrecker", "Bias wrecker", 40], ["coleciona", "Coleciono", 140],
  ["instagram", "Instagram (só o nome)", 31], ["x", "X (só o nome)", 16], ["tiktok", "TikTok (só o nome)", 25]];

function QuemSou({ eu, urls }) {
  return (
    <div className="ab-quem" data-testid="ab-quem-sou">
      <Avatar pessoa={eu} urls={urls} grande />
      <div><strong>{eu.apelido}</strong>{eu.arroba && <span>@{eu.arroba}</span>}</div>
    </div>
  );
}

// primeira vez: nada para preencher, só conferir quem é e aceitar as regras
function Entrar({ estado, onSalvo }) {
  const [aceito, setAceito] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const eu = estado.eu || { apelido: estado.nome_sugerido, foto_site: estado.foto_site };
  async function entrar(e) {
    e.preventDefault();
    setOcupado(true); setErro("");
    try { await chamar("ab_salvar_perfil", { p: { aceito: String(aceito), apelido: eu.apelido } }); onSalvo(); }
    catch (x) { setErro(textoDoErro(x)); setOcupado(false); }
  }
  return (
    <form className="ab-painel ab-form" onSubmit={entrar} data-testid="ab-perfil-form">
      <h2>Entrar na AntiBesties</h2>
      <QuemSou eu={eu} urls={{}} />
      <p className="ab-fraco">É o mesmo nome, @ e foto do seu cadastro. Para mudar, use o <a className="ab-nome" href="/perfil">Meu Perfil</a>.</p>
      <div className="ab-regras">{estado.regras}</div>
      <label className="ab-aceite"><input type="checkbox" checked={aceito} onChange={e => setAceito(e.target.checked)} data-testid="ab-aceito" /> Li e aceito as regras da comunidade.</label>
      {erro && <p className="ab-msg erro" data-testid="ab-erro">{erro}</p>}
      <div className="ab-linha"><button type="submit" className="ab-principal" disabled={ocupado || !aceito}>Entrar na AntiBesties →</button></div>
    </form>
  );
}

function EditarPerfil({ estado, urls, onSalvo, onCancelar, avisar }) {
  const [p, setP] = useState(() => estado.perfil);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const minhas = useFotos([p.capa]);
  const todas = { ...urls, ...minhas };
  const mudar = (campo, valor) => setP(a => ({ ...a, [campo]: valor }));

  async function capa(e) {
    const arquivo = e.target.files[0];
    e.target.value = "";
    if (!arquivo) return;
    setOcupado(true);
    try { mudar("capa", await enviarFoto(arquivo)); } catch (x) { setErro(textoDoErro(x)); }
    setOcupado(false);
  }
  async function salvar(e) {
    e.preventDefault();
    setOcupado(true); setErro("");
    try {
      const salvo = await chamar("ab_salvar_perfil", { p });
      // a capa antiga deixa de ser usada: apaga o arquivo
      if (estado.perfil.capa && estado.perfil.capa !== salvo.capa) await apagarFotos([estado.perfil.capa]);
      avisar("Perfil salvo.");
      onSalvo(salvo);
    } catch (x) { setErro(textoDoErro(x)); }
    setOcupado(false);
  }

  return (
    <form className="ab-painel ab-form" onSubmit={salvar} data-testid="ab-perfil-editar">
      <QuemSou eu={estado.eu || estado.perfil} urls={urls} />
      <p className="ab-nota">Nome, @ e foto vêm do seu cadastro: mude no <a className="ab-nome" href="/perfil">Meu Perfil</a>. Abaixo é tudo opcional.</p>
      <div className="ab-duas">
        {CAMPOS.map(([c, nome, max]) => (
          <label key={c}>{nome}<input value={p[c] || ""} onChange={e => mudar(c, e.target.value)} maxLength={max} autoCapitalize="none" name={c} /></label>
        ))}
      </div>
      <label>Bio<textarea value={p.bio || ""} onChange={e => mudar("bio", e.target.value)} maxLength={280} rows={3} /></label>
      <div className="ab-campo-foto">
        <span>Capa</span>
        {p.capa && todas[p.capa] && <img src={todas[p.capa]} alt="Capa escolhida" />}
        <div className="ab-linha">
          <label className="ab-foto-botao">Escolher<input type="file" accept="image/*" onChange={capa} disabled={ocupado} /></label>
          {p.capa && <button type="button" onClick={() => mudar("capa", "")}>Tirar</button>}
        </div>
      </div>
      {erro && <p className="ab-msg erro" data-testid="ab-erro">{erro}</p>}
      <div className="ab-linha">
        <button type="button" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="ab-principal" disabled={ocupado}>Salvar perfil</button>
      </div>
    </form>
  );
}

function CartaoPerfil({ id, onEditar, avisar, onDenunciar }) {
  const [p, setP] = useState(null);
  const [erro, setErro] = useState("");
  const carregar = useCallback(() => chamar("ab_perfil", { p_id: id }).then(setP).catch(x => setErro(textoDoErro(x))), [id]);
  useEffect(() => { carregar(); }, [carregar]);
  const urls = useFotos([p?.foto, p?.capa]);

  async function bloquear(sim) {
    if (sim && !window.confirm(`Bloquear ${p.apelido}? Vocês deixam de ver o que a outra publica.`)) return;
    try { await chamar("ab_bloquear", { p_perfil: id, p_sim: sim }); await carregar(); avisar(sim ? "Pessoa bloqueada." : "Pessoa desbloqueada."); }
    catch (x) { avisar(textoDoErro(x), "erro"); }
  }

  if (erro) return <div className="ab-painel ab-fraco">{erro}</div>;
  if (!p) return <p className="ab-fraco">Carregando…</p>;
  if (p.eu_bloqueei) return <div className="ab-painel"><p>Você bloqueou {p.apelido}.</p><button type="button" onClick={() => bloquear(false)}>Desbloquear</button></div>;
  return (
    <div className="ab-painel ab-cartao" data-testid="ab-cartao">
      <div className="ab-capa">{p.capa && urls[p.capa] ? <img src={urls[p.capa]} alt="" /> : <strong>MY COLLECTION ☆</strong>}</div>
      <div className="ab-quem"><Avatar pessoa={p} urls={urls} grande /><div><h2>{p.apelido}{p.gom && <span className="ab-tag">GOM</span>}</h2><span>{p.arroba ? `@${p.arroba} · ` : ""}{p.publicacoes} {p.publicacoes === 1 ? "publicação" : "publicações"}</span></div></div>
      {p.bio && <p className="ab-texto">{p.bio}</p>}
      <div className="ab-etiquetas">
        {p.grupos && <span className="ab-tag">{p.grupos}</span>}
        {p.bias && <span className="ab-tag laranja">Bias: {p.bias}</span>}
        {p.wrecker && <span className="ab-tag">Wrecker: {p.wrecker}</span>}
      </div>
      {p.coleciona && <p className="ab-fraco">Coleciono: {p.coleciona}</p>}
      <div className="ab-redes">{REDES.filter(([c]) => p[c]).map(([c, nome, base]) => <a key={c} href={linkDaRede(base, p[c])} target="_blank" rel="noopener noreferrer nofollow ugc">{nome} ↗</a>)}</div>
      <div className="ab-linha">
        {p.meu ? <><button type="button" onClick={onEditar}>Editar perfil</button><a className="ab-nome" href="/perfil">Meu cadastro na antiCEG ↗</a></>
          : <><button type="button" onClick={() => onDenunciar({ tipo: "perfil", id })}>Denunciar</button>{!p.gom && <button type="button" onClick={() => bloquear(true)}>Bloquear</button>}</>}
      </div>
    </div>
  );
}

function Bloqueadas({ avisar }) {
  const [lista, setLista] = useState([]);
  useEffect(() => { chamar("ab_bloqueadas").then(setLista).catch(() => {}); }, []);
  async function desbloquear(p) {
    try { await chamar("ab_bloquear", { p_perfil: p.id, p_sim: false }); setLista(l => l.filter(x => x.id !== p.id)); }
    catch (x) { avisar(textoDoErro(x), "erro"); }
  }
  if (!lista.length) return null;
  return (
    <div className="ab-painel"><h3>Pessoas bloqueadas</h3>
      {lista.map(p => <div className="ab-linha entre" key={p.id}><span>{p.apelido}</span><button type="button" onClick={() => desbloquear(p)}>Desbloquear</button></div>)}
    </div>
  );
}

function Avisos({ abrir, onLidos, avisar }) {
  const [lista, setLista] = useState(null);
  useEffect(() => {
    let vivo = true;
    chamar("ab_meus_avisos").then(l => { if (!vivo) return; setLista(l); chamar("ab_avisos_lidos").then(onLidos).catch(() => {}); })
      .catch(x => { if (vivo) { setLista([]); avisar(textoDoErro(x), "erro"); } });
    return () => { vivo = false; };
  }, [onLidos, avisar]);
  const urls = useFotos((lista || []).map(a => a.de?.foto));
  if (!lista) return <p className="ab-fraco">Carregando…</p>;
  if (!lista.length) return <div className="ab-painel ab-fraco">Nenhum aviso por enquanto.</div>;
  return lista.map(a => (
    <button type="button" key={a.id} className={`ab-painel ab-aviso${a.lido ? "" : " novo"}`} onClick={() => abrir(a.publicacao)} data-testid="ab-aviso">
      <Avatar pessoa={a.de} urls={urls} />
      <span><b>{a.de.apelido}</b> {textoDoAviso(a.tipo)}<small>“{a.trecho}” · {quando(a.criado)}</small></span>
    </button>
  ));
}

function Moderacao({ avisar }) {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");
  const [cog, setCog] = useState("");
  const [regras, setRegras] = useState("");
  const carregar = useCallback(() => chamar("ab_admin_painel").then(r => { setD(r); setRegras(r.regras); }).catch(x => setErro(textoDoErro(x))), []);
  useEffect(() => { carregar(); }, [carregar]);
  const urls = useFotos((d?.denuncias || []).flatMap(x => x.fotos));

  async function fazer(nome, args, ok) {
    try { await chamar(nome, args); avisar(ok); await carregar(); return true; }
    catch (x) { avisar(textoDoErro(x), "erro"); return false; }
  }
  function mudarAcesso(acesso) {
    const quem = { admin: "só a administração", grupo: "a administração e o grupo convidado", todas: "TODAS as joiners com conta ativa" }[acesso];
    if (window.confirm(`Deixar a AntiBesties aberta para ${quem}?`)) fazer("ab_admin_config", { p_acesso: acesso, p_regras: null }, "Fase alterada.");
  }

  if (erro) return <div className="ab-painel ab-fraco">{erro}</div>;
  if (!d) return <p className="ab-fraco">Carregando…</p>;
  return (
    <div data-testid="ab-moderacao">
      <div className="ab-painel">
        <h3>Denúncias abertas ({d.denuncias.length})</h3>
        {!d.denuncias.length && <p className="ab-fraco">Nada para olhar.</p>}
        {d.denuncias.map(x => (
          <div className="ab-denuncia" key={x.tipo + x.alvo} data-testid="ab-denuncia-item">
            <p><span className="ab-tag laranja">{{ publicacao: "publicação", comentario: "comentário", perfil: "perfil" }[x.tipo]}</span> <b>{x.apelido || "?"}</b> <span className="ab-fraco">@{x.cog || "?"} · {x.quantas} {x.quantas === 1 ? "denúncia" : "denúncias"}{x.oculto ? " · já oculta" : ""}</span></p>
            {x.texto && <p className="ab-texto">{x.texto}</p>}
            {x.fotos.length > 0 && <div className="ab-previas">{x.fotos.map(f => (urls[f] ? <a key={f} href={urls[f]} target="_blank" rel="noopener noreferrer"><img src={urls[f]} alt="Foto denunciada" /></a> : null))}</div>}
            <p className="ab-fraco">Motivos: {x.motivos.join(" · ")}</p>
            <div className="ab-linha">
              <button type="button" onClick={() => fazer("ab_admin_moderar", { p_tipo: x.tipo, p_alvo: x.alvo, p_acao: "ocultar" }, "Ocultado.")}>{x.tipo === "perfil" ? "Limpar bio e fotos" : "Ocultar"}</button>
              <button type="button" onClick={() => fazer("ab_admin_moderar", { p_tipo: x.tipo, p_alvo: x.alvo, p_acao: x.oculto ? "restaurar" : "ignorar" }, "Mantido no ar.")}>Manter no ar</button>
              {x.perfil && <button type="button" onClick={() => { if (window.confirm(`Suspender ${x.apelido} por 7 dias? Ela não poderá publicar, comentar nem curtir.`)) fazer("ab_admin_suspender", { p_perfil: x.perfil, p_dias: 7, p_motivo: x.motivos[0] }, "Suspensa por 7 dias."); }}>Suspender 7 dias</button>}
            </div>
          </div>
        ))}
      </div>

      <div className="ab-painel">
        <h3>Quem pode entrar</h3>
        <div className="ab-linha">
          {[["admin", "Só administração"], ["grupo", "Grupo pequeno"], ["todas", "Todas"]].map(([id, nome]) => (
            <button type="button" key={id} className={d.acesso === id ? "sel" : ""} aria-pressed={d.acesso === id} onClick={() => d.acesso !== id && mudarAcesso(id)} data-testid={`ab-fase-${id}`}>{nome}</button>
          ))}
        </div>
        <form className="ab-linha" onSubmit={e => { e.preventDefault(); fazer("ab_admin_convidar", { p_cog: cog, p_sim: true }, "Convidada.").then(ok => ok && setCog("")); }}>
          <input value={cog} onChange={e => setCog(e.target.value)} placeholder="@ para o grupo pequeno" aria-label="@ para convidar" autoCapitalize="none" />
          <button type="submit" disabled={!cog.trim()}>Convidar</button>
        </form>
        {d.convidadas.map(c => (
          <div className="ab-linha entre" key={c.cog}><span>@{c.cog}{c.apelido ? ` · ${c.apelido}` : ""}</span><button type="button" onClick={() => fazer("ab_admin_convidar", { p_cog: c.cog, p_sim: false }, "Tirada do grupo.")}>Tirar</button></div>
        ))}
      </div>

      {d.suspensas.length > 0 && (
        <div className="ab-painel"><h3>Suspensas</h3>
          {d.suspensas.map(s => (
            <div className="ab-linha entre" key={s.cog}><span>{s.apelido || s.cog} · {s.ate ? `até ${new Date(s.ate).toLocaleDateString("pt-BR")}` : "sem data"}</span>
              {s.perfil && <button type="button" onClick={() => fazer("ab_admin_suspender", { p_perfil: s.perfil, p_dias: 0, p_motivo: "" }, "Suspensão retirada.")}>Liberar</button>}</div>
          ))}
        </div>
      )}

      <div className="ab-painel ab-form">
        <h3>Regras da comunidade</h3>
        <textarea value={regras} onChange={e => setRegras(e.target.value)} rows={7} maxLength={4000} aria-label="Regras da comunidade" />
        <div className="ab-linha"><button type="button" disabled={regras === d.regras || regras.trim().length < 20} onClick={() => fazer("ab_admin_config", { p_acesso: null, p_regras: regras }, "Regras salvas.")}>Salvar regras</button></div>
        <p className="ab-fraco">{d.numeros.perfis} perfis · {d.numeros.publicacoes} publicações · {d.numeros.comentarios} comentários</p>
      </div>
    </div>
  );
}

// o que a tela mostra, a partir do endereço (inclui o link de uma publicação)
const vistaDoEndereco = () => {
  const aba = abaDoEndereco(window.location.pathname);
  return aba === "uma" ? { aba, id: idDoEndereco(window.location.pathname) } : { aba };
};

export function AntiBestiesPage({ cabecalho }) {
  const [estado, setEstado] = useState(null);
  const [falhou, setFalhou] = useState(false);
  const [vista, setVista] = useState(vistaDoEndereco);
  const [editando, setEditando] = useState(false);
  const [denuncia, setDenuncia] = useState(null);
  const [msg, setMsg] = useState(null);
  const carregar = useCallback(() => chamar("ab_estado").then(setEstado).catch(() => setFalhou(true)), []);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    const voltar = () => setVista(vistaDoEndereco());
    window.addEventListener("popstate", voltar);
    return () => window.removeEventListener("popstate", voltar);
  }, []);
  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(null), 4000);
    return () => clearTimeout(t);
  }, [msg]);
  const avisar = useCallback((texto, tipo = "ok") => setMsg({ texto, tipo }), []);
  const lidos = useCallback(() => setEstado(e => (e ? { ...e, avisos_novos: 0 } : e)), []);
  const meus = useFotos([estado?.perfil?.foto]);   // só quem enviou foto própria antes de o nome vir do cadastro

  const ir = (aba, extra) => {
    if (aba === "uma") window.history.pushState({}, "", enderecoDoPost(extra.id));
    else if (!extra) window.history.pushState({}, "", enderecoDaAba(aba));
    setVista({ aba, ...extra }); setEditando(false);
    window.scrollTo(0, 0);
  };
  const verPerfil = id => ir("ver", { id });

  const eu = estado?.perfil ? { ...estado.perfil, foto_site: estado.foto_site } : null;
  const abas = estado?.admin ? [...ABAS, ["moderacao", "⚑", "Moderação"]] : ABAS;
  const comum = { eu, suspensa: estado?.suspensa, urlsMeus: meus, avisar, onDenunciar: setDenuncia, verPerfil };

  return (
    <>
      {cabecalho}
      <main className="ab">
        <header className="ab-topo">
          <div>
            <div className="ab-olho">antiCEG · comunidade</div>
            <h1>ANTI<span>BESTIES</span></h1>
          </div>
          {eu && <button type="button" className="ab-eu" onClick={() => ir("perfil")}><b>{eu.apelido}</b><Avatar pessoa={eu} urls={meus} /></button>}
        </header>

        {falhou && <div className="ab-painel ab-fraco">Não consegui abrir a AntiBesties agora. Atualize a página em instantes.</div>}
        {!falhou && !estado && <p className="ab-fraco">Carregando…</p>}
        {estado && !estado.pode && (
          <div className="ab-painel" data-testid="ab-fechada"><h2>Em breve ☆</h2><p className="ab-fraco">A AntiBesties ainda não está aberta para a sua conta.</p><a className="ab-nome" href="/">← Voltar para a antiCEG</a></div>
        )}
        {estado?.pode && !eu && <Entrar estado={estado} onSalvo={carregar} />}

        {estado?.pode && eu && (
          <div className="ab-grade">
            <nav className="ab-lado" aria-label="AntiBesties">
              {abas.map(([id, icone, nome]) => (
                <button type="button" key={id} className={vista.aba === id ? "sel" : ""} onClick={() => ir(id)} data-testid={`ab-aba-${id}`}>
                  <span aria-hidden="true">{icone}</span>{nome}
                  {id === "avisos" && estado.avisos_novos > 0 && <em>{estado.avisos_novos}</em>}
                </button>
              ))}
            </nav>
            <section className="ab-conteudo">
              {estado.suspensa && <p className="ab-msg erro">Sua conta está suspensa{estado.suspensa_ate ? ` até ${new Date(estado.suspensa_ate).toLocaleDateString("pt-BR")}` : ""}. Você ainda pode ler.</p>}
              {estado.admin && estado.acesso === "admin" && <p className="ab-nota">Teste fechado: só a administração vê esta área.</p>}
              {vista.aba === "feed" && <Lista key="feed" modo="todas" titulo="Feed da comunidade" onAtualizar={carregar} compor {...comum} />}
              {vista.aba === "salvos" && <Lista key="salvos" modo="salvos" titulo="Publicações salvas" onAtualizar={carregar} {...comum} />}
              {vista.aba === "avisos" && <><h2>Avisos</h2><Avisos abrir={id => ir("uma", { id, de: "avisos" })} onLidos={lidos} avisar={avisar} /></>}
              {vista.aba === "uma" && <><button type="button" onClick={() => ir(vista.de || "feed")} data-testid="ab-voltar">{vista.de === "avisos" ? "← Voltar aos avisos" : "← Ver o feed"}</button><Lista key={vista.id} modo="uma" uma={vista.id} {...comum} /></>}
              {vista.aba === "ver" && (
                <><button type="button" onClick={() => ir("feed")}>← Voltar ao feed</button>
                  <CartaoPerfil key={vista.id} id={vista.id} onEditar={() => ir("perfil")} avisar={avisar} onDenunciar={setDenuncia} />
                  <Lista key={"p" + vista.id} modo="perfil" perfil={vista.id} {...comum} /></>
              )}
              {vista.aba === "perfil" && (editando
                ? <EditarPerfil estado={estado} urls={meus} avisar={avisar} onCancelar={() => setEditando(false)} onSalvo={() => { setEditando(false); carregar(); }} />
                : <><h2>Meu perfil</h2><CartaoPerfil id={eu.id} onEditar={() => setEditando(true)} avisar={avisar} onDenunciar={setDenuncia} /><Bloqueadas avisar={avisar} /></>)}
              {vista.aba === "moderacao" && estado.admin && <><h2>Moderação</h2><Moderacao avisar={avisar} /></>}
            </section>
          </div>
        )}
        {denuncia && <Denunciar alvo={denuncia} onFechar={() => setDenuncia(null)} onFeito={t => { setDenuncia(null); avisar(t); }} />}
        <div aria-live="polite">{msg && <p className={`ab-recado ${msg.tipo}`} data-testid="ab-recado">{msg.texto}</p>}</div>
      </main>
    </>
  );
}
