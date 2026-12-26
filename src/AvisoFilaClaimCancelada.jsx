import { useEffect, useState } from "react";
import supabase from "./supabase.js";
import { CHAVE_AVISOS_FILA, agruparAvisos, filtrarNaoVistos, textoAvisoFila, tituloAvisoFila } from "./filaClaimAviso.js";

const mono = "'DM Mono',monospace";
const lerVistos = () => { try { const v = JSON.parse(localStorage.getItem(CHAVE_AVISOS_FILA) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

// Caixa no topo do CLAIM: só aparece para quem está logada e tem vaga de fila cancelada pela administração nos últimos 14 dias.
// Se a função do servidor ainda não existe (SQL não aplicado) ou der erro, não mostra nada e não atrapalha o claim.
export default function AvisoFilaClaimCancelada() {
  const [grupos, setGrupos] = useState([]);
  useEffect(() => {
    let vivo = true;
    supabase.rpc("claim_minhas_filas_canceladas").then(({ data, error }) => {
      if (!vivo || error) return;
      setGrupos(filtrarNaoVistos(agruparAvisos(data), lerVistos()));
    });
    return () => { vivo = false; };
  }, []);
  if (!grupos.length) return null;
  function entendi() {
    try { localStorage.setItem(CHAVE_AVISOS_FILA, JSON.stringify([...new Set([...lerVistos(), ...grupos.flatMap(g => g.ids)])].slice(-300))); } catch { /* sem armazenamento: aparece de novo na próxima visita */ }
    setGrupos([]);
  }
  return (
    <div role="status" style={{ marginBottom: 20, background: "rgba(251,146,60,.07)", border: "1px solid rgba(251,146,60,.4)", borderRadius: 10, padding: "14px 16px", fontFamily: mono, fontSize: 11, lineHeight: 1.7, color: "rgba(245,240,232,.85)" }}>
      <div style={{ fontWeight: 700, marginBottom: 8, color: "var(--laranja)" }}>{tituloAvisoFila(grupos)}</div>
      {grupos.map(g => <div key={g.evento_id} style={{ marginBottom: 8 }}>{textoAvisoFila(g)}</div>)}
      <button type="button" onClick={entendi} style={{ marginTop: 4, padding: "7px 16px", borderRadius: 20, border: "1px solid var(--laranja)", background: "transparent", color: "var(--laranja)", fontFamily: mono, fontSize: 10, letterSpacing: 1, cursor: "pointer" }}>ENTENDI</button>
    </div>
  );
}
