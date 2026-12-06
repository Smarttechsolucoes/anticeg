import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./Wrapped.css";
import supabase from "./supabase.js";
import { carregarDadosPrivados } from "./joinerAuth.js";
import { montarWrapped, resumoParaCopiar, brl, ANO_WRAPPED } from "./wrappedDados.js";

// ANTICEG Wrapped (/wrapped): a retrospectiva da própria joiner, em stories. Só dados dela; nada de outras joiners.
const DUR = 7000;   // tempo de cada story
const PAL = {
  heat:  ["#0f1020", "#16206a", "#2b49ff", "#26b7c9", "#cff6fc", "#ff8fc8", "#f8715f", "#ff9a3c", "#d4ff5a"],
  coral: ["#141311", "#3b2422", "#643837", "#f8715f", "#989cfb", "#cff6fc", "#67cfd6", "#ffd1c4"],
  cool:  ["#0e0f22", "#1f2566", "#3e46d9", "#989cfb", "#67cfd6", "#cff6fc", "#ff5fa8", "#ff8a3d"],
  pink:  ["#140b12", "#3d1230", "#8a1f62", "#ff5fa8", "#ff8fc8", "#ffd1e6", "#f8715f", "#d4ff5a"],
};
const CATC = ["#d4ff5a", "#ff8fc8", "#26b7c9", "#989cfb", "#f8715f", "#cff6fc"];
const TIER = { ouro: "Ouro", prata: "Prata", bronze: "Bronze" };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// ── mapas topográficos (anéis com ruído, sempre os mesmos para a mesma joiner) ───────────────────────────────────────────
function anel(cx, cy, r, ph, k, sy) {
  const p = [];
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * Math.PI * 2;
    const f = 1 + .13 * Math.sin(2 * a + ph[0] + k * .3) + .08 * Math.sin(3 * a + ph[1] - k * .2) + .05 * Math.sin(5 * a + ph[2] + k * .5);
    p.push((cx + r * f * Math.cos(a)).toFixed(1) + "," + (cy + r * f * Math.sin(a) * sy).toFixed(1));
  }
  return "M" + p.join("L") + "Z";
}
// fases do ruído de cada mancha, sempre as mesmas para a mesma semente
function fases(seed, n) {
  let s = seed;
  const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, () => [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28]);
}
function Topo({ seed, spots, pal }) {
  const fs = fases(seed, spots.length);
  return (
    <svg className="wr-topo" viewBox="0 0 400 711" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="wr-mv">
        {spots.map(([cx, cy, R], si) => {
          const ph = fs[si], n = pal.length;
          return (
            <g key={si} className="wr-br" style={{ transformOrigin: `${cx}px ${cy}px` }}>
              {pal.map((cor, k) => <path key={k} d={anel(cx, cy, R * Math.pow(1 - k / n, .85), ph, k, 1.15)} fill={cor} stroke="#0b0b0e" strokeOpacity=".55" strokeWidth="1.4" />)}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
// "O relevo do seu ano": uma faixa por CEG, a maior por fora
function TopoRelevo({ pesos }) {
  const tot = pesos.reduce((a, p) => a + p, 0) || 1;
  const raios = pesos.map((_, i) => 40 + 210 * Math.sqrt(pesos.slice(i).reduce((a, p) => a + p, 0) / tot));
  const ph = [1.1, 2.7, .4];
  return (
    <svg className="wr-topo" viewBox="0 0 400 711" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="wr-mv">
        <g className="wr-br" style={{ transformOrigin: "200px 560px" }}>
          {raios.map((r, i) => <path key={i} d={anel(200, 560, r, ph, i, 1.05)} fill={CATC[i % 6]} stroke="#0b0b0e" strokeWidth="3" />)}
        </g>
      </g>
    </svg>
  );
}
// o berloque cromado, com a arte do badge real dentro
function Berloque({ badge }) {
  return (
    <svg viewBox="0 0 220 300" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id="wr-chr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".28" stopColor="#9a9ca6" /><stop offset=".5" stopColor="#f4f5f8" /><stop offset=".72" stopColor="#4c4e57" /><stop offset="1" stopColor="#dfe1e8" /></linearGradient>
        <linearGradient id="wr-chr2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e9eaf0" /><stop offset=".5" stopColor="#5b5d66" /><stop offset="1" stopColor="#f6f6f8" /></linearGradient>
        <radialGradient id="wr-glo" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#d4ff5a" /><stop offset=".6" stopColor="#26b7c9" /><stop offset="1" stopColor="#2b49ff" /></radialGradient>
        <clipPath id="wr-miolo"><circle cx="110" cy="180" r="76" /></clipPath>
      </defs>
      <circle cx="110" cy="30" r="22" fill="none" stroke="url(#wr-chr)" strokeWidth="9" />
      <rect x="102" y="50" width="16" height="30" rx="8" fill="url(#wr-chr2)" />
      <ellipse cx="110" cy="290" rx="70" ry="8" fill="#000" opacity=".5" />
      <circle cx="110" cy="180" r="96" fill="url(#wr-chr)" />
      <circle cx="110" cy="180" r="76" fill="url(#wr-glo)" />
      {badge.img
        ? <image href={badge.img} x="-15" y="55" width="250" height="250" preserveAspectRatio="xMidYMid slice" clipPath="url(#wr-miolo)" />
        : <text x="110" y="205" textAnchor="middle" fontFamily="Nunito,system-ui,sans-serif" fontWeight="1000" fontSize="74" fill="#0b0b0e">{(badge.label || "?")[0].toUpperCase()}</text>}
      <path d="M44 150 A72 72 0 0 1 150 112 A90 90 0 0 0 44 150Z" fill="#fff" opacity=".4" />
    </svg>
  );
}

const semente = handle => { let h = 7; for (const c of String(handle)) h = (h * 31 + c.charCodeAt(0)) % 100000; return h + 1; };

// ── as stories (só as que têm dado de verdade; as demais nem entram) ───────────────────────────────────────────────────
function montarSlides(d, copiar, rotuloCopiar) {
  const sd = semente(d.handle);
  const nCegs = d.cegs.length;
  const S = [];

  S.push({ dot: "#d4ff5a", lab: "Abertura", h: (<>
    <Topo seed={sd + 1} spots={[[250, 620, 360]]} pal={PAL.heat} />
    <p className="wr-k in">Oi, {d.nome} · @{d.handle}</p>
    <div className="wr-d wr-big in" style={{ animationDelay: ".1s" }}>{d.ano}<br />Wrapped</div>
    <p className="wr-sm in" style={{ animationDelay: ".2s" }}>Seu ano de CEGs e itens na ANTICEG. Bora?</p>
  </>) });

  const tickets = d.cegs.slice(0, 6);
  S.push({ dot: "#2b49ff", lab: "CEGs do ano", h: (<>
    <Topo seed={sd + 2} spots={[[380, 90, 300]]} pal={PAL.cool} />
    <p className="wr-k in">Este ano você entrou em</p>
    <div className="wr-d wr-big in" style={{ animationDelay: ".1s", color: "#fff" }}>{plural(nCegs, "CEG", "CEGs")}</div>
    <p className="wr-sm in" style={{ animationDelay: ".15s" }}>{nCegs === 1 ? "Uma só, mas entrou com tudo." : `Uma a cada ${(Math.round(12 / nCegs * 10) / 10).toLocaleString("pt-BR")} meses, mais ou menos.`}</p>
    <div className="wr-tks">
      {tickets.map((c, i) => <div key={c.nome} className="wr-tk in" style={{ animationDelay: `${.25 + i * .07}s` }}><span>{c.mes || "·"}</span><b>{c.nome}</b></div>)}
      {nCegs > tickets.length && <div className="wr-tk in" style={{ animationDelay: `${.25 + tickets.length * .07}s` }}><span>+{nCegs - tickets.length}</span><b>{nCegs - tickets.length === 1 ? "outra CEG" : "outras CEGs"}</b></div>}
    </div>
  </>) });

  const linhasRecibo = d.cegs.slice(0, 8);
  const restoRecibo = d.cegs.slice(8);
  S.push({ dot: "#f8715f", lab: "Recibo", h: (<>
    <Topo seed={sd + 3} spots={[[60, 140, 280], [380, 700, 240]]} pal={PAL.coral} />
    <p className="wr-k in">Seu recibo de {d.ano}</p>
    <div className="wr-rc in" style={{ animationDelay: ".12s" }}>
      <h3>ANTICEG</h3><p className="c">@{d.handle}</p>
      {linhasRecibo.map(c => <div key={c.nome} className="l"><span>{c.mes ? `${c.mes} ` : ""}{c.nome}</span><span>{brl(c.total)}</span></div>)}
      {restoRecibo.length > 0 && <div className="l"><span>+ {plural(restoRecibo.length, "outra CEG", "outras CEGs")}</span><span>{brl(restoRecibo.reduce((a, c) => a + c.total, 0))}</span></div>}
      <hr /><div className="l"><span>Itens</span><span>{d.itens}</span></div>
      <hr /><div className="t"><span>TOTAL</span><span>{brl(d.total)}</span></div>
      <div className="bc" />
    </div>
    <p className="wr-sm in" style={{ animationDelay: ".3s", fontSize: 13 }}>Item, frete e taxas, como no seu painel.</p>
  </>) });

  if (d.cartas.length) {
    const cartas = [...d.cartas].reverse();
    S.push({ dot: "#ff8fc8", lab: "Cartas", h: (<>
      <Topo seed={sd + 4} spots={[[200, 40, 330]]} pal={PAL.pink} />
      <p className="wr-k in">Suas cartas do ano</p>
      <div className="wr-d wr-mid in" style={{ animationDelay: ".1s" }}>{d.cartas.length === 1 ? "Seu item do ano" : `Top ${d.cartas.length} itens, ${d.itens} no total`}</div>
      <div className="wr-pk in" style={{ animationDelay: ".2s" }}>
        {cartas.map((c, i) => {
          const rank = cartas.length - i, rot = (i - (cartas.length - 1) / 2) * 14, cc = CATC[(rank - 1) % 6];
          return (
            <div key={c.nome} className="wr-cd" data-testid="wrapped-carta" style={{ transform: `rotate(${rot}deg) translateY(${Math.abs(rot) * .6}px)`, zIndex: i }}>
              <div>
                <span className="r">{rank}</span>
                <div className="art" style={{ background: `radial-gradient(circle at 30% 30%,${cc},#121118 75%)` }} />
                <b>{c.nome}</b><small>{c.qtd}×</small>
              </div>
            </div>
          );
        })}
      </div>
    </>) });
  }

  if (nCegs >= 2) {
    const top = d.relevo[0];
    S.push({ dot: "#26b7c9", lab: "Relevo das CEGs", h: (<>
      <TopoRelevo pesos={d.relevo.map(r => r.pct)} />
      <p className="wr-k in">O relevo do seu ano</p>
      <div className="wr-d wr-mid in" style={{ animationDelay: ".1s" }}>{top.nome}</div>
      <p className="wr-sm in" style={{ animationDelay: ".2s" }}>{top.pct}% {d.total > 0 ? "do que você gastou" : "dos seus itens"} foi nessa CEG. Cada faixa do mapa é uma CEG.</p>
      <div className="wr-grow" />
      <div className="wr-lg in" style={{ animationDelay: ".3s" }}>{d.relevo.slice(0, 6).map((r, i) => <span key={r.nome}><i style={{ background: CATC[i % 6] }} />{r.nome} {r.pct}%</span>)}</div>
    </>) });
  }

  if (d.pagamentos) {
    S.push({ dot: "#cff6fc", lab: "Pagamentos", h: (<>
      <Topo seed={sd + 6} spots={[[330, 620, 320]]} pal={PAL.heat} />
      <p className="wr-k in">Pagamentos confirmados em {d.ano}</p>
      <div className="wr-d wr-big in" style={{ animationDelay: ".1s", fontSize: "clamp(60px,20vw,100px)" }}>{d.pagamentos.qtd}</div>
      <p className="wr-sm in" style={{ animationDelay: ".2s" }}>{d.pagamentos.total > 0 ? `Somando ${brl(d.pagamentos.total)} confirmados pela equipe.` : "Todos confirmados pela equipe."}</p>
    </>) });
  }

  if (d.badge) {
    S.push({ dot: "#989cfb", lab: "SKZOO", h: (<>
      <Topo seed={sd + 7} spots={[[200, 400, 380]]} pal={PAL.cool} />
      <p className="wr-k in">Seu SKZOO mais alto</p>
      <div className="wr-grow" />
      <div className="wr-chm in" style={{ animationDelay: ".15s" }}><Berloque badge={d.badge} /></div>
      <div className="wr-grow" />
      <div className="wr-d wr-mid in" style={{ animationDelay: ".3s", textAlign: "center", color: "var(--lime)" }}>{d.badge.label}</div>
      {d.badge.tier && <span className="wr-pill in" style={{ animationDelay: ".34s" }}>{TIER[d.badge.tier] || d.badge.tier}</span>}
      <p className="wr-sm in" style={{ animationDelay: ".38s", textAlign: "center", marginInline: "auto" }}>{d.badge.titulo ? `${d.badge.titulo}. ` : ""}É o badge mais alto do seu perfil agora.</p>
    </>) });
  }

  S.push({ dot: "#ff9a3c", lab: "Status final", h: (<>
    <Topo seed={sd + 11} spots={[[200, 355, 420]]} pal={PAL.heat} />
    <div className="wr-card in"><div>
      <div className="wr-ch"><span>@{d.handle}</span><span>ANTICEG {d.ano}</span></div>
      <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--mute)" }}>Status de colecionadora</p>
      <div className="wr-d" style={{ fontSize: "clamp(30px,9vw,40px)", margin: "4px 0 6px", color: "var(--lime)" }} data-testid="wrapped-status">{d.status.titulo}</div>
      <p style={{ margin: "0 0 14px", fontSize: 15 }}>{d.status.texto}</p>
      <div className="wr-cgrid">
        <div><span>CEGs</span><b>{nCegs}</b></div><div><span>Itens</span><b>{d.itens}</b></div>
        <div><span>SKZOO</span><b>{d.badge ? d.badge.label : "—"}</b></div><div><span>Pagamentos</span><b>{d.pagamentos ? d.pagamentos.qtd : "—"}</b></div>
      </div>
      {d.cartas[0] && <div className="wr-ct"><span>Carta nº 1</span><b>{d.cartas[0].nome}</b></div>}
    </div></div>
    <div className="wr-grow" />
    <button type="button" className="wr-cp in" style={{ animationDelay: ".3s" }} data-testid="wrapped-copiar" onClick={copiar}>{rotuloCopiar}</button>
  </>) });

  return S;
}

// ── o player de stories ──────────────────────────────────────────────────────────────────────────────────────────────────
function Stories({ d }) {
  const [idx, setIdx] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [rotuloCopiar, setRotuloCopiar] = useState("Copiar resumo para os stories");
  const est = useRef({ idx: 0, elapsed: 0, t0: 0, pausado: false });
  const barras = useRef([]);
  const fone = useRef(null);
  const toque = useRef({ timer: 0, segurou: false });

  const copiar = useCallback(async e => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(resumoParaCopiar(d)); setRotuloCopiar("Copiado!"); }
    catch { setRotuloCopiar("Não deu para copiar aqui"); }
  }, [d]);
  const slides = useMemo(() => montarSlides(d, copiar, rotuloCopiar), [d, copiar, rotuloCopiar]);
  const total = slides.length;

  const ir = useCallback(i => {
    const n = Math.max(0, Math.min(total - 1, i));
    est.current.idx = n; est.current.elapsed = 0; est.current.t0 = performance.now();
    setIdx(n);
  }, [total]);
  const pausar = useCallback(v => { est.current.pausado = v; setPausado(v); }, []);

  useEffect(() => {
    let raf = 0;
    est.current.t0 = performance.now();
    const tick = agora => {
      const e = est.current;
      if (!e.pausado) e.elapsed += Math.min(agora - e.t0, 100);   // aba escondida não pula stories
      e.t0 = agora;
      const p = Math.min(1, e.elapsed / DUR);
      barras.current.forEach((b, k) => { if (b) b.style.width = (k < e.idx ? 100 : k === e.idx ? p * 100 : 0) + "%"; });
      if (p >= 1 && e.idx < total - 1) ir(e.idx + 1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [total, ir]);

  useEffect(() => {
    const tecla = e => {
      if (e.key === "ArrowRight") ir(est.current.idx + 1);
      else if (e.key === "ArrowLeft") ir(est.current.idx - 1);
      else if (e.key === " " && e.target === document.body) { e.preventDefault(); pausar(!est.current.pausado); }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [ir, pausar]);

  const mexer = e => {
    const r = fone.current.getBoundingClientRect();
    fone.current.style.setProperty("--px", ((e.clientX - r.left) / r.width - .5) * 36 + "px");
    fone.current.style.setProperty("--py", ((e.clientY - r.top) / r.height - .5) * 36 + "px");
  };
  const apertar = e => {
    if (e.target.closest("button")) return;
    toque.current.segurou = false;
    toque.current.timer = setTimeout(() => { toque.current.segurou = true; pausar(true); }, 280);
  };
  const soltar = e => {
    if (e.target.closest("button")) return;
    clearTimeout(toque.current.timer);
    if (toque.current.segurou) { pausar(false); toque.current.segurou = false; return; }
    const r = fone.current.getBoundingClientRect();
    ir(e.clientX - r.left < r.width / 3 ? est.current.idx - 1 : est.current.idx + 1);
  };
  const sair = () => {
    clearTimeout(toque.current.timer);
    if (toque.current.segurou) { pausar(false); toque.current.segurou = false; }
    fone.current.style.setProperty("--px", "0px"); fone.current.style.setProperty("--py", "0px");
  };

  return (
    <main className="wr-wrap">
      <div className="wr-phone" ref={fone} role="region" aria-roledescription="stories" aria-label="ANTICEG Wrapped" data-testid="wrapped-fone"
        onPointerMove={mexer} onPointerDown={apertar} onPointerUp={soltar} onPointerLeave={sair}>
        <div className="wr-bars" aria-hidden="true">{slides.map((s, i) => <i key={s.lab}><b ref={el => { barras.current[i] = el; }} /></i>)}</div>
        <div className="wr-top">
          <span><i />ANTICEG</span>
          <button type="button" onClick={e => { e.stopPropagation(); pausar(!pausado); }} aria-label={pausado ? "Continuar" : "Pausar"} data-testid="wrapped-pausar">{pausado ? "▶" : "❚❚"}</button>
        </div>
        <div>
          {slides.map((s, i) => <div key={s.lab} className={`wr-slide${i === idx ? " on" : ""}`} data-testid="wrapped-story" style={{ visibility: i === idx ? "visible" : "hidden" }} aria-hidden={i !== idx}>{s.h}</div>)}
        </div>
      </div>

      <section className="wr-side">
        <h1>Seu {d.ano} na ANTICEG, em <span data-testid="wrapped-total">{plural(total, "story", "stories")}</span></h1>
        <p>A retrospectiva das suas CEGs, do seu recibo, dos itens que mais pediu e do seu SKZOO. Toque à direita para avançar, à esquerda para voltar, segure para pausar.</p>
        <div className="wr-ctl">
          <button type="button" className="pri" onClick={() => { pausar(false); ir(0); }}>Recomeçar</button>
          <button type="button" onClick={() => ir(idx - 1)}>← Anterior</button>
          <button type="button" onClick={() => ir(idx + 1)}>Próximo →</button>
          <a href="/">Voltar ao site</a>
        </div>
        <div className="wr-list">
          {slides.map((s, i) => <button key={s.lab} type="button" aria-current={i === idx} onClick={() => ir(i)}><span>{i + 1}</span><span>{s.lab}</span><i className="wr-sw" style={{ background: s.dot }} /></button>)}
        </div>
        <p className="wr-note">Só você vê esta página. Os valores são os do seu painel, em reais.{d.semData > 0 ? ` ${plural(d.semData, "item seu ficou", "itens seus ficaram")} de fora por não ter${d.semData === 1 ? "" : "m"} data de vencimento.` : ""}</p>
      </section>
    </main>
  );
}

// ── carregamento ─────────────────────────────────────────────────────────────────────────────────────────────────────────
async function carregar(carregarBadges) {
  const priv = await carregarDadosPrivados();
  if (!priv || !priv.joiner || !priv.joiner.cog) return { fase: "erro" };
  const { joiner, itens } = priv;
  const [{ data: pagamentos }, badges] = await Promise.all([
    supabase.from("pagamento_demandas").select("id, status, valor_total, created_at, analisado_em").eq("joiner_cog", joiner.cog),
    carregarBadges ? Promise.resolve(carregarBadges(joiner.cog, itens)).catch(() => []) : [],
  ]);
  return { fase: "pronto", dados: montarWrapped({ joiner, itens, pagamentos: pagamentos || [], badges, ano: ANO_WRAPPED }) };
}

function Aviso({ titulo, texto }) {
  return (
    <div className="wr"><div className="wr-msg" data-testid="wrapped-aviso">
      <h1>{titulo}</h1><p>{texto}</p>
      <div className="wr-ctl"><a className="pri" href="/">Voltar ao site</a></div>
    </div></div>
  );
}

/** `carregarBadges(cog, itens)` (opcional) devolve os badges que ela tem, como no perfil: [{ id, label, titulo, tier, img }]. */
export function WrappedPage({ carregarBadges }) {
  const [estado, setEstado] = useState({ fase: "carregando" });
  useEffect(() => {
    let vivo = true;
    carregar(carregarBadges).then(r => { if (vivo) setEstado(r); }).catch(() => { if (vivo) setEstado({ fase: "erro" }); });
    return () => { vivo = false; };
  }, [carregarBadges]);

  if (estado.fase === "carregando") return <div className="wr"><div className="wr-msg" data-testid="wrapped-carregando"><p>carregando o seu {ANO_WRAPPED}…</p></div></div>;
  if (estado.fase === "erro") return <Aviso titulo="Não deu para abrir" texto="Não consegui carregar os seus dados agora. Entre na sua conta e tente de novo daqui a pouco." />;
  if (estado.dados.vazio) return <Aviso titulo={<>Seu {ANO_WRAPPED} ainda <span>vai começar</span></>} texto={`Não encontramos CEGs suas com data em ${ANO_WRAPPED}. Quando elas aparecerem no seu painel, a sua retrospectiva aparece aqui.`} />;
  return <div className="wr"><Stories d={estado.dados} /></div>;
}
