import { useEffect, useMemo, useRef, useState } from "react";
import supabase from "./supabase.js";
import "./NaCoreia.css";
import "./AntiSets.css";
import {
  MEMBROS, TEMAS, LIMITES, ABAS, temaDo, reais, ienes, dividirIgual, centavosDoTexto, conferirSet, filtrarSets, ofertaDoSet, situacaoDoSet, somaDasVagas,
  vagasLivres, vagasReservadas, icone, ehOT8, mensagemDoErro, listaDeSets, linkDoMercari, podeEnviarGom, dataCurta, CHAVE_PEDIDO_DO_SET, CAMINHO_MERCARI, linkDoSet, idDoLinkDoSet, textoDeCompartilhar,
  whatsappDoTexto, telefoneBonito, nomeDoAviso, podeAvisar, quemRecebe, avisoParaMim, mensagemDoAviso, linkDoWhatsapp,
} from "./antisetsDados.js";
import { CAMBIO_IENES_POR_REAL, baixarFotoDoAnuncio } from "./mercariPuro.js";
import { reduzirImagem } from "./reduzirImagem.js";
import { mercariFechado, MERCARI_VOLTA_EM } from "./mercariAbertura.js";

const BUCKET_FOTOS = "antisets-fotos";
const linkDoAnuncio = id => `https://jp.mercari.com/item/${id}`;
// A foto do set fica num bucket público: o banco guarda só o caminho (<id do login>/<arquivo>.jpg) e a tela monta o endereço.
const urlDaFoto = caminho => (caminho ? supabase.storage.from(BUCKET_FOTOS).getPublicUrl(caminho).data.publicUrl : "");

// Sobe a foto (já reduzida) para a PRÓPRIA pasta da pessoa; devolve o caminho que o banco confere ao criar/editar o set.
async function enviarFotoDoSet(blob) {
  const { data } = await supabase.auth.getSession();
  const uid = data?.session?.user?.id;
  if (!uid) throw new Error("sem_login");
  const caminho = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET_FOTOS).upload(caminho, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw error;
  return caminho;
}
const textoDoValor = c => (Number(c) / 100).toFixed(2).replace(".", ",");
const quemMora = s => (s.vagas || []).some(v => v.reservada && !v.minha);   // alguém além de mim reservou?

// Janela (dialog nativo: foca, prende o Tab e fecha com Esc). Clicar fora fecha.
function Janela({ id, titulo, onFechar, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    if (!d.open) d.showModal();
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; if (d.open) d.close(); };
  }, []);
  return (
    <dialog ref={ref} className="as-janela" aria-labelledby={`${id}-t`} data-testid={id}
      onCancel={e => { e.preventDefault(); onFechar(); }} onClick={e => { if (e.target === ref.current) onFechar(); }}>
      <div className="as-janela-in">
        <div className="as-janela-topo">
          <h3 id={`${id}-t`}>{titulo}</h3>
          <button type="button" className="as-x" onClick={onFechar} aria-label="Fechar" data-testid="as-fechar">✕</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function Arte({ s }) {
  const t = temaDo(s.tema);
  return (
    <div className="as-arte" style={{ "--fundo": t.fundo, "--tinta": t.tinta }} aria-hidden="true">
      {(s.vagas || []).slice(0, 8).map((v, i) => (
        <i key={v.ordem} className={v.reservada ? "ocupada" : ""} style={{ "--giro": `${i % 2 ? 6 : -5}deg` }}>
          <b>{v.reservada ? "✓" : icone(s, i)}</b>
          <span>{v.nome}</span>
        </i>
      ))}
    </div>
  );
}

// A foto em tamanho grande, por cima de tudo (dialog nativo: Esc ou um toque em qualquer lugar fecha).
function FotoAmpliada({ s, onFechar }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    if (!d.open) d.showModal();
    return () => { if (d.open) d.close(); };
  }, []);
  return (
    <dialog ref={ref} className="as-ampliada" aria-label={`Foto ampliada: ${s.nome}`} data-testid="as-foto-ampliada"
      onCancel={e => { e.preventDefault(); onFechar(); }} onClick={onFechar}>
      <img src={urlDaFoto(s.foto)} alt={`Foto do anúncio: ${s.nome}`} data-testid="as-foto-grande" />
      <button type="button" className="as-x" onClick={onFechar} aria-label="Fechar a foto" data-testid="as-foto-fechar">✕</button>
    </dialog>
  );
}

// Foto do anúncio (capa do card). Sem foto (set antigo) ou se a imagem não abrir, entra a arte com os 8 quadradinhos.
// Tocar na foto amplia (tamanho grande, sem cortar) para ver melhor.
function Capa({ s, grande = false }) {
  const [quebrou, setQuebrou] = useState(false);
  const [ampliada, setAmpliada] = useState(false);
  if (!s.foto || quebrou) return grande ? null : <Arte s={s} />;
  return (
    <div className={`as-capa${grande ? " grande" : ""}`}>
      <button type="button" className="as-capa-btn" onClick={() => setAmpliada(true)} aria-label={`Ampliar a foto de “${s.nome}”`} data-testid="as-foto-ampliar">
        <img src={urlDaFoto(s.foto)} alt={`Foto do anúncio: ${s.nome}`} loading="lazy" decoding="async" onError={() => setQuebrou(true)} data-testid="as-foto" />
        <span className="as-lupa" aria-hidden="true">⤢</span>
      </button>
      {ampliada && <FotoAmpliada s={s} onFechar={() => setAmpliada(false)} />}
    </div>
  );
}

// "¥ 1.000 no anúncio · R$ 43,86 no total" (set antigo, sem ienes: só o total)
const precoDoSet = s => (s.valor_jpy ? `${ienes(s.valor_jpy)} + taxas · ${reais(s.total)} no total` : `${reais(s.total)} no total`);

function CartaoDoSet({ s, onAbrir, onFavoritar }) {
  const total = s.vagas.length, ocupadas = vagasReservadas(s).length;
  const sit = situacaoDoSet(s);
  const livres = vagasLivres(s);
  const oferta = ofertaDoSet(s);
  return (
    <li className="as-card" style={{ "--c": temaDo(s.tema).fundo }} data-testid="as-card" data-set={s.id} data-situacao={sit.id}>
      <Capa s={s} />
      <button type="button" className={`as-coracao${s.favorito ? " on" : ""}`} onClick={() => onFavoritar(s)} aria-pressed={!!s.favorito}
        aria-label={s.favorito ? `Tirar “${s.nome}” dos favoritos` : `Favoritar “${s.nome}”`} data-testid="as-favoritar">{s.favorito ? "♥" : "♡"}</button>
      <div className="as-pad">
        <div className="as-kicker">{ehOT8(s) ? "OT8" : "VARIADO"} · @{s.responsavel}{s.meu ? " · você" : ""}</div>
        <h3>{s.nome}</h3>
        <div className="as-preco-set" data-testid="as-preco-set">{precoDoSet(s)}</div>
        <div className="as-linha">
          <b>{ocupadas}/{total} claims</b>
          <span className={`as-sit ${sit.id}`}>{sit.rotulo}</span>
        </div>
        <div className="as-barra" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={ocupadas} aria-label="Vagas reservadas"><i style={{ width: `${(ocupadas / total) * 100}%` }} /></div>
        <div className="as-tags">
          {livres.slice(0, 6).map(v => <span key={v.ordem}>{v.nome}</span>)}
          {livres.length > 6 && <span>+{livres.length - 6}</span>}
        </div>
        {avisoParaMim(s) && <div className="as-card-aviso" data-testid="as-card-aviso">☆ A responsável mandou um aviso para você</div>}
        <div className="as-linha">
          <b className="as-preco">{oferta.startsWith("Desde ") && <small>desde</small>}{oferta.replace("Desde ", "")}</b>
          <button type="button" className="as-btn" onClick={() => onAbrir(s)} data-testid="as-ver">{podeEnviarGom(s) ? "Enviar pedido →" : "Ver set →"}</button>
        </div>
      </div>
    </li>
  );
}

function DetalheDoSet({ s, ehAdmin, perfil, onFechar, onAtualizar, onEditar, onAviso }) {
  const [escolhidas, setEscolhidas] = useState([]);
  const [avisando, setAvisando] = useState(false);          // formulário do aviso aberto
  const [nomeAviso, setNomeAviso] = useState("");
  const [foneAviso, setFoneAviso] = useState("");
  const [salvandoAviso, setSalvandoAviso] = useState(false);
  const [copiado, setCopiado] = useState(false);            // "link copiado" (quando o aparelho não tem o compartilhar nativo)
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState(null);
  const [feito, setFeito] = useState(null);
  const livres = vagasLivres(s);
  const marcadas = escolhidas.filter(o => livres.some(v => v.ordem === o));
  const aberto = s.status === "aberto";
  const soMinha = (s.vagas || []).filter(v => v.minha).length <= 1;

  const alternar = o => setEscolhidas(l => (l.includes(o) ? l.filter(x => x !== o) : [...l, o]));

  async function reservar() {
    if (enviando || !marcadas.length) return;
    setEnviando(true); setMsg(null);
    const nomes = s.vagas.filter(v => marcadas.includes(v.ordem)).map(v => v.nome), valor = somaDasVagas(s, marcadas), faltam = livres.length - marcadas.length;
    const { error } = await supabase.rpc("antisets_reservar", { p_set: s.id, p_ordens: marcadas });
    setEnviando(false);
    if (error) { setMsg(mensagemDoErro(error)); setEscolhidas([]); onAtualizar(true); return; }
    setFeito({ nomes, valor, faltam });
    setEscolhidas([]);
    onAtualizar(true);
  }

  async function desistir(v) {
    if (!window.confirm(`Desistir da vaga “${v.nome}” (${reais(v.valor)})?`)) return;
    setMsg(null);
    const { error } = await supabase.rpc("antisets_liberar", { p_set: s.id, p_ordem: v.ordem });
    if (error) setMsg(mensagemDoErro(error)); else onAviso("Vaga liberada.");
    onAtualizar(true);
  }

  async function cancelar() {
    if (!window.confirm(`Cancelar o set “${s.nome}”? Ele some do mural.`)) return;
    const { error } = await supabase.rpc("antisets_cancelar", { p_set: s.id });
    if (error) { setMsg(mensagemDoErro(error)); onAtualizar(true); return; }
    onAviso("Set cancelado.");
    onFechar();
    onAtualizar(true);
  }

  // O pedido vai pelo formulário padrão da Caixinha Mercari, já preenchido (link, valor e foto) e com a etiqueta antiSETS: a pessoa confere e envia.
  // Só o id do set vai junto; o formulário busca o resto no banco e confere se o set é mesmo dela. Quem marca "enviado à GOM" é o próprio formulário, depois que o pedido é gravado.
  // o pedido do set é gravado pelo formulário da caixinha Mercari: com ela fechada, o envio para a GOM espera a reabertura
  const CAIXINHA_FECHADA = mercariFechado(import.meta.env);
  function fazerPedido() {
    if (mercariFechado(import.meta.env)) { setMsg(`A caixinha Mercari fechou e volta no ${MERCARI_VOLTA_EM}.`); return; }
    try { sessionStorage.setItem(CHAVE_PEDIDO_DO_SET, s.id); } catch { setMsg("Seu navegador não deixou abrir o formulário do pedido. Libere o armazenamento do site e tente de novo."); return; }
    window.location.href = CAMINHO_MERCARI;
  }

  // Divulgar o set: no celular abre o compartilhar do aparelho; no computador copia o texto + link. O link abre o antiSETS já neste set.
  async function compartilhar() {
    const url = linkDoSet(window.location.origin, s.id), text = textoDeCompartilhar(s);
    setMsg(null); setCopiado(false);
    if (navigator.share) {
      try { await navigator.share({ title: s.nome, text, url }); return; } catch (e) { if (e?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); setCopiado(true); }
    catch { setMsg(`Não consegui copiar sozinho. Copie o link: ${url}`); }
  }

  function abrirAviso() {
    setNomeAviso(s.aviso?.nome || perfil?.nome || "");
    setFoneAviso(s.aviso ? telefoneBonito(s.aviso.whatsapp) : perfil?.whatsapp || "");
    setMsg(null); setAvisando(true);
  }

  async function enviarAviso(e) {
    e.preventDefault();
    if (salvandoAviso) return;
    const nome = nomeDoAviso(nomeAviso), fone = whatsappDoTexto(foneAviso);
    if (!nome) { setMsg(mensagemDoErro({ message: "nome_invalido" }, "aviso")); return; }
    if (!fone) { setMsg(mensagemDoErro({ message: "whatsapp_invalido" }, "aviso")); return; }
    setSalvandoAviso(true); setMsg(null);
    const { error } = await supabase.rpc("antisets_avisar", { p_set: s.id, p_nome: nome, p_whatsapp: fone });
    setSalvandoAviso(false);
    if (error) { setMsg(mensagemDoErro(error, "aviso")); onAtualizar(true); return; }
    const n = quemRecebe(s).length;
    setAvisando(false);
    onAviso(`Aviso enviado para ${n === 1 ? "1 pessoa" : `${n} pessoas`} ☆`);
    onAtualizar(true);
  }

  async function devolver() {
    if (!window.confirm(`Devolver o pedido do set “${s.nome}” para o responsável? Para ele conseguir enviar um pedido novo, o antigo precisa estar como recusado no painel do Mercari.`)) return;
    const { error } = await supabase.rpc("antisets_desfazer_envio", { p_set: s.id });
    if (error) { setMsg(mensagemDoErro(error)); onAtualizar(true); return; }
    onAviso("Pedido devolvido ao responsável.");
    onAtualizar(true);
  }

  async function mudarStatus(status, rotulo) {
    if (!window.confirm(`${rotulo} o set “${s.nome}”?`)) return;
    const { error } = await supabase.rpc("antisets_admin_status", { p_set: s.id, p_status: status });
    if (error) { setMsg(mensagemDoErro(error)); onAtualizar(true); return; }
    onAviso(status === "cancelado" ? "Set cancelado." : "Set encerrado.");
    if (status === "cancelado") onFechar();
    onAtualizar(true);
  }

  return (
    <Janela id="as-detalhe" titulo={s.nome} onFechar={onFechar}>
      <Capa s={s} grande />
      <p className="as-sub">Set de <b>{reais(s.total)}</b>{s.valor_jpy ? <> ({ienes(s.valor_jpy)} no anúncio + taxas)</> : null} · @{s.responsavel}{s.meu ? " (você)" : ""} · <a href={linkDoAnuncio(s.anuncio)} target="_blank" rel="noopener noreferrer" data-testid="as-anuncio">↗ ver anúncio no Mercari</a></p>

      {feito ? (
        <div className="as-ok" role="status" data-testid="as-feito">
          <h4>Claim registrado ♡</h4>
          <p>{feito.nomes.join(", ")} · {reais(feito.valor)}</p>
          <p>{feito.faltam ? `Ainda ${feito.faltam === 1 ? "falta 1 vaga" : `faltam ${feito.faltam} vagas`} para fechar.` : s.meu ? "Set completo! Agora é só enviar o pedido para a GOM e avisar quem reservou, aqui no set." : "Set completo! A responsável vai enviar o pedido para a GOM e avisar você de como pagar a sua parte."}</p>
          <button type="button" className="as-btn primario" onClick={onFechar}>Fechar</button>
        </div>
      ) : (
        <>
          {s.status === "completo" && (
            <p className={`as-aviso-set topo${s.enviado_gom_em ? " enviado" : ""}`} data-testid="as-completo">
              {s.enviado_gom_em ? `Pedido enviado para a GOM em ${dataCurta(s.enviado_gom_em)}. Aguardando a compra.`
                : s.meu ? "Set completo! Falta enviar o pedido para a GOM."
                  : "Set completo! Aguardando a responsável enviar o pedido para a GOM."}
            </p>
          )}
          {podeEnviarGom(s) && (
            <>
              <button type="button" className="as-btn primario largo" onClick={fazerPedido} disabled={CAIXINHA_FECHADA} data-testid="as-enviar-gom">{CAIXINHA_FECHADA ? `Caixinha fechada · volta no ${MERCARI_VOLTA_EM}` : "Enviar pedido para a GOM"}</button>
              <p className="as-nota" data-testid="as-enviar-nota">{CAIXINHA_FECHADA ? `A caixinha Mercari está pausada e volta no ${MERCARI_VOLTA_EM}. Seu set continua completo e guardado; o pedido para a GOM é enviado quando ela reabrir.` : "Abre o formulário do Mercari já preenchido (link, valor e foto) e com a etiqueta antiSETS. Você confere, anexa o comprovante e envia."}</p>
            </>
          )}
          {avisoParaMim(s) && (
            <div className="as-aviso-claim" role="status" data-testid="as-aviso-claim">
              <div className="as-kicker">Aviso da responsável · {dataCurta(s.aviso.em)}</div>
              <p>{mensagemDoAviso(s)} <a href={linkDoWhatsapp(s)} target="_blank" rel="noopener noreferrer" data-testid="as-aviso-link">Clique aqui</a> para chamar no WhatsApp.</p>
            </div>
          )}
          {podeAvisar(s) && !avisando && (
            <div className="as-aviso-dono" data-testid="as-aviso-dono">
              {s.aviso
                ? <p className="as-nota" data-testid="as-aviso-feito">Você avisou {quemRecebe(s).length === 1 ? "1 pessoa" : `${quemRecebe(s).length} pessoas`} em {dataCurta(s.aviso.em)}: “{mensagemDoAviso(s)}”</p>
                : <p className="as-nota">Avise quem reservou vaga neste set ({quemRecebe(s).map(q => `@${q}`).join(", ")}) de como pagar a parte de cada uma.</p>}
              <button type="button" className={s.aviso ? "as-btn" : "as-btn primario largo"} onClick={abrirAviso} data-testid="as-avisar">{s.aviso ? "Corrigir o aviso" : "Avisar quem deu claim"}</button>
            </div>
          )}
          {podeAvisar(s) && avisando && (
            <form className="as-form as-aviso-form" onSubmit={enviarAviso} data-testid="as-aviso-form">
              <div className="as-kicker">Aviso para quem deu claim</div>
              <label>Seu nome (como aparece no aviso)
                <input type="text" value={nomeAviso} maxLength={60} onChange={e => setNomeAviso(e.target.value)} autoComplete="name" data-testid="as-aviso-nome" />
              </label>
              <label>Seu WhatsApp (com DDD)
                <input type="tel" inputMode="tel" value={foneAviso} placeholder="(24) 99999-8888" onChange={e => setFoneAviso(e.target.value)} autoComplete="tel" data-testid="as-aviso-fone" />
              </label>
              <p className="as-aviso-previa" data-testid="as-aviso-previa">Seu antiSET fechou! Entre em contato com a responsável {nomeDoAviso(nomeAviso) || "…"} @{s.responsavel} no número {telefoneBonito(whatsappDoTexto(foneAviso)) || "…"} para fazer o pagamento da sua parte.</p>
              <p className="as-nota">Seu nome e seu WhatsApp ficam visíveis só para quem reservou vaga neste set ({quemRecebe(s).map(q => `@${q}`).join(", ")}) e para a GOM.</p>
              <div className="as-dono-btns">
                <button type="submit" className="as-btn primario" disabled={salvandoAviso} data-testid="as-aviso-enviar">{salvandoAviso ? "Enviando…" : "Enviar aviso"}</button>
                <button type="button" className="as-btn" onClick={() => { setAvisando(false); setMsg(null); }} data-testid="as-aviso-cancelar">Cancelar</button>
              </div>
            </form>
          )}
          <ul className="as-vagas" data-testid="as-vagas">
            {s.vagas.map(v => (
              <li key={v.ordem} data-ordem={v.ordem} className={v.minha ? "minha" : v.reservada ? "ocupada" : ""}>
                {!v.reservada && aberto ? (
                  <label>
                    <span className="as-vaga-nome">{icone(s, v.ordem)} {v.nome}</span>
                    <span className="as-vaga-dir">{reais(v.valor)} <input type="checkbox" checked={marcadas.includes(v.ordem)} onChange={() => alternar(v.ordem)} data-testid="as-escolher" aria-label={`Reservar ${v.nome}`} /></span>
                  </label>
                ) : (
                  <div>
                    <span className="as-vaga-nome">{icone(s, v.ordem)} {v.nome}</span>
                    <span className="as-vaga-dir">
                      {reais(v.valor)}{" "}
                      {v.minha ? <em>Seu claim ♡</em> : v.reservada ? <em className="outra" data-testid="as-reservado">{v.quem ? `@${v.quem}` : "Reservado"}</em> : <em className="outra">Livre</em>}
                      {v.minha && aberto && !(s.meu && soMinha) && <button type="button" className="as-link" onClick={() => desistir(v)} data-testid="as-desistir">desistir</button>}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="as-nota">Fretes e taxas à parte. A compra depende do fechamento e do estoque no Mercari.</p>
          {s.status === "encerrado" && <p className="as-aviso-set">Este set foi encerrado.</p>}
          {aberto && (
            <button type="button" className="as-btn primario largo" disabled={!marcadas.length || enviando} onClick={reservar} data-testid="as-confirmar">
              {enviando ? "Reservando…" : marcadas.length ? `Confirmar claim · ${reais(somaDasVagas(s, marcadas))}` : "Selecione uma vaga"}
            </button>
          )}
          <div aria-live="polite">
            {msg && <p className="as-erro" role="alert" data-testid="as-msg">{msg}</p>}
            {copiado && <p className="as-aviso-set" data-testid="as-copiado">Link copiado! Cole onde quiser ☆</p>}
          </div>

          {(s.meu || ehAdmin) && (
            <div className="as-dono" data-testid="as-dono">
              <div className="as-kicker">{s.meu && ehAdmin ? "Responsável e GOM" : s.meu ? "Você é a responsável por este set" : "Moderação"}</div>
              <div className="as-dono-btns">
                {(s.meu || ehAdmin) && aberto && <button type="button" className="as-btn" onClick={compartilhar} data-testid="as-compartilhar">Compartilhar set</button>}
                {s.meu && aberto && <button type="button" className="as-btn" onClick={() => onEditar(s)} data-testid="as-editar">Editar set</button>}
                {s.meu && !quemMora(s) && !s.enviado_gom_em && s.status !== "cancelado" && <button type="button" className="as-btn perigo" onClick={cancelar} data-testid="as-cancelar">Cancelar set</button>}
                {ehAdmin && s.status === "completo" && s.enviado_gom_em && <button type="button" className="as-btn" onClick={devolver} data-testid="as-devolver">Devolver ao responsável</button>}
                {ehAdmin && s.status !== "encerrado" && <button type="button" className="as-btn" onClick={() => mudarStatus("encerrado", "Encerrar")} data-testid="as-encerrar">Encerrar set</button>}
                {ehAdmin && !(s.meu && !quemMora(s) && !s.enviado_gom_em) && <button type="button" className="as-btn perigo" onClick={() => mudarStatus("cancelado", "Cancelar")} data-testid="as-admin-cancelar">Cancelar set</button>}
              </div>
              {s.meu && s.enviado_gom_em && !ehAdmin && <p className="as-nota">Pedido enviado: daqui para frente só a GOM mexe neste set.</p>}
              {ehAdmin && s.aviso && <p className="as-nota" data-testid="as-aviso-admin">Aviso da responsável enviado em {dataCurta(s.aviso.em)} ({s.aviso.nome}, {telefoneBonito(s.aviso.whatsapp)}).</p>}
              {s.meu && !s.enviado_gom_em && quemMora(s) && <p className="as-nota">Há vagas reservadas por outras pessoas: o link, o valor em ienes e essas vagas ficam travados, e o set só pode ser cancelado pela GOM.</p>}
            </div>
          )}
        </>
      )}
    </Janela>
  );
}

const linhaVazia = () => ({ nome: "", valor: "", meu: false, trava: false });
const cambioTexto = n => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

function FormularioDoSet({ editar, onFechar, onSalvo }) {
  const edit = !!editar;
  const travado = edit && quemMora(editar);
  const [tipo, setTipo] = useState(edit ? editar.tipo : "ot8");
  const [link, setLink] = useState(edit ? linkDoAnuncio(editar.anuncio) : "");
  const [nome, setNome] = useState(edit ? editar.nome : "");
  const [ienesTxt, setIenesTxt] = useState(edit && editar.valor_jpy ? String(editar.valor_jpy) : "");
  const [meuMembro, setMeuMembro] = useState("");
  const [tema, setTema] = useState(edit ? Number(editar.tema) || 0 : 1);
  const [linhas, setLinhas] = useState(() => (edit && editar.tipo === "variado"
    ? editar.vagas.map(v => ({ nome: v.nome, valor: textoDoValor(v.valor), meu: v.minha, trava: v.reservada && !v.minha }))
    : [linhaVazia(), linhaVazia()]));
  const [foto, setFoto] = useState({ id: null, estado: "", blob: null, url: "", manual: false });   // a foto que está pronta para subir (e de qual anúncio ela é)
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState(null);
  const arquivo = useRef(null);
  const enviada = useRef({ blob: null, caminho: "" });   // foto já subida (se o banco recusar o set, o novo clique não sobe outra cópia)

  const variado = tipo === "variado";
  const idLink = linkDoMercari(link)?.id || null;
  const mesmoLink = edit && idLink === editar.anuncio;
  const buscar = !!idLink && !(mesmoLink && !!editar.foto);   // com o link de sempre e a foto de sempre não há o que buscar
  const exigeFoto = !edit || !mesmoLink;                       // set novo, ou link trocado: a foto do novo anúncio é obrigatória
  const doLink = foto.id === idLink;
  const estadoFoto = !idLink ? "" : doLink ? foto.estado : buscar ? "buscando" : "";
  const fotoAtual = edit && mesmoLink && editar.foto ? urlDaFoto(editar.foto) : "";
  const quadro = doLink && foto.estado === "ok" ? foto.url : fotoAtual;

  // Foto sozinha: ao ter um link do Mercari válido, busca a 1ª foto do anúncio, reduz e deixa pronta (a joiner não precisa fazer nada).
  useEffect(() => {
    if (!idLink || !buscar) return undefined;
    let vivo = true;
    baixarFotoDoAnuncio(idLink)
      .then(img => (img ? reduzirImagem(img) : null))
      .catch(() => null)
      .then(blob => { if (vivo) setFoto({ id: idLink, estado: blob ? "ok" : "falhou", blob, url: blob ? URL.createObjectURL(blob) : "", manual: false }); });
    return () => { vivo = false; };
  }, [idLink, buscar]);
  useEffect(() => () => { if (foto.url) URL.revokeObjectURL(foto.url); }, [foto.url]);

  async function anexar(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !idLink) return;
    setMsg(null);
    try {
      const blob = await reduzirImagem(f);
      setFoto({ id: idLink, estado: "ok", blob, url: URL.createObjectURL(blob), manual: true });
    } catch (err) { setMsg(err?.message || "Não consegui abrir essa imagem. Tente outra foto."); }
  }

  const r = useMemo(() => conferirSet({
    tipo, nome, link, ienes: ienesTxt, linhas, meuMembro, editando: edit, exigeFoto, foto: estadoFoto,
    totalAtual: edit ? editar.total : 0, jpyAtual: edit ? editar.valor_jpy : 0, cambioAtual: edit ? editar.cambio : 0,
  }), [tipo, nome, link, ienesTxt, linhas, meuMembro, edit, exigeFoto, estadoFoto, editar]);
  const totalC = r.total;
  const resumo = r.erro || (variado
    ? `✓ Total conferido · ${reais(totalC)} · ${linhas.filter(l => !l.meu && !l.trava).length} vaga(s) livre(s)`
    : edit ? `✓ ${MEMBROS.length} membros · ${reais(totalC)} no total`
      : `${MEMBROS.length} membros · ${totalC % 8 === 0 ? `${reais(totalC / 8)} por membro` : `de ${reais(Math.floor(totalC / 8))} a ${reais(Math.floor(totalC / 8) + 1)} por membro`}`);

  const mudaLinha = (i, campo, v) => { setMsg(null); setLinhas(l => l.map((x, j) => (j === i ? { ...x, [campo]: v } : x))); };
  const tiraLinha = i => setLinhas(l => l.filter((_, j) => j !== i));
  function dividir() {
    if (!totalC) return;
    const livres = linhas.map((l, i) => (l.trava ? -1 : i)).filter(i => i >= 0);
    const fixo = linhas.reduce((a, l) => a + (l.trava ? centavosDoTexto(l.valor) || 0 : 0), 0);
    const partes = dividirIgual(Math.max(0, totalC - fixo), livres.length);
    setLinhas(l => l.map((x, i) => (livres.includes(i) ? { ...x, valor: textoDoValor(partes[livres.indexOf(i)]) } : x)));
  }

  async function enviar(e) {
    e.preventDefault();
    if (enviando || r.erro) return;
    setEnviando(true); setMsg(null);
    let caminho = null;
    if (doLink && foto.estado === "ok" && foto.blob) {
      try {
        if (enviada.current.blob !== foto.blob) enviada.current = { blob: foto.blob, caminho: await enviarFotoDoSet(foto.blob) };
        caminho = enviada.current.caminho;
      } catch {
        setEnviando(false); setMsg("Não consegui enviar a foto agora. Confira a internet e tente de novo."); return;
      }
    }
    const vagas = variado ? r.vagas : null;
    const { error } = edit
      ? await supabase.rpc("antisets_editar", { p_set: editar.id, p_nome: nome, p_anuncio: r.anuncio, p_tema: tema, p_total_centavos: r.total, p_vagas: vagas, p_valor_jpy: r.jpy, p_cambio: r.cambio, p_foto: caminho })
      : await supabase.rpc("antisets_criar", { p_nome: nome, p_anuncio: r.anuncio, p_tipo: tipo, p_total_centavos: r.total, p_vagas: vagas, p_minhas: r.minhas, p_tema: tema, p_valor_jpy: r.jpy, p_cambio: r.cambio, p_foto: caminho });
    setEnviando(false);
    if (error) { setMsg(mensagemDoErro(error)); return; }
    onSalvo(edit);
  }

  const aviso = { buscando: "Buscando a foto do anúncio no Mercari…", falhou: "Não consegui puxar a foto sozinha. Anexe a foto do anúncio.", ok: foto.manual ? "Foto anexada ☆" : "Foto puxada do anúncio ☆" }[estadoFoto]
    || (fotoAtual ? "Esta é a foto atual do set." : idLink ? "" : "Cole o link e a foto aparece sozinha.");

  return (
    <Janela id="as-form" titulo={edit ? "Editar set ☆" : "Criar set ☆"} onFechar={onFechar}>
      {!edit && (
        <div className="as-troca" role="group" aria-label="Tipo de set">
          <button type="button" className={!variado ? "on" : ""} aria-pressed={!variado} onClick={() => { setTipo("ot8"); setMsg(null); }} data-testid="as-tipo-ot8">Set OT8</button>
          <button type="button" className={variado ? "on" : ""} aria-pressed={variado} onClick={() => { setTipo("variado"); setMsg(null); }} data-testid="as-tipo-variado">Set variado</button>
        </div>
      )}
      <form className="as-form" onSubmit={enviar} noValidate data-testid="as-formulario">
        <label htmlFor="as-link">Link do Mercari JP</label>
        <input id="as-link" type="url" inputMode="url" autoCapitalize="none" spellCheck={false} value={link} disabled={travado} onChange={e => { setLink(e.target.value); setMsg(null); }}
          placeholder="https://jp.mercari.com/item/m…" data-testid="as-f-link" />

        <div className="as-foto" data-testid="as-f-foto" data-estado={estadoFoto || (fotoAtual ? "atual" : "")}>
          <div className="as-foto-quadro">
            {quadro ? <img src={quadro} alt="Foto do anúncio" data-testid="as-f-foto-img" /> : <span aria-hidden="true">{estadoFoto === "buscando" ? "…" : "☆"}</span>}
          </div>
          <div className="as-foto-info">
            <b>Foto do anúncio</b>
            {aviso && <p role="status" data-testid="as-f-foto-msg">{aviso}</p>}
            {idLink && (
              <>
                <button type="button" className="as-btn" onClick={() => arquivo.current?.click()} data-testid="as-f-foto-anexar">{quadro ? "Trocar a foto" : "Anexar a foto"}</button>
                <input ref={arquivo} type="file" accept="image/*" hidden onChange={anexar} data-testid="as-f-foto-arquivo" />
              </>
            )}
          </div>
        </div>

        <label htmlFor="as-nome">Nome do set</label>
        <input id="as-nome" maxLength={LIMITES.nomeMax} value={nome} onChange={e => { setNome(e.target.value); setMsg(null); }} placeholder="Ex.: HOP · Soundwave" data-testid="as-f-nome" />
        <label htmlFor="as-ienes">Valor do anúncio em ienes (¥)</label>
        <input id="as-ienes" inputMode="numeric" autoComplete="off" value={ienesTxt} disabled={travado} onChange={e => { setIenesTxt(e.target.value); setMsg(null); }} placeholder="1000" data-testid="as-f-ienes" />
        <p className="as-nota as-nota-ienes">Digite o preço do anúncio em ienes, como aparece no Mercari. O site converte igual à calculadora da Caixinha (R$ 1 = ¥ {cambioTexto(CAMBIO_IENES_POR_REAL)}) e esse é o valor total do set.{edit && !editar.valor_jpy ? ` Este set foi criado antes da conversão em ienes: deixe vazio para manter ${reais(editar.total)} ou digite os ienes para recalcular.` : ""}</p>
        {r.conta && (
          <div className="as-conta" data-testid="as-conta">
            <div><span>valor do item</span><b>{ienes(r.conta.jpy)}</b></div>
            <div><span>taxa por link</span><b>¥ 100</b></div>
            <div><span>taxa de serviço 8%</span><b>{ienes(r.conta.servico)}</b></div>
            <div><span>total em iene</span><b>{ienes(r.conta.totalIenes)}</b></div>
            <div><span>câmbio aplicado</span><b>R$ {(1 / r.conta.cambio).toFixed(5).replace(".", ",")}</b></div>
            <div className="tot"><span>total do set</span><b data-testid="as-conta-total">{reais(r.conta.centavos)}</b></div>
          </div>
        )}

        {!variado && !edit && (
          <>
            <label htmlFor="as-meu">Seu claim</label>
            <select id="as-meu" value={meuMembro} onChange={e => setMeuMembro(e.target.value)} data-testid="as-f-meu">
              <option value="">Escolha o membro</option>
              {MEMBROS.map((m, i) => <option key={m} value={i}>{m}</option>)}
            </select>
          </>
        )}

        {variado && (
          <div className="as-linhas" data-testid="as-linhas">
            <p className="as-nota">{edit ? "Mude o nome e o valor das vagas livres e das suas. As reservadas por outras pessoas ficam travadas." : "Uma linha por vaga, em reais. A soma precisa fechar o total do set."}</p>
            <div className={`as-linha-form cab${edit ? " sem-meu" : ""}`}><b>Item ou lote</b><b>Valor (R$)</b>{!edit && <b>Meu</b>}<span /></div>
            {linhas.map((l, i) => (
              <div key={i} className={`as-linha-form${edit ? " sem-meu" : ""}`} data-testid="as-linha">
                <input aria-label={`Item da linha ${i + 1}`} maxLength={LIMITES.nomeMax} value={l.nome} disabled={l.trava} onChange={e => mudaLinha(i, "nome", e.target.value)}
                  placeholder={i ? "Ex.: Han + Felix" : "Ex.: Lee Know A"} data-testid="as-l-nome" />
                <input aria-label={`Valor da linha ${i + 1}`} inputMode="decimal" value={l.valor} disabled={l.trava} onChange={e => mudaLinha(i, "valor", e.target.value)} placeholder="0,00" data-testid="as-l-valor" />
                {!edit && <input type="checkbox" aria-label={`A linha ${i + 1} é minha`} checked={l.meu} onChange={e => mudaLinha(i, "meu", e.target.checked)} data-testid="as-l-meu" />}
                {edit ? <span className="as-trava" title={l.trava ? "Reservada por outra pessoa" : ""}>{l.trava ? "🔒" : ""}</span>
                  : <button type="button" aria-label={`Remover a linha ${i + 1}`} disabled={linhas.length <= LIMITES.vagasMin} onClick={() => tiraLinha(i)} data-testid="as-l-remover">×</button>}
              </div>
            ))}
            <div className="as-linha-btns">
              {!edit && <button type="button" className="as-btn" disabled={linhas.length >= LIMITES.vagasMax} onClick={() => setLinhas(l => [...l, linhaVazia()])} data-testid="as-l-add">＋ Adicionar linha</button>}
              <button type="button" className="as-btn" onClick={dividir} data-testid="as-l-dividir">Dividir igual</button>
            </div>
          </div>
        )}

        <fieldset className="as-temas">
          <legend>Cor do card</legend>
          <div>
            {TEMAS.map(t => (
              <label key={t.id} className={tema === t.id ? "sel" : ""} style={{ "--fundo": t.fundo }} title={t.nome}>
                <input type="radio" name="as-tema" checked={tema === t.id} onChange={() => setTema(t.id)} data-testid="as-f-tema" />
                <span className="as-sr">{t.nome}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="as-calc" aria-live="polite" data-testid="as-calc">{resumo}</div>
        {edit && travado && <p className="as-nota">Como já há vagas reservadas, o link e o valor em ienes não mudam. Nome, cor, foto e as vagas livres ainda podem mudar.</p>}
        {!edit && <p className="as-nota">Você fica com a(s) vaga(s) que marcar e as outras vão para a comunidade. Depois de criado, só você edita este set.</p>}
        <div aria-live="polite">{msg && <p className="as-erro" role="alert" data-testid="as-f-msg">{msg}</p>}</div>
        <button type="submit" className="as-btn primario largo" disabled={enviando || !!r.erro} data-testid="as-f-enviar">{enviando ? "Salvando…" : edit ? "Salvar alterações" : "Publicar set"}</button>
      </form>
    </Janela>
  );
}

// antiSETS: sets do Mercari JP divididos entre as joiners. Quem cria é a responsável e só ela edita; a lista vem sempre do banco
// (ao abrir, ao voltar para a aba e a cada 2 minutos). Quem é a pessoa, o que é "seu" e o que ela pode fazer é decidido pelo banco (login):
// a tela só mostra os botões que o banco aceitaria (Editar/Cancelar só para a responsável, moderação só para a administradora).
export function AntiSetsPage({ cabecalho, ehAdmin = false, perfil = null }) {
  const [sets, setSets] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erroMural, setErroMural] = useState(false);
  const [aba, setAba] = useState("mural");
  const [busca, setBusca] = useState("");
  const [membro, setMembro] = useState("");
  const [ultimas, setUltimas] = useState(false);
  const [aberto, setAberto] = useState(null);           // id do set aberto no detalhe
  const [form, setForm] = useState(null);               // null | { editar: set | null }
  const [aviso, setAviso] = useState(null);
  const pedido = useRef(0);
  const jaCarregou = useRef(false);
  const linkTratado = useRef(false);   // o ?set= da barra de endereço vale só na primeira carga

  function carregar(silencioso = false) {
    const n = ++pedido.current;   // só vale a resposta mais recente (a antiga não sobrescreve a nova)
    return supabase.rpc("antisets_mural").then(({ data, error }) => {
      if (n !== pedido.current) return;
      if (error) { if (!silencioso || !jaCarregou.current) setErroMural(true); }
      else {
        jaCarregou.current = true; const lista = listaDeSets(data); setSets(lista); setErroMural(false);
        if (!linkTratado.current) {   // veio de um link compartilhado: abre o set (ou explica que ele não está mais no mural)
          linkTratado.current = true;
          const id = idDoLinkDoSet(window.location.search);
          if (id) { if (lista.some(x => x.id === id)) setAberto(id); else setAviso({ tipo: "erro", txt: "Esse set não está mais no mural (foi encerrado ou cancelado)." }); }
        }
      }
      setCarregando(false);
    });
  }

  useEffect(() => {
    carregar();
    const volta = () => { if (document.visibilityState === "visible") carregar(true); };
    document.addEventListener("visibilitychange", volta);
    window.addEventListener("focus", volta);
    const relogio = setInterval(volta, 120000);
    return () => { document.removeEventListener("visibilitychange", volta); window.removeEventListener("focus", volta); clearInterval(relogio); };
  }, []);

  useEffect(() => { if (!aviso) return undefined; const t = setTimeout(() => setAviso(null), 6000); return () => clearTimeout(t); }, [aviso]);

  const visiveis = useMemo(() => filtrarSets(sets, { aba, busca, membro, ultimas }), [sets, aba, busca, membro, ultimas]);
  const avisosParaMim = useMemo(() => sets.filter(avisoParaMim), [sets]);
  const aberto_ = aberto ? sets.find(s => s.id === aberto) : null;

  async function favoritar(s) {
    const novo = !s.favorito;
    setSets(l => l.map(x => (x.id === s.id ? { ...x, favorito: novo } : x)));
    const { error } = await supabase.rpc("antisets_favoritar", { p_set: s.id, p_ligado: novo });
    if (error) { setSets(l => l.map(x => (x.id === s.id ? { ...x, favorito: !novo } : x))); setAviso({ tipo: "erro", txt: mensagemDoErro(error) }); }
  }

  function trocarAba(id) { setAba(id); setUltimas(false); setBusca(""); setMembro(""); }
  const titulo = ({ mural: "Explorar sets", meus: "Meus sets", favoritos: "Favoritos" })[aba];

  return (
    <>
      {cabecalho}
      <div className="nc as">
        <div className="nc-wrap">
          <a className="as-voltar" href="/mercari">← CAIXINHA MERCARI</a>

          <div className="as-faixa">
            <div className="mc-top">
              <div>
                <h1 className="mc-title" id="as-titulo">Anti<span>SETS</span></h1>
                <div className="mc-sub" data-testid="as-subtitulo">Espaço colaborativo para fechar sets mercari entre antijoiners!</div>
              </div>
              <button type="button" className="as-btn criar" onClick={() => setForm({ editar: null })} data-testid="as-criar">＋ Criar set</button>
            </div>

            <nav className="mc-tab-bar" aria-label="Seções do antiSETS">
              {ABAS.map(([id, nome]) => (
                <button key={id} type="button" className={`mc-tab-btn${aba === id ? " active" : ""}`} aria-pressed={aba === id} onClick={() => trocarAba(id)} data-testid={`as-aba-${id}`}>{nome}</button>
              ))}
            </nav>

            <div className="mc-main as-main">
              {avisosParaMim.length > 0 && (
                <ul className="as-avisos" data-testid="as-avisos" aria-label="Avisos das responsáveis">
                  {avisosParaMim.map(s => (
                    <li key={s.id} data-set={s.id}>
                      <div className="as-kicker">{s.nome}</div>
                      <p>{mensagemDoAviso(s)} <a href={linkDoWhatsapp(s)} target="_blank" rel="noopener noreferrer" data-testid="as-avisos-link">Clique aqui</a> · <button type="button" className="as-link" onClick={() => setAberto(s.id)}>ver o set</button></p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="as-filtros">
                <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar set ou membro" aria-label="Buscar set ou membro" data-testid="as-busca" />
                <select value={membro} onChange={e => setMembro(e.target.value)} aria-label="Filtrar por membro" data-testid="as-membro">
                  <option value="">Todos os membros</option>
                  {MEMBROS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <button type="button" className={`as-btn${ultimas ? " on" : ""}`} aria-pressed={ultimas} onClick={() => setUltimas(v => !v)} data-testid="as-ultimas">Últimas vagas</button>
              </div>

              <div className="mc-sec" data-testid="as-titulo-lista">{titulo} ({visiveis.length})</div>

              <div aria-live="polite">{aviso && <p className={`as-aviso ${aviso.tipo || "ok"}`} data-testid="as-aviso">{aviso.txt}</p>}</div>

              {erroMural ? (
                <p className="as-vazio" data-testid="as-erro-mural">Não consegui carregar os sets agora. <button type="button" className="as-link" onClick={() => { setErroMural(false); setCarregando(true); carregar(); }}>Tentar de novo</button></p>
              ) : carregando ? (
                <p className="as-vazio">Carregando os sets…</p>
              ) : visiveis.length === 0 ? (
                <p className="as-vazio" data-testid="as-vazio">
                  {aba === "meus" ? "Você ainda não criou nem reservou nenhum set." : aba === "favoritos" ? "Nenhum favorito ainda: toque no ♡ de um set." : sets.length ? "Nenhum set com esses filtros." : "Ainda não há sets no mural. Crie o primeiro!"} ♡
                </p>
              ) : (
                <ul className="as-grade" data-testid="as-grade">
                  {visiveis.map(s => <CartaoDoSet key={s.id} s={s} onAbrir={x => setAberto(x.id)} onFavoritar={favoritar} />)}
                </ul>
              )}
            </div>
          </div>

          <footer className="nc-rodape">
            ANTICEG ☆ MERCARI JAPÃO · Fretes e taxas à parte. A compra depende do fechamento e do estoque no Mercari. · <a href="/mercari" style={{ color: "inherit" }}>VOLTAR</a>
          </footer>
        </div>
      </div>

      {aberto_ && <DetalheDoSet s={aberto_} ehAdmin={ehAdmin} perfil={perfil} onFechar={() => setAberto(null)} onAtualizar={carregar} onEditar={s => { setAberto(null); setForm({ editar: s }); }} onAviso={txt => setAviso({ tipo: "ok", txt })} />}
      {form && (
        <FormularioDoSet editar={form.editar} onFechar={() => setForm(null)}
          onSalvo={edit => { setForm(null); setAviso({ tipo: "ok", txt: edit ? "Set atualizado ☆" : "Set publicado no mural ♡" }); if (!edit) trocarAba("meus"); carregar(true); }} />
      )}
    </>
  );
}
