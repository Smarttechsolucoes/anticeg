// Tema claro opcional dos formulários de loja (cfg.tema), para fundos em degradê.
// Sem tema nada muda: no formulário, cada cor está como var(--sm-..., cor original) e cai na cor original.
//   tema = { fundo: "linear-gradient(...)", texto: "#3f3150", tinta: "63,49,80", preco: "#c2357a" }
const ALFAS = [3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];

// A barra ANTICEG do topo não muda com o tema: fica igual à dos outros formulários.
// "initial" desliga a variável do tema, e vale a cor original escrita no próprio componente.
export const BARRA_DO_SITE = {
  "--offwhite": "#F5F0E8",
  "--sm-f04": "initial", "--sm-t10": "initial", "--sm-t15": "initial", "--sm-t55": "initial",
  colorScheme: "dark",
  background: "linear-gradient(rgba(245,240,232,.04), rgba(245,240,232,.04)), var(--preto)",
};

export function estiloDoTema(tema) {
  if (!tema) return null;
  const estilo = {
    colorScheme: "light",
    background: "transparent",          // o degradê fica numa camada fixa atrás (funciona também no iPhone)
    // sem position/zIndex aqui: quem rola é o body, e a camada precisa ficar atrás dele, senão cobre a barra de rolagem
    "--offwhite": tema.texto,
    "--verde": tema.preco,
    // quadros brancos sobre o degradê
    "--sm-f03": "rgba(255,255,255,.9)", "--sm-f04": "rgba(255,255,255,.9)", "--sm-f05": "rgba(255,255,255,.9)", "--sm-f06": "#fff",
    "--sm-aviso": "rgba(255,255,255,.9)", "--sm-modal": "#fff", "--sm-veu": "rgba(63,49,80,.6)",
    "--sm-erro": "#a3160e", "--sm-zap": "#0f7a39",
  };
  for (const p of ALFAS) {
    // até 20% são linhas e realces; acima disso é texto, que precisa de mais força num fundo claro
    const alfa = p <= 20 ? (p * 1.6) / 100 : Math.min(100, p + 42) / 100;
    estilo[`--sm-t${String(p).padStart(2, "0")}`] = `rgba(${tema.tinta},${Number(alfa.toFixed(3))})`;
  }
  return estilo;
}
