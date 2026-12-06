// Fundos animados do Wrapped: degradês macios com granulado, no estilo das referências da dona (pêssego, pôr do sol, fogo, lilás e ondas de luz;
// depois aquarela, nuvem, rosa, magenta e aurora). As referências só inspiraram as cores e as formas.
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
  // ── segunda leva de referências (06/12): mais fundos para cada story ter o seu ──
  // aquarela, tie-dye de laranja, coral, rosa e amarelo, com manchas médias espalhadas
  aquarela: { base: "#f9a35a", manchas: [
    { cor: "#f2506a", x: 8, y: 12, w: 75, h: 42, r: 0, dur: 26, dx: 12, dy: 10, atraso: 0 },
    { cor: "#fbc94a", x: 70, y: 18, w: 80, h: 34, r: 12, dur: 30, dx: -12, dy: 10, atraso: 7 },
    { cor: "#f8b1ae", x: 30, y: 40, w: 80, h: 34, r: -8, dur: 28, dx: 12, dy: -8, atraso: 3 },
    { cor: "#f98530", x: 78, y: 50, w: 70, h: 36, r: 6, dur: 24, dx: -10, dy: 12, atraso: 11 },
    { cor: "#f4607a", x: 12, y: 70, w: 80, h: 40, r: -6, dur: 29, dx: 12, dy: -10, atraso: 5 },
    { cor: "#fbd25a", x: 55, y: 92, w: 100, h: 34, r: 4, dur: 27, dx: -12, dy: -8, atraso: 9 },
  ] },
  // nuvem: bolas grandes e desfocadas de amarelo, laranja, rosa e um toque de vermelho
  nuvem: { base: "#fba387", manchas: [
    { cor: "#fd8a2e", x: 78, y: 26, w: 90, h: 30, r: -8, dur: 28, dx: -12, dy: 10, atraso: 0 },
    { cor: "#fdd23c", x: 8, y: 50, w: 70, h: 34, r: 0, dur: 26, dx: 12, dy: -8, atraso: 6 },
    { cor: "#f98fa9", x: 72, y: 68, w: 95, h: 36, r: 10, dur: 30, dx: -12, dy: -10, atraso: 10 },
    { cor: "#fb5a66", x: 100, y: 46, w: 62, h: 24, r: 0, dur: 24, dx: -14, dy: 8, atraso: 4 },
    { cor: "#fba04a", x: 20, y: 88, w: 100, h: 34, r: -6, dur: 29, dx: 12, dy: -8, atraso: 8 },
    { cor: "#f9b6c4", x: 55, y: 6, w: 100, h: 28, r: 6, dur: 27, dx: -10, dy: 10, atraso: 2 },
  ] },
  // rosa: fundo rosa-chiclete com curvas de laranja e vermelho-alaranjado
  rosa: { base: "#eeadd2", manchas: [
    { cor: "#e95a2d", x: 14, y: 18, w: 70, h: 46, r: -70, dur: 28, dx: 10, dy: 12, atraso: 0 },
    { cor: "#f6a52f", x: 84, y: 30, w: 90, h: 34, r: -10, dur: 26, dx: -12, dy: 10, atraso: 6 },
    { cor: "#da7fba", x: 36, y: 24, w: 62, h: 24, r: 30, dur: 30, dx: 12, dy: -10, atraso: 12 },
    { cor: "#e85b32", x: 66, y: 76, w: 62, h: 70, r: -15, dur: 27, dx: -10, dy: -12, atraso: 4 },
    { cor: "#f2b8da", x: 20, y: 78, w: 90, h: 50, r: 0, dur: 31, dx: 12, dy: -8, atraso: 9 },
    { cor: "#f5a02e", x: 20, y: 2, w: 70, h: 20, r: 0, dur: 25, dx: 12, dy: 10, atraso: 7 },
  ] },
  // magenta: fita em S de rosa-choque, creme no alto e laranja forte embaixo
  magenta: { base: "#ee5f98", manchas: [
    { cor: "#fff0e2", x: 72, y: 5, w: 120, h: 34, r: -12, dur: 26, dx: -12, dy: 10, atraso: 0 },
    { cor: "#ff5a20", x: 10, y: 82, w: 110, h: 56, r: 0, dur: 29, dx: 12, dy: -10, atraso: 6 },
    { cor: "#d890d8", x: 26, y: 44, w: 70, h: 30, r: -55, dur: 27, dx: 12, dy: 10, atraso: 10 },
    { cor: "#f43f6e", x: 62, y: 62, w: 62, h: 70, r: 70, dur: 30, dx: -10, dy: -10, atraso: 3 },
    { cor: "#f06aa8", x: 80, y: 30, w: 90, h: 50, r: 0, dur: 25, dx: -12, dy: 12, atraso: 8 },
    { cor: "#f34a6f", x: 6, y: 20, w: 80, h: 26, r: -15, dur: 28, dx: 12, dy: 10, atraso: 12 },
  ] },
  // aurora: brilho radial, laranja no miolo, rosa-choque de um lado, lilás no canto, com brilhinhos
  aurora: { base: "#ff7466", estrelas: 12, manchas: [
    { cor: "#ff9a00", x: 40, y: 46, w: 70, h: 44, r: -35, dur: 26, dx: 10, dy: -10, atraso: 0 },
    { cor: "#ff4a30", x: 30, y: 68, w: 70, h: 36, r: -20, dur: 28, dx: 12, dy: -8, atraso: 6 },
    { cor: "#ff3f9e", x: 86, y: 58, w: 70, h: 46, r: 10, dur: 30, dx: -12, dy: 10, atraso: 10 },
    { cor: "#ffe6b8", x: 6, y: 38, w: 70, h: 30, r: -20, dur: 24, dx: 12, dy: 12, atraso: 3 },
    { cor: "#c680f0", x: 92, y: 96, w: 100, h: 34, r: -20, dur: 29, dx: -12, dy: -10, atraso: 8 },
    { cor: "#e24aa6", x: 4, y: 4, w: 90, h: 30, r: -30, dur: 27, dx: 10, dy: 10, atraso: 12 },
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
// Cada story tem o seu fundo. Só repetem de propósito: a abertura e o status final (o mesmo "fogo" abre e fecha), e o top 3 geral ("itens"),
// que só existe no lugar das stories por tipo (nunca aparece junto com os photocards). Nada mais divide fundo (tests/wrapped-temas.test.mjs).
export const TEMA_DA_STORY = {
  abertura: "fogo",
  cegs: "pessego",
  recibo: "magenta",
  photocards: "ondas",
  ship: "ship",
  twins: "aurora",    // Claim Twins: o brilho radial com brilhinhos combina com a revelação
  pelucias: "aquarela",
  roupas: "rosa",
  chaveiros: "sunset",
  itens: "ondas",     // top 3 geral, só para quem não tem item de nenhum tipo acima
  relevo: "lilas",    // os anéis do mapa foram pensados para este fundo claro
  skzoo: "nuvem",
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
