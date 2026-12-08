import { useEffect, useRef, useState } from "react";
import supabase from "./supabase.js";
import { criarPedidoLoja } from "./joinerAuth.js";
import { enviarComprovante as enviarArquivoSeguro } from "./comprovantes.js";
import { Mini } from "./PersonalShop.jsx";
import { reduzirImagem } from "./reduzirImagem.js";
import { janelaDeEnvio, montarPedido, tamanhoEmBytes } from "./personalShopDados.js";
import {
  POCAMARKET_CFG, MEMBROS_SKZ, LIMITES_PC, QTD_MAX_PC,
  photocardVazio, validarPhotocard, photocardParaPedido, tituloDoPhotocard, won, precoEmWon,
} from "./pocamarketDados.js";

const mono = "'DM Mono',monospace";

// ── Formulário POCAMARKET · COREIA ──────────────────────────────────────────────────────────────────────────────────────
// Mesmo caminho do Personal Shopper (fotos pelo envio autorizado, pedido pela função pedido_loja_criar), com campos de photocard.
// `agora` só existe para os testes poderem simular a data; no site fica sempre a hora real.
// `cabecalho` = a barra do topo e as abas do painel (CabecalhoSite), montada pelo App com o usuário logado (igual à /na-coreia).
export function PocamarketFormPage({ cfg = POCAMARKET_CFG, agora, cabecalho }) {
  const janela = janelaDeEnvio(agora || new Date(), cfg);
  const [claim]                       = useState(() => { try { return JSON.parse(localStorage.getItem("anticeg_user_v2"))?.cog || ""; } catch { return ""; } });
  const [logado]                      = useState(() => !!claim);
  const [nome,        setNome]        = useState("");
  const [email,       setEmail]       = useState("");
  const [social,      setSocial]      = useState("");
  const [editando,    setEditando]    = useState(false);
  const [cadastroCompleto, setCadastroCompleto] = useState(false);
  const [socialDoCadastro, setSocialDoCadastro] = useState(false);
  const [cards,       setCards]       = useState([]);
  const [ciente1,     setCiente1]     = useState(false);
  const [ciente2,     setCiente2]     = useState(false);
  const [status,      setStatus]      = useState("idle");   // idle | enviando | sucesso
  const [progresso,   setProgresso]   = useState("");
  const [erro,        setErro]        = useState("");
  const [erroCard,    setErroCard]    = useState({});       // { [uid]: mensagem }
  const [pedidoId,    setPedidoId]    = useState(null);
  const idPedido = useRef(crypto.randomUUID());             // o mesmo id nas novas tentativas: a solicitação não duplica
  const contador = useRef(0);

  // quem está logada tem nome, e-mail e @ vindos do cadastro (podem ser corrigidos com "Editar", só para este envio)
  useEffect(() => {
    if (!claim) return;
    supabase.from("joiners").select("nome,nome_site,twitter,email").eq("cog", claim).single()
      .then(({ data: j }) => {
        const nomeCad = (j?.nome || j?.nome_site || "").trim();
        if (nomeCad)    setNome(nomeCad);
        if (j?.email)   setEmail(j.email);
        if (j?.twitter) setSocial(j.twitter);
        setCadastroCompleto(!!nomeCad && !!j?.email?.trim());
        setSocialDoCadastro(!!j?.twitter?.trim());
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só no primeiro carregamento
  }, []);

  // fotos escolhidas e ainda não enviadas se perdem ao recarregar: avisa antes de sair
  useEffect(() => {
    if (!cards.length || status === "sucesso") return undefined;
    const aviso = e => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [cards.length, status]);

  // libera as prévias da memória ao sair da página
  const previas = useRef([]);
  useEffect(() => { previas.current = cards.map(p => p.previewUrl).filter(Boolean); }, [cards]);
  useEffect(() => () => previas.current.forEach(u => URL.revokeObjectURL(u)), []);

  const mudar = (uid, campos) => setCards(ps => ps.map(p => (p.uid === uid ? { ...p, ...campos } : p)));
  const adicionar = () => setCards(ps => (ps.length >= cfg.maxItens ? ps : [...ps, photocardVazio(++contador.current)]));
  const remover = uid => setCards(ps => {
    const p = ps.find(x => x.uid === uid);
    if (p?.previewUrl) URL.revokeObjectURL(p.previewUrl);
    return ps.filter(x => x.uid !== uid);
  });

  async function escolherFoto(uid, arquivo) {
    if (!arquivo) return;
    setErroCard(m => ({ ...m, [uid]: "" }));
    try {
      const blob = await reduzirImagem(arquivo);
      const url = URL.createObjectURL(blob);
      setCards(ps => ps.map(p => {
        if (p.uid !== uid) return p;
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        return { ...p, foto: blob, previewUrl: url, fotoUrl: null, fotoId: crypto.randomUUID() };
      }));
    } catch (e) {
      setErroCard(m => ({ ...m, [uid]: e.message }));
    }
  }

  function salvar(p) {
    const msg = validarPhotocard(p);
    if (msg) { setErroCard(m => ({ ...m, [p.uid]: msg })); return; }
    setErroCard(m => ({ ...m, [p.uid]: "" }));
    mudar(p.uid, { salvo: true });
  }

  async function enviar(e) {
    e.preventDefault();
    if (janela !== "aberto" || status === "enviando") return;
    if (!cards.length) { setErro("Adicione ao menos um photocard."); return; }
    if (cards.some(p => !p.salvo)) { setErro("Salve ou exclua todos os photocards antes de enviar."); return; }
    if (!nome.trim() || !email.trim() || !social.trim()) { setErro("Preencha nome, @ e e-mail."); return; }
    if (!ciente1 || !ciente2) { setErro("Confirme as duas declarações para enviar."); return; }
    setStatus("enviando"); setErro("");

    // 1) as fotos (a que já subiu numa tentativa anterior não sobe de novo)
    const feitos = [];
    for (let i = 0; i < cards.length; i++) {
      const p = cards[i];
      let url = p.fotoUrl;
      if (!url) {
        setProgresso(`Enviando fotos ${i + 1}/${cards.length}…`);
        const path = `${cfg.pasta}/${p.fotoId}.jpg`;
        const { error: upErr } = await enviarArquivoSeguro("comprovantes", path, p.foto, { upsert: false });
        if (upErr && !/already exists|duplicate/i.test(upErr.message || "")) { setStatus("idle"); setProgresso(""); setErro(`Erro ao enviar a foto do photocard ${i + 1}: ${upErr.message}`); return; }
        url = supabase.storage.from("comprovantes").getPublicUrl(path).data.publicUrl;
        mudar(p.uid, { fotoUrl: url });
      }
      feitos.push(photocardParaPedido(p, i + 1, url));
    }

    // 2) a solicitação
    const pedido = montarPedido({ id: idPedido.current, nome, email, social, itens: feitos });
    if (tamanhoEmBytes(pedido) > cfg.maxBytes) { setStatus("idle"); setProgresso(""); setErro("A solicitação ficou grande demais. Encurte os textos ou remova alguns photocards."); return; }
    setProgresso("Registrando sua solicitação…");
    const { error } = await criarPedidoLoja(cfg.tabela, pedido);
    setProgresso("");
    if (error) { setStatus("idle"); setErro(`${error.message || "Erro ao enviar."} Se você já tentou enviar antes, confira em "Meus forms" antes de tentar de novo.`); return; }
    setPedidoId(idPedido.current.slice(0, 8));
    setStatus("sucesso");
  }

  // ── estilos (mesma identidade do Personal Shopper) ──
  const inputStyle = { width: "100%", background: "rgba(245,240,232,.06)", border: "1px solid rgba(245,240,232,.12)", borderRadius: 8, padding: "10px 14px", color: "var(--offwhite)", fontFamily: mono, fontSize: 13, outline: "none", boxSizing: "border-box" };
  const labelStyle = { fontFamily: mono, fontSize: 10, letterSpacing: "1.5px", color: "rgba(245,240,232,.4)", textTransform: "uppercase", marginBottom: 6, display: "block" };
  const campo = trava => trava ? { ...inputStyle, background: "rgba(245,240,232,.03)", color: "rgba(245,240,232,.7)", cursor: "default" } : inputStyle;
  const caixa = { background: "rgba(245,240,232,.04)", border: "1px solid rgba(245,240,232,.1)", borderRadius: 10, padding: "14px 16px", fontSize: 12, color: "rgba(245,240,232,.65)", lineHeight: 1.7 };
  const secao = { fontFamily: mono, fontSize: 10, letterSpacing: "2px", color: "var(--laranja)", marginBottom: 14 };
  const opcional = <span style={{ opacity: .6 }}>· opcional</span>;
  const travado = logado && cadastroCompleto && !editando && !!nome.trim() && !!email.trim();
  const aberto = janela === "aberto";
  const podeEnviar = aberto && status !== "enviando";
  const dia = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

  return (
    <>
    {cabecalho}
    <div style={{ minHeight: "100vh", background: "#131310", color: "var(--offwhite)", display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 16px 120px" }}>
      <div style={{ width: "100%", maxWidth: 560 }}>
        <a href="/na-coreia" style={{ display: "inline-block", marginBottom: 16, fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.45)", textDecoration: "none", letterSpacing: "1px" }}>← NA COREIA</a>
        <div style={{ marginBottom: 28, textAlign: "center" }}>
          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "4px", color: "rgba(245,240,232,.3)", marginBottom: 8 }}>ANTICEG ☆ / SOUTH KOREA</div>
          <div style={{ fontSize: "clamp(26px,7vw,38px)", fontWeight: 900, letterSpacing: "-1px", lineHeight: 1.1 }}>{cfg.titulo} ☆</div>
          <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.5)", marginTop: 6 }}>{cfg.sub}</div>
          <div style={{ marginTop: 10, fontFamily: mono, fontSize: 10, color: "rgba(255,92,26,.7)", letterSpacing: "1px" }}>SOLICITAÇÕES {cfg.periodo}</div>
        </div>

        {janela === "embreve" && (
          <div style={{ background: "rgba(255,209,102,.1)", border: "1px solid rgba(255,209,102,.4)", borderRadius: 10, padding: "12px 16px", marginBottom: 20, textAlign: "center", fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: "1px", color: "#FFD166" }}>
            ⚠ EM BREVE — o formulário abre em {dia(cfg.abre)} e ainda não aceita envios
          </div>
        )}

        <div style={{ ...caixa, marginBottom: 14 }}>
          <div style={secao}>COMO FUNCIONA?</div>
          <div><strong>1.</strong> Informe os photocards que você deseja, um por vez, com o print do anúncio ou uma foto do photocard.</div>
          <div><strong>2.</strong> Vamos validar as solicitações com os vendedores participantes dos eventos presenciais do Pocamarket.</div>
          <div><strong>3.</strong> As orientações e os prazos de pagamento serão informados após a validação das solicitações e a definição da programação de compras, no grupo de avisos e no nosso site.</div>
        </div>

        <div style={{ background: "rgba(255,92,26,.07)", border: "1px solid rgba(255,92,26,.2)", borderRadius: 10, padding: "14px 16px", marginBottom: 14, fontSize: 12, lineHeight: 1.7, color: "rgba(245,240,232,.7)" }}>
          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "2px", color: "var(--laranja)", marginBottom: 8 }}>⚠ IMPORTANTE</div>
          Esta modalidade é só para photocards dos <strong>vendedores participantes dos eventos presenciais do Pocamarket</strong>. O envio não garante a compra: depende da disponibilidade dos photocards e da participação dos vendedores nos eventos. Pode pedir photocards de outros artistas, não só do Stray Kids. <strong>Nenhum pagamento será solicitado neste formulário.</strong>
          <div style={{ marginTop: 8 }}>Este formulário é separado da wishlist do Personal Shopper: não é preciso repetir os photocards lá.</div>
        </div>

        <div style={{ ...caixa, marginBottom: 28 }}>
          <div style={secao}>ONDE PESQUISAR?</div>
          <div>Procure o photocard no <a href={cfg.site} target="_blank" rel="noopener noreferrer" style={{ color: "var(--lilas)", textUnderlineOffset: 3 }}>Pocamarket ↗</a> e tire um print do anúncio. Se o anúncio mostrar, anote também o vendedor, o preço e o link.</div>
          <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)", marginTop: 6 }}>Não é necessário comprar nada no site.</div>
        </div>

        {janela === "encerrado" ? (
          <div style={{ textAlign: "center", padding: "10px 0 28px" }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>🔒</div>
            <div style={{ fontFamily: mono, fontSize: 13, color: "rgba(245,240,232,.5)" }}>Solicitações encerradas em {cfg.periodo.split("— ")[1]}.</div>
          </div>
        ) : status === "sucesso" ? (
          <div style={{ textAlign: "center", padding: "30px 0" }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>🎉</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Solicitação enviada!</div>
            <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.5)", lineHeight: 1.7, marginBottom: 24 }}>
              Recebemos seus photocards. Vamos validar as solicitações com os vendedores participantes; as orientações e os prazos de pagamento serão informados depois, no grupo de avisos e no nosso site. Nenhum pagamento foi solicitado.
              {pedidoId && <div style={{ marginTop: 8, fontSize: 10, opacity: .5 }}>#{pedidoId}</div>}
            </div>
            {cfg.grupoWhatsapp && (
              <a href={cfg.grupoWhatsapp} target="_blank" rel="noopener noreferrer"
                style={{ display: "inline-block", padding: "12px 24px", borderRadius: 10, background: "rgba(37,211,102,.15)", border: "1px solid rgba(37,211,102,.35)", color: "#25d366", fontFamily: mono, fontSize: 12, fontWeight: 700, textDecoration: "none", letterSpacing: "0.5px" }}>
                Entrar no grupo de atualizações
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={enviar} noValidate>
            {/* 01 */}
            <div style={{ marginBottom: 28 }}>
              <div style={secao}>01 / SEUS DADOS</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {logado && (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)", lineHeight: 1.5 }}>
                      {travado ? "Dados do seu cadastro. Algo errado? Toque em Editar (vale só para este envio)." : "Editando os dados deste envio."}
                    </div>
                    {(travado || editando) && (
                      <button type="button" onClick={() => setEditando(v => !v)}
                        style={{ flexShrink: 0, padding: "6px 12px", borderRadius: 6, border: "1px solid rgba(245,240,232,.2)", background: "transparent", color: editando ? "var(--laranja)" : "rgba(245,240,232,.75)", fontFamily: mono, fontSize: 10, cursor: "pointer" }}>
                        {editando ? "Travar" : "✎ Editar"}
                      </button>
                    )}
                  </div>
                )}
                <div>
                  <label style={labelStyle} htmlFor="pm-nome">Nome completo</label>
                  <input id="pm-nome" style={campo(travado)} readOnly={travado} value={nome} onChange={e => setNome(e.target.value)} placeholder="Seu nome" autoComplete="name" />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="pm-social">@ cadastrado na antiCEG</label>
                  <input id="pm-social" style={campo(travado && socialDoCadastro)} readOnly={travado && socialDoCadastro} value={social} onChange={e => setSocial(e.target.value)} placeholder="@usuario" autoCapitalize="none" />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="pm-email">E-mail</label>
                  <input id="pm-email" style={campo(travado)} readOnly={travado} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" autoComplete="email" />
                </div>
              </div>
            </div>

            {/* 02 */}
            <div style={{ marginBottom: 28 }}>
              <div style={secao}>02 / SEUS PHOTOCARDS</div>
              <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)", lineHeight: 1.6, marginBottom: 14 }}>
                Adicione um photocard por vez. Apenas a foto é obrigatória; os demais detalhes ajudam a encontrar o photocard certo.
              </div>
              <datalist id="pm-membros">{MEMBROS_SKZ.map(m => <option key={m} value={m} />)}</datalist>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {cards.map((p, idx) => (
                  <div key={p.uid} data-testid="pm-photocard" style={{ background: "rgba(245,240,232,.03)", border: `1px solid ${p.salvo ? "rgba(255,92,26,.35)" : "rgba(245,240,232,.1)"}`, borderRadius: 12, padding: "12px 14px" }}>
                    {p.salvo ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <img src={p.previewUrl} alt={`Photocard ${idx + 1}`} style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "var(--laranja)" }}>PHOTOCARD {idx + 1} ✓</div>
                          <div style={{ fontSize: 13, fontWeight: 600, wordBreak: "break-word" }}>{tituloDoPhotocard(p)}</div>
                          <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.45)", marginTop: 2, wordBreak: "break-word" }}>
                            {[p.artista.trim(), p.vendedor.trim() && `vendedor: ${p.vendedor.trim()}`, p.preco.trim() && won(precoEmWon(p.preco))].filter(Boolean).join(" · ")}
                          </div>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
                          <Mini onClick={() => mudar(p.uid, { salvo: false })}>✎ Editar</Mini>
                          <Mini onClick={() => remover(p.uid)} cor="#ff6b6b">Excluir</Mini>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "var(--laranja)" }}>PHOTOCARD {idx + 1}</div>
                          <Mini onClick={() => remover(p.uid)} cor="#ff6b6b">Excluir</Mini>
                        </div>

                        <div>
                          <span style={labelStyle}>Print do anúncio ou foto do photocard (obrigatória)</span>
                          <input id={`pm-foto-${p.uid}`} type="file" accept="image/*" tabIndex={-1} aria-label={`Foto do photocard ${idx + 1}`}
                            onChange={ev => { escolherFoto(p.uid, ev.target.files[0]); ev.target.value = ""; }} style={{ display: "none" }} />
                          <button type="button" onClick={() => document.getElementById(`pm-foto-${p.uid}`).click()}
                            style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, minHeight: 84, padding: 10, borderRadius: 10, border: `1px dashed ${p.previewUrl ? "rgba(255,92,26,.5)" : "rgba(245,240,232,.25)"}`, background: "rgba(245,240,232,.03)", color: "rgba(245,240,232,.6)", fontFamily: mono, fontSize: 11, cursor: "pointer" }}>
                            {p.previewUrl
                              ? <><img src={p.previewUrl} alt="Prévia do photocard" style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover" }} /><span>trocar foto</span></>
                              : <span>+ escolher foto</span>}
                          </button>
                          <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.35)", marginTop: 6 }}>Uma imagem nítida, em que dê para ver qual é o photocard.</div>
                        </div>

                        <div style={{ display: "flex", gap: 12 }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <label style={labelStyle} htmlFor={`pm-artista-${p.uid}`}>Artista</label>
                            <input id={`pm-artista-${p.uid}`} style={inputStyle} maxLength={LIMITES_PC.artista} value={p.artista} onChange={ev => mudar(p.uid, { artista: ev.target.value })} />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <label style={labelStyle} htmlFor={`pm-membro-${p.uid}`}>Membro {opcional}</label>
                            <input id={`pm-membro-${p.uid}`} style={inputStyle} list="pm-membros" maxLength={LIMITES_PC.membro} placeholder="Ex.: Felix" value={p.membro} onChange={ev => mudar(p.uid, { membro: ev.target.value })} />
                          </div>
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`pm-album-${p.uid}`}>Álbum, versão ou evento {opcional}</label>
                          <input id={`pm-album-${p.uid}`} style={inputStyle} maxLength={LIMITES_PC.album} placeholder="Ex.: 5-STAR, POB Soundwave, fansign" value={p.album} onChange={ev => mudar(p.uid, { album: ev.target.value })} />
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`pm-vendedor-${p.uid}`}>Vendedor no Pocamarket {opcional}</label>
                          <input id={`pm-vendedor-${p.uid}`} style={inputStyle} maxLength={LIMITES_PC.vendedor} placeholder="Nome da loja/vendedor no anúncio" value={p.vendedor} onChange={ev => mudar(p.uid, { vendedor: ev.target.value })} />
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`pm-link-${p.uid}`}>Link do anúncio {opcional}</label>
                          <input id={`pm-link-${p.uid}`} style={inputStyle} type="text" inputMode="url" maxLength={LIMITES_PC.link} placeholder="https://" autoCapitalize="none" autoCorrect="off" value={p.link} onChange={ev => mudar(p.uid, { link: ev.target.value })} />
                        </div>
                        <div style={{ display: "flex", gap: 12 }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <label style={labelStyle} htmlFor={`pm-preco-${p.uid}`}>Preço no anúncio (₩) {opcional}</label>
                            <input id={`pm-preco-${p.uid}`} style={inputStyle} type="text" inputMode="numeric" placeholder="Ex.: 15000" value={p.preco} onChange={ev => mudar(p.uid, { preco: ev.target.value })} />
                          </div>
                          <div style={{ width: 96 }}>
                            <label style={labelStyle} htmlFor={`pm-qtd-${p.uid}`}>Qtd.</label>
                            <input id={`pm-qtd-${p.uid}`} style={inputStyle} type="number" inputMode="numeric" min={1} max={QTD_MAX_PC} value={p.qtd} onChange={ev => mudar(p.uid, { qtd: ev.target.value })} />
                          </div>
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`pm-info-${p.uid}`}>Observações {opcional}</label>
                          <textarea id={`pm-info-${p.uid}`} style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} maxLength={LIMITES_PC.info} placeholder="Ex.: aceito outra versão do mesmo membro" value={p.info} onChange={ev => mudar(p.uid, { info: ev.target.value })} />
                        </div>

                        {erroCard[p.uid] && <div role="alert" style={{ color: "#ff6b6b", fontFamily: mono, fontSize: 11 }}>{erroCard[p.uid]}</div>}
                        <button type="button" onClick={() => salvar(p)}
                          style={{ width: "100%", padding: "11px 0", borderRadius: 8, border: "1px solid rgba(255,92,26,.5)", background: "rgba(255,92,26,.12)", color: "var(--laranja)", fontFamily: mono, fontSize: 12, fontWeight: 700, letterSpacing: "1px", cursor: "pointer" }}>
                          SALVAR PHOTOCARD
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button type="button" onClick={adicionar} disabled={cards.length >= cfg.maxItens}
                style={{ width: "100%", marginTop: 10, padding: "12px 0", borderRadius: 10, border: "1px dashed rgba(245,240,232,.25)", background: "transparent", color: "rgba(245,240,232,.75)", fontFamily: mono, fontSize: 12, cursor: cards.length >= cfg.maxItens ? "not-allowed" : "pointer" }}>
                {cards.length === 0 ? "+ Adicionar photocard" : cards.length >= cfg.maxItens ? `Limite de ${cfg.maxItens} photocards` : "+ Adicionar outro photocard"}
              </button>
            </div>

            {/* 03 */}
            <div style={{ marginBottom: 24 }}>
              <div style={secao}>03 / CONFIRMAÇÃO</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12, lineHeight: 1.6, color: "rgba(245,240,232,.75)", cursor: "pointer" }}>
                  <input type="checkbox" checked={ciente1} onChange={e => setCiente1(e.target.checked)} style={{ marginTop: 3, accentColor: "var(--laranja)", flexShrink: 0 }} />
                  <span>Entendo que o envio não garante a compra: ela depende da disponibilidade dos photocards e da participação dos vendedores nos eventos presenciais do Pocamarket.</span>
                </label>
                <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12, lineHeight: 1.6, color: "rgba(245,240,232,.75)", cursor: "pointer" }}>
                  <input type="checkbox" checked={ciente2} onChange={e => setCiente2(e.target.checked)} style={{ marginTop: 3, accentColor: "var(--laranja)", flexShrink: 0 }} />
                  <span>Tenho interesse real nos photocards solicitados e vou acompanhar as orientações e os prazos de pagamento, informados após a validação das solicitações, no grupo de avisos e no nosso site.</span>
                </label>
              </div>
            </div>

            {erro && <div role="alert" style={{ color: "#ff6b6b", fontFamily: mono, fontSize: 11, marginBottom: 16, lineHeight: 1.6 }}>{erro}</div>}
            {progresso && <div role="status" style={{ color: "rgba(245,240,232,.6)", fontFamily: mono, fontSize: 11, marginBottom: 16 }}>{progresso}</div>}
            <button type="submit" disabled={!podeEnviar}
              style={{ width: "100%", padding: "14px 0", borderRadius: 10, background: podeEnviar ? "var(--laranja)" : "rgba(245,240,232,.1)", color: podeEnviar ? "#fff" : "rgba(245,240,232,.3)", fontFamily: mono, fontSize: 13, fontWeight: 700, border: "none", cursor: podeEnviar ? "pointer" : "not-allowed", letterSpacing: "1px" }}>
              {!aberto ? `ABRE EM ${dia(cfg.abre)}` : status === "enviando" ? "ENVIANDO..." : "ENVIAR SOLICITAÇÃO →"}
            </button>
            <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.3)", textAlign: "center", marginTop: 14 }}>Nenhum pagamento é solicitado neste formulário.</div>
          </form>
        )}
      </div>
    </div>
    </>
  );
}
