// antiSETS (/mercari/antisets): regras que a tela usa e que não dependem do React.
// O banco (supabase/sql/antisets.sql) confere TUDO de novo; aqui as mesmas regras servem para avisar a pessoa antes de enviar.
import { idDoAnuncio, CAMBIO_IENES_POR_REAL } from "./mercariPuro.js";

export const ANTISETS_CAMINHO = "/mercari/antisets";

// Os 8 membros do set OT8 (a ordem é a das vagas no banco) e o bichinho de cada um.
export const MEMBROS = ["Bang Chan", "Lee Know", "Changbin", "Hyunjin", "Han", "Felix", "Seungmin", "I.N"];
export const ICONES = ["🐺", "🐰", "🐷", "🦦", "🐿️", "🐥", "🐶", "🦊"];

// 4 fundos para o card (cores do site). `fundo` = cor do quadro; `tinta` = cor do detalhe.
export const TEMAS = [
  { id: 0, nome: "Lilás", fundo: "#C9A8F0", tinta: "#1B1030" },
  { id: 1, nome: "Laranja", fundo: "#FF5C1A", tinta: "#2A0D00" },
  { id: 2, nome: "Verde", fundo: "#BAFF39", tinta: "#1A2400" },
  { id: 3, nome: "Off-white", fundo: "#F5F0E8", tinta: "#1A1A17" },
];
export const temaDo = n => TEMAS[Number(n)] || TEMAS[0];

export const LIMITES = { nomeMax: 48, vagasMin: 2, vagasMax: 16, valorMinimoCentavos: 100, totalMaxCentavos: 5000000, porDia: 5, abertos: 20, ienesMin: 300, ienesMax: 3000000 };

/** 32001 → "R$ 320,01". */
export const reais = centavos => (Number(centavos || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** 1283 → "¥ 1.283". */
export const ienes = n => `¥ ${Math.round(Number(n || 0)).toLocaleString("pt-BR")}`;

/** O que a pessoa digitou no campo de ienes ("1000", "1.000", "¥ 1,000", "￥1000") → ienes inteiros, ou null se não for um valor (iene não tem centavos). */
export function ienesDoTexto(texto) {
  const t = String(texto ?? "").trim().replace(/^[¥￥]\s*/, "").replace(/\s/g, "");
  if (!t) return null;
  if (!/^\d{1,3}([.,]\d{3})+$/.test(t) && !/^\d+$/.test(t)) return null;
  const n = Number(t.replace(/[.,]/g, ""));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/**
 * A MESMA conta da calculadora do Mercari (src/App.jsx, calcBRL): ienes do anúncio + ¥ 100, taxa de serviço de 8% (arredondada), mais 8% sobre o resultado
 * (arredondada); reais = total em ienes ÷ câmbio. `centavos` é o total do set. O banco refaz esta conta e recusa se não bater (±1 centavo).
 */
export function contaDosIenes(jpy, cambio = CAMBIO_IENES_POR_REAL) {
  const base = jpy + 100, servico = Math.round(base * 0.08), subtotal = base + servico, taxa = Math.round(subtotal * 0.08), totalIenes = subtotal + taxa;
  return { jpy, base, servico, subtotal, taxa, totalIenes, cambio, centavos: Math.round(totalIenes * 100 / cambio) };
}

/** O que a pessoa digitou ("320", "320,5", "1.234,56", "320.50") → centavos inteiros, ou null se não for um valor. */
export function centavosDoTexto(texto) {
  let t = String(texto ?? "").trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");       // 1.234,56
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");      // 1.234 (milhar)
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(Number(t) * 100);
  return Number.isFinite(c) && c > 0 ? c : null;
}

/** Divide `total` centavos em `n` partes sem perder nenhum: as primeiras partes levam os centavos que sobram. */
export const dividirIgual = (total, n) => Array.from({ length: n }, (_, i) => Math.floor(total / n) + (i < total % n ? 1 : 0));

export const limparNome = t => String(t ?? "").replace(/\s+/g, " ").trim();

/** Link colado → { id, link } (link no formato único jp.mercari.com/item/ID) ou null se não for um anúncio do Mercari JP. */
export function linkDoMercari(texto) {
  const id = idDoAnuncio(texto);
  return id ? { id, link: `https://jp.mercari.com/item/${id}` } : null;
}

/** Vagas ainda livres / reservadas de um set do mural. */
export const vagasLivres = s => (s.vagas || []).filter(v => !v.reservada);
export const vagasReservadas = s => (s.vagas || []).filter(v => v.reservada);
export const minhasVagas = s => (s.vagas || []).filter(v => v.minha);
export const ehOT8 = s => s.tipo === "ot8";
export const icone = (s, i) => (ehOT8(s) ? ICONES[i] || "☆" : "☆");

/** "Desde R$ 40,00" (valores diferentes), "R$ 40,00" (todos iguais) ou "Fechado". */
export function ofertaDoSet(s) {
  const v = vagasLivres(s).map(x => x.valor);
  if (!v.length) return "Fechado";
  const menor = Math.min(...v);
  return (menor === Math.max(...v) ? "" : "Desde ") + reais(menor);
}

/** Soma do que a pessoa paga pelas vagas escolhidas. */
export const somaDasVagas = (s, ordens) => (s.vagas || []).filter(v => ordens.includes(v.ordem)).reduce((a, v) => a + v.valor, 0);

/** Quem vê o quê no cartão: "aberto", "ultimas" (1 ou 2 vagas), "completo". */
export function situacaoDoSet(s) {
  if (s.status === "encerrado") return { id: "encerrado", rotulo: "Encerrado" };
  if (s.status === "completo" || !vagasLivres(s).length) return s.enviado_gom_em ? { id: "enviado", rotulo: "Enviado à GOM" } : { id: "completo", rotulo: "Completo" };
  const n = vagasLivres(s).length;
  return { id: n <= 2 ? "ultimas" : "aberto", rotulo: `Restam ${n}` };
}

export const ABAS = [["mural", "Mural"], ["meus", "Meus sets"], ["favoritos", "♡ Favoritos"]];
/** Abas da página: a fila "Pedidos GOM" só existe para a administradora (a GOM). */
export const abasDoUsuario = ehAdmin => (ehAdmin ? [...ABAS, ["gom", "Pedidos GOM"]] : ABAS);

/** Set fechado cujo pedido já foi enviado para a GOM e ainda aguarda a compra (fila da GOM). */
export const aguardaGom = s => s.status === "completo" && !!s.enviado_gom_em;
/** O responsável pode enviar o pedido para a GOM: set dele, todas as vagas reservadas, e ainda não enviado. */
export const podeEnviarGom = s => !!s.meu && s.status === "completo" && !s.enviado_gom_em && vagasLivres(s).length === 0;

/** "2026-12-15T21:40:00Z" → "15/12, 18:40" (no fuso de quem está vendo). */
export function dataCurta(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Texto do pedido para a GOM (responsável e administradora veem quem reservou cada vaga; para outras pessoas viria "reservada"). */
export function resumoDoPedido(s) {
  const lim = t => String(t).replace(/\u00a0/g, " ");
  const conta = s.valor_jpy ? contaDosIenes(s.valor_jpy, s.cambio || CAMBIO_IENES_POR_REAL) : null;
  const linhas = [
    "antiSETS · pedido para a GOM",
    `Set: ${s.nome} (${ehOT8(s) ? "OT8" : "variado"})`,
    `Responsável: @${s.responsavel}`,
    `Anúncio: https://jp.mercari.com/item/${s.anuncio}`,
    conta ? `Valor: ${ienes(s.valor_jpy)} no anúncio + taxas = ${ienes(conta.totalIenes)} → ${reais(s.total)} (R$ 1 = ¥ ${Number(conta.cambio).toLocaleString("pt-BR", { maximumFractionDigits: 2 })})` : `Valor: ${reais(s.total)}`,
    "Vagas:",
    ...(s.vagas || []).map(v => `- ${v.nome} — ${v.quem ? `@${v.quem}` : "reservada"} — ${reais(v.valor)}`),
  ];
  if (s.enviado_gom_em) linhas.push(`Enviado em: ${dataCurta(s.enviado_gom_em)}`);
  return lim(linhas.join("\n"));
}
const sem = t => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Filtra o mural: aba, busca (nome, @ do responsável, vagas livres), membro e "últimas vagas". */
export function filtrarSets(sets, { aba = "mural", busca = "", membro = "", ultimas = false } = {}) {
  const b = sem(busca).trim(), m = sem(membro).trim();
  const lista = (sets || []).filter(s => {
    if (aba === "meus" && !(s.meu || (s.vagas || []).some(v => v.minha))) return false;
    if (aba === "favoritos" && !s.favorito) return false;
    if (aba === "gom" && !aguardaGom(s)) return false;
    const livres = vagasLivres(s);
    if (ultimas && (!livres.length || livres.length > 2)) return false;
    if (m && !livres.some(v => sem(v.nome).includes(m))) return false;
    if (b && !sem([s.nome, s.responsavel, ...livres.map(v => v.nome)].join(" ")).includes(b)) return false;
    return true;
  });
  // fila da GOM: o pedido enviado há mais tempo primeiro
  return aba === "gom" ? [...lista].sort((x, y) => new Date(x.enviado_gom_em) - new Date(y.enviado_gom_em)) : lista;
}

/**
 * Confere o formulário de criar/editar. `f` = { tipo, nome, link, ienes (texto), linhas: [{ nome, valor (texto), meu }], meuMembro (0..7), editando,
 * totalAtual/jpyAtual/cambioAtual (o que o set em edição já guarda), exigeFoto, foto ("ok" | "buscando" | "falhou" | "") }.
 * Devolve { erro, jpy, cambio, total, conta, vagas, minhas, anuncio } — `erro` é o texto para a pessoa (vazio = pode enviar); o resto já vem no formato do banco.
 * O total em reais NÃO é digitado: sai dos ienes pela conta da calculadora do Mercari. (Set antigo, sem ienes, em edição: sem ienes novos o total fica como está.)
 */
export function conferirSet(f) {
  const nome = limparNome(f.nome);
  const l = linkDoMercari(f.link);
  const texto = String(f.ienes ?? "").trim();
  const jpy = ienesDoTexto(texto);
  const manter = !texto && !!f.editando && Number(f.totalAtual) > 0;      // set antigo (sem ienes): mantém o total que já tem
  // editando sem mexer nos ienes: vale o câmbio que o set já guarda (se o câmbio do site mudar depois, o total deste set não muda sozinho)
  const cambio = f.editando && jpy && jpy === Number(f.jpyAtual) && Number(f.cambioAtual) > 0 ? Number(f.cambioAtual) : CAMBIO_IENES_POR_REAL;
  const conta = jpy ? contaDosIenes(jpy, cambio) : null;
  const total = conta ? conta.centavos : manter ? Number(f.totalAtual) : null;
  const base = { jpy: jpy || null, cambio: jpy ? cambio : null, conta, total, anuncio: l?.id || null, vagas: null, minhas: [] };
  if (!String(f.link || "").trim()) return { ...base, erro: "Cole o link do anúncio no Mercari JP." };
  if (!l) return { ...base, erro: "Esse link não parece um anúncio do Mercari JP (jp.mercari.com/item/m…)." };
  if (f.exigeFoto && f.foto === "buscando") return { ...base, erro: "Buscando a foto do anúncio…" };
  if (f.exigeFoto && f.foto !== "ok") return { ...base, erro: "Anexe a foto do anúncio (não consegui puxar sozinha)." };
  if (!nome) return { ...base, erro: "Dê um nome para o set." };
  if (nome.length > LIMITES.nomeMax) return { ...base, erro: `O nome pode ter até ${LIMITES.nomeMax} letras.` };
  if (!texto && !manter) return { ...base, erro: "Digite o valor do anúncio em ienes (¥)." };
  if (texto && !jpy) return { ...base, erro: "Digite só números no valor em ienes (sem centavos), como aparece no Mercari." };
  if (jpy && jpy < LIMITES.ienesMin) return { ...base, erro: `O menor preço no Mercari é ${ienes(LIMITES.ienesMin)}.` };
  if (jpy && jpy > LIMITES.ienesMax) return { ...base, erro: `O valor pode ir até ${ienes(LIMITES.ienesMax)}.` };
  if (total > LIMITES.totalMaxCentavos) return { ...base, erro: `O valor total pode ir até ${reais(LIMITES.totalMaxCentavos)}.` };

  if (f.tipo !== "variado") {
    if (total < LIMITES.valorMinimoCentavos * 8) return { ...base, erro: `No set OT8 cada membro paga ao menos ${reais(LIMITES.valorMinimoCentavos)}: o total mínimo é ${reais(LIMITES.valorMinimoCentavos * 8)}.` };
    if (f.editando) return { ...base, erro: "" };   // editar não mexe em quem já reservou
    const meu = f.meuMembro === "" || f.meuMembro == null ? NaN : Number(f.meuMembro);
    return { ...base, minhas: Number.isInteger(meu) && meu >= 0 && meu < 8 ? [meu] : [], erro: Number.isInteger(meu) && meu >= 0 && meu < 8 ? "" : "Escolha qual membro é o seu claim." };
  }

  const linhas = f.linhas || [];
  if (linhas.length < LIMITES.vagasMin) return { ...base, erro: `O set variado precisa de ao menos ${LIMITES.vagasMin} linhas.` };
  if (linhas.length > LIMITES.vagasMax) return { ...base, erro: `O set variado pode ter até ${LIMITES.vagasMax} linhas.` };
  const vagas = linhas.map(x => ({ nome: limparNome(x.nome), valor_centavos: centavosDoTexto(x.valor) }));
  if (vagas.some(v => !v.nome)) return { ...base, vagas, erro: "Dê um nome para cada linha." };
  if (vagas.some(v => v.nome.length > LIMITES.nomeMax)) return { ...base, vagas, erro: `O nome de cada linha pode ter até ${LIMITES.nomeMax} letras.` };
  if (vagas.some(v => !v.valor_centavos)) return { ...base, vagas, erro: "Preencha o valor de cada linha." };
  if (vagas.some(v => v.valor_centavos < LIMITES.valorMinimoCentavos)) return { ...base, vagas, erro: `Cada linha vale ao menos ${reais(LIMITES.valorMinimoCentavos)}.` };
  const soma = vagas.reduce((a, v) => a + v.valor_centavos, 0);
  if (soma < total) return { ...base, vagas, erro: `Falta distribuir ${reais(total - soma)}.` };
  if (soma > total) return { ...base, vagas, erro: `Passou do total em ${reais(soma - total)}.` };
  const minhas = linhas.flatMap((x, i) => (x.meu ? [i] : []));
  if (f.editando) return { ...base, vagas, minhas, erro: "" };
  if (!minhas.length) return { ...base, vagas, minhas, erro: "Marque ao menos uma linha como sua." };
  if (minhas.length >= linhas.length) return { ...base, vagas, minhas, erro: "Deixe ao menos uma vaga livre para a comunidade." };
  return { ...base, vagas, minhas, erro: "" };
}

/** Texto do aviso quando o banco recusa. */
export function mensagemDoErro(error) {
  const t = `${error?.message || ""} ${error?.hint || ""}`;
  const casos = [
    [/conta_inativa/, "Entre na sua conta antiCEG para usar o antiSETS."],
    [/limite_diario/, `Você já criou ${LIMITES.porDia} sets nas últimas 24 horas. Tente de novo amanhã.`],
    [/limite_abertos/, `Você já tem ${LIMITES.abertos} sets abertos. Cancele algum antes de criar outro.`],
    [/link_repetido/, "Esse anúncio já está no mural. Procure por ele na busca."],
    [/link_invalido/, "Esse link não parece um anúncio do Mercari JP."],
    [/nome_invalido/, "Confira o nome do set (até 48 letras)."],
    [/total_invalido/, "Confira o valor do anúncio em ienes."],
    [/valor_ienes_invalido/, `Confira o valor em ienes (de ${ienes(LIMITES.ienesMin)} a ${ienes(LIMITES.ienesMax)}).`],
    [/cambio_invalido|total_nao_confere/, "A conversão de ienes para reais não bateu. Atualize a página e tente de novo."],
    [/foto_invalida/, "A foto não foi aceita. Anexe a foto do anúncio e tente de novo."],
    [/valor_minimo/, `Cada vaga vale ao menos ${reais(LIMITES.valorMinimoCentavos)}.`],
    [/soma_diferente/, "A soma das vagas precisa ser igual ao total."],
    [/vagas_invalidas/, "Confira as linhas do set."],
    [/sem_vaga_do_responsavel/, "Escolha a sua vaga."],
    [/sem_vaga_livre/, "Deixe ao menos uma vaga livre para a comunidade."],
    [/vaga_ocupada/, "Alguém reservou essa vaga antes de você. A lista foi atualizada."],
    [/set_fechado/, "Esse set já foi fechado, então não aceita mais mudanças."],
    [/set_inexistente/, "Esse set não existe mais."],
    [/travado_por_claims/, "Depois que alguém reserva, o link, o total e as vagas reservadas não mudam mais."],
    [/ultima_vaga_do_responsavel/, "Você é a responsável: não dá para largar a sua última vaga. Cancele o set se desistiu."],
    [/vaga_nao_e_sua/, "Essa vaga não é sua."],
    [/sem_permissao/, "Só quem criou o set pode mexer nele."],
    [/escolha_vagas/, "Escolha ao menos uma vaga."],
    [/nao_esta_completo/, "O pedido só pode ser enviado quando todas as vagas do set estiverem reservadas."],
    [/ja_enviado/, "O pedido deste set já foi enviado para a GOM. Daqui para frente só a GOM mexe nele."],
    [/nao_enviado/, "Este set não tem pedido enviado."],
  ];
  for (const [re, txt] of casos) if (re.test(t)) return txt;
  return "Não consegui concluir agora. Atualize a página e tente de novo.";
}

/** Há quanto tempo (em português curto). */
export function quandoFoi(iso, agora = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const min = Math.max(0, Math.round((agora - d) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}

/** Os 'sets' que o app pediu ao banco chegam como JSON; garante a forma mesmo se a resposta vier torta. */
export const listaDeSets = dados => (Array.isArray(dados) ? dados.filter(s => s && typeof s === "object" && Array.isArray(s.vagas)) : []);
