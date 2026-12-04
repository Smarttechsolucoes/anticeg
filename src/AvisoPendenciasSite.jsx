// Liga o aviso de pagamentos em atraso ao site.
// - Desligado por padrão: só aparece quando a config `aviso_pendencias` existe com ativo=true e lista aprovada.
// - Modo de teste (?teste=aviso-pendencias, só para administradoras): dados fictícios, não depende da config.
// Nada é gravado, cobrado ou repassado. O único envio possível é o e-mail de TESTE, por clique, para a própria conta.
import { useCallback, useEffect, useState } from "react";
import supabase from "./supabase.js";
import { clienteAdmin } from "./adminAuth.js";
import { FaixaAvisoPendencias, JanelaAvisoPendencias } from "./AvisoPendencias.jsx";
import { lerConfigAviso, pendenciasDoAviso, pendenciasFicticias } from "./avisoPendenciasPuro.js";

const PRAZO_TESTE = "2026-12-10";
const pediuTeste = () => new URLSearchParams(window.location.search).get("teste") === "aviso-pendencias";
const hojeBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const jaViuHoje = chave => { try { return localStorage.getItem(chave) === hojeBR(); } catch { return false; } };

export default function AvisoPendenciasSite({ user, itens, ehAdmin, contaCompleta, onPagar }) {
  const [querTeste] = useState(pediuTeste);
  const teste = querTeste && ehAdmin;
  const cog = user?.cog || "";
  const [dados, setDados] = useState(null);          // { cog, config, demandas }
  const [fechadaPara, setFechadaPara] = useState(null);
  const [abertaPara, setAbertaPara] = useState(null);
  const [envio, setEnvio] = useState("");

  useEffect(() => {
    if (teste || !cog || !contaCompleta) return undefined;
    let vivo = true;
    (async () => {
      const { data: cfg } = await supabase.from("config").select("value").eq("key", "aviso_pendencias").maybeSingle();
      const config = lerConfigAviso(cfg?.value);
      if (!config) return;
      const { data: demandas, error } = await supabase.from("pagamento_demandas").select("itens, status").eq("joiner_cog", cog);
      if (error) return;                             // sem saber o que está em análise, não cobra
      if (vivo) setDados({ cog, config, demandas: demandas || [] });
    })();
    return () => { vivo = false; };
  }, [teste, cog, contaCompleta]);

  const proprios = dados && dados.cog === cog ? dados : null;
  const linhas = teste ? pendenciasFicticias() : proprios ? pendenciasDoAviso({ itens: (itens || []).filter(i => i.cog === cog), demandas: proprios.demandas, config: proprios.config }) : [];
  const prazo = teste ? PRAZO_TESTE : proprios?.config.prazo;

  const chave = `anticeg_aviso_pend_${teste ? "teste_" : ""}${cog}`;
  // abre sozinho uma vez por dia (no teste, a cada carregamento); a faixa fica sempre
  const abreSozinho = fechadaPara !== cog && (teste || !jaViuHoje(chave));
  const aberta = linhas.length > 0 && (abertaPara === cog || abreSozinho);
  const fechar = useCallback(() => {
    setFechadaPara(cog); setAbertaPara(null);
    try { localStorage.setItem(chave, hojeBR()); } catch { /* sem armazenamento: abre de novo na próxima visita */ }
  }, [cog, chave]);

  async function enviarTeste() {
    setEnvio("enviando…");
    const { error } = await clienteAdmin().functions.invoke("email-evento", { body: { evento: "aviso_pendencias_teste", joiner_cog: cog } });
    if (!error) { setEnvio("E-mail de teste enviado para o e-mail do seu cadastro."); return; }
    let motivo = "";
    try { motivo = (await error.context?.json())?.error || ""; } catch { /* resposta sem corpo */ }
    setEnvio(/permiss|login/.test(motivo) ? "Entre com a sua conta de administradora e tente de novo." : `Não foi possível enviar o e-mail de teste${motivo ? ` (${motivo})` : ""}.`);
  }

  if (!linhas.length) return null;
  return (
    <>
      <FaixaAvisoPendencias linhas={linhas} prazo={prazo} teste={teste} onVer={() => setAbertaPara(cog)} />
      {teste && (
        <div style={{ padding: "6px 14px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="avp-botao avp-botao-leve" onClick={enviarTeste}>Enviar e-mail de teste para mim</button>
          <span style={{ fontSize: 11, fontFamily: "'DM Mono',monospace", color: "rgba(245,240,232,.6)" }}>{envio}</span>
        </div>
      )}
      {aberta && <JanelaAvisoPendencias linhas={linhas} prazo={prazo} teste={teste} onFechar={fechar} onPagar={() => { fechar(); onPagar(); }} />}
    </>
  );
}
