// Fotos dos anúncios da Caixinha Mercari: miniatura (bucket privado, link assinado) e a tela "Storage Mercari" do painel.
import { useEffect, useRef, useState } from "react";
import { abrirComprovante, useUrlComprovante } from "./comprovantes.js";
import { fotosDosPedidos, filtrarFotos, itensDoStorage } from "./mercariPuro.js";

// Só pede o link da foto quando ela chega perto da tela: a lista pode ter centenas e cada link é uma chamada ao servidor.
export function FotoAnuncio({ foto, alt = "foto do anúncio", className = "mc-thumb" }) {
  const ref = useRef(null);
  const [visivel, setVisivel] = useState(() => typeof IntersectionObserver === "undefined");
  const url = useUrlComprovante(visivel ? foto : null);
  useEffect(() => {
    const el = ref.current;
    if (!el || visivel) return undefined;
    const obs = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setVisivel(true); }, { rootMargin: "200px" });
    obs.observe(el);
    return () => obs.disconnect();
  }, [visivel]);
  if (!foto) return null;
  return (
    <a ref={ref} className={className} href={foto} onClick={e => abrirComprovante(e, foto)} target="_blank" rel="noopener noreferrer" title="abrir a foto do anúncio">
      {url ? <img src={url} alt={alt} loading="lazy" /> : <span>…</span>}
    </a>
  );
}

// O espaço da foto em cada item do painel: vazio vira botão de anexar; preenchido mostra a miniatura e "trocar".
export function EspacoDeFoto({ foto, alt, enviando, travado, onArquivo }) {
  const escolher = e => { const arquivo = e.target.files[0]; e.target.value = ""; if (arquivo) onArquivo(arquivo); };
  return (
    <div className="mc-espaco">
      {foto && <FotoAnuncio foto={foto} alt={alt} />}
      <label className={foto ? "mc-espaco-trocar" : "mc-thumb mc-espaco-vazio"} title={foto ? "trocar a foto" : "anexar a foto do anúncio"}>
        {enviando ? "enviando..." : foto ? "trocar" : <>📷<small>anexar</small></>}
        <input type="file" accept="image/*" data-testid="mc-admin-foto" style={{ display: "none" }} disabled={travado} onChange={escolher} />
      </label>
    </div>
  );
}

const POR_PAGINA = 24;
const reais = v => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });

// Para a joiner, "finalizado" é o que interessa saber: foi comprado.
const SITUACAO = { pendente: "solicitado", aguardando_link: "aguardando link", aprovado: "aprovado", pago: "pago", finalizado: "comprado" };

export function MeuStorage({ pedidos = [] }) {
  const [quantas, setQuantas] = useState(POR_PAGINA);
  const itens = itensDoStorage(pedidos);
  if (itens.length === 0) return <div className="mc-pedidos-empty">Seu storage está vazio. Os itens dos seus pedidos aparecem aqui.</div>;
  return (
    <div>
      <div className="mc-storage-total">{itens.length} {itens.length !== 1 ? "itens" : "item"} no seu storage</div>
      <div className="mc-storage-grade">
        {itens.slice(0, quantas).map(i => (
          <div key={i.chave} className="mc-storage-card" data-testid="mc-meu-storage-card">
            {i.foto ? <FotoAnuncio foto={i.foto} alt={i.nome} className="mc-storage-foto" /> : <div className="mc-storage-foto mc-storage-semfoto">foto ainda não anexada</div>}
            <div className="mc-storage-info">
              <strong>{i.nome || "Item sem nome"}</strong>
              <span className="mc-storage-valor">R$ {reais(i.valor_brl)}</span>
              <span>{SITUACAO[i.status] || i.status}{i.criado_em ? ` · ${new Date(i.criado_em).toLocaleDateString("pt-BR")}` : ""}</span>
              {i.link && <a href={i.link} target="_blank" rel="noopener noreferrer">ver anúncio ↗</a>}
            </div>
          </div>
        ))}
      </div>
      {itens.length > quantas && <button className="mc-storage-mais" onClick={() => setQuantas(q => q + POR_PAGINA)}>ver mais ({itens.length - quantas})</button>}
    </div>
  );
}

export function StorageMercari({ pedidos = [] }) {
  const [busca, setBusca] = useState("");
  const [quantas, setQuantas] = useState(POR_PAGINA);
  const todas = fotosDosPedidos(pedidos);
  const lista = filtrarFotos(todas, busca);
  return (
    <div>
      <input className="mc-storage-busca" type="text" placeholder="buscar por @, nome do item ou link" value={busca}
        onChange={e => { setBusca(e.target.value); setQuantas(POR_PAGINA); }} />
      <div className="mc-storage-total">{lista.length} foto{lista.length !== 1 ? "s" : ""}{busca ? ` de ${todas.length}` : ""}</div>
      {lista.length === 0 && <div className="mc-storage-vazio">{todas.length === 0 ? "Nenhuma foto ainda. Elas aparecem aqui a cada pedido novo." : "Nada encontrado."}</div>}
      <div className="mc-storage-grade">
        {lista.slice(0, quantas).map(f => (
          <div key={f.chave} className={`mc-storage-card${f.cancelado ? " cancelado" : ""}`} data-testid="mc-storage-card">
            <FotoAnuncio foto={f.foto} alt={f.nome} className="mc-storage-foto" />
            <div className="mc-storage-info">
              <strong>{f.nome || "Item sem nome"}</strong>
              <span>@{f.joiner_cog}</span>
              <span className="mc-storage-valor">¥{f.valor_jpy.toLocaleString("pt-BR")} → R$ {reais(f.valor_brl)}</span>
              <span>{f.cancelado ? "cancelado" : f.status}{f.criado_em ? ` · ${new Date(f.criado_em).toLocaleDateString("pt-BR")}` : ""}</span>
              {f.link && <a href={f.link} target="_blank" rel="noopener noreferrer">ver anúncio ↗</a>}
            </div>
          </div>
        ))}
      </div>
      {lista.length > quantas && <button className="mc-storage-mais" onClick={() => setQuantas(q => q + POR_PAGINA)}>ver mais ({lista.length - quantas})</button>}
    </div>
  );
}
