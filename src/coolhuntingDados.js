// SEOUL COOLHUNTING (/na-coreia/coolhunting): mural de post-its em que as joiners indicam lugares para ir em Seoul.
// Cada post-it é uma linha de `coolhunting_postits` (supabase/sql/coolhunting_postits.sql). O BANCO decide quem escreve (a joiner logada,
// pelo meu_cog()), limpa o texto, carimba a hora e limita a quantidade por dia; aqui ficam só as regras da tela, iguais às do banco.

export const COOLHUNTING_CFG = {
  tabela: "coolhunting_postits",
  caminho: "/na-coreia/coolhunting",
  textoMin: 2,
  textoMax: 120,
  linkMax: 300,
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

// Fontes do post-it: `id` vai para o banco (a lista do banco é esta mesma). `escala` acerta o tamanho (cada letra tem um corpo diferente).
// Gaegu e Nanum Pen Script têm hangul: nome de lugar escrito em coreano sai na mesma letra.
export const FONTES_POSTIT = [
  { id: "marcador", nome: "Marcador", familia: "'Permanent Marker', 'Comic Sans MS', cursive", escala: 1, peso: 400 },
  { id: "caneta", nome: "Caneta", familia: "'Caveat', 'Comic Sans MS', cursive", escala: 1.3, peso: 700 },
  { id: "fofa", nome: "Fofinha", familia: "'Gaegu', 'Comic Sans MS', cursive", escala: 1.22, peso: 700 },
  { id: "pincel", nome: "Pincel", familia: "'Nanum Pen Script', 'Comic Sans MS', cursive", escala: 1.5, peso: 400 },
  { id: "maquina", nome: "Máquina", familia: "'Special Elite', 'Courier New', monospace", escala: 0.92, peso: 400 },
];
export const FONTE_PADRAO = FONTES_POSTIT[0].id;
export const fonteDoPostit = id => FONTES_POSTIT.find(f => f.id === id) || FONTES_POSTIT[0];

/** Link do post-it: "" = sem link; null = inválido; senão o endereço http(s) completo (quem cola "instagram.com/x" ganha o https://). */
export function normalizarLink(v, max = COOLHUNTING_CFG.linkMax) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (/\s/.test(s)) return null;
  const comEsquema = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`;
  try {
    const u = new URL(comEsquema);
    if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname.includes(".") || u.username || u.password) return null;
    return u.href.length <= max ? u.href : null;
  } catch { return null; }
}

/** "instagram.com", "map.naver.com"… (o que aparece no post-it no lugar do endereço inteiro). */
export function dominioDoLink(link) {
  try { return new URL(link).hostname.replace(/^www\./, ""); } catch { return ""; }
}

/** Ordem do mural: "recentes" (padrão) ou "queridos" (mais ♥ primeiro; empate = mais recente). Não muda a lista original. */
export function ordenarMural(lista, ordem = "recentes") {
  const recente = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
  const copia = [...lista];
  return ordem === "queridos" ? copia.sort((a, b) => (Number(b.curtidas) || 0) - (Number(a.curtidas) || 0) || recente(a, b)) : copia.sort(recente);
}

/** Texto como o banco grava: espaços e quebras de linha repetidos viram um espaço só, sem espaço nas pontas. */
export const limparTexto = t => String(t ?? "").replace(/\s+/g, " ").trim();
export const tamanhoDoTexto = t => [...limparTexto(t)].length;   // conta emoji e hangul como 1, igual ao char_length do banco

/** null = pode colar; senão, a mensagem para a joiner. */
export function validarPostit({ texto, cor, fonte = FONTE_PADRAO, link = "" }, cfg = COOLHUNTING_CFG) {
  const n = tamanhoDoTexto(texto);
  if (n < cfg.textoMin) return "Escreva o lugar no post-it.";
  if (n > cfg.textoMax) return `O post-it cabe até ${cfg.textoMax} caracteres.`;
  if (!CORES_POSTIT.some(c => c.id === cor)) return "Escolha uma cor para o post-it.";
  if (!FONTES_POSTIT.some(f => f.id === fonte)) return "Escolha uma letra para o post-it.";
  if (normalizarLink(link, cfg.linkMax) === null) return "Esse link não parece um endereço de site. Confira (ex.: instagram.com/loja ou https://naver.me/…).";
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
  if (/curtida_propria/.test(txt)) return "Esse post-it é seu: o ♥ fica para as outras joiners.";
  if (/limite_diario/.test(txt)) return `Você já colou ${cfg.porDia} post-its nas últimas 24 horas. Volte amanhã para colar mais!`;
  if (/conta_inativa/.test(txt) || erro?.code === "42501") return "Só contas de joiner com o cadastro concluído podem colar post-its.";
  if (erro?.code === "23514") return `Confira o texto (de ${cfg.textoMin} a ${cfg.textoMax} caracteres), a cor, a letra e o link do post-it.`;
  return "Não consegui colar o post-it agora. Tente de novo em instantes.";
}
