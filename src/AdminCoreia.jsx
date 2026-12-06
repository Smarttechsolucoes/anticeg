import { useEffect, useState } from "react";
import supabase from "./supabase.js";
import { useUrlComprovante, referenciaDeComprovante } from "./comprovantes.js";
import { PERSONAL_SHOP_CFG, linkSeguro } from "./personalShopDados.js";
import { CAMINHO_NA_COREIA, NA_COREIA_ITENS, linkCompleto } from "./naCoreia.js";

const mono = "'DM Mono',monospace";

// situação da wishlist (a coluna status da tabela pedidos_personal_shop)
const STATUS_PS = {
  recebido:   { rotulo: "nova",       cor: "rgba(255,92,26,.9)" },
  em_analise: { rotulo: "em análise", cor: "rgba(180,140,255,.9)" },
  confirmado: { rotulo: "confirmada", cor: "#4ade80" },
  cancelado:  { rotulo: "cancelada",  cor: "#ff6b6b" },
};
const FILTROS = [["recebido", "novas"], ["em_analise", "em análise"], ["confirmado", "confirmadas"], ["cancelado", "canceladas"], ["todas", "todas"]];
const POR_PAGINA = 24;

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const dataHora = iso => { try { return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }); } catch { return ""; } };
const reais = n => "R$ " + Number(n).toFixed(2).replace(".", ",");
const itensDe = p => (Array.isArray(p.itens) ? p.itens : []);
const nomeDoItem = i => (i.produto && String(i.produto).trim()) || "Produto de referência";

/** Foto de referência: o bucket é privado, então a imagem só abre pelo link assinado (pedido só quando a foto aparece na tela). */
function FotoReferencia({ valor, tamanho = 84, onZoom }) {
  const ref = referenciaDeComprovante(valor);
  // só mostra fotos que estão na pasta deste formulário: um endereço de fora não é carregado no navegador de quem administra
  const valida = !!ref && ref.bucket === "comprovantes" && ref.path.startsWith(PERSONAL_SHOP_CFG.pasta + "/");
  const url = useUrlComprovante(valida ? valor : null);
  const caixa = { width: tamanho, height: tamanho, borderRadius: 8, flexShrink: 0, background: "rgba(245,240,232,.06)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: mono, fontSize: 9, color: "rgba(245,240,232,.35)", textAlign: "center" };
  if (!valida) return <div style={caixa}>sem foto</div>;
  if (!url) return <div style={caixa}>carregando…</div>;
  return <img src={url} alt="Foto de referência" loading="lazy" onClick={() => onZoom?.(url)} style={{ ...caixa, objectFit: "cover", cursor: onZoom ? "zoom-in" : "default" }} onError={e => { e.currentTarget.style.visibility = "hidden"; }} />;
}

// link da página dos joiners: abrir e copiar para colar no grupo
function LinkParaJoiners({ rotulo, caminho }) {
  const [copiado, setCopiado] = useState(false);
  const url = linkCompleto(caminho);
  const mini = { padding: "6px 12px", borderRadius: 6, border: "1px solid rgba(245,240,232,.2)", background: "transparent", fontFamily: mono, fontSize: 10, cursor: "pointer", textDecoration: "none", whiteSpace: "nowrap" };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "6px 0" }}>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "rgba(245,240,232,.4)", textTransform: "uppercase" }}>{rotulo}</div>
        <div style={{ fontFamily: mono, fontSize: 12, color: "var(--offwhite)", wordBreak: "break-all" }}>{url}</div>
      </div>
      <a href={caminho} target="_blank" rel="noopener noreferrer" style={{ ...mini, color: "rgba(245,240,232,.75)" }}>Abrir ↗</a>
      <button type="button" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); }); }}
        style={{ ...mini, color: copiado ? "#4ade80" : "var(--laranja)", borderColor: copiado ? "rgba(74,222,128,.4)" : "rgba(255,92,26,.4)" }}>{copiado ? "✓ copiado" : "Copiar link"}</button>
    </div>
  );
}

function Chip({ ativo, onClick, children }) {
  return (
    <button type="button" onClick={onClick}
      style={{ padding: "6px 12px", borderRadius: 6, border: `1px solid ${ativo ? "var(--laranja)" : "rgba(245,240,232,.12)"}`, background: ativo ? "rgba(255,92,26,.1)" : "transparent", color: ativo ? "var(--laranja)" : "rgba(245,240,232,.55)", fontFamily: mono, fontSize: 11, cursor: "pointer" }}>
      {children}
    </button>
  );
}

function Detalhes({ item, onZoom }) {
  const link = linkSeguro(item.link);   // o banco aceita qualquer texto: só abre endereço http(s)
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
      <FotoReferencia valor={item.foto_url} onZoom={onZoom} />
      <div style={{ flex: 1, minWidth: 0, fontFamily: mono, fontSize: 11, lineHeight: 1.6, color: "rgba(245,240,232,.7)" }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "var(--offwhite)", wordBreak: "break-word" }}>{nomeDoItem(item)} <span style={{ color: "var(--laranja)" }}>× {Number(item.qtd) || 1}</span></div>
        {(item.marca || item.categoria) && <div>{[item.marca, item.categoria].filter(Boolean).join(" · ")}</div>}
        {item.loja && <div>Loja: {item.loja}</div>}
        {link && <div style={{ wordBreak: "break-all" }}><a href={link} target="_blank" rel="noopener noreferrer" style={{ color: "var(--lilas)" }}>{link.length > 70 ? link.slice(0, 70) + "…" : link}</a></div>}
        {item.orcamento_max != null && <div>Orçamento máx.: {reais(item.orcamento_max)} por un.</div>}
        {item.info && <div style={{ color: "#FFD166", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{item.info}</div>}
      </div>
    </div>
  );
}

export function AdminCoreia({ onCountChange }) {
  const [pedidos, setPedidos] = useState(null);   // null = carregando
  const [erro,    setErro]    = useState("");
  const [visao,   setVisao]   = useState("pessoas");   // pessoas | produtos
  const [filtro,  setFiltro]  = useState("recebido");
  const [busca,   setBusca]   = useState("");
  const [aberto,  setAberto]  = useState({});            // { [id]: true } wishlists expandidas
  const [cat,     setCat]     = useState("");
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const [zoom,    setZoom]    = useState(null);

  useEffect(() => {
    supabase.from(PERSONAL_SHOP_CFG.tabela).select("*").order("created_at", { ascending: false })
      .then(({ data, error }) => { if (error) { setErro(error.message); setPedidos([]); } else setPedidos(data || []); });
  }, []);

  async function mudarStatus(id, status) {
    setErro("");
    const { error } = await supabase.from(PERSONAL_SHOP_CFG.tabela).update({ status }).eq("id", id);
    if (error) { setErro("Não foi possível atualizar: " + error.message); return; }
    setPedidos(prev => prev.map(p => (p.id === id ? { ...p, status } : p)));
  }

  // avisa o menu (selo) quantas wishlists ainda estão "recebidas"; fica num efeito porque atualizar o pai durante a atualização do estado é proibido
  useEffect(() => {
    if (pedidos) onCountChange?.(pedidos.filter(p => p.status === "recebido").length);
  }, [pedidos, onCountChange]);

  const lista = pedidos || [];
  const validas = lista.filter(p => p.status !== "cancelado");
  const totalProdutos = validas.reduce((a, p) => a + itensDe(p).length, 0);
  const totalUnidades = validas.reduce((a, p) => a + itensDe(p).reduce((b, i) => b + (Number(i.qtd) || 0), 0), 0);
  const catMap = new Map();
  validas.forEach(p => itensDe(p).forEach(i => { const c = i.categoria || "Sem categoria"; catMap.set(c, (catMap.get(c) || 0) + (Number(i.qtd) || 0)); }));
  const porCategoria = [...catMap.entries()].sort((a, b) => b[1] - a[1]);

  const termo = norm(busca.trim());
  const combina = p => !termo || norm(`${p.nome} ${p.social} ${p.email}`).includes(termo);
  const pessoas = lista.filter(p => (filtro === "todas" || p.status === filtro) && combina(p));

  // visão "produtos": uma linha por produto das wishlists não canceladas (filtra por categoria e pela busca, que aqui também olha o produto)
  const produtos = validas.flatMap(p => itensDe(p).map(i => ({ ...i, _pessoa: p }))).filter(i =>
    (!cat || (i.categoria || "Sem categoria") === cat) &&
    (!termo || norm(`${i.produto} ${i.marca} ${i.loja} ${i._pessoa.nome} ${i._pessoa.social}`).includes(termo)));

  const cx = { background: "rgba(245,240,232,.04)", border: "1px solid rgba(245,240,232,.1)", borderRadius: 10, padding: "12px 14px" };
  const botao = (cor, texto, onClick) => (
    <button key={texto} type="button" onClick={onClick} style={{ padding: "6px 12px", borderRadius: 6, border: `1px solid ${cor}`, background: "transparent", color: cor, fontFamily: mono, fontSize: 10, cursor: "pointer" }}>{texto}</button>
  );

  return (
    <div style={{ padding: "24px 0" }}>
      <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: "2px", color: "rgba(245,240,232,.35)", marginBottom: 6 }}>COREIA — PERSONAL SHOPPER</div>
      <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.45)", marginBottom: 16 }}>Wishlists de {PERSONAL_SHOP_CFG.periodo}. Manifestação de interesse: sem pagamento neste formulário.</div>
      {erro && <div role="alert" style={{ fontFamily: mono, fontSize: 11, color: "#ff6b6b", marginBottom: 12 }}>{erro}</div>}

      <div data-testid="links-joiners" style={{ background: "rgba(255,92,26,.06)", border: "1px solid rgba(255,92,26,.2)", borderRadius: 10, padding: "10px 14px", marginBottom: 16 }}>
        <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "2px", color: "var(--laranja)", marginBottom: 4 }}>PÁGINA DOS JOINERS</div>
        <LinkParaJoiners rotulo="Na Coreia (todas as páginas)" caminho={CAMINHO_NA_COREIA} />
        {NA_COREIA_ITENS.map(it => <LinkParaJoiners key={it.id} rotulo={it.titulo} caminho={it.caminho} />)}
      </div>

      {zoom && (
        <div onClick={() => setZoom(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.88)", zIndex: 999, display: "flex", alignItems: "center", justifyContent: "center", cursor: "zoom-out" }}>
          <img src={zoom} alt="Foto de referência" style={{ maxWidth: "92vw", maxHeight: "90vh", borderRadius: 8, objectFit: "contain" }} />
        </div>
      )}

      <div style={{ ...cx, marginBottom: 16 }}>
        <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "rgba(245,240,232,.4)", marginBottom: 8 }}>RESUMO (sem canceladas)</div>
        <div style={{ fontFamily: mono, fontSize: 12, color: "var(--offwhite)" }}>
          <strong>{validas.length}</strong> wishlist{validas.length !== 1 ? "s" : ""} · <strong>{totalProdutos}</strong> produto{totalProdutos !== 1 ? "s" : ""} · <strong>{totalUnidades}</strong> unidade{totalUnidades !== 1 ? "s" : ""}
        </div>
        {porCategoria.length > 0 && <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.6)", marginTop: 6, lineHeight: 1.7 }}>{porCategoria.map(([c, n]) => `${c} ${n} un`).join(" · ")}</div>}
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        <Chip ativo={visao === "pessoas"} onClick={() => setVisao("pessoas")}>Por pessoa</Chip>
        <Chip ativo={visao === "produtos"} onClick={() => { setVisao("produtos"); setMostrar(POR_PAGINA); }}>Todos os produtos (com foto)</Chip>
      </div>

      <input type="search" value={busca} onChange={e => { setBusca(e.target.value); setMostrar(POR_PAGINA); }} aria-label="Buscar"
        placeholder={visao === "pessoas" ? "Buscar por nome, @ ou e-mail…" : "Buscar por produto, marca, loja ou pessoa…"}
        style={{ width: "100%", boxSizing: "border-box", marginBottom: 12, background: "rgba(245,240,232,.06)", border: "1px solid rgba(245,240,232,.12)", borderRadius: 8, padding: "10px 14px", color: "var(--offwhite)", fontFamily: mono, fontSize: 12, outline: "none" }} />

      {pedidos === null && <div style={{ fontFamily: mono, fontSize: 12, opacity: .5, padding: "20px 0" }}>carregando…</div>}

      {pedidos !== null && visao === "pessoas" && <>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {FILTROS.map(([id, texto]) => <Chip key={id} ativo={filtro === id} onClick={() => setFiltro(id)}>{texto}{id !== "todas" ? ` (${lista.filter(p => p.status === id).length})` : ` (${lista.length})`}</Chip>)}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {pessoas.length === 0 && <div style={{ fontFamily: mono, fontSize: 12, opacity: .4, padding: "20px 0" }}>Nenhuma wishlist aqui.</div>}
          {pessoas.map(p => {
            const itens = itensDe(p), st = STATUS_PS[p.status] || { rotulo: p.status, cor: "rgba(245,240,232,.5)" }, aberta = !!aberto[p.id];
            return (
              <div key={p.id} data-testid="coreia-wishlist" style={{ ...cx, borderColor: p.status === "recebido" ? "rgba(255,92,26,.25)" : "rgba(245,240,232,.1)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700, fontSize: 14 }}>{p.nome}</span>
                      {p.social && <span style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.4)" }}>{p.social}</span>}
                      <span style={{ fontFamily: mono, fontSize: 9, color: "rgba(245,240,232,.2)" }}>#{String(p.id).slice(0, 8)}</span>
                    </div>
                    <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.45)" }}>{p.email} · {dataHora(p.created_at)}</div>
                    <div style={{ fontFamily: mono, fontSize: 11, fontWeight: 700, color: "var(--laranja)", marginTop: 4 }}>{itens.length} produto{itens.length !== 1 ? "s" : ""} · {Number(p.qtd_total) || 0} un</div>
                    {!aberta && <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.5)", marginTop: 2, wordBreak: "break-word" }}>{itens.slice(0, 4).map(nomeDoItem).join(" · ")}{itens.length > 4 ? ` · +${itens.length - 4}` : ""}</div>}
                  </div>
                  <span style={{ fontFamily: mono, fontSize: 10, color: st.cor, flexShrink: 0 }}>{st.rotulo}</span>
                </div>

                {aberta && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 14, paddingTop: 14, borderTop: "1px solid rgba(245,240,232,.08)" }}>
                    {itens.map((i, k) => <Detalhes key={k} item={i} onZoom={setZoom} />)}
                  </div>
                )}

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
                  {botao("rgba(245,240,232,.5)", aberta ? "Ocultar produtos" : `Ver produtos e fotos (${itens.length})`, () => setAberto(a => ({ ...a, [p.id]: !a[p.id] })))}
                  {p.status !== "em_analise" && p.status !== "cancelado" && botao("rgba(180,140,255,.9)", "Em análise", () => mudarStatus(p.id, "em_analise"))}
                  {p.status !== "confirmado" && p.status !== "cancelado" && botao("#4ade80", "Confirmar", () => mudarStatus(p.id, "confirmado"))}
                  {p.status !== "cancelado" && botao("#ff6b6b", "Cancelar", () => mudarStatus(p.id, "cancelado"))}
                  {p.status !== "recebido" && botao("rgba(255,92,26,.9)", "Reabrir (nova)", () => mudarStatus(p.id, "recebido"))}
                </div>
              </div>
            );
          })}
        </div>
      </>}

      {pedidos !== null && visao === "produtos" && <>
        <select value={cat} onChange={e => { setCat(e.target.value); setMostrar(POR_PAGINA); }} aria-label="Categoria"
          style={{ width: "100%", boxSizing: "border-box", marginBottom: 12, background: "rgba(245,240,232,.06)", border: "1px solid rgba(245,240,232,.12)", borderRadius: 8, padding: "10px 14px", color: "var(--offwhite)", fontFamily: mono, fontSize: 12 }}>
          <option value="">Todas as categorias</option>
          {porCategoria.map(([c, n]) => <option key={c} value={c}>{c} ({n} un)</option>)}
        </select>
        <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)", marginBottom: 10 }}>{produtos.length} produto{produtos.length !== 1 ? "s" : ""}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {produtos.length === 0 && <div style={{ fontFamily: mono, fontSize: 12, opacity: .4, padding: "20px 0" }}>Nenhum produto aqui.</div>}
          {produtos.slice(0, mostrar).map((i, k) => (
            <div key={`${i._pessoa.id}-${i.n ?? k}`} data-testid="coreia-produto" style={cx}>
              <Detalhes item={i} onZoom={setZoom} />
              <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)", marginTop: 8 }}>pedido por {i._pessoa.nome}{i._pessoa.social ? ` (${i._pessoa.social})` : ""} · {(STATUS_PS[i._pessoa.status] || {}).rotulo || i._pessoa.status}</div>
            </div>
          ))}
        </div>
        {produtos.length > mostrar && (
          <button type="button" onClick={() => setMostrar(m => m + POR_PAGINA)} style={{ width: "100%", marginTop: 12, padding: "11px 0", borderRadius: 8, border: "1px dashed rgba(245,240,232,.25)", background: "transparent", color: "rgba(245,240,232,.7)", fontFamily: mono, fontSize: 12, cursor: "pointer" }}>
            Mostrar mais ({produtos.length - mostrar} restantes)
          </button>
        )}
      </>}
    </div>
  );
}
