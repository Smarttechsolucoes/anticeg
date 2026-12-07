// Imagem (PNG) de uma story do ANTICEG Wrapped, gerada no próprio navegador a partir do que está na tela: nada vai para servidor nenhum.
// A biblioteca (modern-screenshot) só é baixada quando alguém pede a imagem, então quem não baixa nada não carrega nem um byte a mais.
// Como funciona: a tela (Wrapped.jsx) congela a story atual no estado final (classe .foto) e este módulo copia o "celular" para um PNG.
// Marcações no HTML das stories:
//   data-foto="fora"    → não entra na imagem (barras de progresso, botões do topo)
//   data-foto="oculto"  → entra invisível, guardando o espaço (texto que só faz sentido na tela)
//   data-foto-texto="…" → na imagem, o texto do elemento vira este (o @ da twin quando ela escolheu esconder)
// Botões dentro das stories (copiar, revelar) também ficam invisíveis na imagem.

export const LARGURA_FOTO = 1080;   // largura de uma story do Instagram

const semAcento = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** "anticeg-wrapped-2026-03-seu-recibo.png" */
export function nomeDoArquivo(ano, numero, rotulo) {
  const slug = semAcento(rotulo).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "story";
  return `anticeg-wrapped-${ano}-${String(numero).padStart(2, "0")}-${slug}.png`;
}

/** O que entra na cópia: fora as marcadas com data-foto="fora", as stories que não estão na tela e os fundos das outras stories. */
export function entraNaFoto(no) {
  const cl = no && no.classList;
  if (no && no.dataset && no.dataset.foto === "fora") return false;
  if (cl && (cl.contains("wr-slide") || cl.contains("wr-tema")) && !cl.contains("on")) return false;
  return true;
}

/** Ajusta cada elemento JÁ copiado (com o estilo da tela embutido): sem animação, sem botões, e com o texto trocado onde a tela pediu. */
export function ajustarCopia(c) {
  if (!c || !c.style) return;
  c.style.animation = "none";
  c.style.transition = "none";
  const dados = c.dataset || {};
  if (dados.foto === "oculto" || c.tagName === "BUTTON") c.style.visibility = "hidden";
  if (typeof dados.fotoTexto === "string") c.textContent = dados.fotoTexto;
}

/** Escala para a imagem sair com `largura` px exatos (a biblioteca arredonda para baixo: 390 x 2,769… daria 1079). */
export const escalaPara = (largura, larguraNaTela) => (largura + 0.5) / larguraNaTela;

/** Prepara a "câmera" do celular (`fone`): as fontes e as figuras são baixadas uma vez só e servem para todas as imagens.
 *  `foto()` devolve o PNG da story que está na tela naquele momento (LARGURA_FOTO de largura, altura proporcional); `fechar()` libera a memória. */
export async function abrirCamera(fone, { largura = LARGURA_FOTO } = {}) {
  const { createContext, destroyContext, domToBlob } = await import("modern-screenshot");
  const ctx = await createContext(fone, {
    scale: escalaPara(largura, fone.getBoundingClientRect().width),
    type: "image/png",
    backgroundColor: "#0b0b0e",
    style: { borderRadius: "0", boxShadow: "none" },
    filter: entraNaFoto,
    onCloneEachNode: ajustarCopia,
    timeout: 15000,
  });
  return {
    async foto() {
      const blob = await domToBlob(ctx);
      if (!blob || !blob.size) throw new Error("imagem vazia");
      return blob;
    },
    fechar() { destroyContext(ctx); },
  };
}

/** Baixa o arquivo de um endereço blob: (feito com URL.createObjectURL; quem criou é quem libera). */
export function baixarArquivo(url, nome) {
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
}

/** Celular com "Compartilhar" de arquivos (salvar na galeria, mandar para o Instagram). No computador a gente só baixa. */
export function podeCompartilhar(arquivos) {
  try {
    const toque = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    return toque && typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: arquivos });
  } catch { return false; }
}
