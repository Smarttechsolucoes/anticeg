// Foto de referência dos formulários da Coreia (Personal Shopper, Pocamarket).
// ── Foto: reduz antes de enviar (celular gera 5–10 MB; a referência só precisa ser nítida) ──
const FOTO_MAX_ENTRADA = 25 * 1024 * 1024;
function abrirImagem(arquivo) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error("Não consegui abrir essa imagem. Tente outra foto (JPG ou PNG).")); };
    img.src = url;
  });
}
export async function reduzirImagem(arquivo, lado = 1280, qualidade = 0.82) {
  if (!arquivo.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (arquivo.size > FOTO_MAX_ENTRADA) throw new Error("A imagem é muito grande (máximo 25 MB).");
  const img = await abrirImagem(arquivo);
  const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * escala));
  c.height = Math.max(1, Math.round(img.naturalHeight * escala));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);   // PNG com fundo transparente não vira preto no JPEG
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", qualidade));
  if (!blob) throw new Error("Não consegui preparar essa imagem. Tente outra foto.");
  return blob;
}
