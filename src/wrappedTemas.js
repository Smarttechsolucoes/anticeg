// Fundos animados do Wrapped: degradês macios com granulado, no estilo das referências da dona (pêssego, pôr do sol, fogo, lilás e ondas de luz).
// Tudo é desenhado em CSS pela própria tela (Wrapped.jsx / Wrapped.css): nenhuma imagem de terceiros é usada.
// Cada tema tem uma cor-base e manchas de luz que flutuam devagar; x/y/w/h são % da story, r é a inclinação em graus,
// dur é a duração do movimento (s), dx/dy é o quanto a mancha anda (% do tamanho dela) e atraso defasa as manchas entre si.

/** Cor do texto escrito direto sobre o fundo. Toda cor dos temas abaixo tem contraste ≥ 4,5:1 com ela (tests/wrapped-temas.test.mjs). */
export const INK = "#1b0f10";

export const TEMAS = {
  // magenta, laranja e creme em ondas (referência 3)
  fogo: { base: "#f0864a", manchas: [
    { cor: "#e0559f", x: 82, y: 10, w: 120, h: 55, r: -28, dur: 24, dx: -10, dy: 12, atraso: 0 },
    { cor: "#f0553a", x: 10, y: 38, w: 110, h: 50, r: 24, dur: 28, dx: 14, dy: -8, atraso: 6 },
    { cor: "#fde3d0", x: 52, y: 52, w: 130, h: 36, r: -30, dur: 26, dx: -12, dy: 10, atraso: 11 },
    { cor: "#cb5fc4", x: 88, y: 80, w: 105, h: 55, r: 18, dur: 30, dx: -12, dy: -10, atraso: 3 },
    { cor: "#f4a05a", x: 14, y: 92, w: 110, h: 45, r: -14, dur: 22, dx: 10, dy: -12, atraso: 9 },
  ] },
  // pêssego, coral e amarelo (referência 1)
  pessego: { base: "#f9b36a", manchas: [
    { cor: "#f27068", x: 8, y: 6, w: 105, h: 60, r: 0, dur: 26, dx: 12, dy: 10, atraso: 0 },
    { cor: "#fbd070", x: 55, y: 30, w: 100, h: 55, r: 10, dur: 30, dx: -14, dy: 8, atraso: 7 },
    { cor: "#f4887f", x: 62, y: 62, w: 80, h: 42, r: -10, dur: 24, dx: -10, dy: -12, atraso: 4 },
    { cor: "#fde6cf", x: 10, y: 66, w: 90, h: 45, r: 12, dur: 28, dx: 14, dy: -8, atraso: 10 },
    { cor: "#fbd070", x: 50, y: 98, w: 100, h: 40, r: 0, dur: 32, dx: -10, dy: -10, atraso: 2 },
  ] },
  // pôr do sol: coral, amarelo e rosa-lilás (referência 2)
  sunset: { base: "#f27c6a", manchas: [
    { cor: "#f9dc72", x: 78, y: 6, w: 115, h: 38, r: -4, dur: 25, dx: -12, dy: 8, atraso: 0 },
    { cor: "#f9dc72", x: 6, y: 46, w: 80, h: 45, r: 8, dur: 29, dx: 14, dy: -10, atraso: 8 },
    { cor: "#ec5f55", x: 70, y: 40, w: 100, h: 45, r: -12, dur: 27, dx: -10, dy: 12, atraso: 4 },
    { cor: "#e98bd0", x: 8, y: 88, w: 100, h: 45, r: 10, dur: 31, dx: 12, dy: -10, atraso: 12 },
    { cor: "#f7a15d", x: 82, y: 94, w: 95, h: 40, r: -10, dur: 23, dx: -10, dy: -8, atraso: 6 },
  ] },
  // lilás e branco (referência 4)
  lilas: { base: "#f4eefc", manchas: [
    { cor: "#f4a8c8", x: 6, y: 4, w: 85, h: 45, r: -10, dur: 27, dx: 10, dy: 12, atraso: 0 },
    { cor: "#a56fe0", x: 62, y: 46, w: 135, h: 34, r: -38, dur: 30, dx: -12, dy: 10, atraso: 9 },
    { cor: "#b58ae6", x: 18, y: 78, w: 110, h: 44, r: -30, dur: 26, dx: 12, dy: -10, atraso: 5 },
    { cor: "#fbd9c0", x: 8, y: 98, w: 80, h: 36, r: 6, dur: 24, dx: 12, dy: -8, atraso: 11 },
    { cor: "#ffffff", x: 78, y: 82, w: 85, h: 45, r: 14, dur: 29, dx: -10, dy: -10, atraso: 3 },
  ] },
  // ondas de luz com brilhinhos (referência 5)
  ondas: { base: "#f7706a", estrelas: 16, manchas: [
    { cor: "#f9a05a", x: 78, y: 8, w: 130, h: 30, r: -22, dur: 24, dx: -12, dy: 14, atraso: 0 },
    { cor: "#fbe07a", x: 20, y: 28, w: 130, h: 22, r: 24, dur: 28, dx: 12, dy: -10, atraso: 6 },
    { cor: "#f26f8c", x: 66, y: 50, w: 120, h: 34, r: -20, dur: 26, dx: -12, dy: 10, atraso: 12 },
    { cor: "#fbe07a", x: 24, y: 72, w: 135, h: 22, r: 20, dur: 30, dx: 12, dy: -12, atraso: 4 },
    { cor: "#f9a05a", x: 74, y: 94, w: 130, h: 32, r: -18, dur: 25, dx: -10, dy: -10, atraso: 9 },
  ] },
};

// Tema "ship": formas grandes e chapadas, cores fortes (energia de Spotify Wrapped com as cores da ANTICEG). Em vez de manchas macias usa
// `formas`: tipo (circulo | meia | pilula | sol), x/y = centro em % da story, w = largura em % da largura da story, rel = largura/altura da forma,
// r = inclinação (graus), dur = duração do movimento (s), dx/dy = quanto anda (% do tamanho dela), atraso defasa as formas.
TEMAS.ship = { base: "#d4ff5a", manchas: [], formas: [
  { tipo: "sol", cor: "#989cfb", x: 50, y: 40, w: 130, rel: 1, r: 0, dur: 70, dx: 0, dy: 0, atraso: 0 },
  { tipo: "circulo", cor: "#ff5fa8", x: 94, y: 6, w: 80, rel: 1, r: 0, dur: 26, dx: -8, dy: 10, atraso: 0 },
  { tipo: "circulo", cor: "#26b7c9", x: 4, y: 90, w: 96, rel: 1, r: 0, dur: 30, dx: 8, dy: -8, atraso: 7 },
  { tipo: "meia", cor: "#ff9a3c", x: 102, y: 72, w: 74, rel: 2, r: -90, dur: 24, dx: -10, dy: 6, atraso: 3 },
  { tipo: "pilula", cor: "#f8715f", x: 14, y: 12, w: 70, rel: 3.6, r: -30, dur: 28, dx: 12, dy: 14, atraso: 10 },
] };

/** Qual fundo cada story usa (a chave é a da story em Wrapped.jsx). */
export const TEMA_DA_STORY = {
  abertura: "fogo",
  cegs: "pessego",
  recibo: "sunset",
  photocards: "ondas",
  ship: "ship",
  twins: "sunset",    // Claim Twins: vem logo depois do ship (que usa as formas chapadas)
  pelucias: "lilas",
  roupas: "pessego",
  chaveiros: "sunset",
  itens: "ondas",     // top 3 geral, só para quem não tem item de nenhum tipo acima
  relevo: "lilas",
  skzoo: "ondas",
  status: "fogo",
};

// ── contraste (WCAG) ────────────────────────────────────────────────────────────────────────────────────────────────────────
const canal = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
/** Luminância relativa de "#rrggbb". */
export const luminancia = hex => {
  const n = parseInt(String(hex).replace("#", ""), 16);
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
};
/** Razão de contraste (1 a 21) entre duas cores "#rrggbb". */
export const contraste = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
