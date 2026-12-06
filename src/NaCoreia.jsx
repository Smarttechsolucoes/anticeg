import { NA_COREIA_ITENS, situacaoDoItem } from "./naCoreia.js";

const mono = "'DM Mono',monospace";
const COR = { embreve: "#FFD166", aberto: "#4ade80", encerrado: "rgba(245,240,232,.4)" };

// Página dos joiners: tudo o que está aberto (ou vai abrir) para compras na Coreia. `agora` só existe para os testes simularem a data.
export function NaCoreiaPage({ agora }) {
  return (
    <div style={{ minHeight: "100vh", background: "#131310", color: "var(--offwhite)", display: "flex", flexDirection: "column", alignItems: "center", padding: "40px 16px 80px" }}>
      <div style={{ width: "100%", maxWidth: 560 }}>
        <div style={{ marginBottom: 28, textAlign: "center" }}>
          <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "4px", color: "rgba(245,240,232,.3)", marginBottom: 8 }}>ANTICEG ☆ / SOUTH KOREA</div>
          <div style={{ fontSize: "clamp(26px,7vw,38px)", fontWeight: 900, letterSpacing: "-1px", lineHeight: 1.1 }}>Na Coreia ☆</div>
          <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.5)", marginTop: 6 }}>Compras e wishlists para a Coreia do Sul.</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {NA_COREIA_ITENS.map(item => {
            const s = situacaoDoItem(item, agora || new Date());
            return (
              <a key={item.id} href={item.caminho} data-testid="na-coreia-item"
                style={{ display: "block", textDecoration: "none", color: "inherit", background: "rgba(245,240,232,.04)", border: "1px solid rgba(245,240,232,.1)", borderRadius: 12, padding: "16px 18px" }}>
                <div style={{ fontFamily: mono, fontSize: 9, letterSpacing: "1.5px", color: COR[s.chave], marginBottom: 8 }}>{s.rotulo}</div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-.5px" }}>{item.titulo} ☆</div>
                    <div style={{ fontFamily: mono, fontSize: 11, color: "rgba(245,240,232,.55)", marginTop: 4, lineHeight: 1.5 }}>{item.sub}</div>
                    <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(255,92,26,.7)", marginTop: 6, letterSpacing: "1px" }}>{item.cfg.periodo}</div>
                  </div>
                  <span aria-hidden="true" style={{ fontFamily: mono, fontSize: 18, color: "var(--laranja)", flexShrink: 0 }}>→</span>
                </div>
              </a>
            );
          })}
        </div>

        <div style={{ fontFamily: mono, fontSize: 10, color: "rgba(245,240,232,.3)", textAlign: "center", marginTop: 28 }}>Novidades da Coreia aparecem aqui.</div>
      </div>
    </div>
  );
}
