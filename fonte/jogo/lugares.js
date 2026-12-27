// Pra onde dá pra ir. utm = leste, norte; giro em graus (0 = norte, horário) dps vira radiano no eixo do jogo.
// RNCWEB
const g = (azimute) => Math.PI - (azimute * Math.PI) / 180;
export const INICIO = { nome: 'Praia da Costa', utm: [366320, 7750720], giro: g(200) };

export const LUGARES = [
  { id: 'costa', nome: 'Praia da Costa', cidade: 'Vila Velha', utm: [366320, 7750720], giro: g(200), texto: 'Calçadão, prédio alto e o mar do lado.' },
  { id: 'convento', nome: 'Convento da Penha', cidade: 'Vila Velha', geo: [-20.3303, -40.2872], giro: g(90), texto: 'Desde 1558 olhando a baía lá de cima.' },
  { id: 'itapua', nome: 'Praia de Itapuã', cidade: 'Vila Velha', geo: [-20.3627, -40.2990], giro: g(210), texto: 'Barco de pescador na areia e trânsito na orla.' },
  { id: 'itaparica', nome: 'Itaparica', cidade: 'Vila Velha', geo: [-20.3832, -40.3118], giro: g(205), texto: 'Reta comprida, bom pra esticar a terceira.' },
  { id: 'ponte', nome: 'Terceira Ponte', cidade: 'Vitória', geo: [-20.3128, -40.2934], giro: g(180), texto: '3,3 km por cima da baía, 70 m de altura.' },
  { id: 'camburi', nome: 'Praia de Camburi', cidade: 'Vitória', geo: [-20.2736, -40.2795], giro: g(40), texto: 'Dante Michelini inteira pela frente, com Tubarão no fundo.' },
  { id: 'centro', nome: 'Centro de Vitória', cidade: 'Vitória', geo: [-20.3205, -40.3380], giro: g(80), texto: 'Beira-Mar, porto e ladeira histórica.' },
  { id: 'manguinhos', nome: 'Manguinhos', cidade: 'Serra', geo: [-20.1905, -40.1960], giro: g(20), texto: 'Vila de moqueca e rua de árvore.' },
  { id: 'almeida', nome: 'Nova Almeida', cidade: 'Serra', geo: [-20.0600, -40.1935], giro: g(0), texto: 'Igreja dos Reis Magos no alto do morro.' },
  { id: 'santacruz', nome: 'Santa Cruz', cidade: 'Aracruz', geo: [-19.9560, -40.1520], giro: g(0), texto: 'Foz do Piraquê-Açu, mangue dos dois lados.' },
  { id: 'regencia', nome: 'Regência', cidade: 'Linhares', geo: [-19.6480, -39.8330], giro: g(90), texto: 'Onde o Rio Doce encontra o mar.' },
  { id: 'guriri', nome: 'Guriri', cidade: 'São Mateus', geo: [-18.7370, -39.7470], giro: g(0), texto: 'Ilha de areia, avenida reta e carnaval.' },
  { id: 'itaunas', nome: 'Itaúnas', cidade: 'Conceição da Barra', geo: [-18.4170, -39.7060], giro: g(90), texto: 'Forró, rua de areia e duna de 30 metros.' },
  { id: 'setiba', nome: 'Setiba', cidade: 'Guarapari', geo: [-20.6370, -40.4330], giro: g(200), texto: 'Restinga e curva boa na ES-060.' },
  { id: 'morro', nome: 'Praia do Morro', cidade: 'Guarapari', geo: [-20.6560, -40.4830], giro: g(200), texto: 'Verão lotado, janeiro impossível.' },
  { id: 'meaipe', nome: 'Meaípe', cidade: 'Guarapari', geo: [-20.7380, -40.5400], giro: g(220), texto: 'Areia vermelha e estrada na beira do mar.' },
  { id: 'anchieta', nome: 'Anchieta', cidade: 'Anchieta', geo: [-20.8050, -40.6430], giro: g(200), texto: 'O santuário no morro e o Rio Benevente embaixo.' },
  { id: 'iriri', nome: 'Iriri', cidade: 'Anchieta', geo: [-20.8330, -40.6960], giro: g(220), texto: 'Praia das Areias Negras a dois quarteirões.' },
  { id: 'piuma', nome: 'Orla de Piúma', cidade: 'Piúma', geo: [-20.8425, -40.7265], giro: g(230), texto: 'Cidade das Conchas. Ilha do Gambá na frente, Monte Aghá do lado.' },
  { id: 'agha', nome: 'Monte Aghá', cidade: 'Piúma', geo: [-20.8690, -40.7690], giro: g(230), texto: 'Trezentos e poucos metros de pedra saindo do nada.' },
  { id: 'itaipava', nome: 'Itaipava', cidade: 'Itapemirim', geo: [-20.8920, -40.7750], giro: g(200), texto: 'Maior frota de pesca de atum do estado.' },
  { id: 'marataizes', nome: 'Marataízes', cidade: 'Marataízes', geo: [-21.0400, -40.8260], giro: g(200), texto: 'A pérola do sul, abacaxi e maresia.' },
  { id: 'kennedy', nome: 'Praia das Neves', cidade: 'Presidente Kennedy', geo: [-21.2580, -40.9590], giro: g(200), texto: 'Última praia antes do Rio.' },
];
