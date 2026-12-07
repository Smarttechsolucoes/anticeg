import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import "./Wrapped.css";
import { carregarDadosPrivados, claimsDaComunidade } from "./joinerAuth.js";
import { montarWrapped, resumoParaCopiar, ritmoDeCegs, ANO_WRAPPED } from "./wrappedDados.js";
import { TEMAS, TEMA_DA_STORY } from "./wrappedTemas.js";
import { SKZOO_IMG } from "./wrappedShipImgs.js";
import { SKZOO_DO_MEMBRO } from "./wrappedShips.js";
import { twinDe, participantesDeLinhas, textoDoCard } from "./wrappedTwins.js";
import { abrirCamera, baixarArquivo, nomeDoArquivo, podeCompartilhar } from "./wrappedFoto.js";

// ANTICEG Wrapped (/wrapped): a retrospectiva da própria joiner, em stories. Os dados são dela; a ÚNICA leitura da comunidade é a story Claim Twins
// (wrappedTwins.js), que mostra só o @ da twin, os dois membros e até 3 coincidências.
const DUR = 7000;   // tempo de cada story
const CATC = ["#d4ff5a", "#ff8fc8", "#26b7c9", "#989cfb", "#f8715f", "#cff6fc"];
const TIER = { ouro: "Ouro", prata: "Prata", bronze: "Bronze" };
// os blocos da story "Seus tops" (um por tipo, nesta ordem): só o rótulo, SEM a quantidade do tipo (a pedido dela, 07/12). Roupa e chaveiro SAÍRAM dos tops
// a pedido dela (wrappedDados.js ainda calcula esses tipos e as quantidades, mas nenhuma tela os mostra).
const CATEGORIAS = {
  photocard: { rotulo: "Membro do SKZ" },
  pelucia: { rotulo: "SKZOO" },
};
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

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

// ── fundo animado: degradês macios com granulado, um tema por story, que trocam com um fade ─────────────────────────────
// brilhinhos do tema "ondas": as mesmas posições sempre (nada de sorteio a cada abertura)
function brilhinhos(n) {
  let s = 20260;
  const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, () => ({ x: Math.round(rnd() * 96 + 2), y: Math.round(rnd() * 96 + 2), t: Math.round(rnd() * 10 + 7), atraso: Math.round(rnd() * 40) / 10, dur: Math.round(rnd() * 25 + 25) / 10 }));
}
function Fundo({ ativo, usados }) {
  return (
    <div className="wr-bgs" aria-hidden="true" data-testid="wrapped-fundo" data-tema={ativo}>
      {usados.map(nome => {
        const t = TEMAS[nome];
        return (
          <div key={nome} className={`wr-tema${nome === ativo ? " on" : ""}`} data-tema={nome} style={{ background: t.base }}>
            {t.manchas.map((m, i) => (
              <span key={i} className="wr-bl" style={{ "--x": m.x, "--y": m.y, "--w": m.w, "--h": m.h, "--r": m.r + "deg" }}>
                <i style={{ "--c": m.cor, "--dx": m.dx, "--dy": m.dy, "--dur": m.dur + "s", "--atraso": m.atraso + "s" }} />
              </span>
            ))}
            {t.estrelas > 0 && brilhinhos(t.estrelas).map((b, i) => <b key={i} className="wr-bf" style={{ left: b.x + "%", top: b.y + "%", "--t": b.t + "px", "--atraso": b.atraso + "s", "--dur": b.dur + "s" }} />)}
          </div>
        );
      })}
      <div className="wr-grao" />
    </div>
  );
}

// ── Claim Twins: quem deu claim mais parecido com o seu ──────────────────────────────────────────────────────────────────
// Abre com a pergunta e só mostra o @ depois de um toque (o player espera o toque: a story não passa sozinha). O card para compartilhar sai com o @ OCULTO por padrão.
const tamanhoDoArroba = n => (n <= 9 ? "l1" : n <= 13 ? "l2" : n <= 18 ? "l3" : "l4");
function TwinsStory({ twin, ano, revelada, onRevelar }) {
  const [mostrarArroba, setMostrarArroba] = useState(false);
  const [rotulo, setRotulo] = useState("Copiar card");
  const copiarCard = async e => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(textoDoCard(twin, ano, mostrarArroba)); setRotulo("Copiado!"); }
    catch { setRotulo("Não deu para copiar aqui"); }
  };
  const alternarArroba = e => { e.stopPropagation(); setMostrarArroba(v => !v); setRotulo("Copiar card"); };

  if (!revelada) return (<>
    <p className="wr-k in">Claim Twins</p>
    <div className="wr-d wr-mid in" style={{ animationDelay: ".1s" }} data-testid="wrapped-twins-pergunta">Quem deu claim igualzinho a você em {ano}?</div>
    <div className="wr-grow" />
    <button type="button" className="wr-rev in" style={{ animationDelay: ".3s" }} data-testid="wrapped-twins-revelar" onClick={e => { e.stopPropagation(); onRevelar(); }}>Toque para revelar</button>
    <p className="wr-sm in" style={{ animationDelay: ".4s", textAlign: "center", marginInline: "auto" }}>Comparamos os claims de todas as joiners da ANTICEG.</p>
  </>);

  if (twin.estado !== "twin") return (<>
    <p className="wr-k in" style={{ textAlign: "center" }}>Claim Twins</p>
    <div className="wr-grow" />
    <div className="wr-d wr-mid in" style={{ textAlign: "center" }} data-testid="wrapped-twins-misterio">Sua twin ainda tá no mistério 👀</div>
    <p className="wr-sm in" style={{ animationDelay: ".15s", textAlign: "center", marginInline: "auto" }}>Ainda não achamos alguém com claims parecidos o bastante com os seus.</p>
    <div className="wr-grow" />
  </>);

  const { voce, twin: dela } = twin.membros;
  const mesmo = !!voce && voce === dela;
  return (<>
    <p className="wr-k in" style={{ textAlign: "center", marginBottom: 2 }}>Claim Twins</p>
    <p className="wr-sm in" style={{ animationDelay: ".05s", textAlign: "center", margin: "0 auto" }}>Sua claim twin é…</p>
    <div className={`wr-d wr-twina ${tamanhoDoArroba(twin.twin.arroba.length + 1)} in`} style={{ animationDelay: ".12s" }} data-testid="wrapped-twins-arroba"
      data-foto-texto={mostrarArroba ? undefined : "@••••••"}>@{twin.twin.arroba}</div>
    {twin.selo === "verdadeira" && <span className="wr-pill in" style={{ animationDelay: ".18s", marginTop: 6 }} data-testid="wrapped-twins-selo">Twins de verdade</span>}
    <div className="wr-twinfoto in" style={{ animationDelay: ".24s" }} data-testid="wrapped-twins-skzoos">
      {[["Você", voce], ["Sua twin", dela]].map(([quem, membro], i) => {
        const skzoo = membro ? SKZOO_DO_MEMBRO[membro] : null;
        return (
          <figure key={quem} className={`wr-tw${i ? " b" : ""}`}>
            <div className={`wr-skd${mesmo && i ? " espelho" : ""}`}>{skzoo ? <img src={SKZOO_IMG[skzoo]} alt={skzoo} draggable="false" /> : <span className="wr-skq">?</span>}</div>
            {mesmo && <span className={`wr-acc ${i ? "b" : "a"}`} aria-hidden="true">{i ? "♥" : "★"}</span>}
            <figcaption>{quem}</figcaption>
          </figure>
        );
      })}
    </div>
    <ul className="wr-cos" data-testid="wrapped-twins-coincidencias">
      {twin.coincidencias.map((f, i) => <li key={f} className="wr-co in" style={{ animationDelay: `${.3 + i * .08}s` }}>{f}</li>)}
    </ul>
    <div className="wr-grow" />
    <div className="wr-share in" style={{ animationDelay: ".5s" }}>
      <button type="button" className="wr-cp alt" aria-pressed={mostrarArroba} data-testid="wrapped-twins-alternar" onClick={alternarArroba}>{mostrarArroba ? "Esconder @" : "Mostrar @"}</button>
      <button type="button" className="wr-cp" data-testid="wrapped-twins-copiar" onClick={copiarCard}>{rotulo}</button>
    </div>
    <p className="wr-fine in" style={{ animationDelay: ".55s" }} data-testid="wrapped-twins-aviso" data-foto="oculto">{mostrarArroba ? "O @ vai aparecer no card e na imagem." : "No card e na imagem, o @ fica oculto."}</p>
  </>);
}

// ── as stories (só as que têm dado de verdade; as demais nem entram) ───────────────────────────────────────────────────
function montarSlides(d, copiar, rotuloCopiar, twinUI = {}) {
  const nCegs = d.cegs.length;
  const S = [];

  S.push({ chave: "abertura", dot: "#d4ff5a", lab: "Abertura", h: (<>
    <p className="wr-k in">Oi, {d.nome} · @{d.handle}</p>
    <div className="wr-d wr-big in" style={{ animationDelay: ".1s" }}>{d.ano}<br />Wrapped</div>
    <p className="wr-sm in" style={{ animationDelay: ".2s" }}>Seu ano de CEGs e itens na ANTICEG. Bora?</p>
  </>) });

  const tickets = d.cegs.slice(0, 6);
  S.push({ chave: "cegs", dot: "#2b49ff", lab: "CEGs do ano", h: (<>
    <p className="wr-k in">Este ano você entrou em</p>
    <div className="wr-d wr-big in" style={{ animationDelay: ".1s" }}>{plural(nCegs, "CEG", "CEGs")}</div>
    <p className="wr-sm in" style={{ animationDelay: ".15s" }}>{ritmoDeCegs(nCegs)}</p>
    <div className="wr-tks">
      {tickets.map((c, i) => <div key={c.nome} className="wr-tk in" style={{ animationDelay: `${.25 + i * .07}s` }}><span>{c.mes || "·"}</span><b>{c.nome}</b></div>)}
      {nCegs > tickets.length && <div className="wr-tk in" style={{ animationDelay: `${.25 + tickets.length * .07}s` }}><span>+{nCegs - tickets.length}</span><b>{nCegs - tickets.length === 1 ? "outra CEG" : "outras CEGs"}</b></div>}
    </div>
  </>) });

  // recibo SEM valores, mês a mês: sempre os 12 meses; em cada um, a CEG e o item de destaque do mês (só o nome); mês sem CEG fica com "—"
  S.push({ chave: "recibo", dot: "#f8715f", lab: "Recibo", h: (<>
    <p className="wr-k in">Seu recibo de {d.ano}</p>
    <div className="wr-rc in" style={{ animationDelay: ".12s" }} data-testid="wrapped-recibo">
      <h3>ANTICEG</h3><p className="c">@{d.handle}</p>
      {d.reciboMeses.map(m => m.ceg
        ? <div key={m.mes} className="l"><span>{m.mes} {m.ceg}</span>{m.item && <small>{m.item}</small>}</div>
        : <div key={m.mes} className="l vazio"><span>{m.mes} —</span></div>)}
      <hr /><div className="t"><span>CEGs no ano</span><span>{nCegs}</span></div>
      <div className="bc" />
    </div>
    <p className="wr-sm in" style={{ animationDelay: ".3s", fontSize: 13 }}>O destaque de cada mês.</p>
  </>) });

  // ship do ano: os dois membros que ela mais claimou, com o nome da dupla e os dois SKZOOs. Vem logo depois dos tops (e antes da Claim Twins).
  const slideShip = !d.ship ? null : { chave: "ship", dot: "#ff5fa8", lab: "Ship do ano", h: (<>
    <p className="wr-k in" style={{ textAlign: "center" }}>Seu ship do ano</p>
    <div className="wr-grow" />
    <div className="wr-shipfoto" data-testid="wrapped-ship-pers">
      {d.ship.skzoo.map((n, i) => (
        <div key={n} className="wr-sk in" style={{ animationDelay: `${.1 + i * .12}s` }}><div className="wr-skd"><img src={SKZOO_IMG[n]} alt={n} draggable="false" /></div></div>
      ))}
    </div>
    <div className="wr-d wr-shipnome in" style={{ animationDelay: ".34s" }} data-testid="wrapped-ship-nome">{d.ship.nome}</div>
    <p className="wr-shipmem in" style={{ animationDelay: ".4s" }} data-testid="wrapped-ship-membros">{d.ship.membros.join(" + ")}</p>
    <div className="wr-grow" />
    <p className="wr-sm in" style={{ animationDelay: ".46s", textAlign: "center", marginInline: "auto" }}>Os dois membros que você mais deu claim em {d.ano}.</p>
  </>) };
  // claim twins: logo depois do ship. Só existe se a leitura da comunidade deu certo (twin = "misterio" também conta; falha de leitura = sem story)
  const slideTwins = !d.twin ? null : { chave: "twins", dot: "#ff8fc8", lab: "Claim Twins", h: <TwinsStory twin={d.twin} ano={d.ano} revelada={!!twinUI.revelada} onRevelar={twinUI.revelar} /> };

  // top 3 juntos numa story só: membro do SKZ (photocards) e SKZOO (pelúcias). Bloco sem itens não aparece;
  // só o nome, nunca a quantidade de cada item (a contagem do tipo fica no alto do bloco). Ship e Claim Twins vêm logo depois.
  const blocos = Object.keys(CATEGORIAS).map(tipo => d.categorias.find(c => c.tipo === tipo)).filter(Boolean);
  if (blocos.length) {
    S.push({ chave: "tops", dot: "#cff6fc", lab: "Seus tops", h: (<>
      <p className="wr-k in">Seus tops de {d.ano}</p>
      <div className="wr-tpw">
        <div className="wr-d wr-tt in" style={{ animationDelay: ".05s" }}>Top 3</div>
        <div className="wr-grow" />
        <div className="wr-tops" data-testid="wrapped-tops">
          {blocos.map((c, b) => {
            const t = CATEGORIAS[c.tipo];
            return (
              <section key={c.tipo} className="wr-tpp in" data-testid="wrapped-tops-bloco" style={{ animationDelay: `${.1 + b * .09}s` }}>
                <header><h3>{t.rotulo}</h3></header>
                {c.top.map((x, i) => (
                  <div key={x.nome} className="l" data-testid="wrapped-carta"><span className="r">{i + 1}</span><b title={x.nome}>{x.nome}</b></div>
                ))}
              </section>
            );
          })}
        </div>
      </div>
    </>) });
  }
  if (slideShip) S.push(slideShip);
  if (slideTwins) S.push(slideTwins);

  // quem não tem nenhum bloco nos tops (nem photocard com membro, nem pelúcia) fica com o top 3 geral
  if (!blocos.length && d.cartas.length) {
    S.push({ chave: "itens", dot: "#ff8fc8", lab: "Itens mais pedidos", h: (<>
      <p className="wr-k in">Os itens que você mais pediu</p>
      <div className="wr-d wr-mid in" style={{ animationDelay: ".1s" }}>{d.cartas.length === 1 ? "Seu item do ano" : `Seu top ${d.cartas.length}`}</div>
      <p className="wr-sm in" style={{ animationDelay: ".18s" }}>De {plural(d.itens, "item que você pediu", "itens que você pediu")} em {d.ano}.</p>
      <div className="wr-top3">
        {d.cartas.map((c, i) => (
          <div key={c.nome} className="wr-pd in" data-testid="wrapped-carta" style={{ animationDelay: `${.26 + i * .09}s` }}>
            <span className="r">{i + 1}</span>
            <div><b>{c.nome}</b></div>
          </div>
        ))}
      </div>
    </>) });
  }

  if (nCegs >= 2) {
    // no máximo 6 faixas (uma cor cada): as menores viram "+ N outras CEGs"
    const MAX = 6;
    const fatias = d.relevo.length > MAX
      ? [...d.relevo.slice(0, MAX - 1), { nome: `+ ${d.relevo.length - (MAX - 1)} outras CEGs`, pct: d.relevo.slice(MAX - 1).reduce((a, r) => a + r.pct, 0) }]
      : d.relevo;
    const top = d.relevo[0];
    S.push({ chave: "relevo", dot: "#26b7c9", lab: "Relevo das CEGs", h: (<>
      <p className="wr-k in">O relevo do seu ano</p>
      <div className="wr-d wr-mid in" style={{ animationDelay: ".1s" }}>{top.nome}</div>
      <p className="wr-sm in" style={{ animationDelay: ".2s" }}>{top.pct}% {d.total > 0 ? "do que você gastou" : "dos seus itens"} foi nessa CEG.</p>
      <div className="wr-grow" />
      <div className="wr-lg in" style={{ animationDelay: ".3s" }} data-testid="wrapped-legenda">
        {fatias.map((r, i) => <div key={r.nome} className="row"><i style={{ background: CATC[i % 6] }} /><span>{r.nome}</span><b>{r.pct}%</b></div>)}
      </div>
    </>) });
  }

  if (d.badge) {
    S.push({ chave: "skzoo", dot: "#989cfb", lab: "SKZOO", h: (<>
      <p className="wr-k in" style={{ textAlign: "center" }}>Seu SKZOO mais alto</p>
      <div className="wr-grow" />
      <div className="wr-chm in" style={{ animationDelay: ".15s" }}><Berloque badge={d.badge} /></div>
      <div className="wr-grow" />
      <div className="wr-d wr-mid in" style={{ animationDelay: ".3s", textAlign: "center" }}>{d.badge.label}</div>
      {d.badge.tier && <span className="wr-pill in" style={{ animationDelay: ".34s" }}>{TIER[d.badge.tier] || d.badge.tier}</span>}
      <p className="wr-sm in" style={{ animationDelay: ".38s", textAlign: "center", marginInline: "auto" }}>{d.badge.titulo ? `${d.badge.titulo}. ` : ""}É o badge mais alto do seu perfil agora.</p>
    </>) });
  }

  S.push({ chave: "status", dot: "#ff9a3c", lab: "Status final", h: (<>
    <div className="wr-card in"><div>
      <div className="wr-ch"><span>@{d.handle}</span><span>ANTICEG {d.ano}</span></div>
      <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--mute)" }}>Status de colecionadora</p>
      <div className="wr-d wr-st" data-testid="wrapped-status">{d.status.titulo}</div>
      <p style={{ margin: "0 0 14px", fontSize: 15 }}>{d.status.texto}</p>
      <div className="wr-cgrid">
        <div><span>CEGs</span><b>{nCegs}</b></div><div><span>Itens</span><b>{d.itens}</b></div>
        <div className="larga"><span>SKZOO</span><b>{d.badge ? d.badge.label : "—"}</b></div>
      </div>
      {d.cartas[0] && <div className="wr-ct"><span>Item nº 1</span><b>{d.cartas[0].nome}</b></div>}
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
  const [twinRevelada, setTwinRevelada] = useState(false);
  const est = useRef({ idx: 0, elapsed: 0, t0: 0, pausado: false, espera: false });   // espera: a story de Twins aguarda o toque para revelar
  const barras = useRef([]);
  const fone = useRef(null);
  const toque = useRef({ timer: 0, segurou: false });
  // imagens para baixar: `congelado` deixa a story parada no estado final enquanto a imagem é tirada; `fotos` é a janela (null = fechada)
  const [congelado, setCongelado] = useState(false);
  const [fotos, setFotos] = useState(null);   // { fase: "gerando" | "pronto" | "erro", todas, feitas, total, lista: [{ blob, url, nome, lab }], aviso }
  const rodada = useRef(null);                // a janela aberta: { cancelada, urls, pausadoAntes, foco }
  const ocupado = useRef(false);              // uma geração por vez, mesmo depois de fechar a janela no meio
  const fecharFotosBtn = useRef(null);

  const copiar = useCallback(async e => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(resumoParaCopiar(d)); setRotuloCopiar("Copiado!"); }
    catch { setRotuloCopiar("Não deu para copiar aqui"); }
  }, [d]);
  const revelarTwin = useCallback(() => setTwinRevelada(true), []);
  const slides = useMemo(() => montarSlides(d, copiar, rotuloCopiar, { revelada: twinRevelada, revelar: revelarTwin }), [d, copiar, rotuloCopiar, twinRevelada, revelarTwin]);
  const total = slides.length;
  useEffect(() => { est.current.espera = slides[Math.min(idx, total - 1)].chave === "twins" && !twinRevelada; }, [slides, idx, total, twinRevelada]);
  const usados = useMemo(() => [...new Set(slides.map(x => TEMA_DA_STORY[x.chave]))], [slides]);
  const tema = TEMA_DA_STORY[slides[Math.min(idx, total - 1)].chave];

  const ir = useCallback(i => {
    const n = Math.max(0, Math.min(total - 1, i));
    est.current.idx = n; est.current.elapsed = 0; est.current.t0 = performance.now();
    setIdx(n);
  }, [total]);
  const pausar = useCallback(v => { est.current.pausado = v; setPausado(v); }, []);

  // ── baixar como imagem: passa pelas stories pedidas (o player fica pausado), tira um PNG de cada e abre a janela com a prévia ──
  const gerarFotos = useCallback(async indices => {
    if (ocupado.current || rodada.current || !fone.current) return;
    ocupado.current = true;
    const r = { cancelada: false, urls: [], pausadoAntes: est.current.pausado, foco: document.activeElement };
    const idxAntes = est.current.idx, todas = indices.length > 1, lista = [];
    rodada.current = r;
    pausar(true);
    setFotos({ fase: "gerando", todas, feitas: 0, total: indices.length, lista: [] });
    let camera = null;
    try {
      camera = await abrirCamera(fone.current);
      for (const i of indices) {
        if (r.cancelada) break;
        flushSync(() => { ir(i); setCongelado(true); });
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)));   // o navegador aplica a story parada antes da cópia
        const blob = await camera.foto();
        const url = URL.createObjectURL(blob);
        r.urls.push(url);
        lista.push({ blob, url, nome: nomeDoArquivo(d.ano, i + 1, slides[i].lab), lab: slides[i].lab });
        if (!r.cancelada) setFotos({ fase: "gerando", todas, feitas: lista.length, total: indices.length, lista: [] });
      }
      if (!r.cancelada) setFotos({ fase: "pronto", todas, lista });
    } catch {
      if (!r.cancelada) setFotos({ fase: "erro", todas, lista: [] });
    } finally {
      if (camera) camera.fechar();
      flushSync(() => setCongelado(false));
      ir(idxAntes);
      if (r.cancelada) r.urls.forEach(u => URL.revokeObjectURL(u));
      ocupado.current = false;
    }
  }, [d.ano, slides, ir, pausar]);

  const fecharFotos = useCallback(() => {
    const r = rodada.current;
    if (!r) return;
    rodada.current = null;
    r.cancelada = true;
    r.urls.forEach(u => URL.revokeObjectURL(u));
    setFotos(null);
    pausar(r.pausadoAntes);
    if (r.foco && r.foco.isConnected && typeof r.foco.focus === "function") r.foco.focus();
  }, [pausar]);

  const baixarTodas = useCallback(async lista => {
    for (let k = 0; k < lista.length; k++) {
      if (k) await new Promise(ok => setTimeout(ok, 400));   // um de cada vez: alguns navegadores descartam downloads disparados juntos
      baixarArquivo(lista[k].url, lista[k].nome);
    }
  }, []);

  const arquivos = useMemo(() => (fotos && fotos.fase === "pronto" ? fotos.lista.map(f => new File([f.blob], f.nome, { type: "image/png" })) : []), [fotos]);
  const compartilhavel = arquivos.length > 0 && podeCompartilhar(arquivos);
  const compartilhar = async () => {
    setFotos(f => f && { ...f, aviso: null });
    try { await navigator.share({ files: arquivos }); }
    catch (e) { if (!e || e.name !== "AbortError") setFotos(f => f && { ...f, aviso: "Não deu para abrir o compartilhar. Use o botão de baixar." }); }
  };

  const janelaAberta = !!fotos;
  useEffect(() => { if (janelaAberta && fecharFotosBtn.current) fecharFotosBtn.current.focus(); }, [janelaAberta]);
  useEffect(() => () => {   // saiu da página com a janela aberta: libera as imagens
    const r = rodada.current;
    if (r) { r.cancelada = true; r.urls.forEach(u => URL.revokeObjectURL(u)); }
  }, []);

  useEffect(() => {
    let raf = 0;
    est.current.t0 = performance.now();
    const tick = agora => {
      const e = est.current;
      if (!e.pausado && !e.espera) e.elapsed += Math.min(agora - e.t0, 100);   // aba escondida não pula stories; a de Twins espera o toque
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
      if (rodada.current) { if (e.key === "Escape") fecharFotos(); return; }   // com a janela das imagens aberta, as setas não mexem nas stories
      if (e.key === "ArrowRight") ir(est.current.idx + 1);
      else if (e.key === "ArrowLeft") ir(est.current.idx - 1);
      else if (e.key === " " && e.target === document.body) { e.preventDefault(); pausar(!est.current.pausado); }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [ir, pausar, fecharFotos]);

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
      <div className={`wr-phone${pausado ? " pausa" : ""}${congelado ? " foto" : ""}`} ref={fone} role="region" aria-roledescription="stories" aria-label="ANTICEG Wrapped" data-testid="wrapped-fone"
        onPointerMove={mexer} onPointerDown={apertar} onPointerUp={soltar} onPointerLeave={sair}>
        <Fundo ativo={tema} usados={usados} />
        <div className="wr-bars" aria-hidden="true" data-foto="fora">{slides.map((s, i) => <i key={s.lab}><b ref={el => { barras.current[i] = el; }} /></i>)}</div>
        <div className="wr-top">
          <span><i />ANTICEG</span>
          <div data-foto="fora">
            <button type="button" onClick={e => { e.stopPropagation(); gerarFotos([est.current.idx]); }} aria-label="Baixar esta story como imagem" title="Baixar esta story como imagem" data-testid="wrapped-baixar"><IconeBaixar /></button>
            <button type="button" onClick={e => { e.stopPropagation(); pausar(!pausado); }} aria-label={pausado ? "Continuar" : "Pausar"} data-testid="wrapped-pausar">{pausado ? "▶" : "❚❚"}</button>
          </div>
        </div>
        <div>
          {slides.map((s, i) => <div key={s.lab} className={`wr-slide${i === idx ? " on" : ""}`} data-testid="wrapped-story" style={{ visibility: i === idx ? "visible" : "hidden" }} aria-hidden={i !== idx}>{s.h}</div>)}
        </div>
      </div>

      <section className="wr-side">
        <h1>Seu {d.ano} na ANTICEG, em <span data-testid="wrapped-total">{plural(total, "story", "stories")}</span></h1>
        <p>A retrospectiva das suas CEGs, do seu recibo, dos seus favoritos por tipo de item e do seu SKZOO. Toque à direita para avançar, à esquerda para voltar, segure para pausar.</p>
        <div className="wr-ctl">
          <button type="button" className="pri" onClick={() => { pausar(false); ir(0); }}>Recomeçar</button>
          <button type="button" onClick={() => ir(idx - 1)}>← Anterior</button>
          <button type="button" onClick={() => ir(idx + 1)}>Próximo →</button>
          <a href="/">Voltar ao site</a>
        </div>
        <div className="wr-ctl">
          <button type="button" onClick={() => gerarFotos([idx])} data-testid="wrapped-baixar-esta"><IconeBaixar />Baixar esta story</button>
          <button type="button" onClick={() => gerarFotos(slides.map((_, i) => i))} data-testid="wrapped-baixar-todas"><IconeBaixar />Baixar todas ({total})</button>
        </div>
        <div className="wr-list">
          {slides.map((s, i) => <button key={s.lab} type="button" aria-current={i === idx} onClick={() => ir(i)}><span>{i + 1}</span><span>{s.lab}</span><i className="wr-sw" style={{ background: s.dot }} /></button>)}
        </div>
        <p className="wr-note">Só você vê esta página, e nenhum valor em reais aparece nas stories.{d.twin ? " A story Claim Twins compara os claims de todas as joiners da ANTICEG e mostra o @ da sua twin." : ""}{d.semData > 0 ? ` ${plural(d.semData, "item seu ficou", "itens seus ficaram")} de fora por não ter${d.semData === 1 ? "" : "m"} data de vencimento.` : ""}</p>
      </section>

      {fotos && (
        <div className="wr-fx" role="dialog" aria-modal="true" aria-labelledby="wr-fx-t" data-testid="wrapped-fotos">
          <div className="wr-fxc">
            <h2 id="wr-fx-t">{fotos.todas ? "Suas stories em imagem" : "Esta story em imagem"}</h2>
            {fotos.fase === "gerando" && <p role="status" data-testid="wrapped-fotos-progresso">{fotos.todas ? `Preparando ${Math.min(fotos.feitas + 1, fotos.total)} de ${fotos.total}…` : "Preparando a imagem…"}</p>}
            {fotos.fase === "erro" && <p className="wr-fxe" role="alert" data-testid="wrapped-fotos-erro">Não deu para fazer a imagem neste navegador. Tente de novo ou tire um print da tela.</p>}
            {fotos.fase === "pronto" && (<>
              {fotos.todas
                ? <div className="wr-fxg" data-testid="wrapped-fotos-grade">{fotos.lista.map(f => <a key={f.nome} href={f.url} download={f.nome} title={`Baixar só esta: ${f.lab}`}><img src={f.url} alt={f.lab} /></a>)}</div>
                : <div className="wr-fxp"><img src={fotos.lista[0].url} alt={`Story: ${fotos.lista[0].lab}`} data-testid="wrapped-fotos-previa" /></div>}
              <p>{compartilhavel ? "“Salvar ou compartilhar” abre as opções do celular: salvar na galeria ou mandar direto para os stories." : "A imagem sai em 1080 px de largura, no tamanho de uma story."}
                {fotos.todas ? " Toque numa imagem para baixar só ela." : ""}{fotos.todas && !compartilhavel ? " Se o navegador perguntar se pode baixar vários arquivos, é só permitir." : ""}</p>
              {fotos.aviso && <p className="wr-fxe" role="alert">{fotos.aviso}</p>}
              <div className="wr-ctl">
                {compartilhavel && <button type="button" className="pri" onClick={compartilhar} data-testid="wrapped-fotos-compartilhar">Salvar ou compartilhar</button>}
                {fotos.todas
                  ? <button type="button" className={compartilhavel ? "" : "pri"} onClick={() => baixarTodas(fotos.lista)} data-testid="wrapped-fotos-baixar">Baixar as {fotos.lista.length} imagens</button>
                  : <a className={compartilhavel ? "" : "pri"} href={fotos.lista[0].url} download={fotos.lista[0].nome} data-testid="wrapped-fotos-baixar">Baixar imagem</a>}
              </div>
            </>)}
            <div className="wr-ctl">
              <button type="button" ref={fecharFotosBtn} onClick={fecharFotos} data-testid="wrapped-fotos-fechar">{fotos.fase === "gerando" ? "Cancelar" : "Fechar"}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function IconeBaixar() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
}

// ── carregamento ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const TEMPO_TWINS = 6000;   // a story de Twins não pode atrasar a abertura do Wrapped: se a comunidade demorar mais que isto, ela simplesmente não entra
/** O resultado de twinDe() para esta joiner, ou null se a leitura da comunidade falhou (função ausente, sem login, demora): nesse caso não há story, e não "mistério". */
async function carregarTwin(cog, buscar = claimsDaComunidade) {
  let timer;
  try {
    const linhas = await Promise.race([buscar(), new Promise(r => { timer = setTimeout(() => r(null), TEMPO_TWINS); })]);
    return linhas ? twinDe(participantesDeLinhas(linhas), String(cog).trim().toLowerCase()) : null;
  } catch { return null; }
  finally { clearTimeout(timer); }
}

async function carregar(carregarBadges) {
  const priv = await carregarDadosPrivados();
  if (!priv || !priv.joiner || !priv.joiner.cog) return { fase: "erro" };
  const { joiner, itens } = priv;
  const [badges, twin] = await Promise.all([
    carregarBadges ? Promise.resolve(carregarBadges(joiner.cog, itens)).catch(() => []) : [],
    carregarTwin(joiner.cog),
  ]);
  return { fase: "pronto", dados: { ...montarWrapped({ joiner, itens, badges, ano: ANO_WRAPPED }), twin } };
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
