// SEOUL COOLHUNTING (/na-coreia/coolhunting): mural de post-its em que as joiners indicam lugares para ir em Seoul.
// Cada post-it é uma linha de `coolhunting_postits` (supabase/sql/coolhunting_postits.sql). O BANCO decide quem escreve (a joiner logada,
// pelo meu_cog()), limpa o texto, carimba a hora e limita a quantidade por dia; aqui ficam só as regras da tela, iguais às do banco.

export const COOLHUNTING_CFG = {
  tabela: "coolhunting_postits",
  caminho: "/na-coreia/coolhunting",
  textoMin: 2,
  textoMax: 120,
  porDia: 10,            // post-its por pessoa em 24 horas (o banco recusa o 11º)
  limiteMural: 300,      // o mural mostra os mais recentes
};

// Cores do post-it: `id` é o que vai para o banco (a lista do banco é esta mesma); `fundo` e `tinta` são só da tela.
export const CORES_POSTIT = [
  { id: "amarelo", nome: "Amarelo", fundo: "#FFE45C", tinta: "#2B2508" },
  { id: "rosa", nome: "Rosa", fundo: "#FF9FCB", tinta: "#3A0F24" },
  { id: "azul", nome: "Azul", fundo: "#8DD3FF", tinta: "#0B2A3D" },
  { id: "verde", nome: "Verde", fundo: "#A6EB8C", tinta: "#13300A" },
  { id: "laranja", nome: "Laranja", fundo: "#FFAD73", tinta: "#3D1A04" },
  { id: "lilas", nome: "Lilás", fundo: "#CDB8FF", tinta: "#241547" },
];
export const COR_PADRAO = CORES_POSTIT[0].id;
export const corDoPostit = id => CORES_POSTIT.find(c => c.id === id) || CORES_POSTIT[0];

/** Texto como o banco grava: espaços e quebras de linha repetidos viram um espaço só, sem espaço nas pontas. */
export const limparTexto = t => String(t ?? "").replace(/\s+/g, " ").trim();
export const tamanhoDoTexto = t => [...limparTexto(t)].length;   // conta emoji e hangul como 1, igual ao char_length do banco

/** null = pode colar; senão, a mensagem para a joiner. */
export function validarPostit({ texto, cor }, cfg = COOLHUNTING_CFG) {
  const n = tamanhoDoTexto(texto);
  if (n < cfg.textoMin) return "Escreva o lugar no post-it.";
  if (n > cfg.textoMax) return `O post-it cabe até ${cfg.textoMax} caracteres.`;
  if (!CORES_POSTIT.some(c => c.id === cor)) return "Escolha uma cor para o post-it.";
  return null;
}

/** Inclinação do post-it no mural, em graus (-4 a 4): sai do id, então cada post-it fica sempre do mesmo jeito para todo mundo. */
export function inclinacao(id) {
  let h = 0;
  for (const ch of String(id ?? "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ((h % 81) - 40) / 10;
}

/** O @ que aparece no post-it. Cadastro antigo com e-mail no lugar do @ não mostra nada (o e-mail nunca vai para o mural). */
export function arrobaDoPostit(cog) {
  const c = String(cog ?? "").trim().replace(/^@+/, "");
  if (!c || c.includes("@")) return null;
  return "@" + c;
}

/** Hora do post-it: "agora", "há 5 min", "há 3 h" ou o dia (08/12), no horário de Brasília. */
export function quandoFoiColado(iso, agora = new Date()) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const min = Math.floor((agora.getTime() - t) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (min < 24 * 60) return `há ${Math.floor(min / 60)} h`;
  return new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
}

/** Erro do banco → mensagem para a joiner. */
export function mensagemDoErro(erro, cfg = COOLHUNTING_CFG) {
  const txt = `${erro?.message || ""} ${erro?.details || ""} ${erro?.hint || ""}`;
  if (/limite_diario/.test(txt)) return `Você já colou ${cfg.porDia} post-its nas últimas 24 horas. Volte amanhã para colar mais!`;
  if (/conta_inativa/.test(txt) || erro?.code === "42501") return "Só contas de joiner com o cadastro concluído podem colar post-its.";
  if (erro?.code === "23514") return `Confira o texto (de ${cfg.textoMin} a ${cfg.textoMax} caracteres) e a cor do post-it.`;
  return "Não consegui colar o post-it agora. Tente de novo em instantes.";
}
