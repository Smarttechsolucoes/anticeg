// AntiBesties escondida: enquanto ANTIBESTIES_SO_ADMIN for true, só a administração abre /antibesties (e os links das publicações), e SÓ pelo endereço: a aba não aparece em menu nenhum, nem para a administração.
// Quem não é da administração é mandada para o início do site, sem ver nome, título, "em breve" nem pedido de login com o nome da área.
// Para reabrir: (1) no banco, Moderação > acesso "Todas" (ou "Grupo") e (2) trocar a linha abaixo por `= false` (nos testes de navegador, VITE_ANTIBESTIES_ABERTA=true libera sem mexer aqui). Com `false` a aba volta sozinha nos menus.
// É um bloqueio de tela, não uma barreira de segurança: a trava de verdade é a do banco (ab_pode_entrar), que continua valendo.
export const ANTIBESTIES_SO_ADMIN = import.meta.env?.VITE_ANTIBESTIES_ABERTA !== "true";

/** A área aparece para esta pessoa? Administração sempre; as demais só com o bloqueio desligado. */
export const antiBestiesVisivel = (ehAdmin, soAdmin = ANTIBESTIES_SO_ADMIN) => !!ehAdmin || !soAdmin;

/** A aba entra nos menus? Só com a área aberta para todas: enquanto está só da administração, ninguém vê a aba (a administração entra pelo endereço). */
export const antiBestiesNaAba = (soAdmin = ANTIBESTIES_SO_ADMIN) => !soAdmin;
