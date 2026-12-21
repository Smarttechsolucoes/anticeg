// AntiBesties: textos, avisos de erro e contas simples (sem rede, para testar fácil).
export const CAMINHO = "/antibesties";
export const BUCKET = "antibesties";
export const MAX_FOTOS = 4, MAX_TEXTO = 1000, MAX_COMENTARIO = 500;

export const ABAS = [["feed", "⌂", "Feed"], ["salvos", "◇", "Salvos"], ["avisos", "♡", "Avisos"], ["perfil", "○", "Meu perfil"]];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const partesDe = pathname => String(pathname || "").split("/").filter(Boolean);
/** /antibesties/post/<id> → o id da publicação; qualquer outro endereço → null. */
export function idDoEndereco(pathname) {
  const p = partesDe(pathname);
  return p[1]?.toLowerCase() === "post" && UUID.test(p[2] || "") ? p[2].toLowerCase() : null;
}
/** /antibesties/salvos → "salvos"; /antibesties/post/<id> → "uma"; endereço desconhecido → "feed". */
export function abaDoEndereco(pathname) {
  if (idDoEndereco(pathname)) return "uma";
  const parte = partesDe(pathname)[1]?.toLowerCase();
  return ["salvos", "avisos", "perfil", "moderacao"].includes(parte) ? parte : "feed";
}
export const enderecoDaAba = aba => (aba === "feed" ? CAMINHO : `${CAMINHO}/${aba}`);
/** O link de uma publicação. Só abre para quem tem conta ativa na antiCEG e acesso à AntiBesties; o banco confere de novo a cada abertura. */
export const enderecoDoPost = id => `${CAMINHO}/post/${id}`;

export function quando(iso, agora = new Date()) {
  const s = Math.max(0, (agora - new Date(iso)) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `há ${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "America/Sao_Paulo" });
}

const ERROS = {
  sem_acesso: "A AntiBesties ainda não está aberta para a sua conta.",
  suspensa: "Sua conta está suspensa na AntiBesties. Você ainda pode ler.",
  aceite_necessario: "Marque que leu e aceita as regras.",
  apelido_invalido: "O apelido precisa ter de 2 a 24 letras, sem @.",
  apelido_reservado: "Esse apelido é reservado. Escolha outro.",
  apelido_em_uso: "Já tem alguém com esse apelido.",
  rede_invalida: "Nas redes, escreva só o nome de usuária (sem link).",
  foto_invalida: "Não consegui usar essa foto. Escolha de novo.",
  envio_foto: "Não consegui enviar a foto. Tente de novo.",
  texto_longo: `O texto passou de ${MAX_TEXTO} letras.`,
  vazia: "Escreva algo ou escolha uma foto.",
  muitas_fotos: `No máximo ${MAX_FOTOS} fotos.`,
  repetida: "Você acabou de publicar esse mesmo texto.",
  limite_publicacoes: "Você chegou ao limite de publicações de hoje.",
  limite_comentarios: "Muitos comentários em pouco tempo. Espere um pouco.",
  limite_denuncias: "Você chegou ao limite de denúncias de hoje.",
  comentario_invalido: `O comentário precisa ter de 1 a ${MAX_COMENTARIO} letras.`,
  motivo_invalido: "Conte em poucas palavras o motivo.",
  nao_encontrada: "Isso não está mais disponível.",
  perfil_indisponivel: "Esse perfil não está disponível.",
  bloqueio_da_moderacao: "Não dá para bloquear a moderação.",
  arroba_nao_encontrada: "Não achei esse @ no cadastro.",
  somente_admin: "Só a administração pode fazer isso.",
};
export function textoDoErro(e) {
  const msg = String(e?.message || e || "");
  const chave = Object.keys(ERROS).find(k => msg.includes(k));
  if (chave) return ERROS[chave];
  if (/imagem|foto/i.test(msg)) return msg;
  return "Não consegui agora. Tente de novo.";
}

export const REDES = [["instagram", "Instagram", "https://instagram.com/"], ["x", "X", "https://x.com/"], ["tiktok", "TikTok", "https://tiktok.com/@"]];
// o link é montado aqui, a partir do nome de usuária: ninguém publica endereço livre no perfil
export const linkDaRede = (base, nome) => base + encodeURIComponent(nome);

export const textoDoAviso = tipo => ({ curtida: "curtiu sua publicação", comentario: "comentou na sua publicação", resposta: "respondeu seu comentário" }[tipo] || "interagiu com você");

/** Comentários em conversas: os principais, cada um com as suas respostas. Resposta sem o principal (oculto ou bloqueado) fica de fora. */
export function emConversas(comentarios) {
  return comentarios.filter(c => !c.pai).map(c => ({ ...c, respostas: comentarios.filter(r => r.pai === c.id) }));
}
