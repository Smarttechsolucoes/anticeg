// antiSETS → formulário padrão da Caixinha Mercari (/mercari): prepara o item do set para a responsável só CONFERIR e enviar.
// O antiSETS deixa no navegador (sessionStorage) apenas o id do set. Aqui o id é conferido de novo no banco: o set precisa ser da pessoa logada,
// estar completo e ainda não ter pedido enviado. O pedido é gravado pelo formulário do Mercari (tabela mercari_pedidos, item com a etiqueta `antiset`)
// e SÓ DEPOIS o set é marcado como enviado à GOM (antisets_enviar_gom). Se a marcação falhar, o pedido não se perde: ao voltar, o set é achado pela etiqueta.
import { CHAVE_PEDIDO_DO_SET, itemDoPedido, podeEnviarGom, listaDeSets } from "./antisetsDados.js";
import { baixarFotoDoAnuncio } from "./mercariPuro.js";
import { reduzirImagem } from "./reduzirImagem.js";

const BUCKET_FOTOS = "antisets-fotos";

export function setGuardado() {
  try { return sessionStorage.getItem(CHAVE_PEDIDO_DO_SET) || null; } catch { return null; }
}
export function limparSetDoPedido() {
  try { sessionStorage.removeItem(CHAVE_PEDIDO_DO_SET); } catch { /* navegador sem armazenamento: nada a limpar */ }
}

/** Marca o set como "enviado à GOM". Tenta 2 vezes; "já enviado" também conta como feito. */
export async function marcarSetComoEnviado(supabase, id) {
  for (let i = 0; i < 2; i++) {
    try {
      const { error } = await supabase.rpc("antisets_enviar_gom", { p_set: id });
      if (!error || /ja_enviado/.test(error.message || "")) return true;
    } catch { /* tenta de novo */ }
  }
  return false;
}

// A foto do set (bucket público do antiSETS); se não abrir, a do anúncio no Mercari; se nenhuma vier, a pessoa anexa na mão.
async function fotoDoSet(supabase, s) {
  const tentar = async obterBlob => {
    try { const original = await obterBlob(); if (!original) return null; const blob = await reduzirImagem(original); return { blob, previa: URL.createObjectURL(blob), url: null, doLink: true }; } catch { return null; }
  };
  if (s.foto) {
    const url = supabase.storage.from(BUCKET_FOTOS).getPublicUrl(s.foto).data.publicUrl;
    const f = await tentar(async () => { const r = await fetch(url); return r.ok ? r.blob() : null; });
    if (f) return f;
  }
  return tentar(() => baixarFotoDoAnuncio(s.anuncio));
}

/**
 * Devolve null (não veio do antiSETS), { erro } (texto para a pessoa), { jaEnviado, set } ou { set, item } (item pronto para o formulário).
 * `limpar: true` = caso encerrado (quem chamou apaga o id guardado, uma vez só; assim o formulário não repete o aviso nas próximas visitas).
 */
export async function prepararPedidoDoSet(supabase, cog) {
  const id = setGuardado();
  if (!id) return null;
  let s;
  try {
    const { data, error } = await supabase.rpc("antisets_mural");
    if (error) throw error;
    s = listaDeSets(data).find(x => x.id === id);
  } catch { return { erro: "Não consegui abrir o set agora. Volte ao antiSETS e tente de novo." }; }
  if (!s || !s.meu) return { erro: "Não encontrei esse set entre os seus. Volte ao antiSETS e abra o set de novo.", limpar: true };
  if (s.enviado_gom_em) return { jaEnviado: true, set: s, limpar: true };
  if (!podeEnviarGom(s)) return { erro: "Esse set ainda não está completo: o pedido só vai para a GOM quando todas as vagas estiverem reservadas." };
  // o pedido pode ter sido gravado numa tentativa anterior (faltou só marcar o set): não duplica, só termina a marcação
  try {
    const { data: ja } = await supabase.from("mercari_pedidos").select("id").eq("joiner_cog", cog).contains("itens", [{ antiset: s.id }]).neq("status", "recusado").limit(1);   // recusado não vale: pode pedir de novo
    if (ja?.length) { await marcarSetComoEnviado(supabase, s.id); return { jaEnviado: true, set: s, limpar: true }; }
  } catch { /* sem a conferência o pedido continua possível */ }
  return { set: s, item: { ...itemDoPedido(s), foto: await fotoDoSet(supabase, s) } };
}
