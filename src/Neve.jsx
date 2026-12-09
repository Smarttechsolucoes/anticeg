import { useMemo } from "react";

// Neve caindo, só de enfeite (cfg.neve nos formulários de loja).
// Flocos em CSS puro (animam só transform, sem JavaScript por quadro). A camada não recebe clique nem toque, fica escondida de leitor de tela
// e, com "reduzir movimento" ligado no aparelho, os flocos somem. Fica abaixo das janelas (z-index 999 e 9999) do formulário.
const STYLE = `
@keyframes neve-cai { from { transform: translate3d(0, -6vh, 0); } to { transform: translate3d(var(--neve-d, 0px), 108vh, 0); } }
.neve-floco { position: absolute; top: 0; border-radius: 50%; background: #fff; will-change: transform; animation-name: neve-cai; animation-timing-function: linear; animation-iteration-count: infinite; }
@media (prefers-reduced-motion: reduce) { .neve-floco { animation: none; display: none; } }
`;

// valor "aleatório" fixo por floco: a neve não muda de lugar a cada renderização
const sorteio = (i, n) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };

export default function Neve({ flocos = 40 }) {
  const lista = useMemo(() => Array.from({ length: flocos }, (_, i) => ({
    esq: sorteio(i, 1) * 100,                 // % da largura
    tam: 3 + sorteio(i, 2) * 5,               // px
    dur: 9 + sorteio(i, 3) * 11,              // s para atravessar a tela
    atraso: -sorteio(i, 4) * 20,              // negativo: já começa no meio da queda
    deriva: (sorteio(i, 5) - 0.5) * 70,       // px de vento de um lado para o outro
    op: 0.45 + sorteio(i, 6) * 0.5,
  })), [flocos]);

  return (
    <div aria-hidden="true" data-testid="neve" style={{ position: "fixed", inset: 0, zIndex: 50, pointerEvents: "none", overflow: "hidden" }}>
      <style>{STYLE}</style>
      {lista.map((f, i) => (
        <span key={i} className="neve-floco"
          style={{ left: `${f.esq}%`, width: f.tam, height: f.tam, opacity: f.op, animationDuration: `${f.dur}s`, animationDelay: `${f.atraso}s`, "--neve-d": `${f.deriva}px` }} />
      ))}
    </div>
  );
}
