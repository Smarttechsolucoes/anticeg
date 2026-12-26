import { useEffect } from "react";

// Quem não é da administração não vê nada da AntiBesties enquanto ela está escondida (ANTIBESTIES_SO_ADMIN em escondida.js):
// sem tela, sem título, sem aviso. Volta direto para o início do site (o endereço não diz que a área existe).
export default function AntiBestiesOculta() {
  useEffect(() => { window.location.replace("/"); }, []);
  return null;
}
