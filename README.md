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
| Acelerar e frear | W e S, ou setas | Pedais |
| Virar | A e D, ou setas | Volante, botões ou inclinar o aparelho |
| Freio de mão | Espaço | Botão com o P |
| Marcha | E sobe, Q desce | Automática, ou manual nos ajustes |
| Buzina e farol | H e L | Botões |
| Câmera, olhar pra trás | C e V | Botão, arrastar a tela |
| Voltar pra pista | R | Aparece quando atola |
| Mapa, foto, rádio | M, F e N | Botões |
| Pausa | P ou Esc | Botão |

Controle de videogame funciona direto, sem configurar.

## O que é real

- **Mapa.** Rua, prédio, praia, ponte e bairro vêm do OpenStreetMap e do Overture. O relevo e a cor do chão vêm do levantamento aéreo do governo do estado, de 5 m e 25 cm. Terceira Ponte, Convento da Penha, Farol de Santa Luzia, Monte Aghá e o porto têm modelo próprio.
- **Céu.** Sol, lua e 4.450 estrelas nas posições calculadas pra data, hora e coordenada, com a fase e a inclinação certas da lua. A atmosfera é simulada: o pôr do sol fica laranja pq a conta dá laranja.
- **Tempo.** Nuvem, chuva, vento, neblina e temperatura chegam do Open-Meteo, com o MET Norway de reserva. Sem internet o jogo monta um tempo provável pra época.
- **Mar.** Altura, direção e período da onda e a maré são os da previsão marinha. Dentro da baía a onda morre, na praia aberta ela quebra.
- **Luz.** Tudo em unidade física, com exposição automática igual câmera. De noite quem ilumina é poste, janela e farol.

A coordenada mandada pros serviços de tempo é arredondada em 2 casas e é a do carro no mapa, nunca a do aparelho.

## Modos

**Carreira.** Dezessete provas, da orla de Vila Velha às dunas de Itaúnas: circuito, ponto a ponto e fuga da polícia. Os rivais usam a mesma física do jogador.

**Exploração.** O litoral inteiro aberto, com trânsito, radar, rota no GPS, 28 conchas escondidas e os lugares que todo capixaba conhece.

## Física

Corpo rígido com seis graus de liberdade a 240 passos por segundo. Pneu com curva de Pacejka combinada, temperatura de superfície e de miolo, desgaste e aquaplanagem. Motor com curva de torque, embreagem, câmbio e diferencial. Suspensão por roda, barra estabilizadora, transferência de peso, vácuo, vento lateral, areia fofa que afunda e carro que boia mal.

Os números de 0 a 100, máxima e freada da garagem são medidos em pista pelo `ferramentas/medir.mjs`, não copiados de folheto.

## Desempenho

São quatro níveis, de Leve a Ultra. O jogo escolhe pelo aparelho e ajusta a resolução sozinho pra segurar os quadros. O mapa chega em blocos de 1 km com uns 25 kB cada, montados fora da linha principal.

## Pastas

```
fonte/
  base/        matemática e projeção
  motor/       WebGL2: programas, sombra, reflexo, qualidade
  glsl/        shaders
  ceu/         atmosfera, astros, tempo
  mundo/       relevo, ruas, prédios, plantas, mar, marcos
  carros/      catálogo, modelos, pintura
  fisica/      carro, pneu, batida
  jogo/        modos, câmera, trânsito, pilotos, progresso
  som/         motor, ambiente, rádio
  interface/   telas, painel, mapa, toque
ferramentas/   geram mapa, modelo, textura e ícone
publico/       tudo que o jogo baixa
testes/        astronomia e física
```

## Testar

```bash
npm test
```

O ensaio geral corre as provas sem tela, com a física e as ruas de verdade, e aponta onde os pilotos entalam ou batem:

```bash
node ferramentas/ensaio.mjs
```

## Refazer o mapa

Só é preciso pra atualizar os dados. Pede Python 3.12 com numpy, scipy, shapely, pyproj, rasterio, osmium, duckdb e pillow, uns 15 GB livres e paciência. A ordem importa. Baixa antes o extrato do Espírito Santo em `download.openstreetmap.fr`, e roda de dentro de `ferramentas/mapa`:

```bash
python abertos.py 2026-12-16.0 && python extrair_osm.py espirito-santo-latest.osm.pbf && python blocos.py && python baixar.py && python relevo.py
```

```bash
python vias.py && python pegadas.py ../../.cache-mapa/predios.duckdb && python gerar.py && python pontes.py && python terraplenagem.py
```

```bash
python marcos.py && python atlas.py && python abrigo.py && node silhueta.mjs && node circuitos.mjs && node conchas.mjs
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
| Texturas e folhagem | Poly Haven, ambientCG | CC0 |
| Letra | Overpass, Red Hat | OFL 1.1 |

Os carros saíram de modelos em CC BY 4.0, todos adaptados: Khronos Group (base do Aghá GT), Ezequiel.Bohemio (Moreno RS), Laerte.Hubaleque (Maré), soujagah (Besouro), RoxanneWolf27 (Colibri R), DanielZhabotinsky (Itaúnas 4x4), SimonStrikesBack (Canela V8), B.M.A (Milzinho), razor24 (Tucano e Sertão) e own.guest (Busão).

As marcas, os nomes dos carros e os pilotos são inventados. As ruas não: dirija assim só aqui dentro.

<!-- RNCWEB -->
