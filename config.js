// Configurações centralizadas de balanceamento do jogo.
// Alterar valores aqui deve permitir rebalancear o gameplay
// sem modificar a lógica das classes.

export const PLAYER_CONFIG = {
  healthMax: 100,

  movimento: {
    velocidadeBase: 3,
    multiplicadorCorrida: 1.5,
    velocidadeGiro: 10,
  },

  ataque: {
    velocidadeBase: 1,
    multiplicadorPreparacao: 2.6,
    cooldownCombo: 0.2,
    duracaoAnimacaoDano: 0.3,
    duracaoTransicaoDano: 0.05,
    duracaoDanoFallback: 0.3,
    duracaoTransicaoAtaque: 0.05,
    direcionamento: {
      ativo: true,
      anguloMaximoPorGolpe: 70,
      velocidadeGiro: 270,
      atrasoInicial: 0.02,
    },
    golpes: [
      {
        dano: 40,
        inicio: 0.0,
        fim: 1.3,
        hitInicio: 0.9,
        hitFim: 1.1,
        velocidade: 1,
        hitbox: {
          tamanho: [1.4, 1.6, 1.6],
          distancia: 1.4,
          altura: 0.9,
          lateral: 0,
        },
      },
      {
        dano: 40,
        inicio: 1.3,
        fim: 2.5,
        hitInicio: 0.7,
        hitFim: 1.0,
        velocidade: 1.5,
        hitbox: {
          tamanho: [2.0, 1.6, 1.6],
          distancia: 1.4,
          altura: 0.9,
          lateral: 0,
        },
      },
      {
        dano: 60,
        inicio: 2.5,
        fim: 3.5,
        hitInicio: 0.5,
        hitFim: 0.7,
        velocidade: 0.7,
        hitbox: {
          tamanho: [1.6, 1.8, 2.0],
          distancia: 1.6,
          altura: 0.9,
          lateral: 0,
        },
      },
    ],
  },

  stamina: {
    maxima: 100,
    gastoCorrida: 20,
    regeneracao: 25,
    atrasoRegeneracao: 1.2,
    recuperacaoMinima: 25,
  },

  defesa: {
    atraso: 0.15,
    custoBloqueio: 30,

    hitbox: {
      largura: 1,
      altura: 1.5,
      profundidade: 0.1,
      distancia: 0.7,
      alturaCentro: 0.9,
    },
  },

};

export const XP_CONFIG = {
  xpInicial: 100,
  incrementoXPPorNivel: 6,
  nivelMaximo: 100,
  corFeedback: "#55d66b",
  levelUp: {
    duracaoAvisoMs: 750,
    duracaoFadeMs: 500,
    multiplicadorMusica: 0.2,
  },

  recompensas: {
    mago: 40,
    tank: 70,
  },

  atributos: {
    vida: {
      nome: "Vida",
      nivelMaximo: 20,
      incremento: 15,
      valorMaximo: 400,
    },
    stamina: {
      nome: "Stamina",
      nivelMaximo: 20,
      incremento: 10,
      valorMaximo: 300,
    },
    dano: {
      nome: "Dano",
      nivelMaximo: 20,
      incremento: 0.03,
      multiplicadorMaximo: 1.6,
    },
    velocidadeAtaque: {
      nome: "Velocidade de ataque",
      nivelMaximo: 20,
      incremento: 0.04,
      multiplicadorMaximo: 1.8,
    },
    velocidadeMovimento: {
      nome: "Velocidade de movimento",
      nivelMaximo: 20,
      incremento: 0.04,
      multiplicadorMaximo: 1.8,
    },
  },
};

export const MAGE_CONFIG = {
  healthMax: 100,

  hitboxCorpo: {
    largura: 0.6,
    altura: 1.8,
    profundidade: 0.6,
  },

  movimento: {
    velocidade: 2.5,
    distanciaMinima: 5,
    velocidadeGiro: 8,
    velocidadeGiroAtaque: 6,
  },

  ataque: {
    cooldown: 4.0,
    atrasoInicialAleatorioMax: 2,
    distanciaDisparo: 15,
    recuperacaoAposDano: 0.5,
    anguloMaximoDisparo: 60,
    duracaoDanoFallback: 0.6,
    atrasoProjecao: 300,
    desvioMaximo: 0.1,
  },

  recompensa: 100,

  projetil: {
    velocidade: 7.5,
    tempoVida: 4,
    dano: 15,
    raio: 0.2,
    hitbox: 0.4,
  },
};

export const TANK_CONFIG = {
  healthMax: 220,

  modelo: {
    escala: 0.8,
  },

  movimento: {
    velocidade: 1.6,
    velocidadeGiro: 8,
    velocidadeGiroAtaque: 6,
    anguloMaximoParaAndar: 20,
  },

  ataque: {
    dano: 10,
    cooldown: 1.2,
    recuperacaoAposDano: 0.3,
    margemInicioAtaque: 0.05,
    anguloMaximoParaAtacar: 40,
    duracaoDanoFallback: 0.6,

    hitInicio: 0.65,
    hitFim: 1.05,

    hitbox: {
      largura: 2.0,
      altura: 1.8,
      profundidade: 2.0,
      distancia: 1.25,
      alturaCentro: 1.0,
    },

    telegraph: {
      ativo: true,
      framePausa: 0.32,
      duracaoPausa: 0.7,
      superarmadura: true,
      corFuria: 0xff3030,
      intensidadeFuria: 0.85,
      intensidadeEmissiva: 0.25,
    },
  },

  hitboxCorpo: {
    largura: 1.2,
    altura: 2.1,
    profundidade: 1.2,
    alturaCentro: 1.05,
  },

  recompensa: 200,

  animacoes: {
    idle: "ANM_IDLE",
    walk: "ANM_WALK",
    attack: "ANM_ORC_LIGHT_ATTACK",
    damage: "ANM_DAMAGED",
    death: "ANM_DEATH",

    velocidadeDamage: 2,
  },
};

export const SPAWN_CONFIG = {
  areaMetade: 25,

  validacao: {
    distanciaMinimaJogador: 5,
    margemObstaculo: 0.25,
    margemInimigos: 0.3,
    maxTentativas: 32,
    intervaloNovaTentativa: 0.5,
  },

  limiteTotal: {
    inicial: 3,
    maximo: 10,
    intervaloAumento: 30,
    incremento: 1,
  },

  dificuldadeFinal: {
    intervaloAumento: 30,
    incrementoVida: 0.20,
    incrementoDano: 0.10,
  },

  mago: {
    intervaloInicial: 8,
    reducaoPorRound: 0.5,
    intervaloMinimo: 4,
    limiteSimultaneo: 6,
  },

  tank: {
    intervaloInicial: 10,
    reducaoPorRound: 0.5,
    intervaloMinimo: 5,
    limiteSimultaneo: 4,
  },
};

export const POWERUP_CONFIG = {
  chanceHealth: 0.1,
  chanceStrength: 0.1,

  health: {
    cura: 20,
  },

  strength: {
    multiplicador: 2,
    multiplicadorMaximo: 10,
    duracao: 20,
  },
};

export const CAMERA_CONFIG = {
  sensibilidadeMouse: 0.0015,
  zoomMinimo: 0.5,
  zoomMaximo: 1.3,
  sensibilidadeZoom: 0.001,
};

export const AUDIO_CONFIG = {
  volumePadrao: 60,
  expoenteVolume: 2,
  maxSonsSimultaneos: 32,

  efeitos: {
    buttonClick: {
      arquivo: "button-click.ogg",
      volume: 1.0,
    },
    swordSwing: {
      arquivo: "sword-swing.ogg",
      volume: 1.0,
    },
    swordHit: {
      arquivo: "sword-hit.ogg",
      volume: 1.0,
    },
    shieldHit: {
      arquivo: "shield-hit.ogg",
      volume: 0.8,
    },
    playerHit: {
      arquivo: "player-hit.ogg",
      volume: 0.7,
    },
    playerDeath: {
      arquivo: "player-death.ogg",
      volume: 1.0,
    },
    fireballCast: {
      arquivo: "fireball-cast.ogg",
      volume: 0.5,
    },
    fireballHit: {
      arquivo: "fireball-hit.ogg",
      volume: 0.9,
    },
    mageDeath: {
      arquivo: "mage-death.ogg",
      volume: 0.5,
    },
    orcChargeAttack: {
      arquivo: "orc-charge-attack.ogg",
      volume: 0.5,
    },
    orcAttackHit: {
      arquivo: "orc-attack-hit.ogg",
      volume: 1.0,
    },
    orcDeath: {
      arquivo: "orc-death.ogg",
      volume: 1.0,
    },
    pickPowerup: {
      arquivo: "pick-powerup.ogg",
      volume: 0.8,
    },
    newRound: {
      arquivo: "new-round.ogg",
      volume: 1.0,
    },
    finalRound1: {
      arquivo: "finalround1.ogg",
      volume: 0.7,
    },
    finalRound2: {
      arquivo: "finalround2.ogg",
      volume: 0.7,
    },
    levelUp: {
      arquivo: "level-up.ogg",
      volume: 1.0,
    },
  },
};

export const MUSIC_CONFIG = {
  volumePadrao: 30,
  expoenteVolume: 2,
  duracaoFade: 0.6,

  faixas: {
    menu: {
      arquivo: "music-menu.ogg",
      volume: 1.0,
    },
    rounds: {
      arquivo: "music-rounds.ogg",
      volume: 1.0,
    },
    finalRound: {
      arquivo: "music-finalround.ogg",
      volume: 1.0,
    },
    gameOver: {
      arquivo: "music-gameover.ogg",
      volume: 1.0,
    },
  },
};

export const DEBUG_CONFIG = {
  tecla: "KeyT",
  camada: 1,
};

export const SCENE_CONFIG = {
  instancing: true,
  warmup: true,

  ceuNoturno: {
    ativo: true,
    textura: "./texturas/night_2k.png",
    intensidade: 0.2,
  },

  iluminacao: {
    ambiente: 0.12,
    lua: 1.25,
    tocha: 40,
  },

  benchmark: {
    automatico: true,
    duracao: 120,
  },
};
