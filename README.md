# Fuga 028

Corrida e exploração no litoral capixaba de verdade: 2.203 km² de costa, de Itaúnas a Marataízes, em escala 1:1. O sol, a lua, as estrelas, o tempo e a maré são os de agora no lugar onde vc tá dirigindo.

Roda no navegador, foi pensado primeiro pro celular, funciona sem internet dps de instalado e não usa nenhuma biblioteca em tempo de execução. O motor gráfico, a física, o som e a interface são daqui.

028 é o DDD do sul do estado. A carreira começa em Vila Velha, terra do 027, e termina numa fuga de 35 km pela ES-060 até Piúma.

## Rodar

Precisa de Node 20 ou mais novo.

```bash
npm install
```

```bash
npm run dev
```

Abre em `http://localhost:5128`. Pra testar no celular, usa o endereço de rede que o Vite mostra.

```bash
npm run build
```

O jogo pronto sai em `dist/`. É tudo arquivo estático, então qualquer hospedagem serve. Só precisa de HTTPS pra instalar como aplicativo e usar offline.

## Dirigir

| | Teclado | Celular |
|---|---|---|
| Acelerar e frear | W e S, ou setas | Pedais, ou acelera sozinho nos ajustes |
| Virar | A e D, ou setas | Volante, botões ou inclinar o aparelho |
| Freio de mão | Espaço | Botão do freio de mão |
| Marcha | E sobe, Q desce | Automática. No manual aparecem + e − do lado do freio |
| Buzina | H | Botão da buzina |
| Farol | L, e de noite troca baixo e alto | Acende sozinho qdo escurece |
| Câmera | C | Botão da câmera |
| Olhar em volta | V olha pra trás | Botão do retrovisor, ou arrasta a tela |
| Voltar pra pista | R | Botão que aparece se atolar, capotar ou furar pneu |
| Mapa | M | Botão do mapa, no passeio |
| Foto e rádio | F e N | No menu de pausa |
| Pausa | P ou Esc | Botão |

São cinco câmeras: perto, longe, banco do motorista, capô e para-choque. Controle de videogame funciona direto, sem configurar, e treme junto com o piso.

## O que é real

- **Mapa.** Rua, prédio, praia, ponte e bairro vêm do OpenStreetMap e do Overture. O relevo e a cor do chão vêm do levantamento aéreo do governo do estado, de 5 m e 25 cm. Terceira Ponte, Convento da Penha, Catedral de Vitória, Santuário de Anchieta, Farol de Santa Luzia, Monte Aghá e o porto têm modelo próprio.
- **Fim do mapa.** Onde o levantamento acaba o morro continua no relevo de satélite por mais um quilômetro, com pasto, mata e cerca. A estrada segue até sumir, atrás de uma barreira de pista interditada ou de uma porteira.
- **Céu.** Sol, lua e 4.450 estrelas nas posições calculadas pra data, hora e coordenada, com a fase e a inclinação certas da lua. A atmosfera é simulada: o pôr do sol fica laranja pq a conta dá laranja.
- **Tempo.** Nuvem, chuva, vento, neblina e temperatura chegam do Open-Meteo, com o MET Norway de reserva. Sem internet o jogo monta um tempo provável pra época.
- **Mar.** Altura, direção e período da onda e a maré são os da previsão marinha. A água tem três escalas: a ondulação que vem de fora, a marola do vento e o arrepio que só aparece de perto. Dentro da baía a onda morre, na praia aberta ela quebra e a espuma escorre de volta pela areia.
- **Luz.** Tudo em unidade física, com exposição automática igual câmera. De noite quem ilumina é poste, janela, vitrine e farol, e o asfalto molhado devolve o risco de luz de cada um.
- **Rua.** Faixa, retenção, seta e placa de PARE seguem a esquina de verdade. O asfalto tem remendo, trinca, bueiro, areia soprada da praia e poça que enche conforme chove e seca devagar.
- **Planta.** Folha deixa o sol passar, o miolo da copa fica escuro e o vento mexe tudo. De perto a árvore é malha, de longe vira um cartaz com 8 vistas, e a troca é folha a folha. Flamboyant floresce em dezembro e ipê em agosto.
- **Vida.** Gente na calçada e na praia, com corpo, cabelo e roupa de proporção real, que senta, corre, deita na canga e abre o guarda-chuva se chover. Tem também garça, gaivota e urubu, boi no pasto com cerca que arrebenta. Prédio tem cômodo atrás do vidro, loja tem prateleira e as janelas apagam conforme a madrugada chega.

A coordenada mandada pros serviços de tempo é arredondada em 2 casas e é a do carro no mapa, nunca a do aparelho.

## Modos

**Carreira.** Dezessete provas, da orla de Vila Velha às dunas de Itaúnas: circuito, ponto a ponto e fuga da polícia. Os rivais usam a mesma física do jogador, então eles também aliviam na chuva, na crista e na lombada. Oito carros pra juntar, do Besouro ao Colibri R de 424 km/h.

**Exploração.** O litoral inteiro aberto, com trânsito que respeita sinal, faz fila e manobra em rua sem saída, radar, rota no GPS, 28 conchas escondidas e os lugares que todo capixaba conhece.

## Física

Corpo rígido com seis graus de liberdade a 240 passos por segundo.

- **Pneu.** Curva de Pacejka combinada com relaxamento, cambagem, temperatura de superfície e de miolo, desgaste e aquaplanagem. Guia alta em velocidade fura, e o carro passa a rodar no aro.
- **Tempo.** O asfalto esquenta com o sol e a nuvem que estão lá fora agora e passa de 55 °C num meio-dia de verão: a borracha sente, o ar quente tira uns cavalos do motor e aparece miragem no fim da reta. A primeira chuva sobe o óleo da pista e escorrega mais que a pista lavada.
- **Carro.** Suspensão por roda com mergulho e rolagem, eixo que esterça um pouco sozinho qdo o carro deita, barra estabilizadora, câmbio, embreagem, semi-eixo que torce, diferencial autoblocante, turbo com atraso. Roda girando é giroscópio: no ar, acelerar levanta o bico e frear afunda. Freio cansa, e o de lona some dps de atravessar água. ABS, tração e estabilidade são de verdade e dá pra desligar um por um.
- **Ar.** Vácuo atrás do rival, ar sujo na curva, vento lateral na ponte e o empurrão de quem passa do lado de ônibus.
- **Chão.** Buraco, poça, barro e areia são sentidos no msm lugar onde são desenhados. Areia fofa afunda, água segura, e o carro boia mal.
- **Batida.** Lataria amassa e risca onde pegou, farol quebra, radiador solta vapor. Placa, cone, cerca, cadeira e guarda-sol saem voando com o peso que têm. Boi não sai voando.

Os números de 0 a 100, máxima e freada da garagem são medidos em pista pelo `ferramentas/medir.mjs`, não copiados de folheto.

## Desempenho

São quatro níveis, de Leve a Ultra. O jogo escolhe pelo aparelho e ajusta a resolução sozinho pra segurar os quadros.

| | Leve | Médio | Alto |
|---|---|---|---|
| Triângulos por quadro, em mil | 250 a 370 | 420 a 600 | 520 a 770 |

Até o menu abrir descem 2,5 MB no Leve e 4 MB no Médio, com 276 kB de código. O resto chega com o jogo já andando. Num aparelho 4 vezes mais lento que o de teste e internet de 12 Mb/s, o menu leva uns 7 segundos e já responde ao toque. Céu, mata de longe e programas da placa de vídeo terminam de esquentar por trás dele, um de cada vez. Da segunda vez em diante abre sem internet. O mapa chega em blocos de 1 km com uns 25 kB cada, montados fora da linha principal. Quem quiser o estado inteiro no bolso baixa os 73 MB nos ajustes e joga sem sinal.

## Pastas

```
fonte/
  base/        matemática e projeção
  motor/       WebGL2: programas, sombra, reflexo, qualidade
  glsl/        shaders
  ceu/         atmosfera, astros, tempo
  mundo/       relevo, ruas, prédios, plantas, mar, marcos, gente, bicho
  carros/      catálogo, modelos, pintura, cabine
  fisica/      carro, pneu, batida, coisa que sai voando
  entrada/     teclado, toque, controle
  jogo/        modos, câmera, trânsito, pilotos, progresso
  som/         motor, ambiente, rádio
  interface/   telas, painel, mapa, toque
ferramentas/   geram mapa, modelo, textura e ícone
publico/       tudo que o jogo baixa
testes/        astronomia, física e lugares
```

## Testar

```bash
npm test
```

O ensaio geral corre as provas sem tela, com a física e as ruas de verdade, e aponta onde os pilotos entalam ou batem:

```bash
node ferramentas/ensaio.mjs
```

Dá pra escolher prova, carro e chuva em milímetros por hora:

```bash
CARRO=colibri CHUVA=22 node ferramentas/ensaio.mjs ponte ilha
```

## Refazer o mapa

Só é preciso pra atualizar os dados. Pede Python 3.12 com numpy, scipy, shapely, pyproj, rasterio, osmium, duckdb e pillow, uns 15 GB livres e paciência. A ordem importa. Baixa antes o extrato do Espírito Santo em `download.openstreetmap.fr`, e roda de dentro de `ferramentas/mapa`:

```bash
python abertos.py 2026-12-16.0 && python extrair_osm.py espirito-santo-latest.osm.pbf && python blocos.py && python baixar.py && python relevo.py
```

```bash
python vias.py && python pegadas.py ../../.cache-mapa/predios.duckdb && python gerar.py && python pontes.py && python terraplenagem.py && python costura.py
```

```bash
python marcos.py && python atlas.py && python abrigo.py && node silhueta.mjs && node circuitos.mjs && node conchas.mjs
```

`terraplenagem.py` alisa o relevo que o `gerar.py` acabou de fazer, então roda uma vez só por geração. `costura.py` fecha o degrau que sobra na divisa de dois blocos e pode repetir à vontade. Pra mexer em uma parte sem refazer tudo:

| Comando | Refaz |
|---|---|
| `python vias.py --cidade` | Quais ruas contam como cidade: calçada, poste e faixa |
| `python vias.py --respiro` | Canteiro entre as pistas de avenida |
| `python gerar.py --ruas` | Ruas, esquinas e guias dos blocos prontos |
| `python gerar.py --mangue` ou `--mato` | Mangue ou mata |
| `python gerar.py --foto` | Cor do chão, onde faltava foto aérea |
| `python marcos.py --barcos` | Barcos e navios |

Mudou rua? Roda `node ferramentas/mapa/circuitos.mjs` da raiz, que ele traça as provas de novo.

## Refazer carro, planta, gente e boi

```bash
node ferramentas/modelos/gado.mjs
```

O gado é esculpido por código, não precisa de arquivo nenhum. Gente, carro e folhagem partem dos modelos dos créditos, que não vão no repositório.

Gente sai em três passos: vestir, juntar as texturas e reduzir a malha em três níveis.

```bash
python ferramentas/modelos/povo.py pecas/ cru/
```

```bash
python ferramentas/modelos/povo.py pecas/ cru/ pacote publico/tex/gente.bin
```

```bash
node ferramentas/modelos/povo.mjs cru/ publico/modelos/gente.bin
```

Carro:

```bash
node ferramentas/modelos/carros.mjs pasta-dos-glb besouro
```

`SO=cabine` refaz só o interior. As duas usam `python3` com pillow, ou o que estiver em `PYTHON`.

O nível Leve baixa texturas com metade do lado, tiradas das normais:

```bash
python ferramentas/texturas/encolher.py publico/tex/detalhes.bin publico/tex/detalhes_leve.bin 58
```

## Créditos

Jogo, motor, física e arte: RNCWEB.

| O quê | De quem | Licença |
|---|---|---|
| Ruas, costa, bairros | Colaboradores do OpenStreetMap | ODbL 1.0 |
| Contorno de prédio | Overture Maps, Google Open Buildings, Microsoft | ODbL 1.0 e CC BY 4.0 |
| Altura de prédio | Google Open Buildings 2.5D Temporal | CC BY 4.0 |
| Relevo e foto aérea do ES | GEOBASES, IEMA, Governo do Espírito Santo | Uso público com citação |
| Relevo do horizonte | Copernicus GLO-90, DLR e Airbus, ESA | Licença Copernicus DEM |
| Uso do solo | ESA WorldCover 2021 | CC BY 4.0 |
| Municípios | IBGE | Dado público |
| Tempo, onda e maré | Open-Meteo, MET Norway, Copernicus Marine | CC BY 4.0 |
| Lua | NASA, Lunar Reconnaissance Orbiter | Domínio público |
| Estrelas | Yale Bright Star Catalogue | Domínio público |
| Corpo, roupa e cabelo das pessoas | MakeHuman e MPFB2 | CC0 |
| Texturas e folhagem | Poly Haven, ambientCG | CC0 |
| Letra | Overpass, Red Hat | OFL 1.1 |

Os carros saíram de modelos em CC BY 4.0, todos adaptados: Khronos Group (base do Aghá GT), Ezequiel.Bohemio (Moreno RS), Laerte.Hubaleque (Maré), soujagah (Besouro), RoxanneWolf27 (Colibri R), DanielZhabotinsky (Itaúnas 4x4), SimonStrikesBack (Canela V8), B.M.A (Milzinho), razor24 (Tucano e Sertão) e own.guest (Busão).

As marcas, os nomes dos carros e os pilotos são inventados. As ruas não: dirija assim só aqui dentro.

<!-- RNCWEB -->
