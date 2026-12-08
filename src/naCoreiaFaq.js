// FAQ — ANTIGOM Seoul ver. (página /na-coreia).
// Para mexer nos textos é só editar aqui; o layout fica em NaCoreia.jsx / NaCoreia.css.
// Cada pergunta: { p: pergunta, r: [blocos da resposta] }. Um bloco em texto vira um parágrafo; um bloco em lista ([ "a", "b" ]) vira uma lista com marcadores.

import { REGRAS_PS } from "./personalShopDados.js";

const grupo = (id, titulo, perguntas) => ({ id, titulo, perguntas: perguntas.map((q, i) => ({ ...q, id: `${id}-${i + 1}` })) });

export const FAQ_GRUPOS = [
  grupo("sobre", "Sobre o projeto", [
    { p: "O que é a ANTIGOM — Seoul ver.?", r: ["Uma edição especial da antiCEG que busca aproximar nossa comunidade das oportunidades de compras na Coreia do Sul, através de lojas físicas, eventos, pop-ups e experiências presenciais."] },
    { p: "Quais serão as modalidades do projeto?", r: [["Personal Shopper", "Merch & Events", "Claims ao vivo", "Pocamarket", "Seoul Coolhunting"]] },
    { p: "Preciso participar da antiCEG?", r: ["O projeto é destinado à comunidade antiCEG."] },
    { p: "Quais produtos poderei comprar?", r: ["Photocards, álbuns, merchs, skincare, maquiagem, cosméticos, papelaria, acessórios, colecionáveis, produtos exclusivos de eventos e outros itens encontrados durante a viagem."] },
    { p: "Todas as compras serão realizadas presencialmente?", r: ["O foco do projeto são as compras presenciais, mas também poderão ser realizadas compras online, conforme a necessidade e a viabilidade logística."] },
    { p: "Haverá oportunidades de compra todos os dias?", r: ["Não necessariamente. As oportunidades serão divulgadas conforme a disponibilidade e a programação da viagem."] },
    { p: "Onde posso acompanhar as novidades?", r: ["Todas as novidades, oportunidades de compra e informações importantes serão divulgadas no grupo de avisos da comunidade antiCEG e na página ANTIGOM — Seoul ver., dentro do nosso site."] },
  ]),

  grupo("personal-shopper", "Personal Shopper", [
    { p: "O que é o Personal Shopper?", r: ["Um serviço de compras personalizadas na Coreia, através do qual você poderá solicitar produtos específicos de acordo com suas preferências."] },
    { p: "Como faço para solicitar um produto?", r: ["Preencha o formulário de wishlist disponível na página do Personal Shopper, adicionando os produtos que deseja adquirir."] },
    { p: "Qual é o período de envio da wishlist?", r: ["De 15 de dezembro de 2026 a 3 de janeiro de 2027."] },
    { p: "Quando a compra será realizada?", r: [REGRAS_PS.compra] },
    { p: "Enviar minha wishlist garante a compra?", r: ["Não. O envio da wishlist funciona como uma pré-reserva, sujeita à disponibilidade dos produtos e à viabilidade logística. Preencha com responsabilidade, pois suas solicitações serão consideradas no planejamento das compras."] },
    { p: "Preciso pagar para enviar minha wishlist?", r: ["Não. Nenhum pagamento será solicitado durante o preenchimento do formulário."] },
    { p: "Posso solicitar mais de um produto?", r: ["Sim! Você poderá adicionar diferentes produtos, categorias e lojas à sua wishlist."] },
    { p: "Posso solicitar itens com bateria?", r: [REGRAS_PS.bateria] },
    { p: "Quais informações preciso fornecer sobre o produto?", r: ["A imagem de referência é obrigatória. Informações como nome, marca, loja, link, quantidade, versão e detalhes adicionais ajudam na identificação do produto."] },
    { p: "Preciso saber exatamente em qual loja o produto é vendido?", r: ["Não. Entretanto, sempre que possível, informe a loja ou o link de referência. Essas informações facilitam a busca e a organização das compras."] },
    { p: "Onde posso pesquisar os produtos?", r: ["Na página do Personal Shopper, disponibilizamos sugestões de lojas coreanas e links para seus respectivos catálogos. Você também poderá utilizar outras lojas e redes sociais como referência."] },
    { p: "Os preços encontrados nos sites serão os valores finais?", r: ["Não. Os preços encontrados online são referências e podem sofrer alterações. Os valores finais considerarão o preço do produto, a conversão cambial e as taxas aplicáveis."] },
    { p: "Meu pedido pode ter outras taxas?", r: [`Sim. ${REGRAS_PS.taxas}`] },
    { p: "Quando precisarei realizar o pagamento?", r: [REGRAS_PS.pagamento, "O pagamento deverá ser realizado antecipadamente, antes da visita à loja correspondente."] },
    { p: "O pagamento garante a disponibilidade do produto?", r: ["Não. Mesmo após o pagamento, a compra está sujeita à disponibilidade do produto no momento da visita à loja."] },
    { p: "Posso desistir de uma solicitação da wishlist?", r: ["Sim! As desistências poderão ser solicitadas até 2 de janeiro de 2027, desde que o produto ainda não tenha sido adquirido.", "Essa condição é exclusiva do Personal Shopper e não se aplica automaticamente às demais modalidades."] },
    { p: "E se eu já tiver realizado o pagamento e desistir dentro do prazo?", r: ["Caso o produto ainda não tenha sido adquirido, o reembolso será realizado após o retorno da ANTIGOM ao Brasil, em data estipulada e informada pela GOM.", "Caso o produto já tenha sido adquirido, não serão aceitas desistências voluntárias, ressalvados os direitos legais do consumidor."] },
    { p: "O que acontece se o produto estiver esgotado na loja física?", r: ["Sempre que possível, tentaremos realizar a compra online, desde que o prazo de entrega seja compatível com o período de permanência na Coreia."] },
    { p: "E se não for possível comprar o produto presencialmente nem online?", r: ["O valor pago referente ao produto não adquirido será reembolsado após o retorno da ANTIGOM ao Brasil, em data estipulada e informada pela GOM, observados os prazos legais aplicáveis."] },
    { p: "Todas as lojas solicitadas serão visitadas?", r: ["Não necessariamente. As visitas dependerão da localização, disponibilidade e viabilidade logística durante a viagem."] },
    { p: "Posso solicitar produtos de outros artistas além do Stray Kids?", r: ["Sim! O Personal Shopper não é limitado a produtos do Stray Kids ou exclusivamente a itens de K-pop."] },
    { p: "Brindes, promoções e benefícios exclusivos são garantidos?", r: ["Não. A disponibilidade de brindes, promoções e benefícios depende das condições estabelecidas pelas lojas no momento da compra."] },
  ]),

  grupo("merch-events", "Merch & Events", [
    { p: "O que é o Merch & Events?", r: ["Uma modalidade destinada às encomendas antecipadas de merchs e produtos relacionados a shows, eventos, pop-ups e lançamentos específicos na Coreia."] },
    { p: "Quando acontecerão as compras da RUN IT TOUR — SEOUL?", r: ["As compras presenciais estão previstas para os dias 1 e 2 de janeiro de 2027, em Seul."] },
    { p: "Preciso incluir os merchs da RUN IT TOUR na wishlist do Personal Shopper?", r: ["Não. As encomendas da RUN IT TOUR serão organizadas separadamente, através da modalidade Merch & Events."] },
    { p: "Haverá oportunidades de outros eventos e pop-ups?", r: ["Sim! Novas oportunidades poderão ser divulgadas conforme os eventos disponíveis durante a viagem."] },
    { p: "A encomenda antecipada garante o produto?", r: ["Não. As compras estão sujeitas ao estoque, aos limites de aquisição e às condições estabelecidas pelo evento ou pela loja."] },
    { p: "O prazo de desistência do Personal Shopper também se aplica ao Merch & Events?", r: ["Não. Cada modalidade possui suas próprias condições de compra, pagamento e cancelamento, observados os direitos legais do consumidor."] },
    { p: "Onde serão divulgadas as encomendas?", r: ["No grupo de avisos da comunidade antiCEG e na página ANTIGOM — Seoul ver., dentro do nosso site."] },
  ]),

  grupo("claims", "Claims ao vivo", [
    { p: "O que são claims ao vivo?", r: ["São oportunidades espontâneas de compra, divulgadas diretamente durante as visitas da ANTIGOM às lojas na Coreia."] },
    { p: "Como funcionarão os claims ao vivo?", r: ["Ao encontrar produtos interessantes durante a viagem, a ANTIGOM poderá abrir claims para que as joiners aproveitem essas oportunidades."] },
    { p: "Como saberei quando houver um claim ao vivo?", r: ["As oportunidades serão divulgadas no grupo de avisos da comunidade antiCEG e dentro do nosso site."] },
    { p: "Os claims ao vivo terão dias ou horários fixos?", r: ["Não. Os claims acontecerão espontaneamente, conforme a programação da viagem e os produtos encontrados."] },
    { p: "Preciso ter enviado uma wishlist para participar dos claims ao vivo?", r: ["Não. Os claims ao vivo são uma modalidade independente do Personal Shopper."] },
    { p: "Posso solicitar um produto que apareceu anteriormente em um claim?", r: ["A possibilidade de compra dependerá da disponibilidade do produto e da viabilidade de adquiri-lo novamente."] },
    { p: "Os produtos divulgados nos claims estarão garantidos?", r: ["Não. A disponibilidade poderá sofrer alterações até a confirmação da compra."] },
  ]),

  grupo("pocamarket", "Pocamarket", [
    { p: "Como funcionarão as compras do Pocamarket?", r: ["As solicitações serão realizadas através de um formulário exclusivo, no qual você poderá informar os photocards que deseja adquirir. As compras e retiradas serão organizadas conforme a programação dos eventos presenciais."] },
    { p: "Posso solicitar photocards de qualquer vendedor?", r: ["Não. Esta modalidade será destinada aos vendedores participantes dos eventos presenciais do Pocamarket."] },
    { p: "Posso solicitar mais de um photocard?", r: ["Sim! Você poderá incluir diferentes photocards no formulário, respeitando as condições de disponibilidade."] },
    { p: "Posso solicitar photocards de outros artistas?", r: ["Sim! As solicitações não serão limitadas ao Stray Kids, desde que os photocards estejam disponíveis através dos vendedores participantes."] },
    { p: "Enviar uma solicitação garante a compra do photocard?", r: ["Não. As compras estão sujeitas à disponibilidade dos photocards e à participação dos vendedores nos eventos presenciais."] },
    { p: "Quando precisarei realizar o pagamento?", r: ["As orientações e os prazos de pagamento serão informados após a validação das solicitações e a definição da programação de compras."] },
    { p: "Quando acontecerão as compras e retiradas presenciais do Pocamarket?", r: ["As datas serão divulgadas conforme a programação dos eventos e a disponibilidade da ANTIGOM durante a viagem."] },
    { p: "Preciso incluir os photocards do Pocamarket na wishlist do Personal Shopper?", r: ["Não. O Pocamarket terá um formulário exclusivo, separado das solicitações do Personal Shopper."] },
    { p: "Onde posso acompanhar as novidades do Pocamarket?", r: ["No grupo de avisos da comunidade antiCEG e na página ANTIGOM — Seoul ver., dentro do nosso site."] },
  ]),

  grupo("coolhunting", "Seoul Coolhunting", [
    { p: "O que é o Seoul Coolhunting?", r: ["Uma área colaborativa para que nossa comunidade participe das descobertas da ANTIGOM na Coreia.", "Você indica, a gente explora!"] },
    { p: "O que posso indicar?", r: ["Lojas interessantes, pop-ups, tendências, produtos diferentes, achadinhos do TikTok, Instagram e outras descobertas relacionadas à Coreia."] },
    { p: "Como faço para enviar uma indicação?", r: ["Através do formulário exclusivo do Seoul Coolhunting, onde você poderá compartilhar nomes de lojas, localizações, links, imagens e informações sobre suas descobertas."] },
    { p: "Preciso indicar um produto específico?", r: ["Não! Você pode indicar uma loja, uma tendência, um local interessante ou simplesmente algo que gostaria que a ANTIGOM conhecesse."] },
    { p: "Qual é a diferença entre o Coolhunting e o Personal Shopper?", r: ["O Personal Shopper é destinado à pré-reserva de produtos específicos que você deseja comprar.", "O Coolhunting é um espaço de descoberta coletiva, no qual você poderá compartilhar referências e sugestões que poderão se transformar em oportunidades para toda a comunidade."] },
    { p: "Enviar uma indicação garante que a loja será visitada?", r: ["Não. As indicações serão consideradas no planejamento da viagem, conforme a localização, disponibilidade e viabilidade das visitas."] },
    { p: "Enviar uma indicação gera uma reserva ou compromisso de compra?", r: ["Não. O Coolhunting é um espaço colaborativo e o envio de sugestões não gera nenhuma obrigação de compra ou pagamento."] },
    { p: "Uma indicação poderá se transformar em um claim ao vivo?", r: ["Sim! Caso a ANTIGOM encontre produtos interessantes a partir das indicações da comunidade, poderão ser abertas oportunidades de compra."] },
    { p: "Onde posso acompanhar as descobertas do Coolhunting?", r: ["No grupo de avisos da comunidade antiCEG e na página ANTIGOM — Seoul ver., dentro do nosso site."] },
  ]),

  grupo("valores", "Valores, pagamentos e logística", [
    { p: "Haverá taxa de serviço?", r: ["Sim. As modalidades de compra envolvem serviços de busca, aquisição, deslocamento e organização dos produtos na Coreia. As taxas serão informadas antes da confirmação dos pedidos."] },
    { p: "Todas as modalidades terão a mesma taxa?", r: ["Não necessariamente. Os valores e as condições serão informados de acordo com cada modalidade de compra."] },
    { p: "Os produtos serão transportados na mala da ANTIGOM?", r: ["Não há garantia de uma modalidade específica de transporte. A logística será organizada conforme o volume, peso, espaço disponível e demais condições de envio."] },
    { p: "Os produtos estarão livres de taxas de importação?", r: ["Não há garantia de isenção. Eventuais custos de importação serão informados conforme a modalidade de transporte utilizada."] },
    { p: "Quando receberei meus produtos?", r: ["Os prazos dependerão da logística de transporte, chegada ao Brasil, conferência dos produtos e organização dos envios nacionais."] },
    { p: "Quando serão realizados os reembolsos de produtos não adquiridos?", r: ["Os reembolsos serão realizados após o retorno da ANTIGOM ao Brasil, em datas estipuladas e informadas pela GOM, observados os prazos legais aplicáveis."] },
    { p: "Como poderei acompanhar minhas compras?", r: ["As informações sobre solicitações, pagamentos, compras e atualizações serão disponibilizadas no grupo de avisos da comunidade antiCEG e dentro do nosso site."] },
    { p: "A programação da viagem poderá sofrer alterações?", r: ["Sim. Por se tratar de uma viagem, a programação está sujeita a alterações. Eventuais mudanças que impactem as compras serão comunicadas no grupo de avisos da comunidade antiCEG e dentro do nosso site."] },
  ]),
];

/** Texto sem acento e em minúsculas, para a busca. */
export const normalizaBusca = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const textoDaResposta = r => r.map(b => (Array.isArray(b) ? b.join(" ") : b)).join(" ");

// Raiz simples para casar variações ("reembolso" acha "reembolsado", "garante" acha "garantidos"): tira as últimas letras a/e/i/o/s/m de palavras longas.
const raiz = w => { if (w.length < 5) return w; const r = w.replace(/[aeiosm]{1,2}$/, ""); return r.length >= 4 ? r : w; };

/** Perguntas que contêm TODAS as palavras buscadas (sem acento, sem maiúsculas, aceitando variações) na pergunta ou na resposta. Cada item traz o grupo. */
export function buscarNaFaq(busca, grupos = FAQ_GRUPOS) {
  const palavras = normalizaBusca(busca).split(/\s+/).filter(Boolean).map(raiz);
  if (!palavras.length) return [];
  return grupos.flatMap(g => g.perguntas
    .filter(q => { const t = normalizaBusca(`${q.p} ${textoDaResposta(q.r)}`); return palavras.every(w => t.includes(w)); })
    .map(q => ({ ...q, grupoId: g.id, grupoTitulo: g.titulo })));
}
