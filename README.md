# CG-Game — Projeto de Computação Gráfica

Jogo 3D de sobrevivência desenvolvido para a disciplina de **Computação Gráfica do curso de Ciência da Computação da UNIFESP**, utilizando JavaScript, Three.js e WebGL.

## Jogar

**[Acessar o jogo pelo GitHub Pages](https://marcosueda42.github.io/CG-Game/)**

O jogo pode ser executado diretamente pelo navegador, sem necessidade de instalação.

## Equipe

**Docente**

- Ana Luisa Dine Martins Lemos

**Alunos**

- Davi Torres
- Erik dos Santos Reis
- Felipe Tashiro
- Guilherme Samuel dos Santos
- Marcos Ueda

## Sobre o jogo

O projeto consiste em um jogo 3D de sobrevivência e combate em arena, inspirado no gênero Bullet Heaven, com elementos de progressão de personagem e dificuldade crescente.

O jogador controla um guerreiro que deve sobreviver pelo maior tempo possível enquanto enfrenta hordas de inimigos em uma arena medieval.

Ao derrotar inimigos, o jogador recebe pontos, experiência e pode obter power-ups. A experiência permite evoluir atributos do personagem.

A dificuldade aumenta conforme os rounds avançam, exigindo que o jogador utilize estrategicamente seus ataques, defesa, movimentação e recursos.

## Controles

| Comando | Ação |
|---|---|
| W, A, S, D | Movimentação do personagem |
| Mouse 1 | Ataque corpo a corpo |
| Mouse 2 | Defender com o escudo |
| Shift | Correr |
| Scroll | Ajustar o zoom da câmera |
| Q / E | Rotacionar a câmera |
| C | Alternar entre os modos de câmera |
| T (segurar) | Ativar o Debug Mode |
| Esc | Pausar o jogo |

## Mecânicas de jogabilidade

### Personagem

O jogador possui um personagem 3D animado com diferentes estados de movimentação e combate.

Entre suas funcionalidades estão:

- Movimentação e corrida;
- Sistema de vida e stamina;
- Combo de ataques com espada;
- Defesa direcional com escudo;
- Consumo e regeneração de stamina;
- Animações de ataque, defesa, movimentação, dano e morte;
- Direcionamento dos ataques com base na câmera;
- Colisão com obstáculos e paredes da arena.

### Inimigos

O jogo possui dois tipos principais de inimigos, com comportamentos e características distintas.

#### Mago

Inimigo especializado em ataques à distância.

- Persegue o jogador até alcançar uma distância adequada de ataque;
- Dispara projéteis mágicos;
- Possui animações de movimentação, ataque, dano e morte;

#### Orc (Tank)

Inimigo mais resistente, especializado em combate corpo a corpo.

- Persegue o jogador;
- Possui maior quantidade de vida;
- Apresenta uma preparação visual antes de atacar;
- Possui superarmadura durante a preparação de ataque;
- Apresenta um efeito visual de fúria;

### Sistema de combate

O combate utiliza hitboxes para detectar interseções entre ataques, personagens, escudos e projéteis.

### Sistema de experiência e evolução

Ao derrotar inimigos, o jogador recebe experiência (XP), independentemente da pontuação.

Ao subir de nível, a partida é temporariamente interrompida para que o jogador escolha um atributo a evoluir.

| Atributo | Incremento por nível |
|---|---:|
| Vida máxima | +15 HP |
| Stamina máxima | +12 |
| Dano | +3% |
| Velocidade de ataque | +4% |
| Velocidade de movimento | +5% |

Cada atributo possui até 20 níveis de evolução, permitindo alcançar o nível 100 do personagem.

### Power-ups

Inimigos derrotados podem deixar itens coletáveis na arena.

#### Health Power-Up

Poção vermelha responsável por recuperar parte da vida do jogador.

#### Strength Power-Up

Poção azul responsável por aumentar temporariamente o dano causado pelo jogador.

### Sistema de rounds

A partida possui rounds progressivos que aumentam a dificuldade conforme o tempo de sobrevivência.

A cada round:

- A quantidade máxima de inimigos simultâneos aumenta;
- Os intervalos de geração de inimigos são reduzidos, respeitando limites mínimos;

A partida começa com um limite de 3 inimigos simultâneos, aumentando gradualmente até 10.

#### FINAL ROUND

A partir desse momento, a dificuldade continua aumentando indefinidamente através da evolução dos atributos dos novos inimigos.

A cada 30 segundos:

- A vida máxima dos novos inimigos aumenta em 20% do valor base;
- O dano dos novos inimigos aumenta em 10% do valor base.

Os inimigos que já estão presentes na arena preservam os atributos recebidos no momento de sua geração.

Dessa forma, a dificuldade continua aumentando mesmo após atingir o limite de inimigos simultâneos, sem comprometer o desempenho através de uma quantidade ilimitada de entidades.

### Pontuação e histórico de partidas

O jogador recebe pontos ao derrotar inimigos.

Ao finalizar uma partida, são registradas as seguintes informações:

- Data e horário;
- Pontuação total;
- Quantidade de Magos abatidos;
- Quantidade de Orcs abatidos;
- Nível alcançado pelo jogador;
- Tempo de sobrevivência.

O histórico utiliza `localStorage`, permitindo preservar as partidas mesmo após fechar ou recarregar o navegador.

Os registros são armazenados localmente e não dependem de uma conexão com um banco de dados ou servidor externo.

## Conceitos de Computação Gráfica

### Modelagem tridimensional

O cenário e os personagens são compostos por modelos tridimensionais importados, malhas geométricas e objetos construídos através do Three.js.

Os modelos utilizam principalmente o formato glTF/GLB.

### Transformações geométricas

As transformações geométricas são utilizadas para:

- Translação dos personagens e objetos;
- Rotação dos personagens conforme sua movimentação;
- Rotação e posicionamento da câmera;
- Escala dos objetos do cenário;
- Posicionamento e orientação dos projéteis;
- Transformações das instâncias dos objetos.

A organização hierárquica dos objetos permite combinar transformações locais e globais dentro da cena.

### Câmera e projeção

O jogo utiliza câmera em perspectiva, com acompanhamento do personagem e possibilidade de alternar entre dois modos de visualização.

O sistema permite:

- Rotação orbital;
- Controle de zoom;
- Controle de direção;
- Acompanhamento da movimentação do personagem;
- Ajuste de sensibilidade.

### Animações

Os personagens utilizam animações importadas juntamente com seus modelos tridimensionais.

O Three.js gerencia a reprodução, transição e combinação das animações através de `AnimationMixer` e `AnimationAction`.

As animações são utilizadas para representar estados como:

- Idle;
- Caminhada;
- Corrida;
- Ataques;
- Defesa;
- Recebimento de dano;
- Morte.

### Texturas e materiais

O cenário utiliza texturas aplicadas a diferentes superfícies e objetos, incluindo:

- Terreno;
- Rochas;
- Árvores;
- Grama;
- Paredes;
- Elementos de madeira.

Os materiais definem a aparência dos objetos e sua interação com a iluminação da cena.

### Iluminação

O cenário possui ambientação noturna composta por:

- Iluminação ambiente;
- Iluminação direcional simulando a luz da lua;
- Fontes de iluminação pontuais nas tochas;
- Textura de céu noturno;
- Efeitos emissivos em determinados objetos e inimigos.

### Detecção de colisões

As colisões são realizadas através de volumes delimitadores, incluindo caixas alinhadas aos eixos (Axis-Aligned Bounding Boxes).

Esses volumes são utilizados para:

- Colisões entre o jogador e obstáculos;
- Validação das posições de geração de inimigos;
- Detecção de ataques;
- Detecção de bloqueios;
- Colisões de projéteis;
- Coleta de power-ups.

## Otimizações e desempenho

### InstancedMesh

Objetos repetidos no cenário, como árvores, pedras e grama, utilizam `InstancedMesh` quando suas características permitem o compartilhamento de geometria e material.

Essa técnica permite renderizar múltiplas instâncias de um objeto com uma quantidade reduzida de chamadas de desenho (Draw Calls).

Cada instância possui sua própria transformação, permitindo diferentes posições, rotações e escalas sem exigir uma malha independente para cada objeto.

### Object Pooling

Os Orcs utilizam um sistema de Object Pooling, permitindo reutilizar inimigos previamente inicializados.

Em vez de criar um novo objeto completo a cada geração, o sistema recupera uma instância disponível e redefine seus atributos e estados.

Essa abordagem reduz o custo de criação de objetos durante a partida.

### Carregamento inicial

Antes do início da partida, o jogo realiza uma etapa de preparação gráfica com uma tela de carregamento.

Essa etapa busca antecipar operações de compilação de shaders e preparação dos recursos utilizados na renderização, reduzindo a possibilidade de travamentos.

O carregamento inclui:

- Modelos tridimensionais;
- Texturas;
- Recursos dos inimigos;
- Recursos do jogador;
- Efeitos sonoros;
- Preparação gráfica.

### Reutilização de recursos

Outras otimizações incluem:

- Compartilhamento de geometrias e materiais;
- Reutilização de partículas;
- Reutilização de recursos dos projéteis;
- Reutilização de modelos de inimigos;
- Limitação da quantidade de inimigos simultâneos;

## Debug Mode

O jogo possui um modo de depuração ativado ao segurar a tecla `T`.

Esse modo permite visualizar hitboxes e informações relacionadas ao estado da partida e ao desempenho gráfico.

As informações exibidas são:

- Round atual;
- Tempo de jogo;
- Tempo do round;
- Quantidade máxima de inimigos;
- Quantidade de Magos e Orcs ativos;
- Atributos dos inimigos no FINAL ROUND;
- FPS;
- Frame Time médio;
- Draw Calls;
- Quantidade de triângulos;
- Estado do benchmark;
- Nível e experiência do jogador;
- Evolução individual dos atributos.

O modo de depuração permite analisar o funcionamento das mecânicas e identificar possíveis problemas de colisão, balanceamento e desempenho.

## Áudio

O projeto possui um sistema de áudio utilizando a Web Audio API.

Foram implementados 17 efeitos sonoros e quatro trilhas musicais.

## Interface e configurações

O jogo possui:

- Menu principal com fundo animado;
- Tela de carregamento;
- Menu de configurações;
- Menu de pausa;
- Interface de seleção de atributos;
- Histórico permanente de partidas;

As configurações disponíveis incluem:

- Antialiasing;
- Sensibilidade do mouse;
- Volume dos efeitos sonoros;
- Volume da música;

## Tecnologias utilizadas

- **JavaScript:** implementação das mecânicas e lógica do jogo;
- **Three.js:** gerenciamento e renderização da cena tridimensional;
- **WebGL:** renderização gráfica acelerada por hardware;
- **HTML5:** estrutura das interfaces;
- **CSS3:** estilização das interfaces e elementos visuais;
- **Web Audio API:** gerenciamento de efeitos sonoros e volume musical;
- **Web Storage API:** armazenamento de configurações e histórico;
- **glTF/GLB:** importação de modelos e animações;
- **Git e GitHub:** controle de versão;
- **GitHub Pages:** publicação do jogo.

## Estrutura do projeto

O código é dividido em módulos com responsabilidades específicas.

```text
CG-Game/
├── main.js
├── config.js
├── cenario.js
├── personagem.js
├── inimigo.js
├── inimigo_tank.js
├── gerador_inimigo.js
├── projetil.js
├── particulas.js
├── powerup.js
├── camera.js
├── controles.js
├── renderer.js
├── ui.js
├── pontuacao.js
├── historico_pontuacao.js
├── progressao.js
├── feedback_xp.js
├── audio.js
├── index.html
├── styles.css
├── package.json
├── package-lock.json
├── personagem/
├── inimigo/
├── tank/
├── objetos/
├── texturas/
├── fontes/
└── audio/
```

### Principais módulos

| Arquivo | Responsabilidade |
|---|---|
| `main.js` | Gerenciamento da partida e integração dos sistemas |
| `config.js` | Configurações gerais e valores de balanceamento |
| `cenario.js` | Construção do cenário, iluminação e otimizações |
| `personagem.js` | Movimentação, combate, animações e atributos do jogador |
| `inimigo.js` | Comportamento dos Magos |
| `inimigo_tank.js` | Comportamento dos Orcs |
| `gerador_inimigo.js` | Geração de inimigos e progressão dos rounds |
| `projetil.js` | Gerenciamento dos projéteis |
| `particulas.js` | Sistema de partículas |
| `powerup.js` | Itens coletáveis e efeitos |
| `camera.js` | Controle e posicionamento da câmera |
| `controles.js` | Gerenciamento das entradas do jogador |
| `renderer.js` | Configuração da renderização |
| `ui.js` | Atualização dos elementos da interface |
| `pontuacao.js` | Gerenciamento da pontuação |
| `historico_pontuacao.js` | Armazenamento permanente das partidas |
| `progressao.js` | Experiência, níveis e evolução dos atributos |
| `feedback_xp.js` | Feedback visual flutuante de experiência |
| `audio.js` | Gerenciamento dos efeitos sonoros e músicas |

## Modelos e assets

### Personagem principal

Modelo e animações obtidos através do Mixamo.

Fonte:  
https://www.mixamo.com/

### Mago

Modelo e animações obtidos através do Mixamo.

Fonte:  
https://www.mixamo.com/

### Orc / Tank

Modelo **Low Poly Orc**, disponibilizado no Sketchfab sob licença Creative Commons Attribution, conforme os créditos originais do projeto.

Fonte:  
https://sketchfab.com/3d-models/low-poly-orc-62f1637181cb4f6aa38897f5b7ab5edf

### Rochas

Fonte:  
https://poly.pizza/m/OQvi8PIZ40

### Árvores

Fonte:  
https://poly.pizza/m/s6yZuyU2y5

### Grama

Fonte:  
https://poly.pizza/m/vUJjrRsFp4

### Tochas

Fonte:  
https://poly.pizza/m/pNsfJzhXiD

### Poções

#### Poção vermelha

Fonte:  
https://sketchfab.com/3d-models/red-potion-71467b420a9546c492859613d82e0ff5

#### Poção azul

Fonte:  
https://sketchfab.com/3d-models/mana-potion-e3fa5dea38b14b7cac5659d02d94d623

### Texturas

As fontes das texturas estão registradas em `texturas/origens.txt`.

| Textura | Fonte |
|---|---|
| Madeira de árvore | [OpenGameArt — Tree Bark Texture](https://opengameart.org/content/tree-bark-texture) |
| Folhas | [OpenGameArt — Green Foliage Texture](https://opengameart.org/content/green-foliage-texture) |
| Grama e terra | [OpenGameArt — Blended Textures of Dirt and Grass](https://opengameart.org/content/blended-textures-of-dirt-and-grass) |
| Pedra do chão | [OpenGameArt — Paving Jagged Stone](https://opengameart.org/content/paving-jagged-stone-seamless-texture-with-normalmap-1) |
| Pedra de parede | [OpenGameArt — Gray Stone Mountain/Cliff](https://opengameart.org/content/gray-stone-mountaincliff) |
| Pedra adicional | [OpenGameArt — Fantasy Stone Texture](https://opengameart.org/content/fantasy-stone-texture1-1-17dseamless) |
| Tábuas de madeira | [OpenGameArt — Wood Planks](https://opengameart.org/content/wood-planks) |

### Tipografia

- Optimus Princeps;
- Optimus Princeps SemiBold.

### Recursos audiovisuais

Os efeitos sonoros e as trilhas musicais estão disponíveis na pasta `audio/`, em formato OGG.

O vídeo utilizado no fundo do menu principal está localizado em `texturas/menuvideo.mp4`.

Os direitos dos recursos de terceiros pertencem aos respectivos autores, conforme suas licenças originais. A identificação completa das fontes dos recursos audiovisuais adicionais ainda precisa ser documentada.

## Execução local para desenvolvimento

Clone o repositório:

```bash
git clone https://github.com/MarcosUeda42/CG-Game.git
```

Acesse a pasta do projeto:

```bash
cd CG-Game
```

Abra o projeto no Visual Studio Code e utilize um servidor HTTP local, como a extensão **Live Server**, para executar o arquivo `index.html`.

## Considerações finais

O projeto reúne conceitos fundamentais de Computação Gráfica aplicados ao desenvolvimento de um jogo tridimensional interativo.

Além da implementação de modelos, transformações geométricas, câmeras, animações, materiais, texturas e iluminação, o desenvolvimento envolveu a integração de sistemas de combate, inteligência comportamental, progressão, áudio e gerenciamento de desempenho.

As otimizações realizadas demonstram a importância do gerenciamento eficiente dos recursos gráficos para a construção de aplicações interativas em tempo real.
