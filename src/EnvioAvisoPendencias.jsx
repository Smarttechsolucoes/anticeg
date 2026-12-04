// Painel de ENVIO OFICIAL do aviso de atraso por e-mail (só administradora, em ?enviar=aviso-pendencias).
// Nada sai sozinho: ela confere a lista, marca quem recebe e confirma. O servidor confere cada linha no banco e não repete envio.
import { useEffect, useState } from "react";
import { clienteAdmin } from "./adminAuth.js";
import { lerConfigAviso, destinatariosDoAviso, pedidoDeEnvio, brl, dataBR } from "./avisoPendenciasPuro.js";
import "./avisoPendencias.css";

const COLUNAS = "id,cog,ceg,nome_do_item,valor_item,frete_inter,taxa_rf,pago_item,pago_frete,pago_rf,venc_item,venc_frete,venc_rf,oculto_joiner";

async function paginar(consulta) {
  const tudo = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await consulta().range(de, de + 999);
    if (error) throw new Error(`Não foi possível ler os dados (${error.message}).`);
    tudo.push(...(data || []));
    if (!data || data.length < 1000) return tudo;
  }
}

async function carregar() {
  const db = clienteAdmin();
  const { data: admin } = await db.rpc("is_admin");
  if (admin !== true) throw new Error("Entre com a sua conta de administradora (com senha) para ver e enviar.");
  const { data: cfg } = await db.from("config").select("value").eq("key", "aviso_pendencias").maybeSingle();
  const config = lerConfigAviso(cfg?.value);
  if (!config) throw new Error("O aviso está desligado: não há o que enviar.");
  const ids = [...new Set([...config.itens].map(x => Number(x.split(":")[0])))];
  const daLista = await paginar(() => db.from("masterlist").select("id,cog").in("id", ids).order("id"));
  const cogs = [...new Set(daLista.map(r => r.cog).filter(Boolean))];
  const itens = await paginar(() => db.from("masterlist").select(COLUNAS).in("cog", cogs).order("id"));
  const demandas = await paginar(() => db.from("pagamento_demandas").select("id,joiner_cog,itens,status").in("joiner_cog", cogs).order("id"));
  const joiners = await paginar(() => db.from("joiners").select("id,cog,nome,email").order("id"));
  return { prazo: config.prazo, pessoas: destinatariosDoAviso({ itens, demandas, joiners, config }) };
}

const lerStatus = chave => { try { return JSON.parse(localStorage.getItem(chave) || "{}"); } catch { return {}; } };
const chaveStatus = prazo => `anticeg_aviso_envio_${prazo}`;   // só para lembrar neste navegador; quem impede repetir é o servidor
const FEITOS = ["enviado", "já tinha sido enviado"];

export default function EnvioAvisoPendencias() {
  const [aberto, setAberto] = useState(true);
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [marcados, setMarcados] = useState(() => new Set());
  const [status, setStatus] = useState({});
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let vivo = true;
    carregar().then(d => {
      if (!vivo) return;
      const antes = lerStatus(chaveStatus(d.prazo));
      setDados(d); setStatus(antes);
      setMarcados(new Set(d.pessoas.filter(p => !p.problema && !p.repetido && !FEITOS.includes(antes[p.cog])).map(p => p.cog)));
    }).catch(e => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, []);

  const alternar = cog => setMarcados(m => { const n = new Set(m); if (n.has(cog)) n.delete(cog); else n.add(cog); return n; });

  async function enviar() {
    const alvos = dados.pessoas.filter(p => marcados.has(p.cog));
    if (!window.confirm(`Enviar AGORA o e-mail de pagamento em atraso para ${alvos.length} ${alvos.length === 1 ? "pessoa" : "pessoas"}?\n\nÉ o envio real e não dá para desfazer.`)) return;
    setEnviando(true); setErro("");
    const anotar = (cog, texto) => setStatus(s => {
      const novo = { ...s, [cog]: texto };
      try { localStorage.setItem(chaveStatus(dados.prazo), JSON.stringify(novo)); } catch { /* sem armazenamento: o servidor continua impedindo repetição */ }
      return novo;
    });
    try {
      const agora = await carregar();   // relê na hora do envio: quem pagou ou mandou comprovante nesse meio tempo sai
      for (const alvo of alvos) {
        const d = agora.pessoas.find(p => p.cog === alvo.cog);
        if (!d || d.problema) { anotar(alvo.cog, "não enviado: não há mais o que cobrar"); continue; }
        const { error } = await clienteAdmin().functions.invoke("email-evento", { body: pedidoDeEnvio(d) });
        if (!error) anotar(alvo.cog, "enviado");
        else {
          let motivo = "";
          try { motivo = (await error.context?.json())?.error || ""; } catch { /* resposta sem corpo */ }
          if (motivo === "evento inválido") { setErro("A função de e-mail publicada ainda é a antiga. Publique a função e tente de novo: nada foi enviado."); break; }
          anotar(alvo.cog, motivo === "já enviado" ? "já tinha sido enviado" : `erro: ${motivo || "sem resposta"}`);
        }
        setMarcados(m => { const n = new Set(m); n.delete(alvo.cog); return n; });
        await new Promise(ok => setTimeout(ok, 400));
      }
    } catch (e) { setErro(e.message); }
    setEnviando(false);
  }

  if (!aberto) return null;
  const pessoas = dados?.pessoas || [];
  const enviados = pessoas.filter(p => FEITOS.includes(status[p.cog])).length;
  return (
    <div className="avp-fundo">
      <div className="avp-janela avp-envio" role="dialog" aria-modal="true" aria-labelledby="avp-envio-titulo">
        <div className="avp-topo">
          <div>
            <div className="avp-sobretitulo">envio oficial · só administradora</div>
            <h2 id="avp-envio-titulo">E-mails de atraso</h2>
          </div>
          <button type="button" className="avp-fechar" onClick={() => setAberto(false)} disabled={enviando} aria-label="Fechar painel de envio">✕</button>
        </div>
        <div className="avp-rolagem">
          {!dados && !erro && <p className="avp-nota">carregando…</p>}
          {dados && <p className="avp-envio-resumo">{pessoas.length} pessoas com pendência · prazo {dataBR(dados.prazo)} · {enviados} já enviados</p>}
          {pessoas.map(p => (
            <label key={p.cog} className="avp-marcar" data-testid="avp-envio-pessoa">
              <input type="checkbox" disabled={enviando || !!p.problema || FEITOS.includes(status[p.cog])} checked={marcados.has(p.cog)} onChange={() => alternar(p.cog)} />
              <span>
                <b>@{p.cog}</b>
                <small>{p.problema ? `${p.problema}: fale por outro meio` : p.email}{p.repetido ? " · e-mail usado em outro cadastro, confira antes de marcar" : ""}</small>
                {status[p.cog] && <small className="avp-envio-status">{status[p.cog]}</small>}
              </span>
              <em>{brl(p.total)}<small>{p.linhas.length} {p.linhas.length === 1 ? "cobrança" : "cobranças"}</small></em>
            </label>
          ))}
        </div>
        {erro && <p className="avp-erro" role="alert">{erro}</p>}
        <div className="avp-rodape">
          <button type="button" className="avp-botao" disabled={enviando || !marcados.size} onClick={enviar}>{enviando ? "Enviando…" : `Enviar e-mail para ${marcados.size} ${marcados.size === 1 ? "pessoa" : "pessoas"}`}</button>
          <button type="button" className="avp-botao avp-botao-leve" disabled={enviando} onClick={() => setAberto(false)}>Fechar</button>
        </div>
      </div>
    </div>
  );
}
