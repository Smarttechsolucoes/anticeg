// Exportar planilha de envios: as linhas de cada solicitante agora vêm do BANCO (a planilha original é restrita;
// o sync mantém o banco igual a ela). Aqui só a conversão para as colunas que o Excel sempre teve.
export const CAMPOS_EXPORT = "id, id_linha, cog, status, ceg, nome_do_item, venc_item, pago_item, valor_item, venc_frete, pago_frete, frete_inter, venc_rf, pago_rf, taxa_rf";

const dinheiro = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const reais = v => v == null || v === "" || Number.isNaN(Number(v)) ? "" : "R$ " + dinheiro.format(Number(v));
const data = v => { const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
const marca = v => v ? "TRUE" : "FALSE";

// mesma regra do sync: Enviado Nacional = NACIONAL marcado; Envio Liberado = CHEGOU? marcado
export function registroDaMasterlist(r) {
  const nacional = r.status === "Enviado Nacional";
  return {
    "ID": r.id_linha || "",
    "STATUS": r.status || "",
    "ABA / CEG": r.ceg || "",
    "NOME DO ITEM": r.nome_do_item || "",
    "ITEM DATA": data(r.venc_item),
    "ITEM": marca(r.pago_item),
    "PREÇO ITEM": reais(r.valor_item),
    "FRETE DATA": data(r.venc_frete),
    "PREÇO FRETE": reais(r.frete_inter),
    "FRETE": marca(r.pago_frete),
    "RF DATA": data(r.venc_rf),
    "PREÇO RF": reais(r.taxa_rf),
    "RF": marca(r.pago_rf),
    "NACIONAL": marca(nacional),
    "CHEGOU?": marca(nacional || r.status === "Envio Liberado"),
  };
}

// { cog em minúsculas: [registros na ordem do banco] }; linhas ocultas da joiner não entram (são cópias, não linhas da planilha)
export function agruparPorCog(linhas) {
  const porCog = {};
  for (const r of [...linhas].sort((a, b) => Number(a.id) - Number(b.id))) {
    if (r.oculto_joiner) continue;
    const k = String(r.cog || "").trim().toLowerCase().replace(/^@/, "");
    if (k) (porCog[k] = porCog[k] || []).push(registroDaMasterlist(r));
  }
  return porCog;
}

// lê do banco só as linhas dos solicitantes, em blocos (o banco devolve no máximo 1000 por pedido)
export async function carregarLinhasDosSolicitantes(supabase, cogs) {
  const nomes = [...new Set(cogs.map(c => String(c || "").trim()).filter(Boolean).flatMap(c => [c, c.toLowerCase()]))];
  const todas = [];
  for (let i = 0; i < nomes.length; i += 40) {
    const parte = nomes.slice(i, i + 40);
    for (let de = 0; ; de += 1000) {
      const { data: d, error } = await supabase.from("masterlist").select(CAMPOS_EXPORT + ", oculto_joiner").in("cog", parte).order("id").range(de, de + 999);
      if (error) throw new Error("não consegui ler a MASTERLIST do banco (" + error.message + ")");
      todas.push(...(d || []));
      if (!d || d.length < 1000) break;
    }
  }
  return agruparPorCog(todas);
}
