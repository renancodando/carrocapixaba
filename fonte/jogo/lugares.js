// Pra onde dá pra ir. utm = leste, norte; giro em graus (0 = norte, horário) dps vira radiano no eixo do jogo.
// RNCWEB
const g = (azimute) => Math.PI - (azimute * Math.PI) / 180;
export const INICIO = { nome: 'Praia da Costa', utm: [366216, 7750763], giro: g(30) };

export const LUGARES = [
  { id: 'costa', nome: 'Praia da Costa', cidade: 'Vila Velha', utm: [366216, 7750763], giro: g(30), texto: 'Calçadão, prédio alto e o mar do lado.' },
  { id: 'convento', nome: 'Convento da Penha', cidade: 'Vila Velha', utm: [365537, 7750193], giro: g(9), texto: 'Desde 1558 olhando a baía lá de cima.' },
  { id: 'itapua', nome: 'Praia de Itapuã', cidade: 'Vila Velha', utm: [364539, 7747735], giro: g(219), texto: 'Barco de pescador na areia e trânsito na orla.' },
  { id: 'itaparica', nome: 'Itaparica', cidade: 'Vila Velha', utm: [363104, 7745567], giro: g(206), texto: 'Reta comprida, bom pra esticar a terceira.' },
  { id: 'ponte', nome: 'Terceira Ponte', cidade: 'Vitória', utm: [365060, 7753360], giro: g(112), texto: '3,3 km por cima da baía, 70 m de altura.' },
  { id: 'camburi', nome: 'Praia de Camburi', cidade: 'Vitória', utm: [366330, 7757781], giro: g(48), texto: 'Dante Michelini inteira pela frente, com Tubarão no fundo.' },
  { id: 'centro', nome: 'Centro de Vitória', cidade: 'Vitória', utm: [360702, 7752387], giro: g(84), texto: 'Beira-Mar, porto e ladeira histórica.' },
  { id: 'manguinhos', nome: 'Manguinhos', cidade: 'Serra', utm: [375335, 7766894], giro: g(19), texto: 'Vila de moqueca e rua de árvore.' },
  { id: 'almeida', nome: 'Nova Almeida', cidade: 'Serra', utm: [375453, 7781401], giro: g(327), texto: 'Igreja dos Reis Magos no alto do morro.' },
  { id: 'santacruz', nome: 'Santa Cruz', cidade: 'Aracruz', utm: [377976, 7792906], giro: g(344), texto: 'Foz do Piraquê-Açu, mangue dos dois lados.' },
  { id: 'regencia', nome: 'Regência', cidade: 'Linhares', utm: [412659, 7827026], giro: g(87), texto: 'Onde o Rio Doce encontra o mar.' },
  { id: 'guriri', nome: 'Guriri', cidade: 'São Mateus', utm: [421219, 7928126], giro: g(2), texto: 'Ilha de areia, avenida reta e carnaval.' },
  { id: 'itaunas', nome: 'Itaúnas', cidade: 'Conceição da Barra', utm: [425468, 7963492], giro: g(38), texto: 'Forró, rua de areia e duna de 30 metros.' },
  { id: 'setiba', nome: 'Setiba', cidade: 'Guarapari', utm: [350518, 7717567], giro: g(312), texto: 'Restinga e curva boa na ES-060.' },
  { id: 'morro', nome: 'Praia do Morro', cidade: 'Guarapari', utm: [345405, 7715590], giro: g(77), texto: 'Verão lotado, janeiro impossível.' },
  { id: 'meaipe', nome: 'Meaípe', cidade: 'Guarapari', utm: [339438, 7706180], giro: g(240), texto: 'Areia vermelha e estrada na beira do mar.' },
  { id: 'anchieta', nome: 'Anchieta', cidade: 'Anchieta', utm: [327548, 7698341], giro: g(45), texto: 'O santuário no morro e o Rio Benevente embaixo.' },
  { id: 'iriri', nome: 'Iriri', cidade: 'Anchieta', utm: [323465, 7695487], giro: g(70), texto: 'Praia das Areias Negras a dois quarteirões.' },
  { id: 'piuma', nome: 'Orla de Piúma', cidade: 'Piúma', utm: [320044, 7694345], giro: g(248), texto: 'Cidade das Conchas. Ilha do Gambá na frente, Monte Aghá do lado.' },
  { id: 'agha', nome: 'Monte Aghá', cidade: 'Piúma', utm: [317438, 7692616], giro: g(222), texto: 'Trezentos e poucos metros de pedra saindo do nada.' },
  { id: 'itaipava', nome: 'Itaipava', cidade: 'Itapemirim', utm: [315513, 7688830], giro: g(122), texto: 'Maior frota de pesca de atum do estado.' },
  { id: 'marataizes', nome: 'Marataízes', cidade: 'Marataízes', utm: [310718, 7672421], giro: g(212), texto: 'A pérola do sul, abacaxi e maresia.' },
  { id: 'kennedy', nome: 'Praia das Neves', cidade: 'Presidente Kennedy', utm: [296510, 7648081], giro: g(191), texto: 'Última praia antes do Rio.' },
];
