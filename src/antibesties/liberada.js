// A aba AntiBesties só aparece para quem o banco deixa entrar (ab_pode_entrar). Antes do SQL, ou fora da fase, não aparece para ninguém.
// A trava de verdade é a do banco: isto só decide se o botão é mostrado.
import { useEffect, useState } from "react";
import supabase from "../supabase.js";
import { antiBestiesVisivel } from "./escondida.js";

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

/** `ativo` = há uma joiner logada com cadastro completo (visitante e pré-cadastro nem perguntam). `ehAdmin` = a pessoa é da administração (com a área escondida, só ela vê a aba). */
export function useAntiBestiesLiberada(ativo, ehAdmin = false) {
  const [pode, setPode] = useState(false);
  useEffect(() => {
    let vivo = true;
    if (ativo) perguntar().then(v => { if (vivo) setPode(v); });
    return () => { vivo = false; };
  }, [ativo]);
  return !!ativo && pode && antiBestiesVisivel(ehAdmin);
}
