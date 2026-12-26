// A aba AntiBesties só aparece para quem o banco deixa entrar (ab_pode_entrar) E com a área aberta para todas (escondida.js). Antes do SQL, fora da fase ou com a área escondida, não aparece para ninguém.
// A trava de verdade é a do banco: isto só decide se o botão é mostrado.
import { useEffect, useState } from "react";
import supabase from "../supabase.js";
import { antiBestiesNaAba } from "./escondida.js";

let guardado = { uid: null, resposta: null };

async function perguntar() {
  try {
    const { data } = await supabase.auth.getSession();
    const uid = data?.session?.user?.id;
    if (!uid) return false;
    if (guardado.uid !== uid) guardado = { uid, resposta: supabase.rpc("ab_pode_entrar").then(r => !r.error && r.data === true) };
    return await guardado.resposta;
  } catch { return false; }
}

/** `ativo` = há uma joiner logada com cadastro completo (visitante e pré-cadastro nem perguntam). Com a área escondida (só administração) nem pergunta ao banco: a aba não existe. */
export function useAntiBestiesLiberada(ativo) {
  const naAba = antiBestiesNaAba();
  const [pode, setPode] = useState(false);
  useEffect(() => {
    let vivo = true;
    if (ativo && naAba) perguntar().then(v => { if (vivo) setPode(v); });
    return () => { vivo = false; };
  }, [ativo, naAba]);
  return !!ativo && naAba && pode;
}
