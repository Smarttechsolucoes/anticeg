// Navegação do painel da comunidade (barra do topo, abas e, no celular, a barra de baixo).
// A /na-coreia usa estes mesmos blocos para ficar igual ao painel. As classes (.topbar, .tabs-bar, .tab-btn, .online-avatars, .bottom-nav…) vêm do App.css.
// O painel principal (App.jsx) monta a própria barra do topo/abas; aqui fica só a versão para páginas soltas, que navegam por endereço.
import { useState } from "react";
import bonequinha from "./assets/bonequinha.png";
import { useAntiBestiesLiberada } from "./antibesties/liberada.js";

/** Abas do painel, na mesma ordem e com as mesmas regras de visibilidade do App.jsx (visitante e pré-cadastro não veem as privadas). */
function abasDoPainel({ privadas, ehAdmin, antiBesties }) {
  return [
    { id: "masterlist", rotulo: "☰ Masterlist" },
    { id: "cegs", rotulo: "◈ CEGs" },
    { id: "calendario", rotulo: "◫ Calendário" },
    ...(privadas ? [{ id: "perfil", rotulo: "⚙ Meu Perfil" }, { id: "envio", rotulo: "◫ Envio Nacional" }, { id: "disponiveis", rotulo: "◱ Itens da COMU" }] : []),
    { id: "prevenda", rotulo: "◈ Pré-vendas" },
    { id: "claim", rotulo: "◉ Claims" },
    ...(antiBesties ? [{ id: "antibesties", rotulo: "✧ AntiBesties" }] : []),
    { id: "regras", rotulo: "☆ Regras" },
    ...(ehAdmin ? [{ id: "admin", rotulo: "⚙ Admin" }] : []),
  ];
}

const irPara = id => { window.location.href = "/" + id; };   // "claim" → /claim; as demais abas abrem o painel naquela aba

/**
 * Barra do topo + abas para páginas fora do painel (ex.: /na-coreia). Nenhuma aba fica marcada.
 * `usuario` = o mesmo usuário do painel (pode ser null); `onlineUsers` = quem está online agora; `onSair` = sair da conta.
 */
export function CabecalhoSite({ usuario, ehAdmin, onlineUsers = [], onSair, ativa }) {
  const [listaAberta, setListaAberta] = useState(false);
  const visitante = !!usuario?.guest;
  const privadas = !usuario?.guest && !usuario?.pre_cadastro;
  const antiBesties = useAntiBestiesLiberada(!!usuario && privadas, ehAdmin);
  return (
    <>
      <div className="topbar" data-testid="site-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <a className="topbar-logo" href="/" aria-label="antiCEG, página inicial">ANTI<span>CEG</span></a>
        </div>
        <div className="topbar-right">
          {onlineUsers.length > 0 && (
            <div className="online-avatars" data-testid="site-online" onClick={() => setListaAberta(true)} style={{ cursor: "pointer" }} title="Ver quem está online">
              {onlineUsers.slice(0, 6).map(u => (
                <div key={u.cog} className="online-avatar" title={u.nome || u.cog}>
                  <img src={u.foto_perfil || bonequinha} alt={u.cog} />
                  <div className="online-dot" />
                </div>
              ))}
              {onlineUsers.length > 6 && <div className="online-avatar-more">+{onlineUsers.length - 6}</div>}
            </div>
          )}
          {listaAberta && (
            <div className="modal-overlay" onClick={() => setListaAberta(false)}>
              <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 360, maxHeight: "80vh", display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <div style={{ fontFamily: "'DM Mono',monospace", fontSize: 11, letterSpacing: "1.5px", color: "var(--verde)" }}>● ONLINE AGORA ({onlineUsers.length})</div>
                  <button onClick={() => setListaAberta(false)} aria-label="Fechar" style={{ background: "none", border: "none", color: "rgba(245,240,232,.4)", fontSize: 16, cursor: "pointer" }}>✕</button>
                </div>
                <div style={{ overflowY: "auto", display: "flex", flexDirection: "column", gap: 2 }}>
                  {onlineUsers.map(u => (
                    <div key={u.cog} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 4px", borderBottom: "1px solid rgba(245,240,232,.05)" }}>
                      <div style={{ position: "relative", width: 34, height: 34, flexShrink: 0 }}>
                        <img src={u.foto_perfil || bonequinha} alt={u.cog} style={{ width: 34, height: 34, borderRadius: "50%", objectFit: "cover", display: "block" }} />
                        <div className="online-dot" />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, color: "var(--offwhite)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.nome || u.cog}</div>
                        <div style={{ fontFamily: "'DM Mono',monospace", fontSize: 10, color: "rgba(245,240,232,.4)" }}>@{u.cog}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          {visitante ? (
            <button className="logout-btn" onClick={onSair}>ENTRAR →</button>
          ) : (
            <>
              {(usuario?.email || usuario?.cog) && (
                <div className="topbar-user">
                  <div className="user-dot" />
                  <span className="user-email">{usuario.email || `COG ${usuario.cog}`}</span>
                </div>
              )}
              <button className="logout-btn" onClick={onSair}>Sair ↗</button>
            </>
          )}
        </div>
      </div>
      <nav className="tabs-bar" aria-label="Painel da comunidade" data-testid="site-abas">
        {abasDoPainel({ privadas, ehAdmin, antiBesties }).map(a => (
          <button key={a.id} type="button" className={`tab-btn${a.id === ativa ? " active" : ""}`} onClick={() => irPara(a.id)}>{a.rotulo}</button>
        ))}
      </nav>
      <BottomNav tab={ativa || null} setTab={irPara} isGuest={visitante || !!usuario?.pre_cadastro} isAdmin={ehAdmin} />
    </>
  );
}

export function BottomNav({ tab, setTab, isGuest, isAdmin }) {
  const isClaimPage = window.location.pathname === "/claim";
  const [maisOpen, setMaisOpen] = useState(false);
  const antiBesties = useAntiBestiesLiberada(!isGuest, isAdmin);

  const pinned = [
    { id:"masterlist", icon:"☰", label:"Lista" },
    ...(!isGuest ? [
      { id:"perfil", icon:"○", label:"Perfil" },
      { id:"envio",  icon:"▢", label:"Envio"  },
    ] : [
      { id:"cegs",      icon:"◈", label:"CEGs"  },
      { id:"calendario",icon:"◫", label:"Datas" },
    ]),
    { id:"claim", icon:"◉", label:"Claims" },
  ];

  const overflow = [
    ...(!isGuest ? [{ id:"cegs",       icon:"◈", label:"CEGs"       }] : []),
    { id:"calendario",  icon:"◫", label:"Datas"       },
    { id:"prevenda",    icon:"✦", label:"Pré-vendas"  },
    ...(antiBesties ? [{ id:"antibesties", icon:"✧", label:"AntiBesties" }] : []),
    ...(!isGuest ? [{ id:"disponiveis", icon:"◱", label:"Loja"       }] : []),
    { id:"regras",      icon:"☆", label:"Regras"      },
    ...(isAdmin ? [{ id:"admin", icon:"⚙", label:"Admin" }] : []),
  ];

  const overflowActive = !isClaimPage && overflow.some(i => i.id === tab);

  return (
    <div className="bottom-nav-wrap">
      <nav className="bottom-nav">
        {pinned.map(item => {
          const active = item.id === "claim" ? isClaimPage : (tab === item.id && !isClaimPage);
          const handleClick = item.id === "claim"
            ? () => { window.location.href = "/claim"; }
            : () => { setTab(item.id); setMaisOpen(false); };
          return (
            <button key={item.id} className={`bottom-nav-btn ${active ? "active" : ""}`} onClick={handleClick}>
              <span className="bottom-nav-icon">{item.icon}</span>
              <span className="bottom-nav-label">{item.label}</span>
            </button>
          );
        })}
        <button className={`bottom-nav-btn ${maisOpen || overflowActive ? "active" : ""}`} onClick={() => setMaisOpen(v => !v)}>
          <span className="bottom-nav-icon" style={{ fontSize:18, letterSpacing:2 }}>{maisOpen ? "✕" : "•••"}</span>
          <span className="bottom-nav-label">Mais</span>
        </button>
      </nav>

      {maisOpen && (
        <>
          <div className="bottom-nav-mais-overlay" onClick={() => setMaisOpen(false)} />
          <div className="bottom-nav-mais-sheet">
            <div className="bottom-nav-mais-handle" />
            <div className="bottom-nav-mais-grid">
              {overflow.map(item => {
                const active = tab === item.id && !isClaimPage;
                return (
                  <button key={item.id} className={`bottom-nav-mais-item${active ? " active" : ""}`}
                    onClick={() => { if (item.id === "antibesties") window.location.href = "/antibesties"; else setTab(item.id); setMaisOpen(false); }}>
                    <span className="bottom-nav-icon">{item.icon}</span>
                    <span className="bottom-nav-label">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
