// Percursos das corridas. Cada ponto é [leste, norte] em UTM 24S; o circuitos.mjs acha o caminho pelas ruas de vdd.
// pede: qtas estrelas (pódios) pra liberar. transito: 0 rua fechada, 1 trânsito normal. RNCWEB
export const SERIES = [
  { id: 'gv', nome: 'Grande Vitória', ddd: '027' },
  { id: 'norte', nome: 'Litoral Norte', ddd: '027' },
  { id: 'sul', nome: 'Litoral Sul', ddd: '028' },
];

export const PERCURSOS = [
  { id: 'orla', serie: 'gv', nome: 'Orla de Vila Velha', cidade: 'Vila Velha', texto: 'De Itaparica até a Praia da Costa com o mar na direita o tempo todo.', classe: 'D', pede: 0, premio: 1800, transito: 0.25, rivais: 5,
    rumo: 30, prefere: 'j.lio de souza|gil veloso', evita: 's.o paulo', pontos: [[363150, 7745300, { rua: 'j.lio de souza', r: 90 }], [363820, 7746500, { r: 60 }], [364330, 7747550, { rua: 'j.lio de souza' }], [365050, 7748300, { r: 60 }], [365990, 7749300, { r: 40 }], [366320, 7750720, { rua: 'gil veloso' }], [366900, 7751330]] },
  { id: 'moreno', serie: 'gv', nome: 'Circuito do Moreno', cidade: 'Vila Velha', texto: 'Sobe pela praia, contorna o pé do Morro do Moreno e desce a Hugo Musso colado nos prédios.', classe: 'D', pede: 1, premio: 2600, transito: 0, rivais: 5, voltas: 2,
    rumo: 10, pontos: [[365960, 7749900, { rua: 'gil veloso' }], [366320, 7750720, { rua: 'gil veloso' }], [367034, 7751513, { rua: 'roubach', r: 40 }], [366938, 7751550, { rua: 'bacelar', r: 30 }], [366810, 7751440, { rua: 'ruy' }], [366500, 7751480, { rua: 'da mota' }], [366080, 7751200], [365900, 7750300, { rua: 'hugo musso' }], [365750, 7748900, { rua: 'hugo musso' }]] },
  { id: 'camburi', serie: 'gv', nome: 'Camburi', cidade: 'Vitória', texto: 'Dante Michelini, ida e volta. Reta larga, freada forte no retorno e Tubarão aceso no fundo.', classe: 'C', pede: 3, premio: 4200, transito: 0, rivais: 6, voltas: 2,
    rumo: 50, pontos: [[366400, 7757850, { rua: 'michelini', r: 60 }], [367900, 7758640, { rua: 'michelini', r: 60 }], [365250, 7756350, { rua: 'michelini', r: 90 }]] },
  { id: 'ponte', serie: 'gv', nome: 'Terceira Ponte', cidade: 'Vila Velha e Vitória', texto: 'Da Lindenberg até Camburi, com a baía setenta metros embaixo do pneu e o Convento olhando.', classe: 'B', pede: 8, premio: 7000, transito: 0.35, rivais: 5,
    rumo: 50, pontos: [[361900, 7749190, { rua: 'carlos lind', r: 100 }], [366050, 7751900, { rua: 'darcy' }], [365130, 7754900, { rua: 'saturnino de brito' }], [365700, 7757300, { rua: 'michelini' }]] },
  { id: 'ilha', serie: 'gv', nome: 'Volta da Ilha', cidade: 'Vitória', texto: 'Beira-Mar, Centro, Santo Antônio, Serafim Derenzi inteira e Reta da Penha. A ilha toda numa volta só.', classe: 'B', pede: 14, premio: 11000, transito: 0.3, rivais: 5, voltas: 1,
    rumo: 260, prefere: 'mascarenhas|derenz|marupe|senhora da penha', pontos: [[363300, 7752760, { rua: 'mascarenhas', r: 60 }], [361500, 7752450, { r: 90 }], [360200, 7752330, { r: 70 }], [358850, 7753000, { r: 80 }], [359070, 7754720], [360500, 7756400, { r: 90 }], [362080, 7757900], [362850, 7755700, { r: 80 }], [363600, 7755700, { r: 90 }], [364250, 7755250, { rua: 'senhora da penha', r: 80 }], [364600, 7753000, { r: 90 }]] },
  { id: 'fugacosta', serie: 'gv', nome: 'Fuga da Praia da Costa', cidade: 'Vila Velha', texto: 'Alguém ligou pro 190. Sai pela orla e pega a Rodovia do Sol antes que fechem tudo.', classe: 'C', pede: 5, premio: 6000, transito: 0.7, fuga: 3,
    rumo: 10, prefere: 'hugo musso|j.lio de souza', pontos: [[366000, 7749700, { rua: 'gil veloso' }], [366320, 7750700, { rua: 'gil veloso' }], [365950, 7750300, { rua: 'hugo musso', r: 80 }], [363900, 7746700, { r: 80 }], [362552, 7744434, { r: 40 }]] },
  { id: 'fugacentro', serie: 'gv', nome: 'Fuga do Centro', cidade: 'Vitória', texto: 'Da Beira-Mar até o fim de Camburi, no trânsito de verdade, com sirene no retrovisor.', classe: 'B', pede: 12, premio: 9000, transito: 1, fuga: 4,
    rumo: 80, pontos: [[360700, 7752400, { rua: 'mascarenhas' }], [364000, 7753070], [365130, 7754900, { rua: 'saturnino de brito' }], [367500, 7758500, { rua: 'michelini' }]] },

  { id: 'jacaraipe', serie: 'norte', nome: 'Jacaraípe', cidade: 'Serra', texto: 'Abido Saadi de ponta a ponta, da saída de Nova Almeida até a chegada em Manguinhos.', classe: 'C', pede: 4, premio: 4800, transito: 0.35, rivais: 5,
    rumo: 180, pontos: [[376950, 7779000, { r: 120 }], [376250, 7773000, { r: 80 }], [375980, 7770600, { r: 80 }], [375500, 7768000, { r: 120 }]] },
  { id: 'regencia', serie: 'norte', nome: 'Foz do Rio Doce', cidade: 'Linhares', texto: 'Asfalto que acaba do nada, estrada de terra e a chegada na beira do rio em Regência.', classe: 'C', pede: 6, premio: 5200, transito: 0.1, rivais: 5, terra: true,
    rumo: 60, pontos: [[407600, 7825000, { r: 300 }], [412300, 7827000, { r: 150 }], [413300, 7827060, { r: 90 }]] },
  { id: 'guriri', serie: 'norte', nome: 'Guriri', cidade: 'São Mateus', texto: 'Quatro retas, quatro esquinas e areia no asfalto. Quem freia no escuro perde.', classe: 'C', pede: 9, premio: 5600, transito: 0, rivais: 6, voltas: 2, terra: true,
    rumo: 0, pontos: [[421150, 7926700, { rua: 'oceano atl' }], [421200, 7928300, { rua: 'oceano atl' }], [420780, 7927600, { rua: 'damiani' }], [420740, 7925800, { rua: 'damiani' }]] },
  { id: 'itaunas', serie: 'norte', nome: 'Dunas de Itaúnas', cidade: 'Conceição da Barra', texto: 'Asfalto até a vila, dps é terra batida com a duna do lado. Vai de tração nas quatro.', classe: 'C', pede: 11, premio: 6400, transito: 0.1, rivais: 5, terra: true,
    pontos: [[422020, 7960320, { r: 90 }], [425000, 7963100, { rua: 'baz.lio' }], [426000, 7964300, { r: 200 }], [424950, 7965300, { r: 200 }]] },

  { id: 'piuma', serie: 'sul', nome: 'Circuito das Conchas', cidade: 'Piúma', texto: 'Beira-mar, miolo da cidade e Guido Brunini. Ilha do Gambá de um lado, Aghá no horizonte.', classe: 'D', pede: 2, premio: 3200, transito: 0, rivais: 5, voltas: 2,
    rumo: 70, pontos: [[319000, 7694000, { rua: 'beira mar' }], [320130, 7694390], [320060, 7694680, { r: 60 }], [319300, 7694640, { rua: 'metri' }], [318200, 7693700, { rua: 'guido' }], [317980, 7693100, { r: 60 }]] },
  { id: 'agha', serie: 'sul', nome: 'Monte Aghá', cidade: 'Piúma e Itapemirim', texto: 'Sai de Piúma, passa no pé da pedra e desce em Itaipava, no meio dos barcos de atum.', classe: 'C', pede: 5, premio: 5400, transito: 0.3, rivais: 5,
    rumo: 200, pontos: [[320280, 7694500, { r: 60 }], [318000, 7693350, { rua: 'guido' }], [316650, 7691000, { r: 90 }], [316300, 7689400, { r: 90 }], [315300, 7688750, { rua: 'itapemirim' }], [314600, 7687000, { r: 60 }]] },
  { id: 'marataizes', serie: 'sul', nome: 'Pérola do Sul', cidade: 'Marataízes', texto: 'Da Barra do Itapemirim até o centro velho, com paralelepípedo e bloquete no caminho.', classe: 'C', pede: 7, premio: 5200, transito: 0.25, rivais: 5,
    rumo: 200, evita: 'domingos$', pontos: [[311700, 7675300, { rua: 'sim.o soares', r: 80 }], [311000, 7673000, { rua: 'rangel', r: 90 }], [310000, 7671000, { r: 200 }], [309000, 7668700, { r: 200 }]] },
  { id: 'morro', serie: 'sul', nome: 'Praia do Morro', cidade: 'Guarapari', texto: 'Quarteirão comprido de frente pro mar. Em janeiro isso aqui não anda, hoje anda.', classe: 'B', pede: 10, premio: 6800, transito: 0, rivais: 6, voltas: 2,
    rumo: 60, pontos: [[344700, 7715080, { rua: 'beira mar', r: 80 }], [345640, 7715790, { rua: 'naco', r: 60 }], [345100, 7715720, { rua: 'copacabana', r: 100 }], [344350, 7715370, { rua: 'sobreiro', r: 80 }], [344090, 7715000, { rua: 'passos', r: 80 }]] },
  { id: 'rodosol', serie: 'sul', nome: 'Rodovia do Sol', cidade: 'Vila Velha e Guarapari', texto: 'Da Ponta da Fruta até Setiba, pista dupla cortando a restinga. É pé embaixo.', classe: 'A', pede: 16, premio: 14000, transito: 0.45, rivais: 5,
    rumo: 200, pontos: [[357800, 7732300, { r: 90 }], [353330, 7725800, { r: 80 }], [351290, 7720800, { r: 80 }], [350239, 7719278, { r: 120 }]] },
  { id: 'fuga028', serie: 'sul', nome: 'Fuga 028', cidade: 'Guarapari a Piúma', texto: 'Trinta e cinco quilômetros de ES-060. Meaípe, Ubu, Anchieta, Iriri. Chegou em Piúma, acabou.', classe: 'A', pede: 20, premio: 40000, transito: 0.7, fuga: 6,
    rumo: 220, evita: 'la paloma', pontos: [[343000, 7712000, { r: 80 }], [338600, 7705900, { r: 120 }], [335500, 7700300, { r: 150 }], [332300, 7698400, { r: 150 }], [331000, 7696640, { r: 120 }], [327000, 7698400, { r: 200 }], [322600, 7695500, { r: 200 }], [320250, 7695050, { r: 80 }], [319500, 7694200, { rua: 'beira mar', r: 60 }]] },
];
