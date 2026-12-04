// Liga o aviso de pagamentos em atraso ao site.
// - Desligado por padrão: só aparece quando a config `aviso_pendencias` existe com ativo=true e lista aprovada.
// - Modo de teste (?teste=aviso-pendencias, só para administradoras): dados fictícios, não depende da config.
// Nada é marcado como pago, cobrado ou repassado. A única gravação é o "Reportar erro" da própria pessoa (comprovante em análise);
// no modo de teste nada é gravado, e o único envio é o e-mail de TESTE, por clique, para a própria conta.
import { useCallback, useEffect, useState } from "react";
import supabase from "./supabase.js";
import { clienteAdmin } from "./adminAuth.js";
import { FaixaAvisoPendencias, JanelaAvisoPendencias } from "./AvisoPendencias.jsx";
import EnvioAvisoPendencias from "./EnvioAvisoPendencias.jsx";
import { lerConfigAviso, pendenciasDoAviso, pendenciasFicticias, montarDemandaJaPaguei, chaveLinha } from "./avisoPendenciasPuro.js";

const PRAZO_TESTE = "2026-12-10";
const pediuTeste = () => new URLSearchParams(window.location.search).get("teste") === "aviso-pendencias";
const pediuEnvio = () => new URLSearchParams(window.location.search).get("enviar") === "aviso-pendencias";
const hojeBR = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const jaViuHoje = chave => { try { return localStorage.getItem(chave) === hojeBR(); } catch { return false; } };

export default function AvisoPendenciasSite({ user, itens, ehAdmin, contaCompleta, enviarArquivo, onPagar }) {
  const [querTeste] = useState(pediuTeste);
  const [querEnvio] = useState(pediuEnvio);
  const teste = querTeste && ehAdmin;
  const cog = user?.cog || "";
  const [dados, setDados] = useState(null);          // { cog, config, demandas }
  const [fechadaPara, setFechadaPara] = useState(null);
  const [abertaPara, setAbertaPara] = useState(null);
  const [envio, setEnvio] = useState("");
  const [vista, setVista] = useState("lista");
  const [reportadosTeste, setReportadosTeste] = useState(() => new Set());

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
  const linhas = teste ? pendenciasFicticias().filter(l => !reportadosTeste.has(chaveLinha(l))) : proprios ? pendenciasDoAviso({ itens: (itens || []).filter(i => i.cog === cog), demandas: proprios.demandas, config: proprios.config }) : [];
  const prazo = teste ? PRAZO_TESTE : proprios?.config.prazo;

  const chave = `anticeg_aviso_pend_${teste ? "teste_" : ""}${cog}`;
  // abre sozinho uma vez por dia (no teste, a cada carregamento); a faixa fica sempre
  const abreSozinho = fechadaPara !== cog && (teste || !jaViuHoje(chave));
  const aberta = vista === "enviado" || (linhas.length > 0 && (abertaPara === cog || abreSozinho));
  const fechar = useCallback(() => {
    setFechadaPara(cog); setAbertaPara(null); setVista("lista");
    try { localStorage.setItem(chave, hojeBR()); } catch { /* sem armazenamento: abre de novo na próxima visita */ }
  }, [cog, chave]);

  // "Reportar erro: já paguei" → comprovante EM ANÁLISE para a staff. Nada é marcado como pago, nem no site nem na planilha.
  async function enviarReporte(dadosDoForm) {
    setAbertaPara(cog);
    if (teste) { setReportadosTeste(s => new Set([...s, ...dadosDoForm.selecionadas.map(chaveLinha)])); return {}; }
    let comprovanteUrl = null;
    const { arquivo } = dadosDoForm;
    if (arquivo) {
      const caminho = `${cog}/${Date.now()}.${arquivo.name.split(".").pop()}`;
      const { error } = await enviarArquivo(caminho, arquivo);
      if (error) return { erro: `Erro ao enviar o arquivo: ${error.message}` };
      comprovanteUrl = supabase.storage.from("comprovantes").getPublicUrl(caminho).data.publicUrl;
    }
    const demanda = montarDemandaJaPaguei({ ...dadosDoForm, cog, itens, comprovanteUrl });
    const { data: nova, error } = await supabase.from("pagamento_demandas").insert([demanda]).select("id").single();
    if (error || !nova) return { erro: "Não foi possível registrar o reporte. Tente de novo ou fale com a staff Nath." };
    // mesma confirmação por e-mail que o envio de comprovante já faz hoje; se falhar, o reporte continua registrado
    supabase.functions.invoke("email-evento", { body: { evento: "comprovante_recebido", demanda_id: nova.id } }).catch(() => {});
    setDados(d => d && { ...d, demandas: [...d.demandas, { status: "em_analise", itens: demanda.itens }] });
    return {};
  }

  async function enviarTeste() {
    setEnvio("enviando…");
    const { error } = await clienteAdmin().functions.invoke("email-evento", { body: { evento: "aviso_pendencias_teste", joiner_cog: cog } });
    if (!error) { setEnvio("E-mail de teste enviado para o e-mail do seu cadastro."); return; }
    let motivo = "";
    try { motivo = (await error.context?.json())?.error || ""; } catch { /* resposta sem corpo */ }
    setEnvio(/permiss|login/.test(motivo) ? "Entre com a sua conta de administradora e tente de novo." : `Não foi possível enviar o e-mail de teste${motivo ? ` (${motivo})` : ""}.`);
  }

  const painelEnvio = querEnvio && ehAdmin ? <EnvioAvisoPendencias /> : null;
  if (painelEnvio) return painelEnvio;               // no painel de envio, o aviso pessoal da administradora fica fora do caminho
  if (!linhas.length && vista !== "enviado") return null;
  return (
    <>
      <FaixaAvisoPendencias linhas={linhas} prazo={prazo} teste={teste} onVer={() => setAbertaPara(cog)} />
      {teste && (
        <div style={{ padding: "6px 14px 0", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="avp-botao avp-botao-leve" onClick={enviarTeste}>Enviar e-mail de teste para mim</button>
          <span style={{ fontSize: 11, fontFamily: "'DM Mono',monospace", color: "rgba(245,240,232,.6)" }}>{envio}</span>
        </div>
      )}
      {aberta && <JanelaAvisoPendencias linhas={linhas} prazo={prazo} teste={teste} vista={vista} onVista={setVista} onEnviar={enviarReporte} onFechar={fechar} onPagar={() => { fechar(); onPagar(); }} />}
    </>
  );
}
