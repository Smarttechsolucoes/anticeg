import { useEffect, useRef, useState } from "react";
import supabase from "./supabase.js";
import { criarPedidoLoja } from "./joinerAuth.js";
import { enviarComprovante as enviarArquivoSeguro } from "./comprovantes.js";
import {
  PERSONAL_SHOP_CFG, CATEGORIAS, PESQUISA, LIMITES, QTD_MAX,
  janelaDeEnvio, produtoVazio, validarProduto, itemParaPedido, montarPedido, tamanhoEmBytes, tituloDoProduto,
} from "./personalShopDados.js";

const mono = "'DM Mono',monospace";

// ── Foto: reduz antes de enviar (celular gera 5–10 MB; a referência só precisa ser nítida) ──
const FOTO_MAX_ENTRADA = 25 * 1024 * 1024;
function abrirImagem(arquivo) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error("Não consegui abrir essa imagem. Tente outra foto (JPG ou PNG).")); };
    img.src = url;
  });
}
async function reduzirImagem(arquivo, lado = 1280, qualidade = 0.82) {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (arquivo.size > FOTO_MAX_ENTRADA) throw new Error("A imagem é muito grande (máximo 25 MB).");
  const img = await abrirImagem(arquivo);
  const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * escala));
  c.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);   // PNG com fundo transparente não vira preto no JPEG
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", qualidade));
  if (!blob) throw new Error("Não consegui preparar essa imagem. Tente outra foto.");
  return blob;
}

function Mini({ children, onClick, cor, desabilitado }) {
  return (
    <button type="button" onClick={onClick} disabled={desabilitado}
      style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid rgba(245,240,232,.2)", background: "transparent", color: cor || "rgba(245,240,232,.75)", fontFamily: mono, fontSize: 10, cursor: desabilitado ? "not-allowed" : "pointer" }}>
      {children}
    </button>
  );
}

// ── Formulário público ───────────────────────────────────────────────────────
// `agora` só existe para os testes poderem simular a data; no site fica sempre a hora real.
export function PersonalShopFormPage({ cfg = PERSONAL_SHOP_CFG, agora }) {
  const janela = janelaDeEnvio(agora || new Date(), cfg);
  const [claim]                       = useState(() => { try { return JSON.parse(localStorage.getItem("anticeg_user_v2"))?.cog || ""; } catch { return ""; } });
  const [logado]                      = useState(() => { try { return !!JSON.parse(localStorage.getItem("anticeg_user_v2"))?.cog; } catch { return false; } });
  const [nome,        setNome]        = useState("");
  const [email,       setEmail]       = useState("");
  const [social,      setSocial]      = useState("");
  const [editando,    setEditando]    = useState(false);
  const [cadastroCompleto, setCadastroCompleto] = useState(false);   // o cadastro já tem nome e e-mail
  const [socialDoCadastro, setSocialDoCadastro] = useState(false);   // o cadastro já tem o @
  const [produtos,    setProdutos]    = useState([]);
  const [ciente1,     setCiente1]     = useState(false);
  const [ciente2,     setCiente2]     = useState(false);
  const [status,      setStatus]      = useState("idle");   // idle | enviando | sucesso
  const [progresso,   setProgresso]   = useState("");
  const [erro,        setErro]        = useState("");
  const [erroProduto, setErroProduto] = useState({});       // { [uid]: mensagem }
  const [pedidoId,    setPedidoId]    = useState(null);
  const idPedido = useRef(crypto.randomUUID());             // o mesmo id nas novas tentativas: o pedido não duplica e as fotos já enviadas não sobem de novo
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
        // a trava vale pelo que veio do CADASTRO (não pelo que a pessoa digita): cadastro sem nome ou e-mail fica livre para preencher
        setCadastroCompleto(!!nomeCad && !!j?.email?.trim());
        setSocialDoCadastro(!!j?.twitter?.trim());
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só no primeiro carregamento
  }, []);

  // fotos escolhidas e ainda não enviadas se perdem ao recarregar: avisa antes de sair
  useEffect(() => {
    if (!produtos.length || status === "sucesso") return undefined;
    const aviso = e => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [produtos.length, status]);

  // libera as prévias da memória ao sair da página
  const previas = useRef([]);
  useEffect(() => { previas.current = produtos.map(p => p.previewUrl).filter(Boolean); }, [produtos]);
  useEffect(() => () => previas.current.forEach(u => URL.revokeObjectURL(u)), []);

  const mudar = (uid, campos) => setProdutos(ps => ps.map(p => (p.uid === uid ? { ...p, ...campos } : p)));
  const adicionar = () => setProdutos(ps => (ps.length >= cfg.maxItens ? ps : [...ps, produtoVazio(++contador.current)]));
  const remover = uid => setProdutos(ps => {
    const p = ps.find(x => x.uid === uid);
    if (p?.previewUrl) URL.revokeObjectURL(p.previewUrl);
    return ps.filter(x => x.uid !== uid);
  });

  async function escolherFoto(uid, arquivo) {
    if (!arquivo) return;
    setErroProduto(m => ({ ...m, [uid]: "" }));
    try {
      const blob = await reduzirImagem(arquivo);
      const url = URL.createObjectURL(blob);
      setProdutos(ps => ps.map(p => {
        if (p.uid !== uid) return p;
        if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
        return { ...p, foto: blob, previewUrl: url, fotoUrl: null, fotoId: crypto.randomUUID() };   // foto nova = arquivo novo no storage: a anterior (se já enviada) não vale mais
      }));
    } catch (e) {
      setErroProduto(m => ({ ...m, [uid]: e.message }));
    }
  }

  function salvar(p) {
    const msg = validarProduto(p);
    if (msg) { setErroProduto(m => ({ ...m, [p.uid]: msg })); return; }
    setErroProduto(m => ({ ...m, [p.uid]: "" }));
    mudar(p.uid, { salvo: true });
  }

  async function enviar(e) {
    e.preventDefault();
    if (janela !== "aberto" || status === "enviando") return;
    if (!produtos.length) { setErro("Adicione ao menos um produto à sua wishlist."); return; }
    if (produtos.some(p => !p.salvo)) { setErro("Salve ou exclua todos os produtos antes de enviar."); return; }
    if (!nome.trim() || !email.trim() || !social.trim()) { setErro("Preencha nome, @ e e-mail."); return; }
    if (!ciente1 || !ciente2) { setErro("Confirme as duas declarações para enviar."); return; }
    setStatus("enviando"); setErro("");

    // 1) as fotos (pelo envio autorizado pelo servidor, como os comprovantes). A que já subiu numa tentativa anterior não sobe de novo.
    const feitos = [];
    for (let i = 0; i < produtos.length; i++) {
      const p = produtos[i];
      let url = p.fotoUrl;
      if (!url) {
        setProgresso(`Enviando fotos ${i + 1}/${produtos.length}…`);
        const path = `${cfg.pasta}/${p.fotoId}.jpg`;   // mesma forma dos outros formulários (pasta/uuid.ext); cada foto tem seu uuid
        const { error: upErr } = await enviarArquivoSeguro("comprovantes", path, p.foto, { upsert: false });
        if (upErr && !/already exists|duplicate/i.test(upErr.message || "")) { setStatus("idle"); setProgresso(""); setErro(`Erro ao enviar a foto do produto ${i + 1}: ${upErr.message}`); return; }
        url = supabase.storage.from("comprovantes").getPublicUrl(path).data.publicUrl;
        mudar(p.uid, { fotoUrl: url });
      }
      feitos.push(itemParaPedido(p, i + 1, url));
    }

    // 2) o pedido
    const pedido = montarPedido({ id: idPedido.current, nome, email, social, itens: feitos });
    if (tamanhoEmBytes(pedido) > cfg.maxBytes) { setStatus("idle"); setProgresso(""); setErro("A wishlist ficou grande demais. Encurte os textos ou remova alguns produtos."); return; }
    setProgresso("Registrando sua wishlist…");
    const { error } = await criarPedidoLoja(cfg.tabela, pedido);
    setProgresso("");
    if (error) { setStatus("idle"); setErro(`${error.message || "Erro ao enviar."} Se você já tentou enviar antes, confira em "Meus forms" antes de tentar de novo.`); return; }
    setPedidoId(idPedido.current.slice(0, 8));
    setStatus("sucesso");
  }

  // ── estilos (mesma identidade dos outros formulários) ──
  const inputStyle = { width: "100%", background: "rgba(245,240,232,.06)", border: "1px solid rgba(245,240,232,.12)", borderRadius: 8, padding: "10px 14px", color: "var(--offwhite)", fontFamily: mono, fontSize: 13, outline: "none", boxSizing: "border-box" };
  const labelStyle = { fontFamily: mono, fontSize: 10, letterSpacing: "1.5px", color: "rgba(245,240,232,.4)", textTransform: "uppercase", marginBottom: 6, display: "block" };
  const campo = trava => trava ? { ...inputStyle, background: "rgba(245,240,232,.03)", color: "rgba(245,240,232,.7)", cursor: "default" } : inputStyle;
  const caixa = { background: "rgba(245,240,232,.04)", border: "1px solid rgba(245,240,232,.1)", borderRadius: 10, padding: "14px 16px", fontSize: 12, color: "rgba(245,240,232,.65)", lineHeight: 1.7 };
  const secao = { fontFamily: mono, fontSize: 10, letterSpacing: "2px", color: "var(--laranja)", marginBottom: 14 };
  const travado = logado && cadastroCompleto && !editando && !!nome.trim() && !!email.trim();
  const aberto = janela === "aberto";
  const podeEnviar = aberto && status !== "enviando";
  const dia = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

  return (
    <div style={{ minHeight: "100vh", background: "#131310", color: "var(--offwhite)", display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 16px 80px" }}>
      <div style={{ width: "100%", maxWidth: 560 }}>
        <a href="/na-coreia" style={{ display: "inline-block", marginBottom: 16, fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.45)", textDecoration: "none", letterSpacing: "1px" }}>← NA COREIA</a>
        <div style={{ marginBottom: 28, textAlign: "center" }}>
          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "4px", color: "rgba(245,240,232,.3)", marginBottom: 8 }}>ANTICEG ☆ / SOUTH KOREA</div>
          <div style={{ fontSize: "clamp(26px,7vw,38px)", fontWeight: 900, letterSpacing: "-1px", lineHeight: 1.1 }}>{cfg.titulo} ☆</div>
          <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.5)", marginTop: 6 }}>{cfg.sub}</div>
          <div style={{ marginTop: 10, fontFamily: mono, fontSize: 10, color: "rgba(255,92,26,.7)", letterSpacing: "1px" }}>WISHLIST {cfg.periodo}</div>
        </div>

        {janela === "embreve" && (
          <div style={{ background: "rgba(255,209,102,.1)", border: "1px solid rgba(255,209,102,.4)", borderRadius: 10, padding: "12px 16px", marginBottom: 20, textAlign: "center", fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: "1px", color: "#FFD166" }}>
            ⚠ EM BREVE — a wishlist abre em {dia(cfg.abre)} e ainda não aceita envios
          </div>
        )}

        <div style={{ ...caixa, marginBottom: 14 }}>
          <div style={secao}>COMO FUNCIONA?</div>
          <div><strong>1.</strong> Envie os itens que você realmente tem interesse em adquirir.</div>
          <div><strong>2.</strong> Avaliaremos disponibilidade, preço e viabilidade logística.</div>
          <div><strong>3.</strong> A programação de compras e os prazos de pagamento serão divulgados ainda em dezembro, no grupo de avisos da comunidade antiCEG e no nosso site.</div>
        </div>

        <div style={{ background: "rgba(255,92,26,.07)", border: "1px solid rgba(255,92,26,.2)", borderRadius: 10, padding: "14px 16px", marginBottom: 14, fontSize: 12, lineHeight: 1.7, color: "rgba(245,240,232,.7)" }}>
          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "2px", color: "var(--laranja)", marginBottom: 8 }}>⚠ IMPORTANTE</div>
          Este formulário funciona como uma <strong>pré-reserva</strong>, sujeita à disponibilidade dos produtos e à viabilidade logística. O envio não garante a compra. Preencha com responsabilidade, pois suas solicitações serão consideradas no planejamento das compras. <strong>Nenhum pagamento será solicitado neste formulário.</strong>
        </div>

        <div style={{ ...caixa, marginBottom: 28 }}>
          <div style={secao}>ONDE PESQUISAR?</div>
          <div style={{ marginBottom: 10 }}>Explore os catálogos coreanos para encontrar referências. Os preços e estoques online não garantem disponibilidade na loja física.</div>
          {PESQUISA.map(g => (
            <div key={g.grupo} style={{ marginBottom: 8 }}>
              <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "rgba(245,240,232,.4)", textTransform: "uppercase" }}>{g.grupo}</div>
              <div>
                {g.lojas.map(([n, u], i) => (
                  <span key={u}>{i > 0 && <span style={{ opacity: .35 }}> · </span>}<a href={u} target="_blank" rel="noopener noreferrer" style={{ color: "var(--lilas)", textUnderlineOffset: 3 }}>{n}</a></span>
                ))}
              </div>
            </div>
          ))}
          <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)", marginTop: 6 }}>Você pode pesquisar em outras lojas também. Não é necessário comprar nada nesses sites.</div>
        </div>

        {janela === "encerrado" ? (
          <div style={{ textAlign: "center", padding: "10px 0 28px" }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>🔒</div>
            <div style={{ fontFamily: mono, fontSize: 13, color: "rgba(245,240,232,.5)" }}>Wishlist encerrada em {cfg.periodo.split("— ")[1]}.</div>
          </div>
        ) : status === "sucesso" ? (
          <div style={{ textAlign: "center", padding: "30px 0" }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>🎉</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Wishlist enviada!</div>
            <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.5)", lineHeight: 1.7, marginBottom: 24 }}>
              Recebemos seus produtos. Vamos avaliar disponibilidade, preço e viabilidade; a programação de compras e os prazos de pagamento serão divulgados ainda em dezembro, no grupo de avisos e no nosso site. Nenhum pagamento foi solicitado.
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
                  <label style={labelStyle} htmlFor="ps-nome">Nome completo</label>
                  <input id="ps-nome" style={campo(travado)} readOnly={travado} value={nome} onChange={e => setNome(e.target.value)} placeholder="Seu nome" autoComplete="name" />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="ps-social">@ cadastrado na antiCEG</label>
                  <input id="ps-social" style={campo(travado && socialDoCadastro)} readOnly={travado && socialDoCadastro} value={social} onChange={e => setSocial(e.target.value)} placeholder="@usuario" autoCapitalize="none" />
                </div>
                <div>
                  <label style={labelStyle} htmlFor="ps-email">E-mail</label>
                  <input id="ps-email" style={campo(travado)} readOnly={travado} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" autoComplete="email" />
                </div>
              </div>
            </div>

            {/* 02 */}
            <div style={{ marginBottom: 28 }}>
              <div style={secao}>02 / SUA WISHLIST</div>
              <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)", lineHeight: 1.6, marginBottom: 14 }}>
                Adicione um produto por vez. Apenas a foto é obrigatória; os demais detalhes ajudam na identificação.
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {produtos.map((p, idx) => (
                  <div key={p.uid} data-testid="ps-produto" style={{ background: "rgba(245,240,232,.03)", border: `1px solid ${p.salvo ? "rgba(255,92,26,.35)" : "rgba(245,240,232,.1)"}`, borderRadius: 12, padding: "12px 14px" }}>
                    {p.salvo ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <img src={p.previewUrl} alt={`Referência do produto ${idx + 1}`} style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "var(--laranja)" }}>PRODUTO {idx + 1} ✓</div>
                          <div style={{ fontSize: 13, fontWeight: 600, wordBreak: "break-word" }}>{tituloDoProduto(p)}</div>
                          {(p.marca.trim() || p.categoria) && <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.45)", marginTop: 2 }}>{[p.marca.trim(), p.categoria].filter(Boolean).join(" · ")}</div>}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
                          <Mini onClick={() => mudar(p.uid, { salvo: false })}>✎ Editar</Mini>
                          <Mini onClick={() => remover(p.uid)} cor="#ff6b6b">Excluir</Mini>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "var(--laranja)" }}>PRODUTO {idx + 1}</div>
                          <Mini onClick={() => remover(p.uid)} cor="#ff6b6b">Excluir</Mini>
                        </div>

                        <div>
                          <span style={labelStyle}>Foto de referência (obrigatória)</span>
                          <input id={`ps-foto-${p.uid}`} type="file" accept="image/*" tabIndex={-1} aria-label={`Foto de referência do produto ${idx + 1}`}
                            onChange={ev => { escolherFoto(p.uid, ev.target.files[0]); ev.target.value = ""; }} style={{ display: "none" }} />
                          <button type="button" onClick={() => document.getElementById(`ps-foto-${p.uid}`).click()}
                            style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, minHeight: 84, padding: 10, borderRadius: 10, border: `1px dashed ${p.previewUrl ? "rgba(255,92,26,.5)" : "rgba(245,240,232,.25)"}`, background: "rgba(245,240,232,.03)", color: "rgba(245,240,232,.6)", fontFamily: mono, fontSize: 11, cursor: "pointer" }}>
                            {p.previewUrl
                              ? <><img src={p.previewUrl} alt="Prévia da referência" style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover" }} /><span>trocar foto</span></>
                              : <span>+ escolher foto</span>}
                          </button>
                          <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.35)", marginTop: 6 }}>Escolha uma imagem nítida que permita identificar o produto.</div>
                        </div>

                        <div>
                          <label style={labelStyle} htmlFor={`ps-prod-${p.uid}`}>Nome do produto <span style={{ opacity: .6 }}>· opcional</span></label>
                          <input id={`ps-prod-${p.uid}`} style={inputStyle} maxLength={LIMITES.produto} value={p.produto} onChange={ev => mudar(p.uid, { produto: ev.target.value })} />
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`ps-marca-${p.uid}`}>Marca <span style={{ opacity: .6 }}>· opcional</span></label>
                          <input id={`ps-marca-${p.uid}`} style={inputStyle} maxLength={LIMITES.marca} value={p.marca} onChange={ev => mudar(p.uid, { marca: ev.target.value })} />
                        </div>
                        <div style={{ display: "flex", gap: 12 }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <label style={labelStyle} htmlFor={`ps-cat-${p.uid}`}>Categoria</label>
                            <select id={`ps-cat-${p.uid}`} style={inputStyle} value={p.categoria} onChange={ev => mudar(p.uid, { categoria: ev.target.value })}>
                              <option value="">Selecione (opcional)</option>
                              {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </div>
                          <div style={{ width: 96 }}>
                            <label style={labelStyle} htmlFor={`ps-qtd-${p.uid}`}>Qtd.</label>
                            <input id={`ps-qtd-${p.uid}`} style={inputStyle} type="number" inputMode="numeric" min={1} max={QTD_MAX} value={p.qtd} onChange={ev => mudar(p.uid, { qtd: ev.target.value })} />
                          </div>
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`ps-loja-${p.uid}`}>Loja de referência <span style={{ opacity: .6 }}>· opcional</span></label>
                          <input id={`ps-loja-${p.uid}`} style={inputStyle} maxLength={LIMITES.loja} placeholder="Ex.: Daiso, Olive Young" value={p.loja} onChange={ev => mudar(p.uid, { loja: ev.target.value })} />
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`ps-link-${p.uid}`}>Link de referência <span style={{ opacity: .6 }}>· opcional</span></label>
                          <input id={`ps-link-${p.uid}`} style={inputStyle} type="url" maxLength={LIMITES.link} placeholder="https://" autoCapitalize="none" value={p.link} onChange={ev => mudar(p.uid, { link: ev.target.value })} />
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`ps-orc-${p.uid}`}>Orçamento máximo por unidade (R$) <span style={{ opacity: .6 }}>· opcional</span></label>
                          <input id={`ps-orc-${p.uid}`} style={inputStyle} type="number" inputMode="decimal" min={0} step=".01" value={p.orcamento} onChange={ev => mudar(p.uid, { orcamento: ev.target.value })} />
                        </div>
                        <div>
                          <label style={labelStyle} htmlFor={`ps-info-${p.uid}`}>Informações adicionais <span style={{ opacity: .6 }}>· opcional</span></label>
                          <textarea id={`ps-info-${p.uid}`} style={{ ...inputStyle, minHeight: 78, resize: "vertical" }} maxLength={LIMITES.info} placeholder="Cor, versão, tamanho, membro ou outras informações" value={p.info} onChange={ev => mudar(p.uid, { info: ev.target.value })} />
                        </div>

                        {erroProduto[p.uid] && <div role="alert" style={{ color: "#ff6b6b", fontFamily: mono, fontSize: 11 }}>{erroProduto[p.uid]}</div>}
                        <button type="button" onClick={() => salvar(p)}
                          style={{ width: "100%", padding: "11px 0", borderRadius: 8, border: "1px solid rgba(255,92,26,.5)", background: "rgba(255,92,26,.12)", color: "var(--laranja)", fontFamily: mono, fontSize: 12, fontWeight: 700, letterSpacing: "1px", cursor: "pointer" }}>
                          SALVAR PRODUTO
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <button type="button" onClick={adicionar} disabled={produtos.length >= cfg.maxItens}
                style={{ width: "100%", marginTop: 10, padding: "12px 0", borderRadius: 10, border: "1px dashed rgba(245,240,232,.25)", background: "transparent", color: "rgba(245,240,232,.75)", fontFamily: mono, fontSize: 12, cursor: produtos.length >= cfg.maxItens ? "not-allowed" : "pointer" }}>
                {produtos.length === 0 ? "+ Adicionar produto" : produtos.length >= cfg.maxItens ? `Limite de ${cfg.maxItens} produtos` : "+ Adicionar outro produto"}
              </button>
            </div>

            {/* 03 */}
            <div style={{ marginBottom: 24 }}>
              <div style={secao}>03 / CONFIRMAÇÃO</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12, lineHeight: 1.6, color: "rgba(245,240,232,.75)", cursor: "pointer" }}>
                  <input type="checkbox" checked={ciente1} onChange={e => setCiente1(e.target.checked)} style={{ marginTop: 3, accentColor: "var(--laranja)", flexShrink: 0 }} />
                  <span>Entendo que o envio não garante a compra, o preço, a forma de envio ou o prazo de entrega.</span>
                </label>
                <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 12, lineHeight: 1.6, color: "rgba(245,240,232,.75)", cursor: "pointer" }}>
                  <input type="checkbox" checked={ciente2} onChange={e => setCiente2(e.target.checked)} style={{ marginTop: 3, accentColor: "var(--laranja)", flexShrink: 0 }} />
                  <span>Tenho interesse real nos itens solicitados e acompanharei a programação de compras e os prazos de pagamento, divulgados ainda em dezembro no grupo de avisos e no nosso site.</span>
                </label>
              </div>
            </div>

            {erro && <div role="alert" style={{ color: "#ff6b6b", fontFamily: mono, fontSize: 11, marginBottom: 16, lineHeight: 1.6 }}>{erro}</div>}
            {progresso && <div role="status" style={{ color: "rgba(245,240,232,.6)", fontFamily: mono, fontSize: 11, marginBottom: 16 }}>{progresso}</div>}
            <button type="submit" disabled={!podeEnviar}
              style={{ width: "100%", padding: "14px 0", borderRadius: 10, background: podeEnviar ? "var(--laranja)" : "rgba(245,240,232,.1)", color: podeEnviar ? "#fff" : "rgba(245,240,232,.3)", fontFamily: mono, fontSize: 13, fontWeight: 700, border: "none", cursor: podeEnviar ? "pointer" : "not-allowed", letterSpacing: "1px" }}>
              {!aberto ? `ABRE EM ${dia(cfg.abre)}` : status === "enviando" ? "ENVIANDO..." : "ENVIAR WISHLIST →"}
            </button>
            <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.3)", textAlign: "center", marginTop: 14 }}>Nenhum pagamento é solicitado neste formulário.</div>
          </form>
        )}
      </div>
    </div>
  );
}
