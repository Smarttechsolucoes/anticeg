// Winter Village Pop-up: uma página só (/na-coreia/winter-village) com duas abas, OFFLINE e ONLINE.
// Cada aba é o formulário que já existia, com os próprios itens, preços, prazos, tema e tabela de pedidos
// (pedidos_winter_village e pedidos_winter_village_online): o painel do admin continua com as duas abas separadas.
// Os links antigos (/na-coreia/winter-village-offline e -online) continuam valendo e abrem a página já na aba certa.
import { useState } from "react";
import { SmolMerchFormPage } from "./SmolMerch.jsx";
import { WINTER_VILLAGE_ABAS, abaFechada, abaPadrao } from "./winterVillageAbasDados.js";

const mono = "'DM Mono',monospace";

export default function WinterVillageAbas({ pixKey, abaInicial }) {
  const [aba, setAba] = useState(() => WINTER_VILLAGE_ABAS.some(a => a.id === abaInicial) ? abaInicial : abaPadrao());
  const atual = WINTER_VILLAGE_ABAS.find(a => a.id === aba);
  const escolher = a => {
    if (a.id === aba) return;
    setAba(a.id);
    // o endereço acompanha a aba (atualizar a página mantém a aba); o link geral continua sendo /na-coreia/winter-village
    try { window.history.replaceState(null, "", a.caminho); } catch { /* sem history */ }
    try { window.scrollTo(0, 0); } catch { /* sem scroll */ }
  };
  const agora = new Date();
  const topo = (
    <div role="tablist" aria-label="Modalidade de compra" style={{ display: "flex", gap: 6, width: "100%" }}>
      {WINTER_VILLAGE_ABAS.map(a => {
        const ativa = a.id === aba;
        return (
          <button key={a.id} type="button" role="tab" aria-selected={ativa} data-aba={a.id} onClick={() => escolher(a)}
            style={{ flex: 1, minWidth: 0, minHeight: 58, padding: "8px 4px", borderRadius: 10, cursor: "pointer", textAlign: "center", fontFamily: mono, lineHeight: 1.3,
              border: `2px solid ${ativa ? "#fff" : "rgba(255,255,255,.35)"}`, background: ativa ? "#fff" : "rgba(0,0,0,.3)", color: ativa ? a.cor : "rgba(255,255,255,.92)" }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "1px" }}>{a.rotulo}</div>
            <div style={{ fontSize: 9, marginTop: 2, opacity: ativa ? .8 : .85 }}>{a.sub}</div>
            <div style={{ fontSize: 9, opacity: ativa ? .8 : .85 }}>{abaFechada(a, agora) ? "encerrado" : a.cfg.pedidosAte ? `até ${a.cfg.pedidosAte}` : "aberto"}</div>
          </button>
        );
      })}
    </div>
  );
  // key = a aba: ao trocar, o formulário começa limpo (os itens de uma aba não existem na outra)
  return <SmolMerchFormPage key={atual.id} pixKey={pixKey} cfg={atual.cfg} produtos={atual.produtos} fotoDe={atual.fotoDe} topo={topo} />;
}
