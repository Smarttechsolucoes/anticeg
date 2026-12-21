// AntiBesties: tudo o que sai do navegador. O site só chama funções do banco (ab_*) e o bucket privado de fotos.
import supabase from "../supabase.js";
import { reduzirImagem } from "../reduzirImagem.js";
import { BUCKET } from "./puro.js";

export async function chamar(nome, args) {
  const { data, error } = await supabase.rpc(nome, args);
  if (error) throw new Error(error.message || "erro");
  return data;
}

export async function enviarFoto(arquivo) {
  const blob = await reduzirImagem(arquivo, 1600, 0.82);   // redesenha a imagem: os dados escondidos da foto (como o local) não vão junto
  const { data } = await supabase.auth.getSession();
  const uid = data?.session?.user?.id;
  if (!uid) throw new Error("sem_acesso");
  const caminho = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error("envio_foto");
  return caminho;
}

/** Endereços temporários (1 h) das fotos: o bucket é privado. */
export async function assinar(caminhos) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(caminhos, 3600);
  if (error) return {};
  return Object.fromEntries((data || []).filter(x => x.signedUrl).map(x => [x.path, x.signedUrl]));
}

export async function apagarFotos(caminhos) {
  if (caminhos?.length) await supabase.storage.from(BUCKET).remove(caminhos);
}
