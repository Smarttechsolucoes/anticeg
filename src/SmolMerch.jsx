import { Fragment, useEffect, useState } from "react";
import supabase from "./supabase.js";
import AcessoConfirmado from "./AcessoConfirmado.jsx";
import { enviarComprovante as enviarArquivoSeguro, abrirComprovante } from "./comprovantes.js";
import { criarPedidoLoja, JOINERS_AUTH_ATIVO } from "./joinerAuth.js";
import { tabelaQ4, tabelaPublica, meusIdsFechados } from "./pedidosFechados.js";
import { acharPedidoRepetido, avisoPedidoRepetido, erroEhPedidoRepetido, pedidoFeitoAgora, MSG_PEDIDO_REPETIDO_SERVIDOR } from "./pedidoRepetido.js";
import { SMOLMERCH_PRODUTOS, SMOLMERCH_OPCOES, SMOLMERCH_CFG, fmtReais, foto } from "./smolmerchDados.js";
import { estiloDoTema, BARRA_DO_SITE } from "./temaForm.js";
import Neve from "./Neve.jsx";

const mono = "'DM Mono',monospace";
// opção travada (opcional): opção.trava = texto vermelho ("INDISPONÍVEL PARA COMPRA", "PREÇO EM BREVE"...). O item aparece, mas não dá para pedir
// (o + fica desligado e o clique de enviar também recusa). Produto com etiquetaVermelha:true mostra a etiqueta em vermelho. Quem não usa não muda em nada.
const travada = o => !!o?.trava;
// cfg.avisarRepetido: antes de enviar, procura um pedido IGUAL (mesmos itens e quantidades, não cancelado) que a própria pessoa já fez nesta tabela.
// Só a pessoa logada enxerga os próprios pedidos (a leitura da tabela é por e-mail); sem login, ou se a leitura falhar, não avisa e o servidor ainda barra o duplo clique.
async function meuPedidoIgual(cfg, itens, email) {
  try {
    const { data, error } = await supabase.from(cfg.tabela).select("id, itens, qtd_total, valor_total, status, created_at").ilike("email", String(email || "").trim()).neq("status", "cancelado").limit(200);
    if (error) return null;
    return acharPedidoRepetido(data || [], itens);
  } catch { return null; }
}
// o aviso da trava vira uma "pastilha" escura com texto claro: lê bem em qualquer fundo (o vermelho solto sumia no azul)
const estiloTrava = { display: "inline-block", marginTop: 4, padding: "3px 8px", borderRadius: 4, background: "rgba(8,18,48,.62)", color: "#ffd6d6", fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: ".3px", lineHeight: 1.4 };

function Qty({ valor, onMenos, onMais, maisDesligado = false, compacto = false }) {
  const b = { width: compacto ? 30 : 32, height: compacto ? 30 : 32, borderRadius: "50%", border: "1px solid var(--sm-t20, rgba(245,240,232,.2))", background: "transparent", color: "var(--offwhite)", fontSize: 18, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: compacto ? 6 : 10, justifyContent: compacto ? "space-between" : "flex-start", width: compacto ? "100%" : undefined, minHeight: compacto ? 34 : undefined }}>
      <button type="button" aria-label="diminuir" onClick={onMenos} style={b}>−</button>
      <span style={{ fontFamily: mono, fontSize: compacto ? 15 : 18, fontWeight: 700, minWidth: compacto ? 16 : 22, textAlign: "center" }}>{valor}</span>
      <button type="button" aria-label="aumentar" onClick={onMais} disabled={maisDesligado} style={maisDesligado ? { ...b, opacity: .25, cursor: "not-allowed" } : b}>+</button>
    </div>
  );
}

// topo do card do produto: miniatura ao lado do nome ou, com fotoGrande, a foto inteira em largura total
function CabProduto({ p, fotoDe, grande, onZoom, compacto = false, quadrada = false, precoTopo = null }) {
  const img = { cursor: "zoom-in", background: "var(--sm-f06, rgba(245,240,232,.06))" };
  const m = compacto && precoTopo ? 8 : 14;   // card em grade com preço no topo (cfg.precoDestaque): tudo alinhado na margem de 8
  // regras específicas do produto (opcional): p.avisos = ["texto", ...]
  const notas = p.avisos?.length ? (
    <div style={{ margin: `0 ${m}px 10px`, padding: "8px 10px", borderRadius: 8, background: "rgba(255,92,26,.07)", border: "1px solid rgba(255,92,26,.2)", fontFamily: mono, fontSize: 10, lineHeight: 1.7, color: "var(--sm-t70, rgba(245,240,232,.7))" }}>
      {p.avisos.map((a, i) => <div key={i}>☆ {a}</div>)}
    </div>
  ) : null;
  // alertas do produto (opcional): p.alertas = ["texto com **negrito**", ...] — caixa em destaque, para o que a pessoa precisa ler antes de pedir
  const alertas = p.alertas?.length ? (
    <div role="note" style={{ margin: `0 ${m}px 10px`, padding: compacto ? "7px 8px" : "10px 12px", borderRadius: 8, background: "rgba(229,36,43,.13)", border: "1px solid rgba(229,36,43,.55)", fontSize: compacto ? 10 : 12, lineHeight: 1.55, color: "var(--offwhite)" }}>
      {p.alertas.map((a, i) => <div key={i}>⚠ {avisoComLinks(a)}</div>)}
    </div>
  ) : null;
  const imgGrande = (
    <img src={fotoDe(p.foto)} alt={p.nome} loading="lazy" onClick={() => onZoom(fotoDe(p.foto, 2000))}
      style={{ ...img, display: "block", width: "100%", height: "auto", ...(quadrada ? { aspectRatio: "1 / 1", ...(typeof quadrada === "string" ? { background: quadrada } : {}) } : { maxHeight: 420 }), objectFit: "contain" }}
      onError={e => { e.target.style.visibility = "hidden"; }} />
  );
  if (grande) return (
    <div style={compacto ? { display: "flex", flexDirection: "column", flex: 1 } : undefined}>
      {imgGrande}
      {(p.etiqueta || compacto) && <div style={{ padding: compacto ? "8px 8px 0" : "8px 14px 0", minHeight: compacto ? 25 : undefined }}>{p.etiqueta && <span style={{ display: "inline-block", padding: "1px 6px", borderRadius: 4, background: p.etiquetaVermelha ? "#b3261e" : "rgba(255,92,26,.15)", color: p.etiquetaVermelha ? "#fff" : "var(--laranja)", fontFamily: mono, fontSize: compacto ? 9 : 10, fontWeight: p.etiquetaVermelha ? 700 : undefined, letterSpacing: "1px", lineHeight: 1.5 }}>{p.etiqueta}</span>}</div>}
      <div style={{ fontWeight: 700, fontSize: compacto ? 12 : 14, lineHeight: 1.3, padding: compacto ? "6px 8px 6px" : "10px 14px 8px", ...(compacto ? { flex: precoTopo ? "none" : 1, minHeight: "calc(2.6em + 12px)" } : {}) }}>
        {p.aba === "update" && <span style={{ display: "inline-block", marginRight: 8, padding: "1px 6px", borderRadius: 4, background: "rgba(255,92,26,.15)", color: "var(--laranja)", fontFamily: mono, fontSize: 9, letterSpacing: "1px", verticalAlign: "middle" }}>UPDATE</span>}
        {p.nome}
      </div>
      {precoTopo && <div data-testid="preco-topo" style={{ padding: `0 ${m}px 6px`, fontFamily: mono, fontSize: compacto ? 16 : 20, fontWeight: 800, color: "var(--verde)", letterSpacing: ".5px", ...(precoTopo.riscado ? { textDecoration: "line-through", opacity: .55 } : null) }}>{precoTopo.texto}</div>}
      {p.medidas && <div style={{ padding: `0 ${m}px 8px`, fontFamily: mono, fontSize: 10, lineHeight: 1.6, color: "var(--sm-t50, rgba(245,240,232,.5))" }}>{p.medidas}</div>}
      {notas}
      {alertas}
      {compacto && precoTopo && <div style={{ flex: 1 }} />}   {/* com preço no topo o espaço que sobra fica aqui, e os preços da mesma linha ficam alinhados */}
    </div>
  );
  return (
    <>
    <div style={{ display: "flex", gap: 12, padding: "12px 12px 8px", alignItems: "center" }}>
      <img src={fotoDe(p.foto)} alt={p.nome} loading="lazy" onClick={() => onZoom(fotoDe(p.foto, 2000))}
        style={{ ...img, width: 84, height: 84, objectFit: "cover", borderRadius: 8, flexShrink: 0 }}
        onError={e => { e.target.style.visibility = "hidden"; }} />
      <div style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.3 }}>
        {p.aba === "update" && <span style={{ display: "inline-block", marginRight: 8, padding: "1px 6px", borderRadius: 4, background: "rgba(255,92,26,.15)", color: "var(--laranja)", fontFamily: mono, fontSize: 9, letterSpacing: "1px", verticalAlign: "middle" }}>UPDATE</span>}
        {p.nome}
      </div>
    </div>
    {notas && <div style={{ paddingTop: 2 }}>{notas}</div>}
    </>
  );
}

// Detalhes do produto (opcionais, só aparecem em quem os tem): p.inclusos = ["item", ...], p.brinde = "texto", p.fichas = [{ rotulo, foto }]
// No card fica só o botão; itens inclusos, brinde e ficha grande abrem numa janela (DetalhesModal)
const miniRotulo = { fontFamily: mono, fontSize: 9, letterSpacing: "2px", color: "var(--sm-t40, rgba(245,240,232,.4))", marginBottom: 4 };
function DetalhesProduto({ p, onDetalhes, compacto = false }) {
  if (!p.inclusos?.length && !p.brinde && !p.fichas?.length) return null;
  return (
    <div style={{ margin: compacto ? "0 8px 10px" : "0 14px 12px" }}>
      <button type="button" data-testid="botao-detalhes" onClick={() => onDetalhes({ p, idx: 0 })}
        style={{ width: "100%", padding: compacto ? "9px 4px" : "10px 0", borderRadius: 8, border: "1px solid var(--sm-t30, rgba(245,240,232,.3))", background: "transparent", color: "var(--offwhite)", fontFamily: mono, fontSize: compacto ? 10 : 11, fontWeight: 700, letterSpacing: ".5px", lineHeight: 1.3, cursor: "pointer" }}>
        VER ITENS E FICHA →
      </button>
    </div>
  );
}

// janela que abre com Esc ou clicando fora; usada pela ficha e pelo comparativo
function Janela({ rotulo, onFechar, largura = 760, children }) {
  useEffect(() => {
    const tecla = e => { if (e.key === "Escape") onFechar(); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onFechar]);
  return (
    <div onClick={onFechar} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "var(--sm-veu, rgba(0,0,0,.88))", display: "flex", alignItems: "center", justifyContent: "center", padding: 10 }}>
      <div role="dialog" aria-modal="true" aria-label={rotulo} onClick={e => e.stopPropagation()}
        style={{ position: "relative", width: "100%", maxWidth: largura, maxHeight: "94vh", display: "flex", flexDirection: "column", background: "var(--sm-modal, #111)", border: "1px solid var(--sm-t15, rgba(245,240,232,.15))", borderRadius: 12, overflow: "hidden", color: "var(--offwhite)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 14px", borderBottom: "1px solid var(--sm-t10, rgba(245,240,232,.1))", flexShrink: 0 }}>
          <div style={{ fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: "1.5px" }}>{rotulo}</div>
          <button type="button" onClick={onFechar} aria-label="Fechar" style={{ flexShrink: 0, padding: "6px 12px", borderRadius: 6, border: "1px solid var(--sm-t20, rgba(245,240,232,.2))", background: "transparent", color: "var(--offwhite)", fontFamily: mono, fontSize: 11, cursor: "pointer" }}>FECHAR ✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// janela de detalhes do álbum: medidas, avisos, itens inclusos, brinde de pré-venda e a ficha em tamanho grande (comprida, então a janela rola); com 2 fichas há abas para trocar
function DetalhesModal({ det, fotoDe, onTroca, onFechar }) {
  const { p, idx } = det, f = p.fichas?.[idx];
  return (
    <Janela rotulo={p.nome.toUpperCase()} onFechar={onFechar}>
      <div data-testid="detalhes-rolagem" style={{ overflowY: "auto", flex: 1 }}>
        <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          {p.medidas && <div style={{ fontFamily: mono, fontSize: 11, color: "var(--sm-t60, rgba(245,240,232,.6))" }}>{p.medidas}</div>}
          {p.alertas?.length > 0 && (
            <div role="note" style={{ padding: "10px 12px", borderRadius: 8, background: "rgba(229,36,43,.13)", border: "1px solid rgba(229,36,43,.55)", fontSize: 12, lineHeight: 1.6 }}>
              {p.alertas.map((a, i) => <div key={i}>⚠ {avisoComLinks(a)}</div>)}
            </div>
          )}
          {p.inclusos?.length > 0 && (
            <div data-testid="inclusos">
              <div style={miniRotulo}>ITENS INCLUSOS</div>
              {p.inclusos.map((t, i) => <div key={i} style={{ fontFamily: mono, fontSize: 11, lineHeight: 1.7, color: "var(--sm-t75, rgba(245,240,232,.75))" }}>☆ {t}</div>)}
            </div>
          )}
          {p.brinde && (
            <div data-testid="brinde" style={{ padding: "8px 10px", borderRadius: 8, border: "1px dashed var(--sm-t30, rgba(245,240,232,.3))", background: "var(--sm-f04, rgba(245,240,232,.04))" }}>
              <div style={miniRotulo}>BRINDE DE PRÉ-VENDA</div>
              <div style={{ fontFamily: mono, fontSize: 11, lineHeight: 1.6, color: "var(--offwhite)" }}>{p.brinde}</div>
            </div>
          )}
          {p.fichas?.length > 0 && <div style={miniRotulo}>FICHA DO ÁLBUM</div>}
          {p.fichas?.length > 1 && (
            <div style={{ display: "flex", gap: 6 }}>
              {p.fichas.map((x, i) => (
                <button key={x.foto} type="button" aria-pressed={i === idx} onClick={() => onTroca(i)}
                  style={{ flex: 1, padding: "8px 4px", borderRadius: 6, border: `1px solid ${i === idx ? "var(--offwhite)" : "var(--sm-t20, rgba(245,240,232,.2))"}`, background: i === idx ? "var(--sm-t15, rgba(245,240,232,.15))" : "transparent", color: "var(--offwhite)", fontFamily: mono, fontSize: 10, fontWeight: i === idx ? 700 : 400, letterSpacing: ".5px", cursor: "pointer" }}>{x.rotulo}</button>
              ))}
            </div>
          )}
        </div>
        {f && <img src={fotoDe(f.foto)} alt={`${p.nome} · ${f.rotulo}`} style={{ display: "block", width: "100%", height: "auto", background: "#000" }} />}
      </div>
    </Janela>
  );
}

// comparativo entre as versões: tabela que rola, com a coluna das linhas e o cabeçalho fixos
function ComparaVersoes({ cfg, produtos, onFechar }) {
  const c = cfg.comparar;
  const col = c.colunas.map(k => produtos.find(p => p.id === k.id));
  const cel = { padding: "8px 10px", borderBottom: "1px solid var(--sm-t10, rgba(245,240,232,.1))", fontFamily: mono, fontSize: 11, lineHeight: 1.5, verticalAlign: "top", minWidth: 128 };
  const fixa = { position: "sticky", left: 0, zIndex: 1, background: "#17171b", minWidth: 92, maxWidth: 92, fontWeight: 700, color: "var(--sm-t60, rgba(245,240,232,.6))" };
  return (
    <Janela rotulo={c.titulo.toUpperCase()} onFechar={onFechar} largura={900}>
      <div data-testid="comparativo" style={{ overflow: "auto", flex: 1 }}>
        <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
          <thead>
            <tr>
              <th style={{ ...cel, ...fixa, position: "sticky", top: 0, left: 0, zIndex: 3 }} />
              {c.colunas.map((k, i) => <th key={k.id} style={{ ...cel, position: "sticky", top: 0, zIndex: 2, background: "#17171b", textAlign: "left", fontWeight: 800, letterSpacing: "1px", color: col[i]?.opcoes.every(o => travada(o) && !o.emBreve) ? "#ff5a60" : "var(--offwhite)" }}>{k.rotulo}</th>)}
            </tr>
          </thead>
          <tbody>
            {c.valor !== false && (
              <tr>
                <td style={{ ...cel, ...fixa }}>Valor</td>
                {col.map((p, i) => {
                  const o = p?.opcoes[0], semPreco = o?.preco == null, esg = !o || travada(o);
                  // sem preço: mostra o aviso da opção (EM BREVE, ESGOTADO); com preço travado: preço riscado e o aviso embaixo
                  return <td key={c.colunas[i].id} style={{ ...cel, fontSize: 13, fontWeight: 800, color: esg ? "var(--sm-t50, rgba(245,240,232,.5))" : "var(--verde)" }}>
                    {semPreco ? <span style={{ color: o?.emBreve ? "var(--verde)" : "#ff5a60" }}>{o?.trava || "EM BREVE"}</span> : <>
                      <span style={esg ? { textDecoration: "line-through" } : undefined}>{fmtReais(o.preco)}</span>
                      {esg && <div style={{ fontSize: 10, color: "#ff5a60", textDecoration: "none" }}>{o.trava || "INDISPONÍVEL"}</div>}
                    </>}
                  </td>;
                })}
              </tr>
            )}
            {c.linhas.map(l => (
              <tr key={l.rotulo}>
                <td style={{ ...cel, ...fixa }}>{l.rotulo}</td>
                {l.valores.map((v, i) => <td key={i} style={{ ...cel, color: l.alerta?.includes(i) ? "#ff7a7f" : v === "—" ? "var(--sm-t35, rgba(245,240,232,.35))" : "var(--sm-t85, rgba(245,240,232,.9))", fontWeight: l.alerta?.includes(i) ? 700 : 400 }}>{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Janela>
  );
}

// Quanto já foi pedido de cada opção (por id), para os limites de estoque (opção.maxTotal).
// Ficam de fora os cancelados e os pedidos anteriores a cfg.contarDesde (ou, sem ele, a cfg.abreEm). null = não consegui ler (o formulário não trava).
async function contarPedidos(cfg) {
  const desde = cfg.contarDesde || cfg.abreEm;
  let q = supabase.from(tabelaPublica(cfg.tabela)).select("itens").neq("status", "cancelado");
  if (desde) q = q.gte("created_at", desde.toISOString());
  const { data, error } = await q.limit(1000);
  if (error || !data) return null;
  const soma = {};
  data.forEach(p => (p.itens || []).forEach(i => { soma[i.id] = (soma[i.id] || 0) + Math.max(0, (Number(i.qtd) || 0) - (Number(i.prereserva) || 0)); }));
  return soma;
}

// aviso com **negrito** e links (http/https) clicáveis
function avisoComLinks(texto) {
  // [texto](/caminho) vira link; o resto segue com **negrito** e URLs soltas
  if (/\[[^\]]+\]\([^)\s]+\)/.test(texto)) {
    return texto.split(/(\[[^\]]+\]\([^)\s]+\))/g).map((parte, n) => {
      const m = parte.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      return m ? <a key={n} href={m[2]} style={{ color: "var(--laranja)", textDecoration: "underline" }}>{m[1]}</a> : <span key={n}>{avisoComLinks(parte)}</span>;
    });
  }
  return texto.split("**").map((trecho, k) => {
    const partes = trecho.split(/(https?:\/\/[^\s]*[^\s.,;:!?)])/g).map((parte, j) => /^https?:\/\//.test(parte)
      ? <a key={j} href={parte} target="_blank" rel="noopener noreferrer" style={{ color: "var(--laranja)", textDecoration: "underline", wordBreak: "break-all" }}>{parte}</a>
      : parte);
    return k % 2 ? <strong key={k}>{partes}</strong> : <span key={k}>{partes}</span>;
  });
}

// ── Ao vivo e histórico públicos ─────────────────────────────────────────────
// Lê só colunas sem dados pessoais (nada de nome, e-mail ou @): quem pediu aparece sempre como "@***".
// Única exceção: os pedidos da própria joiner logada (achados pelo @ dela) aparecem com o @ real e a marca "seu pedido".
function PainelPublico({ aba, cfg, produtos, meuSocial = "" }) {
  const [pedidos, setPedidos] = useState(null);
  const [atualizado, setAtualizado] = useState(null);
  const [meusIds, setMeusIds] = useState({});   // id do pedido -> @ gravado nele

  useEffect(() => {
    const bruto = (meuSocial || "").trim(), sem = bruto.replace(/^@/, "");
    if (!sem) { setMeusIds({}); return; }
    let vivo = true;
    // login ligado: o banco entrega só os pedidos DESTA conta (meus_pedidos); desligado, nas tabelas fechadas ao visitante (Q4b) a função do servidor diz quais pedidos são desse @
    const buscar = () => (JOINERS_AUTH_ATIVO && tabelaQ4(cfg.tabela)
      ? supabase.rpc("meus_pedidos", { p_tabela: cfg.tabela }).then(({ data }) => ({ data: (data || []).map(r => ({ id: r.id, social: r.social })) }))
      : tabelaQ4(cfg.tabela)
      ? meusIdsFechados(cfg.tabela, sem).then(data => ({ data }))
      : supabase.from(cfg.tabela).select("id, social").in("social", [...new Set([bruto, sem, "@" + sem])]).limit(200))
      .then(({ data }) => { if (vivo && data) setMeusIds(Object.fromEntries(data.map(r => [r.id, r.social]))); });
    buscar();
    const t = setInterval(buscar, 15000);
    return () => { vivo = false; clearInterval(t); };
  }, [cfg.tabela, meuSocial]);

  useEffect(() => {
    let vivo = true;
    const buscar = () => supabase.from(tabelaPublica(cfg.tabela)).select("id, itens, qtd_total, valor_total, status, created_at")
      .order("created_at", { ascending: false }).limit(500)
      .then(({ data }) => { if (vivo && data) { setPedidos(data); setAtualizado(new Date()); } });
    buscar();
    const t = setInterval(buscar, 15000);
    return () => { vivo = false; clearInterval(t); };
  }, [cfg.tabela]);

  if (!pedidos) return <div style={{ fontFamily: mono, fontSize: 11, color: "var(--sm-t30, rgba(245,240,232,.3))", padding: "20px 0", textAlign: "center" }}>carregando...</div>;

  const hora = d => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  // pedidos feitos antes da abertura (testes) ficam fora das abas públicas até a hora de abrir; depois aparecem com o horário da abertura (o painel admin mantém o horário real)
  const abre = cfg.abreEm ? cfg.abreEm.getTime() : 0;
  const publicos = abre && Date.now() < abre ? [] : pedidos;
  const horaDe = p => hora(abre && new Date(p.created_at).getTime() < abre ? cfg.abreEm : p.created_at);
  const validos = publicos.filter(p => p.status !== "cancelado");
  // posição na fila = ordem de chegada entre os pedidos não cancelados (1 = o primeiro a pedir)
  const ordem = [...validos].sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || String(a.id).localeCompare(String(b.id)));
  const posDe = Object.fromEntries(ordem.map((p, i) => [p.id, i + 1]));
  const soMeu = !!cfg.historicoSoMeu;   // histórico só com os pedidos da própria joiner; o "ao vivo" mostra todos, com a posição dela

  // mesmo cartão nas duas abas: o @ é "@***" (a consulta nem traz o nome, e-mail ou @), menos nos pedidos da própria joiner
  const cartoes = (lista, comPosicao = false) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {lista.map(p => {
        const meu = meusIds[p.id];
        return (
        <div key={p.id} style={{ background: meu ? "rgba(255,92,26,.06)" : "var(--sm-t03, rgba(245,240,232,.03))", border: `1px solid ${meu ? "rgba(255,92,26,.35)" : "var(--sm-t08, rgba(245,240,232,.08))"}`, borderRadius: 12, padding: "12px 14px", opacity: p.status === "cancelado" ? .6 : 1 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: mono, fontSize: 11, marginBottom: 6 }}>
            <span style={{ fontWeight: 700 }}>{meu ? <>{meu} <span style={{ fontSize: 9, fontWeight: 400, color: "var(--laranja)", border: "1px solid rgba(255,92,26,.45)", borderRadius: 10, padding: "1px 7px", marginLeft: 4 }}>seu pedido{comPosicao && posDe[p.id] ? ` · posição #${posDe[p.id]} de ${ordem.length}` : ""}</span></> : "@***"}</span>
            <span style={{ color: "var(--sm-t40, rgba(245,240,232,.4))" }}>{horaDe(p)}</span>
          </div>
          {(p.itens || []).map((i, k) => (
            <div key={k} style={{ fontFamily: mono, fontSize: 10, lineHeight: 1.8, color: "var(--sm-t65, rgba(245,240,232,.65))" }}>☆ {i.qtd}× {i.produto} — {i.opcao}{Number(i.prereserva) > 0 && <span style={{ color: "#FF9F40" }}> ({i.prereserva} pré-reserva)</span>}</div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: mono, fontSize: 10, marginTop: 6 }}>
            <span style={{ color: p.status === "confirmado" ? "#4ade80" : p.status === "cancelado" ? "#ff6b6b" : "var(--sm-t40, rgba(245,240,232,.4))" }}>{p.status === "confirmado" ? "confirmado" : p.status === "cancelado" ? "cancelado" : "aguardando confirmação"}</span>
            <span style={{ color: "var(--laranja)", fontWeight: 700 }}>{p.qtd_total} un · {fmtReais(p.valor_total)}</span>
          </div>
        </div>
        );
      })}
    </div>
  );
  const vazio = <div style={{ fontFamily: mono, fontSize: 12, color: "var(--sm-t35, rgba(245,240,232,.35))", textAlign: "center", padding: "30px 0" }}>Nenhum pedido ainda.</div>;

  if (aba === "aovivo") {
    return (
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: mono, fontSize: 10, color: "var(--sm-t40, rgba(245,240,232,.4))", marginBottom: 14 }}>
          <span><span style={{ color: "#4ade80" }}>●</span> AO VIVO · atualiza a cada 15s</span>
          <span>{validos.length} pedido{validos.length !== 1 ? "s" : ""} · {validos.reduce((a, p) => a + (Number(p.qtd_total) || 0), 0)} un</span>
        </div>
        {soMeu && meuSocial && (() => {
          const minhas = ordem.map((p, i) => ({ id: p.id, pos: i + 1 })).filter(x => meusIds[x.id]);
          return (
            <div style={{ background: "rgba(255,92,26,.07)", border: "1px solid rgba(255,92,26,.25)", borderRadius: 10, padding: "12px 14px", marginBottom: 14, fontFamily: mono, fontSize: 11, lineHeight: 1.7, color: "var(--sm-t80, rgba(245,240,232,.8))" }}>
              {minhas.length
                ? <>☆ {minhas.length === 1 ? "Seu pedido está na" : "Seus pedidos estão nas"} <strong>posição {minhas.map(x => "#" + x.pos).join(", ")}</strong> de {ordem.length} (ordem de chegada, sem contar cancelados).</>
                : <>☆ Você ainda não tem pedido na fila.</>}
            </div>
          );
        })()}
        {validos.length ? cartoes(validos, soMeu) : vazio}
        {atualizado && <div style={{ fontFamily: mono, fontSize: 9, color: "var(--sm-t25, rgba(245,240,232,.25))", textAlign: "center", marginTop: 14 }}>atualizado às {atualizado.toLocaleTimeString("pt-BR")}</div>}
      </div>
    );
  }

  return (
    <div>
      <div style={{ background: "rgba(255,92,26,.07)", border: "1px solid rgba(255,92,26,.2)", borderRadius: 10, padding: "12px 14px", marginBottom: 16, fontFamily: mono, fontSize: 11, lineHeight: 1.7, color: "var(--sm-t75, rgba(245,240,232,.75))" }}>
        ☆ Seu item estará disponível para o pagamento <strong>somente após a confirmação da seller</strong>.
      </div>
      {soMeu ? (() => {
        // só os pedidos da própria joiner (achados pelo @ dela), cancelados inclusive, para ela conferir o que pediu
        const meus = publicos.filter(p => meusIds[p.id]);
        return (
          <>
            <div style={{ fontFamily: mono, fontSize: 10, color: "var(--sm-t40, rgba(245,240,232,.4))", marginBottom: 14 }}>MEUS PEDIDOS · {meus.length} pedido{meus.length !== 1 ? "s" : ""}</div>
            {!meuSocial
              ? <div style={{ fontFamily: mono, fontSize: 12, color: "var(--sm-t35, rgba(245,240,232,.35))", textAlign: "center", padding: "30px 0" }}>Entre na sua conta para ver os seus pedidos.</div>
              : meus.length ? cartoes(meus) : <div style={{ fontFamily: mono, fontSize: 12, color: "var(--sm-t35, rgba(245,240,232,.35))", textAlign: "center", padding: "30px 0" }}>Você ainda não fez nenhum pedido.</div>}
          </>
        );
      })() : (
        <>
          <div style={{ fontFamily: mono, fontSize: 10, color: "var(--sm-t40, rgba(245,240,232,.4))", marginBottom: 14 }}>HISTÓRICO · {publicos.length} pedido{publicos.length !== 1 ? "s" : ""}</div>
          {publicos.length ? cartoes(publicos) : vazio}
        </>
      )}
    </div>
  );
}

// ── Formulário público ───────────────────────────────────────────────────────
// interno: renderizada dentro do app (que já tem cabeçalho e abas), então sem a barra própria nem a altura de tela cheia
export function SmolMerchFormPage({ pixKey, cfg = SMOLMERCH_CFG, produtos = SMOLMERCH_PRODUTOS, fotoDe = foto, interno = false, topo = null }) {
  const encerrado = !!cfg.deadline && new Date() > cfg.deadline;
  // cfg.imediatoAte (opcional): depois dessa hora só resta o "pagar depois"
  const imediatoEncerrado = !!cfg.imediatoAte && new Date() > cfg.imediatoAte;
  const [claim,      setClaim]       = useState(() => { try { return JSON.parse(localStorage.getItem("anticeg_user_v2"))?.cog || ""; } catch { return ""; } });
  const [nome,        setNome]        = useState("");
  const [email,       setEmail]       = useState("");
  const [social,      setSocial]      = useState("");
  const [qtds,        setQtds]        = useState({});
  const [pagamento,   setPagamento]   = useState(cfg.pagamentoAgora === false || imediatoEncerrado ? "depois" : "pix");
  const [comprovante, setComprovante] = useState(null);
  const [pixCopiado,  setPixCopiado]  = useState(false);
  const [status,      setStatus]      = useState("idle");
  const [erro,        setErro]        = useState("");
  const [pedidoId,    setPedidoId]    = useState(null);
  const [repetido,    setRepetido]    = useState(null);   // pedido igual que a pessoa já tem (cfg.avisarRepetido): pede confirmação antes de enviar outro
  const [lightbox,    setLightbox]    = useState(null);
  const [avisoAberto, setAvisoAberto] = useState(null);   // aviso expansível (objeto { texto, detalhe }) aberto
  const [ficha,        setFicha]       = useState(null);   // janela de detalhes aberta: { p, idx } (só com p.inclusos/brinde/fichas)
  const [comparando,   setComparando]  = useState(false);  // janela "comparar versões" aberta (só com cfg.comparar)
  const [seletor,     setSeletor]     = useState(null);   // produto com várias opções aberto na janela "ESCOLHER ..." (só no modo em colunas)
  const [aba,         setAba]         = useState("pedido"); // pedido | aovivo | historico (só com cfg.aoVivo)
  // cfg.secoes (opcional): ["ATEEZ", ...] separa os produtos em abas; cada produto traz p.secao
  const [secao,       setSecao]       = useState(cfg.secoes?.[0] || null);
  // cfg.filtroMembro (opcional): [{ id, rotulo }] = botões que mostram só os produtos com p.membro igual ao id
  const [membro,      setMembro]      = useState("");
  // cfg.confirmacao (opcional): texto de uma caixa que precisa estar marcada para enviar o pedido
  const [ciente,      setCiente]      = useState(false);
  // cfg.observacoes (opcional): { rotulo, exemplo } = campo de texto livre, gravado na coluna "observacoes" do pedido
  const [obs,         setObs]         = useState("");
  // cfg.dadosTravados: quem está logada vê os dados do cadastro travados, com o botão "Editar" (vale só para este pedido), como no DICON
  const [logado]                      = useState(() => { try { return !!JSON.parse(localStorage.getItem("anticeg_user_v2"))?.cog; } catch { return false; } });
  const [editando,    setEditando]    = useState(false);
  const [cadastroCompleto, setCadastroCompleto] = useState(false);   // o cadastro já tem nome do site e e-mail
  const [socialDoCadastro, setSocialDoCadastro] = useState(false);   // o cadastro já tem o @
  // limites de estoque por opção (maxTotal): quanto já foi pedido por todo mundo, atualizado a cada 15s
  const [vendidos,    setVendidos]    = useState({});
  const temLimite = produtos.some(p => p.opcoes.some(o => o.maxTotal != null));
  useEffect(() => {
    if (!temLimite) return;
    let vivo = true;
    const buscar = () => contarPedidos(cfg).then(v => { if (vivo && v) setVendidos(v); });
    buscar();
    const t = setInterval(buscar, 15000);
    return () => { vivo = false; clearInterval(t); };
  }, [temLimite, cfg]);
  const restam = (o, v = vendidos) => travada(o) ? 0 : o.maxTotal == null ? Infinity : Math.max(0, o.maxTotal - (v[o.id] || 0));
  // opção com prereserva:true: acabou o estoque (maxTotal), mas ainda dá para pedir; o que passar do que resta fica em PRÉ-RESERVA
  const preDe = (o, q, v = vendidos) => o.prereserva && o.maxTotal != null ? Math.max(0, q - restam(o, v)) : 0;
  // cfg.abreEm: o formulário só aceita pedidos a partir dessa hora; até lá o botão mostra a contagem regressiva
  const [relogio,     setRelogio]     = useState(() => Date.now());
  useEffect(() => {
    if (!cfg.abreEm || Date.now() >= cfg.abreEm.getTime()) return;
    const t = setInterval(() => { setRelogio(Date.now()); if (Date.now() >= cfg.abreEm.getTime()) clearInterval(t); }, 1000);
    return () => clearInterval(t);
  }, [cfg.abreEm]);
  const faltamMs = cfg.abreEm ? Math.max(0, cfg.abreEm.getTime() - relogio) : 0;
  const aindaNaoAbriu = faltamMs > 0;
  const contagem = (() => { const s = Math.ceil(faltamMs / 1000), p = n => String(n).padStart(2, "0"); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s % 3600 / 60))}:${p(s % 60)}`; })();

  // se a pessoa está logada, preenche nome, e-mail e @ a partir do cadastro
  useEffect(() => {
    if (!claim) return;
    supabase.from("joiners").select("nome_site,twitter,email").eq("cog", claim).single()
      .then(({ data: j }) => {
        if (j?.nome_site) setNome(j.nome_site);
        if (j?.email)     setEmail(j.email);
        if (j?.twitter)   setSocial(j.twitter);
        // a trava vale pelo que veio do CADASTRO (não pelo que a pessoa digita): cadastro sem nome do site/e-mail fica livre para preencher
        setCadastroCompleto(!!j?.nome_site?.trim() && !!j?.email?.trim());
        setSocialDoCadastro(!!j?.twitter?.trim());
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- só no primeiro carregamento
  }, []);

  const todasOpcoes = produtos.flatMap(p => p.opcoes.map(o => ({ ...o, produto: p.nome })));
  const escolhidos = todasOpcoes.filter(o => (qtds[o.id] || 0) > 0);
  const qtdTotal = escolhidos.reduce((a, o) => a + qtds[o.id], 0);
  const qtdPre = escolhidos.reduce((a, o) => a + preDe(o, qtds[o.id]), 0);                       // unidades em pré-reserva
  const total = escolhidos.reduce((a, o) => a + (qtds[o.id] - preDe(o, qtds[o.id])) * o.preco, 0);   // só o garantido (pré-reserva não se paga agora)
  const totalPre = escolhidos.reduce((a, o) => a + preDe(o, qtds[o.id]) * o.preco, 0);
  const soPre = qtdTotal > 0 && qtdTotal === qtdPre;                                                  // pedido só com pré-reserva: nada a pagar agora
  // regras por produto (opcionais): maxPorOpcao = limite por opção; todasOuNenhuma = as opções só saem juntas (ex.: set de 3 membros)
  const ajustar = (id, delta) => setQtds(q => {
    const p = produtos.find(pr => pr.opcoes.some(o => o.id === id));
    const op = p?.opcoes.find(o => o.id === id);
    const novo = Math.min(p?.maxPorOpcao || 20, op?.prereserva ? Infinity : restam(op || {}), Math.max(0, (q[id] || 0) + delta));
    const prox = p?.todasOuNenhuma ? { ...q, ...Object.fromEntries(p.opcoes.map(o => [o.id, novo])) } : { ...q, [id]: novo };
    // exigeTodos (na opção): só sai junto com todas as outras do produto e em no máximo a menor quantidade delas (ex.: Hyunjin só fechando o set OT8)
    const dep = p?.opcoes.filter(o => o.exigeTodos) || [];
    if (dep.length) {
      const menorBase = Math.min(...p.opcoes.filter(o => !o.exigeTodos).map(o => prox[o.id] || 0));
      dep.forEach(o => { prox[o.id] = Math.min(prox[o.id] || 0, menorBase); });
    }
    return prox;
  });

  // cadastrada: os dados vieram do cadastro, então os campos de identificação não precisam aparecer
  const cadastrada = !!cfg.ocultarSeCadastrada && !!claim && cadastroCompleto && !!nome.trim() && !!email.trim();

  async function handleSubmit(e, confirmouRepetido = false) {
    e.preventDefault();
    if (cfg.bloqueado || aindaNaoAbriu) return;
    // cfg.fechaNoClique: a tela pode ter ficado aberta e o prazo ter passado
    if (cfg.fechaNoClique && cfg.deadline && new Date() > cfg.deadline) { setErro(`Os pedidos encerraram em ${cfg.pedidosAte}.`); return; }
    if (!qtdTotal || !nome.trim() || !email.trim()) { setErro("Preencha nome, e-mail e escolha ao menos 1 item."); return; }
    const travado = escolhidos.find(travada);
    if (travado) { setErro(`${travado.produto} — ${travado.label}: ${String(travado.trava).toLowerCase()}. Tire esse item do pedido.`); return; }
    if (cfg.confirmacao && !ciente) { setErro("Marque a confirmação no fim do formulário para enviar o pedido."); return; }
    // a página pode ter ficado aberta e o imediato ter encerrado nesse meio tempo: confere a hora no clique, não a da última tela
    if (cfg.imediatoAte && new Date() > cfg.imediatoAte && pagamento !== "depois" && !soPre) {setPagamento("depois"); setErro(cfg.erroImediatoEncerrado || "O pagamento imediato encerrou. Confira e envie de novo."); return; }
    if (pagamento === "pix" && !comprovante && !soPre) { setErro("Anexe o comprovante do PIX."); return; }
    if (pagamento === "cartao" && cfg.cartaoComprovante && !comprovante && !soPre) { setErro("Pague no link do cartão e anexe o comprovante do pagamento."); return; }
    setStatus("enviando"); setErro("");
    const itensConferidos = escolhidos.map(o => ({ id: o.id, qtd: qtds[o.id] }));
    if (cfg.avisarRepetido && !confirmouRepetido) {
      const igual = await meuPedidoIgual(cfg, itensConferidos, email);
      if (igual) { setRepetido(igual); setStatus("idle"); return; }
    }
    setRepetido(null);

    // alguém pode ter pedido o último enquanto esta pessoa preenchia: confere o limite de novo antes de gravar
    if (temLimite) {
      const v = await contarPedidos(cfg);
      if (v) {
        setVendidos(v);
        // acabou o estoque enquanto a pessoa preenchia: o valor a pagar mudou, então ela precisa revisar antes de enviar
        const mudou = escolhidos.find(o => preDe(o, qtds[o.id], v) !== preDe(o, qtds[o.id]));
        if (mudou) { setStatus("idle"); setErro(`${mudou.produto} — ${mudou.label}: o estoque mudou e parte do pedido virou pré-reserva. Confira o total e envie de novo.`); return; }
        const estourou = escolhidos.find(o => !o.prereserva && qtds[o.id] > restam(o, v));
        if (estourou) {
          const r = restam(estourou, v);
          setStatus("idle");
          setErro(r === 0 ? `${estourou.produto} — ${estourou.label} acabou de esgotar. Tire esse item do pedido.` : `${estourou.produto} — ${estourou.label}: restam só ${r}. Ajuste a quantidade.`);
          return;
        }
      }
    }

    // o id é gerado aqui (não precisa ler o pedido de volta do banco) e também dá nome ao comprovante
    const id = crypto.randomUUID();
    let comprovanteUrl = null;
    if ((pagamento === "pix" || (pagamento === "cartao" && cfg.cartaoComprovante)) && comprovante) {
      const ext  = comprovante.name.split(".").pop();
      const path = `${cfg.pasta}/${id}.${ext}`;
      const { error: upErr } = await enviarArquivoSeguro("comprovantes", path, comprovante, { upsert: false });
      if (upErr) { setStatus("idle"); setErro("Erro ao enviar comprovante: " + upErr.message); return; }
      const { data: { publicUrl } } = supabase.storage.from("comprovantes").getPublicUrl(path);
      comprovanteUrl = publicUrl;
    }

    const { error } = await criarPedidoLoja(cfg.tabela, {
      id, nome: nome.trim(), email: email.trim(), social: social.trim() || null,
      ...(cfg.observacoes && obs.trim() ? { observacoes: obs.trim().slice(0, 500) } : {}),
      ...(confirmouRepetido ? { confirmou_repetido: true } : {}),   // só quem clicou em "SIM, ENVIAR OUTRO IGUAL": a trava de 3 minutos do servidor deixa passar
      itens: escolhidos.map(o => ({ id: o.id, produto: o.produto, opcao: o.label, preco: o.preco, qtd: qtds[o.id], ...(preDe(o, qtds[o.id]) > 0 ? { prereserva: preDe(o, qtds[o.id]) } : {}) })),
      qtd_total: qtdTotal, valor_total: total,
      forma_pagamento: soPre ? "depois" : pagamento, comprovante_url: comprovanteUrl,
      status: soPre || pagamento === "depois" ? "pendente" : pagamento === "pix" ? "aguardando" : "cartao",
    });
    if (error) {
      setStatus("idle");
      let repetidoAgora = erroEhPedidoRepetido(error);
      if (!repetidoAgora && cfg.avisarRepetido && !confirmouRepetido) {   // a trava barrou, mas a função do servidor só devolve "não foi possível registrar": confere se o pedido igual entrou agora há pouco
        const igual = await meuPedidoIgual(cfg, itensConferidos, email);
        repetidoAgora = !!igual && pedidoFeitoAgora(igual);
      }
      setErro(repetidoAgora ? MSG_PEDIDO_REPETIDO_SERVIDOR : "Erro: " + (error.message || JSON.stringify(error)));
      return;
    }
    setPedidoId(id.slice(0, 8));

    if (pagamento === "cartao" && !soPre && !cfg.cartaoComprovante) window.open("https://linknabio.gg/anticeg-comu", "_blank");   // com cartaoComprovante a pessoa já pagou no link antes de enviar
    setStatus("sucesso");
  }

  const inputStyle = { width: "100%", background: "var(--sm-f06, rgba(245,240,232,.06))", border: "1px solid var(--sm-t12, rgba(245,240,232,.12))", borderRadius: 8, padding: "10px 14px", color: "var(--offwhite)", fontFamily: mono, fontSize: 13, outline: "none", boxSizing: "border-box" };
  const labelStyle = { fontFamily: mono, fontSize: 10, letterSpacing: "1.5px", color: "var(--sm-t40, rgba(245,240,232,.4))", textTransform: "uppercase", marginBottom: 6, display: "block" };
  // campo travado fica mais apagado e sem cursor de digitação; sem nome ou e-mail (cadastro incompleto) os campos ficam livres
  const campo = trava => trava ? { ...inputStyle, background: "var(--sm-f03, rgba(245,240,232,.03))", color: "var(--sm-t70, rgba(245,240,232,.7))", cursor: "default" } : inputStyle;
  const travado = !!cfg.dadosTravados && logado && cadastroCompleto && !editando && !!nome.trim() && !!email.trim();
  const caixa = { background: "var(--sm-f04, rgba(245,240,232,.04))", border: "1px solid var(--sm-t10, rgba(245,240,232,.1))", borderRadius: 10, padding: "14px 16px", fontFamily: mono, fontSize: 11, color: "var(--sm-t60, rgba(245,240,232,.6))", lineHeight: 1.7 };
  // botão de reserva do pagamento no cartão (só no fluxo com comprovante do cartão): aparece na tela do cartão e junto de qualquer erro de envio
  const botaoLinkErro = (
    <a href={cfg.linkCartao || "https://linknabio.gg/anticeg-comu"} target="_blank" rel="noopener noreferrer"
      style={{ display: "block", textAlign: "center", padding: "10px 12px", borderRadius: 8, border: "1px dashed var(--sm-t30, rgba(245,240,232,.3))", color: "var(--sm-t80, rgba(245,240,232,.8))", fontFamily: mono, fontSize: 11, lineHeight: 1.5, textDecoration: "none" }}>
      Em caso de erro, esse é o link do pagamento no cartão →
      <div style={{ marginTop: 4, color: "var(--laranja)", textDecoration: "underline", wordBreak: "break-all" }}>{cfg.linkCartao || "https://linknabio.gg/anticeg-comu"}</div>
    </a>
  );
  const agora = pagamento !== "depois";
  // produtos da aba escolhida (sem cfg.secoes: todos) e quantas unidades já estão marcadas em cada aba
  const visiveis = (cfg.secoes ? produtos.filter(p => p.secao === secao) : produtos).filter(p => !membro || p.membro === membro);
  // cfg.secoesEmTitulos (opcional): um título (p.secao) antes do primeiro produto de cada categoria
  const tituloDaSecao = i => cfg.secoesEmTitulos && (i === 0 || visiveis[i - 1].secao !== visiveis[i].secao)
    ? <div role="heading" aria-level={2} style={{ gridColumn: "1 / -1", marginTop: i ? 14 : 0, fontFamily: mono, fontSize: 12, fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase", color: "var(--offwhite)", borderBottom: "1px solid var(--sm-t15, rgba(245,240,232,.15))", paddingBottom: 6 }}>{visiveis[i].secao}</div>
    : null;
  const filtros = !cfg.filtroMembro ? null : (
    <div role="group" aria-label="Filtrar por membro ou personagem" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
      {[{ id: "", rotulo: "Todos" }, ...cfg.filtroMembro].map(f => {
        const on = membro === f.id;
        return <button key={f.id || "todos"} type="button" aria-pressed={on} onClick={() => setMembro(f.id)}
          style={{ padding: "7px 10px", borderRadius: 20, border: `1px solid ${on ? "var(--laranja)" : "var(--sm-t20, rgba(245,240,232,.2))"}`, background: on ? "rgba(255,92,26,.18)" : "transparent", color: on ? "var(--laranja)" : "var(--sm-t70, rgba(245,240,232,.7))", fontFamily: mono, fontSize: 10, cursor: "pointer" }}>{f.rotulo}</button>;
      })}
    </div>
  );
  // cfg.comparar (opcional): botão que abre o comparativo das versões
  const botaoComparar = !cfg.comparar ? null : (
    <button type="button" data-testid="botao-comparar" onClick={() => setComparando(true)}
      style={{ width: "100%", marginBottom: 14, padding: "12px 0", borderRadius: 8, border: "1px solid var(--verde, var(--laranja))", background: "var(--sm-f04, rgba(245,240,232,.04))", color: "var(--verde, var(--laranja))", fontFamily: mono, fontSize: 12, fontWeight: 700, letterSpacing: "1.5px", cursor: "pointer" }}>
      {cfg.comparar.botao || "⇄ COMPARAR VERSÕES"}
    </button>
  );
  // preço grande logo abaixo do nome (cfg.precoDestaque); produto 100% travado (ex.: esgotado) mostra o preço riscado
  // sem preço (o.emBreve) aparece "EM BREVE"; sem preço e sem emBreve (ex.: esgotado) a linha do preço some
  const precoTopoDe = p => {
    if (!cfg.precoDestaque) return null;
    if (p.opcoes.length > 1) {   // várias opções: EM BREVE se nenhuma tem preço; o preço se todas custam igual; senão "a partir de"
      const precos = p.opcoes.map(o => o.preco).filter(v => typeof v === "number");
      if (!precos.length) return p.opcoes.every(o => o.emBreve) ? { texto: "EM BREVE", riscado: false } : null;
      const min = Math.min(...precos), max = Math.max(...precos);
      return { texto: min === max ? fmtReais(min) : `a partir de ${fmtReais(min)}`, riscado: p.opcoes.every(travada) };
    }
    const o = p.opcoes[0];
    if (o.preco == null) return o.emBreve ? { texto: "EM BREVE", riscado: false } : null;
    return { texto: fmtReais(o.preco), riscado: travada(o) };
  };
  const contSecao = nome => produtos.filter(p => p.secao === nome).reduce((t, p) => t + p.opcoes.reduce((a, o) => a + (qtds[o.id] || 0), 0), 0);
  const abasSecoes = !cfg.secoes ? null : (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
      {cfg.secoes.map(nome => {
        const on = secao === nome, c = contSecao(nome);
        return (
          <button key={nome} type="button" onClick={() => setSecao(nome)}
            style={{ flex: "1 1 0", minWidth: 96, padding: "10px 8px", borderRadius: 8, border: `1px solid ${on ? "var(--laranja)" : "var(--sm-t15, rgba(245,240,232,.15))"}`, background: on ? "rgba(255,92,26,.12)" : "transparent", color: on ? "var(--laranja)" : "var(--sm-t60, rgba(245,240,232,.6))", fontFamily: mono, fontSize: 11, letterSpacing: "1px", cursor: "pointer" }}>
            {nome}{c > 0 ? ` (${c})` : ""}
          </button>
        );
      })}
    </div>
  );

  return (
    <div style={{ minHeight: interno ? 0 : "100vh", background: "var(--bg)", color: "var(--offwhite)", display: "flex", flexDirection: "column", alignItems: "center", padding: interno ? "28px 16px 80px" : "40px 16px 80px", ...estiloDoTema(cfg.tema) }}>
      {cfg.tema && <div aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: -1, background: cfg.tema.fundo }} />}
      {cfg.neve && <Neve />}   {/* cfg.neve: neve caindo por cima do fundo (só enfeite; não recebe clique) */}
      {lightbox && (
        <div onClick={() => setLightbox(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.85)", zIndex: 999, display: "flex", alignItems: "center", justifyContent: "center", cursor: "zoom-out" }}>
          <img src={lightbox} alt="produto" style={{ maxWidth: "92vw", maxHeight: "90vh", borderRadius: 8, objectFit: "contain" }} />
        </div>
      )}
      {ficha && <DetalhesModal det={ficha} fotoDe={fotoDe} onTroca={idx => setFicha(f => ({ ...f, idx }))} onFechar={() => setFicha(null)} />}
      {comparando && cfg.comparar && <ComparaVersoes cfg={cfg} produtos={produtos} onFechar={() => setComparando(false)} />}
      {seletor && (() => {
        const ps = seletor;
        const precos = ps.opcoes.map(o => o.preco).filter(v => typeof v === "number");   // preço indefinido (null) não entra: sem nenhum, aparece "preço em breve" e não R$0,00
        const min = precos.length ? Math.min(...precos) : null, max = precos.length ? Math.max(...precos) : null;
        return (
          <div onClick={() => setSeletor(null)} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "var(--sm-veu, rgba(0,0,0,.9))", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, overflowY: "auto" }}>
            <div onClick={e => e.stopPropagation()} style={{ maxWidth: 440, width: "100%", maxHeight: "92vh", overflowY: "auto", background: "var(--sm-modal, #111)", border: "1px solid var(--sm-t10, rgba(245,240,232,.1))", borderRadius: 14, padding: 16 }}>
              <img src={fotoDe(ps.foto)} alt={ps.nome} onError={e => { e.target.style.display = "none"; }} style={{ width: "100%", maxHeight: "28vh", objectFit: "contain", borderRadius: 10, display: "block", marginBottom: 12, background: "var(--sm-f04, rgba(245,240,232,.04))" }} />
              <div style={{ fontFamily: mono, fontSize: 12, color: "var(--offwhite)", lineHeight: 1.3 }}>{ps.nome}</div>
              <div style={{ fontFamily: mono, fontSize: 15, fontWeight: 700, color: "var(--verde)", margin: "6px 0 12px" }}>{min == null && ps.opcoes.every(o => o.emBreve) ? "EM BREVE" : min === max ? fmtReais(min) : `a partir de ${fmtReais(min)}`}</div>
              <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "var(--sm-t35, rgba(245,240,232,.35))", marginBottom: 8 }}>{(ps.botao || "ESCOLHER OPÇÃO").replace(/ →$/, "").toUpperCase()} (pode marcar mais de um)</div>
              <div style={{ display: "flex", flexDirection: "column", marginBottom: 14, border: "1px solid var(--sm-t08, rgba(245,240,232,.08))", borderRadius: 10, overflow: "hidden" }}>
                {ps.opcoes.map((o, i) => {
                  const q = qtds[o.id] || 0;
                  const resta = restam(o);
                  return (
                    <div key={o.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 12px", borderTop: i ? "1px solid var(--sm-t06, rgba(245,240,232,.06))" : "none", background: q > 0 ? "rgba(255,92,26,.06)" : "transparent" }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{o.label}</div>
                        {min !== max && <div style={{ fontFamily: mono, fontSize: 11, color: "var(--sm-t45, rgba(245,240,232,.45))", marginTop: 2 }}>{fmtReais(o.preco)}</div>}
                        {o.maxTotal != null && <div style={{ fontFamily: mono, fontSize: 10, marginTop: 3, color: resta === 0 ? "#ff6b6b" : "var(--sm-t45, rgba(245,240,232,.45))" }}>{resta === 0 ? "ESGOTADO" : `restam ${resta} de ${o.maxTotal}`}</div>}
                        {travada(o) && <div><span style={estiloTrava}>{o.trava}</span></div>}
                      </div>
                      <Qty valor={q} onMenos={() => ajustar(o.id, -1)} onMais={() => ajustar(o.id, 1)} maisDesligado={!o.prereserva && q >= resta} />
                    </div>
                  );
                })}
              </div>
              <button type="button" onClick={() => setSeletor(null)} style={{ width: "100%", background: "var(--laranja)", border: "none", color: "#000", borderRadius: 8, padding: "10px", fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: "1px", cursor: "pointer" }}>CONCLUÍDO ✓</button>
            </div>
          </div>
        );
      })()}
      {cfg.cabecalho && !interno && (
        <div style={{ width: "calc(100% + 32px)", margin: "-40px -16px 28px", padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", background: "var(--sm-f04, rgba(245,240,232,.04))", borderBottom: "1px solid var(--sm-t10, rgba(245,240,232,.1))", boxSizing: "border-box", ...(cfg.tema ? BARRA_DO_SITE : null) }}>
          <a href="/" style={{ fontFamily: "'Bebas Neue',sans-serif", fontSize: 26, letterSpacing: 1, textDecoration: "none", color: "var(--offwhite)", lineHeight: 1 }}>ANTI<span style={{ color: "var(--laranja)" }}>CEG</span></a>
          <a href="/" style={{ fontFamily: mono, fontSize: 10, letterSpacing: "1px", color: "var(--sm-t55, rgba(245,240,232,.55))", textDecoration: "none", border: "1px solid var(--sm-t15, rgba(245,240,232,.15))", borderRadius: 6, padding: "6px 12px" }}>← VOLTAR AO SITE</a>
        </div>
      )}
      {/* topo (opcional): um bloco logo abaixo do cabeçalho, como as abas do Winter Village */}
      {topo && <div style={{ width: "100%", maxWidth: (cfg.colunas || 1) > 1 ? 760 : 520, marginBottom: 18 }}>{topo}</div>}
      <div style={{ width: "100%", maxWidth: (cfg.colunas || 1) > 1 ? 760 : 520 }}>
        <div style={{ marginBottom: 28, textAlign: "center" }}>
          {cfg.selo !== "" && <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "4px", color: "var(--sm-t30, rgba(245,240,232,.3))", marginBottom: 8 }}>{cfg.selo ?? "ANTI CEGS × PRÉ-VENDA"}</div>}
          {cfg.capa
            ? <div style={{ position: "relative", margin: "0 auto 4px" }}>
                <img src={fotoDe(cfg.capa)} alt={cfg.titulo} style={{ display: "block", width: "100%", height: "auto", ...(cfg.capaMistura ? { mixBlendMode: "screen" } : { borderRadius: 12 }) }} />
                {/* cfg.seloEncerrado: depois do prazo, um "ENCERRADO" grande por cima da capa */}
                {encerrado && cfg.seloEncerrado && (
                  <div data-testid="selo-encerrado" style={{ position: "absolute", inset: 0, borderRadius: 12, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div style={{ transform: "rotate(-6deg)", border: "4px solid #fff", borderRadius: 12, padding: "6px 16px", background: "rgba(0,0,0,.45)", color: "#fff", fontSize: "clamp(30px, 9vw, 72px)", fontWeight: 900, letterSpacing: "3px", lineHeight: 1.15 }}>ENCERRADO</div>
                  </div>
                )}
              </div>
            : <div style={{ fontSize: "clamp(22px,6vw,32px)", fontWeight: 900, letterSpacing: "-1px", lineHeight: 1.1 }}>{cfg.titulo}</div>}
          {cfg.sub && <div style={{ fontFamily: mono, fontSize: 11, color: "var(--sm-t50, rgba(245,240,232,.5))", marginTop: 6 }}>{cfg.sub}</div>}
          {!encerrado && cfg.pedidosAte && (
            <div style={{ marginTop: 10, fontFamily: mono, fontSize: 10, color: "var(--sm-aviso-titulo, rgba(255,92,26,.7))", letterSpacing: "1px" }}>PEDIDOS ATÉ {cfg.pedidosAte}</div>
          )}
        </div>

        {cfg.aoVivo && (
          <div style={{ display: "flex", gap: 6, marginBottom: 22 }}>
            {[["pedido", "PEDIDO"], ["aovivo", "AO VIVO ●"], ["historico", "HISTÓRICO"]].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setAba(v)}
                style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: `1px solid ${aba === v ? "var(--laranja)" : "var(--sm-t15, rgba(245,240,232,.15))"}`, background: aba === v ? "rgba(255,92,26,.12)" : "transparent", color: aba === v ? "var(--laranja)" : "var(--sm-t50, rgba(245,240,232,.5))", fontFamily: mono, fontSize: 10, fontWeight: aba === v ? 700 : 400, letterSpacing: "1px", cursor: "pointer" }}>{l}</button>
            ))}
          </div>
        )}

        {cfg.acesso && status !== "sucesso" && <AcessoConfirmado />}
        {cfg.aoVivo && aba !== "pedido" ? <PainelPublico aba={aba} cfg={cfg} produtos={produtos} meuSocial={logado ? social : ""} /> : (<>
        <div style={{ background: "var(--sm-aviso, rgba(255,92,26,.07))", border: "1px solid var(--sm-aviso-borda, rgba(255,92,26,.2))", borderRadius: 10, padding: "14px 16px", marginBottom: 28, fontSize: 12, lineHeight: 1.7, color: "var(--sm-t70, rgba(245,240,232,.7))" }}>
          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "2px", color: "var(--sm-aviso-titulo, var(--laranja))", marginBottom: 8 }}>⚠ AVISOS IMPORTANTES</div>
          {cfg.avisos.map((a, i) => typeof a === "object" ? (
            <div key={i}>
              <button type="button" onClick={() => setAvisoAberto(avisoAberto === i ? null : i)} aria-expanded={avisoAberto === i}
                style={{ background: "none", border: "none", padding: 0, margin: 0, color: "inherit", font: "inherit", cursor: "pointer", textAlign: "left" }}>
                ☆ {avisoComLinks(a.texto)} <span style={{ color: "var(--laranja)", textDecoration: "underline", whiteSpace: "nowrap" }}>{avisoAberto === i ? "fechar ▴" : "abrir ▾"}</span>
              </button>
              {avisoAberto === i && (
                <div style={{ margin: "8px 0 6px", padding: "10px 12px", borderRadius: 8, background: "var(--sm-f05, rgba(245,240,232,.05))", border: "1px solid rgba(255,92,26,.3)" }}>
                  <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "2px", color: "var(--laranja)", marginBottom: 6 }}>{a.titulo}</div>
                  {a.detalhe.map((d, j) => <div key={j} style={{ marginBottom: j < a.detalhe.length - 1 ? 6 : 0 }}>{avisoComLinks(d)}</div>)}
                </div>
              )}
            </div>
          ) : a.startsWith("》") ? <div key={i}>{avisoComLinks(a)}</div> : <div key={i}>☆ {avisoComLinks(a)}</div>)}
        </div>

        {cfg.pob && (
          <div style={{ marginTop: -14, marginBottom: 28, textAlign: "center" }} data-testid="pob">
            <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: "2px", color: "var(--sm-t60, rgba(245,240,232,.6))", marginBottom: 8 }}>{cfg.pob.titulo}</div>
            <img src={fotoDe(cfg.pob.foto)} alt={cfg.pob.titulo} loading="lazy" onClick={() => setLightbox(fotoDe(cfg.pob.foto, 2000))}
              style={{ display: "block", width: "100%", maxWidth: 360, height: "auto", margin: "0 auto", borderRadius: 12, cursor: "zoom-in" }} />
          </div>
        )}

        {cfg.avisoDestaque && !encerrado && (
          <div role="note" style={{ background: "rgba(255,214,0,.14)", border: "1px solid rgba(255,214,0,.65)", borderRadius: 10, padding: "14px 16px", marginTop: -14, marginBottom: 28, fontSize: 13, lineHeight: 1.6, fontWeight: 700, color: "var(--sm-destaque, #FFD84D)" }}>
            ☆ {cfg.avisoDestaque}
          </div>
        )}

        {encerrado ? (
          <>
            <div style={{ textAlign: "center", padding: "10px 0 28px" }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>🔒</div>
              <div style={{ fontFamily: mono, fontSize: 13, color: "var(--sm-t50, rgba(245,240,232,.5))" }}>Pedidos encerrados em {cfg.pedidosAte}.</div>
            </div>
            <div style={labelStyle}>Itens da pré-venda</div>
            {botaoComparar}
            {abasSecoes}
            {filtros}
            <div style={(cfg.colunas || 1) > 1 ? { display: "grid", gridTemplateColumns: `repeat(${cfg.colunas}, minmax(0, 1fr))`, gap: 10, alignItems: "stretch" } : { display: "flex", flexDirection: "column", gap: 14 }}>
              {visiveis.map((p, i) => (
                <Fragment key={p.id}>
                {tituloDaSecao(i)}
                <div style={{ background: "var(--sm-f03, rgba(245,240,232,.03))", border: "1px solid var(--sm-t08, rgba(245,240,232,.08))", borderRadius: 12, overflow: "hidden" }}>
                  <CabProduto p={p} fotoDe={fotoDe} grande={!!cfg.fotoGrande} onZoom={setLightbox} compacto={(cfg.colunas || 1) > 1} quadrada={cfg.fotoQuadrada || false} precoTopo={precoTopoDe(p)} />
                  <DetalhesProduto p={p} onDetalhes={setFicha} compacto={(cfg.colunas || 1) > 1} />
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {p.opcoes.map(o => (
                      <div key={o.id} style={(cfg.colunas || 1) > 1 ? { display: "flex", flexDirection: "column", gap: 4, padding: "8px 8px", borderTop: "1px solid var(--sm-t06, rgba(245,240,232,.06))" } : { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", borderTop: "1px solid var(--sm-t06, rgba(245,240,232,.06))" }}>
                        {!((cfg.colunas || 1) > 1 && p.opcoes.length === 1 && o.label === p.nome) && <div style={{ fontSize: (cfg.colunas || 1) > 1 ? 11 : 13, fontWeight: 600 }}>{o.label}</div>}
                        <div style={{ fontFamily: mono, fontSize: 11, color: "var(--sm-t45, rgba(245,240,232,.45))" }}>{fmtReais(o.preco)}</div>
                      </div>
                    ))}
                  </div>
                </div>
                </Fragment>
              ))}
            </div>
          </>
        ) : status === "sucesso" ? (
          <div style={{ textAlign: "center", padding: "40px 0" }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>🎉</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Pedido registrado!</div>
            <div style={{ fontFamily: mono, fontSize: 11, color: "var(--sm-t50, rgba(245,240,232,.5))", lineHeight: 1.6, marginBottom: 24 }}>
              {pagamento === "pix" ? "Comprovante enviado. Aguardando confirmação."
                : pagamento === "cartao" && cfg.cartaoComprovante ? "Comprovante do cartão enviado. Aguardando confirmação."
                : pagamento === "depois" ? cfg.sucessoDepois || "Pedido registrado! Avisaremos como pagar."
                : "Abrimos o link de pagamento no cartão. Se não abriu, acesse linknabio.gg/anticeg-comu."}
              {cfg.resumoNoSucesso && (
                <div data-testid="resumo-sucesso" style={{ margin: "14px 0 0", textAlign: "left", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--sm-t15, rgba(245,240,232,.15))", background: "var(--sm-f04, rgba(245,240,232,.04))", color: "var(--sm-t80, rgba(245,240,232,.8))" }}>
                  {escolhidos.map(o => (
                    <div key={o.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, lineHeight: 1.8 }}>
                      <span>{qtds[o.id]}× {o.produto} · {o.label}</span><span style={{ whiteSpace: "nowrap" }}>{fmtReais(qtds[o.id] * o.preco)}</span>
                    </div>
                  ))}
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--sm-t15, rgba(245,240,232,.15))", fontWeight: 700, color: "var(--offwhite)" }}><span>Total · {qtdTotal} un</span><span>{fmtReais(total)}</span></div>
                </div>
              )}
              {cfg.aposPedido && <div style={{ marginTop: 10, color: "var(--sm-t75, rgba(245,240,232,.75))" }}>{cfg.aposPedido}</div>}
              {pedidoId && <div style={{ marginTop: 8, fontSize: 10, opacity: .5 }}>#{pedidoId}</div>}
            </div>
            {cfg.acesso && <div style={{ textAlign: "left", marginBottom: 24 }}><AcessoConfirmado /></div>}
            <a href={cfg.grupoWhatsapp || "https://chat.whatsapp.com/FqcEhq1039j3ZH0YntnCHD"} target="_blank" rel="noopener noreferrer"
              style={{ display: "inline-block", padding: "12px 24px", borderRadius: 10, background: "rgba(37,211,102,.15)", border: "1px solid rgba(37,211,102,.35)", color: "var(--sm-zap, #25d366)", fontFamily: mono, fontSize: 12, fontWeight: 700, textDecoration: "none", letterSpacing: "0.5px" }}>
              Entrar no grupo de atualizações
            </a>
            <div>
              <button type="button" onClick={() => { setStatus("idle"); setQtds({}); setComprovante(null); setErro(""); setPedidoId(null); setCiente(false); setObs(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                style={{ marginTop: 14, padding: "12px 24px", borderRadius: 10, background: "transparent", border: "1px solid var(--laranja)", color: "var(--laranja)", fontFamily: mono, fontSize: 12, fontWeight: 700, letterSpacing: "0.5px", cursor: "pointer" }}>
                + Comprar novamente
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {cadastrada ? (
              <div style={{ marginBottom: 24, padding: "10px 14px", borderRadius: 10, background: "var(--sm-f04, rgba(245,240,232,.04))", border: "1px solid var(--sm-t10, rgba(245,240,232,.1))", fontFamily: mono, fontSize: 11, color: "var(--sm-t60, rgba(245,240,232,.6))" }}>
                Pedido em nome de <strong style={{ color: "var(--offwhite)" }}>{nome}</strong>{social ? <> · {social}</> : null}
              </div>
            ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 28 }}>
              {cfg.dadosTravados && logado && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ fontFamily: mono, fontSize: 10, color: "var(--sm-t40, rgba(245,240,232,.4))", lineHeight: 1.5 }}>
                    {travado ? "Dados do seu cadastro. Algo errado? Toque em Editar (vale só para este pedido)." : editando ? "Editando os dados deste pedido." : "Seu cadastro está sem nome do site ou e-mail: preencha para este pedido."}
                  </div>
                  {(travado || editando) && (
                    <button type="button" onClick={() => setEditando(e => !e)}
                      style={{ flexShrink: 0, padding: "6px 12px", borderRadius: 6, border: "1px solid var(--sm-t20, rgba(245,240,232,.2))", background: "transparent", color: editando ? "var(--laranja)" : "var(--sm-t75, rgba(245,240,232,.75))", fontFamily: mono, fontSize: 10, cursor: "pointer" }}>
                      {editando ? "Travar" : "✎ Editar"}
                    </button>
                  )}
                </div>
              )}
              {claim && (
                <div>
                  <label style={labelStyle}>Nome de claim <span style={{ color: "var(--sm-t25, rgba(245,240,232,.25))", fontWeight: 400 }}>· como está na planilha</span></label>
                  <input style={campo(travado)} readOnly={travado} value={claim} onChange={e => setClaim(e.target.value)} placeholder="Seu claim" />
                </div>
              )}
              <div>
                <label style={labelStyle}>Nome do site <span style={{ color: "var(--sm-t25, rgba(245,240,232,.25))", fontWeight: 400 }}>· como você quer aparecer aqui</span></label>
                <input style={campo(travado)} readOnly={travado} value={nome} onChange={e => setNome(e.target.value)} placeholder="Seu nome" required />
              </div>
              <div>
                <label style={labelStyle}>E-mail</label>
                <input style={campo(travado)} readOnly={travado} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="seu@email.com" required />
              </div>
              <div>
                <label style={labelStyle}>@ Rede Social</label>
                <input style={campo(travado && socialDoCadastro)} readOnly={travado && socialDoCadastro} value={social} onChange={e => setSocial(e.target.value)} placeholder="@seu_usuario" />
              </div>
            </div>
            )}

            <div style={{ marginBottom: 28 }}>
              <div style={labelStyle}>Escolha os itens</div>
              {cfg.legendaItens && <div style={{ fontFamily: mono, fontSize: 10, lineHeight: 1.7, color: "var(--sm-t50, rgba(245,240,232,.5))", margin: "-4px 0 12px" }}>{avisoComLinks(cfg.legendaItens)}</div>}
              {botaoComparar}
              {abasSecoes}
              {filtros}
              <div style={(cfg.colunas || 1) > 1 ? { display: "grid", gridTemplateColumns: `repeat(${cfg.colunas}, minmax(0, 1fr))`, gap: 10, alignItems: "stretch" } : { display: "flex", flexDirection: "column", gap: 14 }}>
                {visiveis.map((p, i) => (
                  <Fragment key={p.id}>
                  {tituloDaSecao(i)}
                  <div style={{ background: "var(--sm-f03, rgba(245,240,232,.03))", border: "1px solid var(--sm-t08, rgba(245,240,232,.08))", borderRadius: 12, overflow: "hidden", ...((cfg.colunas || 1) > 1 ? { display: "flex", flexDirection: "column" } : {}) }}>
                    <CabProduto p={p} fotoDe={fotoDe} grande={!!cfg.fotoGrande} onZoom={setLightbox} compacto={(cfg.colunas || 1) > 1} quadrada={cfg.fotoQuadrada || false} precoTopo={precoTopoDe(p)} />
                    <DetalhesProduto p={p} onDetalhes={setFicha} compacto={(cfg.colunas || 1) > 1} />
                    {(cfg.colunas || 1) > 1 && p.opcoes.length > 1 ? (() => {
                      const n = p.opcoes.reduce((t, o) => t + (qtds[o.id] || 0), 0);
                      const precos = p.opcoes.map(o => o.preco).filter(v => typeof v === "number");   // preço indefinido (null) não entra: sem nenhum, aparece "preço em breve" e não R$0,00
                      const min = precos.length ? Math.min(...precos) : null, max = precos.length ? Math.max(...precos) : null;
                      return (
                        <div style={{ padding: "2px 8px 10px", display: "flex", flexDirection: "column", gap: 8 }}>
                          {!precoTopoDe(p) && <div style={{ fontFamily: mono, fontSize: 13, fontWeight: 700, color: "var(--verde)", letterSpacing: "0.5px" }}>{min === max ? fmtReais(min) : `a partir de ${fmtReais(min)}`}</div>}
                          <button type="button" onClick={() => setSeletor(p)} style={{ width: "100%", minHeight: 34, padding: "4px 0", background: n > 0 ? "rgba(255,92,26,.15)" : "var(--sm-t05, rgba(245,240,232,.05))", border: `1px solid ${n > 0 ? "rgba(255,92,26,.4)" : "var(--sm-t12, rgba(245,240,232,.12))"}`, borderRadius: 6, fontFamily: mono, fontSize: 10, color: n > 0 ? "var(--laranja)" : "var(--sm-t60, rgba(245,240,232,.6))", letterSpacing: "1px", cursor: "pointer" }}>
                            {n > 0 ? `${n} no carrinho ✓` : (p.botao || "ESCOLHER OPÇÃO →")}
                          </button>
                        </div>
                      );
                    })() : (
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      {p.opcoes.map(o => {
                        const q = qtds[o.id] || 0;
                        const resta = restam(o);
                        return (
                          <div key={o.id} style={{ display: "flex", ...((cfg.colunas || 1) > 1 ? (p.opcoes.length === 1 ? { flexDirection: "column", alignItems: "stretch", gap: 8, padding: "2px 8px 10px" } : { flexWrap: "wrap", alignItems: "center", gap: 6, padding: "8px 8px" }) : { alignItems: "center", gap: 12, padding: "10px 14px" }), borderTop: (cfg.colunas || 1) > 1 && p.opcoes.length === 1 ? "none" : "1px solid var(--sm-t06, rgba(245,240,232,.06))", background: q > 0 ? "rgba(255,92,26,.06)" : "transparent", transition: "background .15s" }}>
                            <div style={{ flex: (cfg.colunas || 1) > 1 ? (p.opcoes.length === 1 ? "none" : "1 1 78px") : 1, minWidth: 0 }}>
                              {!((cfg.colunas || 1) > 1 && p.opcoes.length === 1 && o.label === p.nome) && <div style={{ fontSize: (cfg.colunas || 1) > 1 ? 11 : 13, fontWeight: 600, lineHeight: (cfg.colunas || 1) > 1 ? 1.3 : undefined }}>{o.label}</div>}
                              {!(cfg.precoDestaque && p.opcoes.length === 1) && <div style={(cfg.colunas || 1) > 1 && p.opcoes.length === 1 ? { fontFamily: mono, fontSize: 13, fontWeight: 700, color: "var(--verde)", letterSpacing: "0.5px" } : { fontFamily: mono, fontSize: 11, color: "var(--sm-t45, rgba(245,240,232,.45))", marginTop: 2 }}>{fmtReais(o.preco)}</div>}
                              {o.maxTotal != null && <div style={{ fontFamily: mono, fontSize: 10, marginTop: 3, color: resta === 0 ? (o.prereserva ? "#FF9F40" : "#ff6b6b") : "var(--sm-t45, rgba(245,240,232,.45))" }}>{resta === 0 ? (o.prereserva ? "ESTOQUE ESGOTADO · PRÉ-RESERVA" : "ESGOTADO") : `restam ${resta} de ${o.maxTotal}`}</div>}
                              {travada(o) && !(o.emBreve && cfg.precoDestaque) && <div><span style={estiloTrava}>{o.trava}</span></div>}
                              {preDe(o, q) > 0 && <div style={{ fontFamily: mono, fontSize: 10, marginTop: 3, color: "#FF9F40" }}>{preDe(o, q)} un em pré-reserva: só vale se sobrar estoque, não é cobrada agora</div>}
                              {o.exigeTodos && <div style={{ fontFamily: mono, fontSize: 10, color: "var(--laranja)", marginTop: 3 }}>{o.exigeTodosTexto || "só sai fechando o set completo"}</div>}
                            </div>
                            <Qty valor={q} onMenos={() => ajustar(o.id, -1)} onMais={() => ajustar(o.id, 1)} maisDesligado={!o.prereserva && q >= resta} compacto={(cfg.colunas || 1) > 1} />
                          </div>
                        );
                      })}
                    </div>
                    )}
                  </div>
                  </Fragment>
                ))}
              </div>
              {cfg.resumoPedido && escolhidos.length > 0 && (
                <div style={{ marginTop: 18, background: "var(--sm-f04, rgba(245,240,232,.04))", border: "1px solid var(--sm-t10, rgba(245,240,232,.1))", borderRadius: 12, padding: "14px 16px" }}>
                  <div style={{ ...labelStyle, marginBottom: 10 }}>Seu pedido · confira antes de enviar</div>
                  {[...new Set(produtos.map(p => p.nome))].map(nomeDoProduto => {
                    const linhas = escolhidos.filter(o => o.produto === nomeDoProduto);
                    if (!linhas.length) return null;
                    return (
                      <div key={nomeDoProduto} style={{ marginBottom: 10 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>{nomeDoProduto}</div>
                        {linhas.map(o => (
                          <div key={o.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontFamily: mono, fontSize: 11, lineHeight: 1.8, color: "var(--sm-t70, rgba(245,240,232,.7))" }}>
                            <span>☆ {o.label}{qtds[o.id] > 1 ? ` × ${qtds[o.id]}` : ""}{preDe(o, qtds[o.id]) > 0 && <span style={{ color: "#FF9F40" }}> ({preDe(o, qtds[o.id])} pré-reserva)</span>}</span>
                            <span style={{ color: "var(--sm-t50, rgba(245,240,232,.5))", whiteSpace: "nowrap" }}>{o.preco == null ? "—" : fmtReais((qtds[o.id] - preDe(o, qtds[o.id])) * o.preco)}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                  <div style={{ borderTop: "1px solid var(--sm-t10, rgba(245,240,232,.1))", paddingTop: 10, display: "flex", justifyContent: "space-between", fontFamily: mono, fontSize: 13, fontWeight: 700, color: "var(--laranja)" }}>
                    <span>Total a pagar · {qtdTotal - qtdPre} unidade{qtdTotal - qtdPre !== 1 ? "s" : ""}</span>
                    <span>{fmtReais(total)}</span>
                  </div>
                  {qtdPre > 0 && <div style={{ marginTop: 6, fontFamily: mono, fontSize: 10, color: "#FF9F40", lineHeight: 1.6 }}>+ {qtdPre} unidade{qtdPre !== 1 ? "s" : ""} em PRÉ-RESERVA ({fmtReais(totalPre)}): não cobrada agora. Se sobrar estoque, a organização entra em contato.</div>}
                </div>
              )}
              {!cfg.resumoPedido && total > 0 && (
                <div style={{ marginTop: 14, fontFamily: mono, fontSize: 13, fontWeight: 700, color: "var(--laranja)", textAlign: "right" }}>
                  Total: {fmtReais(total)} ({qtdTotal - qtdPre} unidade{qtdTotal - qtdPre !== 1 ? "s" : ""})
                </div>
              )}
              {!cfg.resumoPedido && qtdPre > 0 && <div style={{ marginTop: 6, fontFamily: mono, fontSize: 10, color: "#FF9F40", textAlign: "right" }}>+ {qtdPre} em pré-reserva ({fmtReais(totalPre)}), não cobrada agora</div>}
            </div>

            {soPre && (
              <div style={{ ...caixa, marginBottom: 24, borderColor: "rgba(255,159,64,.4)", color: "#FF9F40" }}>
                Seu pedido tem só itens em PRÉ-RESERVA: <strong>nada para pagar agora</strong>. Se sobrar estoque, a organização entra em contato para confirmar.
              </div>
            )}
            {soPre || cfg.pagamentoAgora === false ? null : (
            <div style={{ marginBottom: 24 }}>
              <div style={labelStyle}>Pagamento</div>
              <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
                {(cfg.soPix || cfg.soAgora ? [] : [["agora", cfg.rotulosPagamento?.[0] || "Pagar agora", agora], ["depois", cfg.rotulosPagamento?.[1] || "Pagar depois", !agora]]).filter(([v]) => !(v === "agora" && imediatoEncerrado && !agora)).map(([v, l, ativo]) => (
                  <button key={v} type="button" onClick={() => setPagamento(v === "agora" ? "pix" : "depois")}
                    style={{ flex: 1, padding: "12px 0", borderRadius: 8, border: `1px solid ${ativo ? "var(--laranja)" : "var(--sm-t15, rgba(245,240,232,.15))"}`, background: ativo ? "rgba(255,92,26,.12)" : "transparent", color: ativo ? "var(--laranja)" : "var(--sm-t60, rgba(245,240,232,.6))", fontFamily: mono, fontSize: 11, cursor: "pointer", fontWeight: ativo ? 700 : 400 }}>
                    {l}
                  </button>
                ))}
              </div>

              {imediatoEncerrado && cfg.textoImediatoEncerrado && <div style={{ ...caixa, marginBottom: 14 }}>{avisoComLinks(cfg.textoImediatoEncerrado)}</div>}

              {!agora && (
                <div style={caixa}>
                  {cfg.textoDepois ? avisoComLinks(cfg.textoDepois) : <>Seu pedido será registrado sem pagamento agora. {cfg.pagarAte
                    ? <>O prazo para pagar é <strong style={{ color: "var(--offwhite)" }}>{cfg.pagarAte}</strong> — após isso o pedido será cancelado automaticamente.</>
                    : "O prazo de pagamento será informado em breve."}</>}
                </div>
              )}

              {agora && (
                <>
                  {cfg.notaImediato && <div style={{ ...caixa, marginBottom: 14 }}>{avisoComLinks(cfg.notaImediato)}</div>}
                  <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                    {(cfg.soPix ? [] : [["pix", "PIX"], ["cartao", "Cartão"]]).map(([v, l]) => (
                      <button key={v} type="button" onClick={() => setPagamento(v)}
                        style={{ flex: 1, padding: "9px 0", borderRadius: 8, border: `1px solid ${pagamento === v ? "rgba(255,92,26,.6)" : "var(--sm-t10, rgba(245,240,232,.1))"}`, background: pagamento === v ? "rgba(255,92,26,.08)" : "transparent", color: pagamento === v ? "var(--laranja)" : "var(--sm-t50, rgba(245,240,232,.5))", fontFamily: mono, fontSize: 11, cursor: "pointer", fontWeight: pagamento === v ? 700 : 400 }}>
                        {l}
                      </button>
                    ))}
                  </div>
                  {pagamento === "pix" && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <div style={{ ...caixa, padding: "14px 16px" }}>
                        <div style={{ fontSize: 9, letterSpacing: "1.5px", color: "var(--sm-t40, rgba(245,240,232,.4))", marginBottom: 6 }}>CHAVE PIX</div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                          <span style={{ fontSize: 11, wordBreak: "break-all", color: "var(--offwhite)" }}>{pixKey}</span>
                          <button type="button" onClick={() => { navigator.clipboard.writeText(pixKey); setPixCopiado(true); setTimeout(() => setPixCopiado(false), 2000); }}
                            style={{ flexShrink: 0, padding: "6px 12px", borderRadius: 6, border: "1px solid var(--sm-t20, rgba(245,240,232,.2))", background: "transparent", color: pixCopiado ? "#4ade80" : "var(--sm-t70, rgba(245,240,232,.7))", fontFamily: mono, fontSize: 10, cursor: "pointer" }}>
                            {pixCopiado ? "✓ copiado" : "copiar"}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label style={labelStyle}>Comprovante PIX</label>
                        <input type="file" accept="image/*,application/pdf" onChange={e => setComprovante(e.target.files[0] || null)} style={{ ...inputStyle, padding: "8px 14px", fontSize: 12 }} />
                      </div>
                      {cfg.avisoPix && <div style={{ fontSize: 11, lineHeight: 1.6, color: "var(--sm-t60, rgba(245,240,232,.6))" }}>☆ {cfg.avisoPix}</div>}
                    </div>
                  )}
                  {pagamento === "cartao" && cfg.cartaoComprovante && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <div style={{ ...caixa, padding: "14px 16px" }}>
                        <div style={{ fontSize: 9, letterSpacing: "1.5px", color: "var(--sm-t40, rgba(245,240,232,.4))", marginBottom: 8 }}>PAGAMENTO NO CARTÃO · 2 PASSOS</div>
                        <div style={{ lineHeight: 1.7 }}>
                          <div><strong style={{ color: "var(--offwhite)" }}>1.</strong> Pague no link do cartão. Valor dos itens: <strong style={{ color: "var(--offwhite)" }}>{fmtReais(total)}</strong> (o link pode incluir a taxa da máquina).</div>
                          <a href={cfg.linkCartao || "https://linknabio.gg/anticeg-comu"} target="_blank" rel="noopener noreferrer"
                            style={{ display: "inline-block", margin: "8px 0", padding: "9px 16px", borderRadius: 8, border: "1px solid var(--laranja)", color: "var(--laranja)", fontFamily: mono, fontSize: 11, fontWeight: 700, textDecoration: "none" }}>ABRIR LINK DE PAGAMENTO →</a>
                          <div><strong style={{ color: "var(--offwhite)" }}>2.</strong> Depois de pagar, anexe o comprovante abaixo e confirme o pedido.</div>
                        </div>
                      </div>
                      <div>
                        <label style={labelStyle}>Comprovante do cartão</label>
                        <input type="file" accept="image/*,application/pdf" onChange={e => setComprovante(e.target.files[0] || null)} style={{ ...inputStyle, padding: "8px 14px", fontSize: 12 }} />
                      </div>
                      {cfg.avisoCartao && <div style={{ fontSize: 11, lineHeight: 1.6, color: "#FF9F40" }}>☆ {cfg.avisoCartao}</div>}
                      {botaoLinkErro}
                    </div>
                  )}
                  {pagamento === "cartao" && !cfg.cartaoComprovante && (
                    <div style={caixa}>Após confirmar, abriremos o link de pagamento (linknabio) para você pagar no cartão.{cfg.avisoCartao && <div style={{ marginTop: 8, color: "#FF9F40" }}>☆ {cfg.avisoCartao}</div>}</div>
                  )}
                </>
              )}
            </div>
            )}

            {cfg.observacoes && (
              <div style={{ marginBottom: 20 }}>
                <label htmlFor="obs-pedido" style={labelStyle}>{cfg.observacoes.rotulo} <span style={{ color: "var(--sm-t25, rgba(245,240,232,.25))", fontWeight: 400 }}>· opcional</span></label>
                <textarea id="obs-pedido" value={obs} maxLength={500} onChange={e => setObs(e.target.value)} placeholder={cfg.observacoes.exemplo} style={{ ...inputStyle, minHeight: 76, resize: "vertical", lineHeight: 1.6 }} />
              </div>
            )}

            {cfg.confirmacao && (
              <label style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 16, padding: "12px 14px", borderRadius: 10, border: `1px solid ${ciente ? "var(--laranja)" : "var(--sm-t15, rgba(245,240,232,.15))"}`, background: ciente ? "rgba(255,92,26,.08)" : "var(--sm-t03, rgba(245,240,232,.03))", fontSize: 13, lineHeight: 1.5, cursor: "pointer" }}>
                <input type="checkbox" checked={ciente} onChange={e => setCiente(e.target.checked)} style={{ marginTop: 3, width: 18, height: 18, accentColor: "var(--laranja)", flexShrink: 0 }} />
                <span>{cfg.confirmacao}</span>
              </label>
            )}
            {repetido && (
              <div role="alert" style={{ marginBottom: 16, padding: "14px 16px", borderRadius: 10, border: "1px solid var(--laranja)", background: "var(--sm-f06, rgba(245,240,232,.06))", fontFamily: mono, fontSize: 12, lineHeight: 1.6 }}>
                <div style={{ marginBottom: 12 }}>{avisoPedidoRepetido(repetido, fmtReais)}</div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button type="button" onClick={() => setRepetido(null)} style={{ flex: "1 1 180px", padding: "11px 0", borderRadius: 8, border: "1px solid var(--laranja)", background: "var(--laranja)", color: "#fff", fontFamily: mono, fontSize: 11, fontWeight: 700, letterSpacing: 1, cursor: "pointer" }}>NÃO, MANTER O PEDIDO QUE JÁ FIZ</button>
                  <button type="button" disabled={status === "enviando"} onClick={() => handleSubmit({ preventDefault() {} }, true)} style={{ flex: "1 1 180px", padding: "11px 0", borderRadius: 8, border: "1px solid var(--sm-t20, rgba(245,240,232,.2))", background: "transparent", color: "var(--offwhite)", fontFamily: mono, fontSize: 11, letterSpacing: 1, cursor: "pointer" }}>SIM, ENVIAR OUTRO IGUAL</button>
                </div>
              </div>
            )}
            {erro && <div style={{ color: "var(--sm-erro, #ff6b6b)", fontFamily: mono, fontSize: 11, marginBottom: 16 }}>{erro}{pagamento === "cartao" && cfg.cartaoComprovante && <div style={{ marginTop: 10 }}>{botaoLinkErro}</div>}</div>}
            <button type="submit" disabled={status === "enviando" || !qtdTotal || cfg.bloqueado || aindaNaoAbriu}
              style={{ width: "100%", padding: "14px 0", borderRadius: 10, background: qtdTotal && !cfg.bloqueado && !aindaNaoAbriu ? "var(--laranja)" : "var(--sm-t10, rgba(245,240,232,.1))", color: qtdTotal && !cfg.bloqueado && !aindaNaoAbriu ? "#fff" : "var(--sm-t30, rgba(245,240,232,.3))", fontFamily: mono, fontSize: 13, fontWeight: 700, border: "none", cursor: qtdTotal && !cfg.bloqueado && !aindaNaoAbriu ? "pointer" : "not-allowed", letterSpacing: "1px" }}>
              {cfg.bloqueado ? (cfg.rotuloBloqueado || "AINDA NÃO DISPONÍVEL") : aindaNaoAbriu ? `ABRE ÀS ${cfg.abreEmRotulo || "—"} · ${contagem}` : status === "enviando" ? "ENVIANDO..." : "CONFIRMAR PEDIDO →"}
            </button>
          </form>
        )}
        </>)}
      </div>
    </div>
  );
}

// ── Painel admin ─────────────────────────────────────────────────────────────
export function AdminSmolMerch({ onCountChange, cfg = SMOLMERCH_CFG, produtos = SMOLMERCH_PRODUTOS, fotoDe = foto }) {
  const [pedidos, setPedidos] = useState([]);
  const [filtro,  setFiltro]  = useState("abertos");
  const [erro,    setErro]    = useState("");
  const [visao,   setVisao]   = useState("pedidos"); // pedidos | itens (só com cfg.itensComFoto)
  const [zoom,    setZoom]    = useState(null);

  useEffect(() => {
    supabase.from(cfg.tabela).select("*").order("created_at", { ascending: false })
      .then(({ data, error }) => { if (error) setErro(error.message); else if (data) setPedidos(data); });
  }, [cfg.tabela]);

  const emAberto = p => p.status !== "confirmado" && p.status !== "cancelado";
  async function atualizar(id, novoStatus) {
    const { error } = await supabase.from(cfg.tabela).update({ status: novoStatus }).eq("id", id);
    if (error) { setErro("Não foi possível atualizar: " + error.message); return; }
    setPedidos(prev => {
      const next = prev.map(p => p.id === id ? { ...p, status: novoStatus } : p);
      onCountChange?.(next.filter(emAberto).length);
      return next;
    });
  }

  const cor = s => s === "confirmado" ? "#4ade80" : s === "cancelado" ? "#ff6b6b" : s === "cartao" ? "rgba(255,200,0,.8)" : s === "pendente" ? "rgba(180,140,255,.8)" : "rgba(255,92,26,.8)";
  const rotulo = s => ({ confirmado: "confirmado", cancelado: "cancelado", cartao: "cartão — confirmar no linknabio", pendente: "pagamento pendente", aguardando: "aguardando confirmação do PIX" }[s] || s);

  // resumo por item (para fazer a compra): tudo que não foi cancelado, e quanto já está confirmado
  const porId = new Map(produtos.flatMap(p => p.opcoes.map(o => ({ ...o, produto: p.nome, foto: p.foto }))).map(o => [o.id, { ...o, pedido: 0, confirmado: 0 }]));
  pedidos.forEach(p => {
    if (p.status === "cancelado") return;
    (p.itens || []).forEach(i => {
      // opção que saiu do catálogo depois do pedido: usa o nome gravado no próprio pedido
      if (!porId.has(i.id)) porId.set(i.id, { id: i.id, produto: i.produto || "(item antigo)", label: i.opcao || i.id, preco: i.preco, pedido: 0, confirmado: 0 });
      const r = porId.get(i.id);
      r.pedido += Number(i.qtd) || 0;
      r.pre = (r.pre || 0) + (Number(i.prereserva) || 0);
      if (p.forma_pagamento === "depois") r.depois = (r.depois || 0) + (Number(i.qtd) || 0);
      if (p.status === "confirmado") r.confirmado += Number(i.qtd) || 0;
    });
  });
  const resumo = [...porId.values()].filter(r => r.pedido > 0);

  // visão "Itens": uma linha por produto, com a foto e quanto foi pedido de cada opção (cancelados ficam de fora)
  const porProduto = [];
  resumo.forEach(r => {
    const foto = r.foto || produtos.find(p => p.nome === r.produto)?.foto, chave = `${r.produto}|${foto}`;
    let g = porProduto.find(x => x.chave === chave);
    if (!g) { g = { chave, nome: r.produto, foto, linhas: [], pedido: 0, confirmado: 0 }; porProduto.push(g); }
    g.linhas.push(r); g.pedido += r.pedido; g.confirmado += r.confirmado;
  });
  const visaoItens = !!cfg.itensComFoto && visao === "itens";

  const lista = pedidos.filter(p => filtro === "todos" ? true : filtro === "abertos" ? emAberto(p) : p.status === filtro);
  const tab = (id, texto) => (
    <button key={id} onClick={() => setFiltro(id)} style={{ padding: "6px 12px", borderRadius: 6, border: `1px solid ${filtro === id ? "var(--laranja)" : "rgba(245,240,232,.12)"}`, background: filtro === id ? "rgba(255,92,26,.1)" : "transparent", color: filtro === id ? "var(--laranja)" : "rgba(245,240,232,.5)", fontFamily: mono, fontSize: 10, cursor: "pointer" }}>{texto}</button>
  );

  return (
    <div style={{ padding: "24px 0" }}>
      <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: "2px", color: "rgba(245,240,232,.35)", marginBottom: 16 }}>{cfg.titulo}{cfg.sub ? ` — ${cfg.sub}` : ""}</div>
      {erro && <div style={{ fontFamily: mono, fontSize: 11, color: "#ff6b6b", marginBottom: 12 }}>{erro}</div>}

      {zoom && (
        <div onClick={() => setZoom(null)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.85)", zIndex: 999, display: "flex", alignItems: "center", justifyContent: "center", cursor: "zoom-out" }}>
          <img src={zoom} alt="item" style={{ maxWidth: "92vw", maxHeight: "90vh", borderRadius: 8, objectFit: "contain" }} />
        </div>
      )}

      {cfg.itensComFoto && (
        <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
          {[["pedidos", "Pedidos"], ["itens", "Itens (com foto)"]].map(([id, texto]) => (
            <button key={id} onClick={() => setVisao(id)} style={{ padding: "8px 16px", borderRadius: 6, border: `1px solid ${visao === id ? "var(--laranja)" : "rgba(245,240,232,.12)"}`, background: visao === id ? "rgba(255,92,26,.1)" : "transparent", color: visao === id ? "var(--laranja)" : "rgba(245,240,232,.5)", fontFamily: mono, fontSize: 11, cursor: "pointer" }}>{texto}</button>
          ))}
        </div>
      )}

      {visaoItens && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.4)" }}>
            {porProduto.length} produto{porProduto.length !== 1 ? "s" : ""} · {porProduto.reduce((a, g) => a + g.pedido, 0)} un pedidas (sem cancelados)
          </div>
          {porProduto.length === 0 && <div style={{ fontFamily: mono, fontSize: 12, opacity: .4, padding: "20px 0" }}>Nenhum pedido ainda.</div>}
          {porProduto.map(g => (
            <div key={g.chave} style={{ display: "flex", gap: 14, background: "rgba(245,240,232,.04)", border: "1px solid rgba(245,240,232,.1)", borderRadius: 10, padding: 12, alignItems: "flex-start" }}>
              {g.foto && (
                <img src={fotoDe(g.foto)} alt={g.nome} loading="lazy" onClick={() => setZoom(fotoDe(g.foto, 2000))}
                  style={{ width: 110, height: 110, objectFit: "cover", borderRadius: 8, flexShrink: 0, cursor: "zoom-in", background: "rgba(245,240,232,.06)" }}
                  onError={e => { e.target.style.visibility = "hidden"; }} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0 10px", alignItems: "baseline", marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.3 }}>{g.nome}</span>
                  <span style={{ fontFamily: mono, fontSize: 12, fontWeight: 700, color: "var(--laranja)" }}>{g.pedido} un</span>
                </div>
                {g.linhas.map(r => (
                  <div key={r.id} style={{ fontFamily: mono, fontSize: 11, lineHeight: 1.6, color: "rgba(245,240,232,.7)" }}>
                    {r.label} <strong style={{ color: "var(--offwhite)" }}>· {r.pedido}×</strong>{r.pre > 0 && <span style={{ color: "#FF9F40" }}> ({r.pre} pré-reserva)</span>}
                    {cfg.modosCompra && <span style={{ color: "#FFD166" }}> · {[[r.pedido - (r.depois || 0), cfg.modosCompra.agora], [r.depois || 0, cfg.modosCompra.depois]].filter(([n]) => n > 0).map(([n, m]) => `${n} ${m}`).join(" + ")}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!visaoItens && resumo.length > 0 && (
        <div style={{ background: "rgba(245,240,232,.04)", border: "1px solid rgba(245,240,232,.1)", borderRadius: 10, padding: "12px 14px", marginBottom: 18 }}>
          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: "rgba(245,240,232,.4)", marginBottom: 8 }}>RESUMO POR ITEM (pedido · já confirmado)</div>
          {resumo.map(r => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontFamily: mono, fontSize: 11, padding: "3px 0", color: "rgba(245,240,232,.7)" }}>
              <span>{r.produto} — {r.label}</span>
              <span style={{ color: "var(--offwhite)", fontWeight: 700 }}>{r.pedido} · {r.confirmado}{r.pre > 0 ? ` · ${r.pre} pré` : ""}</span>
            </div>
          ))}
        </div>
      )}

      {!visaoItens && <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {tab("abertos", "em aberto")}{tab("confirmado", "confirmados")}{tab("cancelado", "cancelados")}{tab("todos", "todos")}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {lista.length === 0 && <div style={{ fontFamily: mono, fontSize: 12, opacity: .4, padding: "20px 0" }}>Nenhum pedido aqui.</div>}
        {lista.map(p => (
          <div key={p.id} style={{ background: "rgba(245,240,232,.04)", border: `1px solid ${p.status === "confirmado" ? "rgba(74,222,128,.15)" : emAberto(p) ? "rgba(255,92,26,.2)" : "rgba(245,240,232,.08)"}`, borderRadius: 10, padding: "14px 16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>{p.nome}</span>
                  {p.social && <span style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.4)" }}>{p.social}</span>}
                  <span style={{ fontFamily: mono, fontSize: 9, color: "rgba(245,240,232,.2)" }}>#{String(p.id).slice(0, 8)}</span>
                </div>
                <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.45)" }}>{p.email}</div>
                {cfg.modosCompra && <div style={{ fontFamily: mono, fontSize: 11, color: "#FFD166", marginTop: 4 }}>{p.forma_pagamento === "depois" ? cfg.modosCompra.depois : cfg.modosCompra.agora}</div>}
                {p.observacoes &&<div style={{ fontFamily: mono, fontSize: 11, color: "#FFD166", marginTop: 4, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>Obs.: {p.observacoes}</div>}
                <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 6 }}>
                  {(p.itens || []).map((i, k) => (
                    <span key={k} style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.6)" }}>{i.qtd}x {i.produto} — {i.opcao}{Number(i.prereserva) > 0 ? ` · PRÉ-RESERVA ×${i.prereserva}` : ""}{i.loja ? ` · ${/^sem/i.test(i.loja) ? "" : "POB "}${i.loja}` : ""}{i.prazo ? ` · ${i.prazo}` : ""}</span>
                  ))}
                </div>
                <div style={{ fontFamily: mono, fontSize: 11, fontWeight: 700, color: "var(--laranja)", marginTop: 4 }}>
                  {p.qtd_total} un · {fmtReais(p.valor_total)}
                </div>
                {p.comprovante_url && <a href={p.comprovante_url} onClick={e => abrirComprovante(e, p.comprovante_url)} target="_blank" rel="noopener noreferrer" style={{ fontFamily: mono, fontSize: 10, color: "rgba(255,92,26,.7)", marginTop: 2 }}>ver comprovante ↗</a>}
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, flexShrink: 0 }}>
                <span style={{ fontFamily: mono, fontSize: 10, color: cor(p.status) }}>{rotulo(p.status)}</span>
                {emAberto(p) && (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => atualizar(p.id, "confirmado")} style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid rgba(74,222,128,.4)", background: "transparent", color: "#4ade80", fontFamily: mono, fontSize: 10, cursor: "pointer" }}>Confirmar</button>
                    <button onClick={() => atualizar(p.id, "cancelado")} style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid rgba(255,107,107,.4)", background: "transparent", color: "#ff6b6b", fontFamily: mono, fontSize: 10, cursor: "pointer" }}>Cancelar</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      </>}
    </div>
  );
}
