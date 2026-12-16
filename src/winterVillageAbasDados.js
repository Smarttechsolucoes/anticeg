// Winter Village Pop-up: as duas abas (OFFLINE e ONLINE) da página /na-coreia/winter-village. Só dados e regras (sem tela).
import { WINTER_VILLAGE_PRODUTOS, WINTER_VILLAGE_CFG, fotoWv } from "./winterVillageDados.js";
import { WINTER_VILLAGE_ONLINE_PRODUTOS, WINTER_VILLAGE_ONLINE_CFG, fotoWvOnline } from "./winterVillageOnlineDados.js";
import { WINTER_VILLAGE_CLAIM_PRODUTOS, WINTER_VILLAGE_CLAIM_CFG, fotoWvClaim } from "./winterVillageClaimDados.js";

export const WINTER_VILLAGE_CAMINHO = "/na-coreia/winter-village";
// a ordem aqui é a das abas na tela
export const WINTER_VILLAGE_ABAS = [
  { id: "offline", rotulo: "OFFLINE", sub: "compra presencial", cfg: WINTER_VILLAGE_CFG, produtos: WINTER_VILLAGE_PRODUTOS, fotoDe: fotoWv, caminho: "/na-coreia/winter-village-offline", cor: "#0b6444" },
  { id: "online", rotulo: "ONLINE", sub: "loja online", cfg: WINTER_VILLAGE_ONLINE_CFG, produtos: WINTER_VILLAGE_ONLINE_PRODUTOS, fotoDe: fotoWvOnline, caminho: "/na-coreia/winter-village-online", cor: "#123f87" },
  { id: "claim", rotulo: "MEMBER CLAIM", sub: "só Secret Ornament", cfg: WINTER_VILLAGE_CLAIM_CFG, produtos: WINTER_VILLAGE_CLAIM_PRODUTOS, fotoDe: fotoWvClaim, caminho: "/na-coreia/winter-village-member-claim", cor: "#8f1022" },
];

export const abaFechada = (a, agora = new Date()) => !!a.cfg.bloqueado || (!!a.cfg.deadline && agora > a.cfg.deadline);
/** Aba que abre quando o link não diz qual: a primeira que ainda aceita pedidos (se nenhuma aceita, a primeira). */
export const abaPadrao = (agora = new Date()) => (WINTER_VILLAGE_ABAS.find(a => !abaFechada(a, agora)) || WINTER_VILLAGE_ABAS[0]).id;
