import Inimigo from "./inimigo.js";
import InimigoTank from "./inimigo_tank.js";
import Particulas from "./particulas.js";
import { MAGE_CONFIG, TANK_CONFIG, SPAWN_CONFIG } from "./config.js";

export default class GeradorInimigo {
  constructor(
    scene,
    aoInimigoMorrer = null,
    aoTankAtacar = null,
    aoMudarRound = null,
    hitboxesParedes = [],
    aoTocarSom = null,
  ) {
    this.scene = scene;
    this.hitboxesParedes = hitboxesParedes;
    this.aoInimigoMorrer = aoInimigoMorrer;
    this.aoTankAtacar = aoTankAtacar;
    this.aoMudarRound = aoMudarRound;
    this.aoTocarSom = aoTocarSom;
    this.inimigos = [];
    this.aoMedirSpawn = null;
    this.poolTanks = [];
    this.poolTanksPronta = false;
    this.tempoTotal = 0;
    this.tempoUltimoMago = 0;
    this.tempoUltimoTank = 0;
    this.intervaloMago = SPAWN_CONFIG.mago.intervaloInicial;
    this.intervaloTank = SPAWN_CONFIG.tank.intervaloInicial;
    this.limiteTotalAtual = SPAWN_CONFIG.limiteTotal.inicial;
    this.tempoDesdeAumentoLimite = 0;
    this.tempoJogo = 0;
    this.tempoRoundAtual = 0;
    this.roundAtual = 1;
    this.roundFinal =
      Math.ceil(
        (SPAWN_CONFIG.limiteTotal.maximo - SPAWN_CONFIG.limiteTotal.inicial) /
          SPAWN_CONFIG.limiteTotal.incremento,
      ) + 1;
    this.ativo = true;
    this.particulas = new Particulas(scene, 600);
    this.promessaCarregamento = Promise.all([
      Inimigo.preload("./inimigo/model.glb"),

      InimigoTank.preload("./tank/model_fixed.glb").then(() =>
        this.prepararPoolTanks(),
      ),
    ]);
  }
  prepararPoolTanks() {
    const quantidade = SPAWN_CONFIG.tank.limiteSimultaneo;
    const promessas = [];

    for (let i = 0; i < quantidade; i++) {
      const tank = new InimigoTank(
        "./tank/model_fixed.glb",
        this.scene,
        0,
        0,
        0,
        0,
        TANK_CONFIG.recompensa,
        this.aoInimigoMorrer,
        this.aoTankAtacar,
        (tankDesativado) => {
          const indice = this.inimigos.indexOf(tankDesativado);
          if (indice !== -1) {
            this.inimigos.splice(indice, 1);
          }

          if (!this.poolTanks.includes(tankDesativado)) {
            this.poolTanks.push(tankDesativado);
          }
        },
      );

      tank.aoTocarSom = this.aoTocarSom;

      promessas.push(tank.carregar());
      this.poolTanks.push(tank);
    }

    return Promise.all(promessas).then(() => {
      if (
        this.poolTanks.some((tank) => !tank.inimigo || !tank.mixer)
      ) {
        throw new Error("Falha ao preparar o pool dos Orcs.");
      }

      this.poolTanksPronta = true;
    });
  }
  atualizar(delta, posJogador, listaProjeteis) {
    if (!this.ativo) return;

    this.tempoJogo += delta;
    this.tempoRoundAtual += delta;

    this.atualizarLimiteInimigos(delta);

    if (this.particulas) {
      this.particulas.atualizar(delta);
    }

    this.tempoTotal += delta;
    this.tempoUltimoMago += delta;
    this.tempoUltimoTank += delta;

    const quantidadeMagos = this.contarInimigosPorTipo("mago");
    const quantidadeTanks = this.contarInimigosPorTipo("tank");

    if (this.tempoUltimoTank >= this.intervaloTank) {
      if (
        this.podeGerarMaisInimigos() &&
        quantidadeTanks < SPAWN_CONFIG.tank.limiteSimultaneo
      ) {
        const gerado = this.gerarTank(posJogador);

        this.tempoUltimoTank = gerado
          ? 0
          : Math.max(
              0,
              this.intervaloTank -
                SPAWN_CONFIG.validacao.intervaloNovaTentativa,
            );
      }
    }

    if (this.tempoUltimoMago >= this.intervaloMago) {
      if (
        this.podeGerarMaisInimigos() &&
        quantidadeMagos < SPAWN_CONFIG.mago.limiteSimultaneo
      ) {
        const gerado = this.gerarMago(posJogador);

        this.tempoUltimoMago = gerado
          ? 0
          : Math.max(
              0,
              this.intervaloMago -
                SPAWN_CONFIG.validacao.intervaloNovaTentativa,
            );
      }
    }

    // recomendação do cláudio fazer de trás para frente
    for (let i = this.inimigos.length - 1; i >= 0; i--) {
      const inimigo = this.inimigos[i];

      if (inimigo.removido) {
        this.inimigos.splice(i, 1);
        continue;
      }
      inimigo.atualizar(posJogador, delta, listaProjeteis);
    }
  }
  atualizarLimiteInimigos(delta) {
    if (this.limiteTotalAtual >= SPAWN_CONFIG.limiteTotal.maximo) {
      return;
    }

    this.tempoDesdeAumentoLimite += delta;

    if (
      this.tempoDesdeAumentoLimite < SPAWN_CONFIG.limiteTotal.intervaloAumento
    ) {
      return;
    }

    this.tempoDesdeAumentoLimite = 0;

    const limiteAnterior = this.limiteTotalAtual;

    this.limiteTotalAtual = Math.min(
      SPAWN_CONFIG.limiteTotal.maximo,
      this.limiteTotalAtual + SPAWN_CONFIG.limiteTotal.incremento,
    );

    if (this.limiteTotalAtual > limiteAnterior) {
      this.roundAtual = Math.min(this.roundAtual + 1, this.roundFinal);
      this.tempoRoundAtual = 0;
      this.intervaloMago = Math.max(
        SPAWN_CONFIG.mago.intervaloMinimo,
        SPAWN_CONFIG.mago.intervaloInicial -
          (this.roundAtual - 1) *
            SPAWN_CONFIG.mago.reducaoPorRound,
      );

      this.intervaloTank = Math.max(
        SPAWN_CONFIG.tank.intervaloMinimo,
        SPAWN_CONFIG.tank.intervaloInicial -
          (this.roundAtual - 1) *
            SPAWN_CONFIG.tank.reducaoPorRound,
      );

      if (typeof this.aoMudarRound === "function") {
        this.aoMudarRound(this.roundAtual, this.roundFinal);
      }
    }

    console.log(`Limite de inimigos aumentado para ${this.limiteTotalAtual}`);
  }
  getNivelDificuldadeFinal() {
    if (this.roundAtual < this.roundFinal) {
      return 0;
    }

    const intervalo =
      SPAWN_CONFIG.dificuldadeFinal.intervaloAumento;

    if (!Number.isFinite(intervalo) || intervalo <= 0) {
      return 0;
    }

    return Math.max(
      0,
      Math.floor(this.tempoRoundAtual / intervalo),
    );
  }
  getAtributosInimigo(tipo) {
    const nivel = this.getNivelDificuldadeFinal();
    const cfg = SPAWN_CONFIG.dificuldadeFinal;

    const multiplicadorVida =
      1 + nivel * cfg.incrementoVida;

    const multiplicadorDano =
      1 + nivel * cfg.incrementoDano;

    const vidaBase =
      tipo === "tank"
        ? TANK_CONFIG.healthMax
        : MAGE_CONFIG.healthMax;

    const danoBase =
      tipo === "tank"
        ? TANK_CONFIG.ataque.dano
        : MAGE_CONFIG.projetil.dano;

    return {
      vidaMaxima: Math.round(vidaBase * multiplicadorVida),
      dano: Math.round(danoBase * multiplicadorDano),
    };
  }
  contarInimigosPorTipo(tipo) {
    let total = 0;

    for (const inimigo of this.inimigos) {
      if (
        !inimigo.removido &&
        inimigo.ativo !== false &&
        inimigo.tipo === tipo
      ) {
        total++;
      }
    }

    return total;
  }
  podeGerarMaisInimigos() {
    return this.inimigos.length < this.limiteTotalAtual;
  }
  gerarPosicaoSpawn(tipo, posJogador) {
    const cfg = SPAWN_CONFIG.validacao;

    const hitbox =
      tipo === "tank"
        ? TANK_CONFIG.hitboxCorpo
        : MAGE_CONFIG.hitboxCorpo;

    const metadeX = hitbox.largura * 0.5;
    const metadeZ = hitbox.profundidade * 0.5;

    const limiteX =
      SPAWN_CONFIG.areaMetade -
      metadeX -
      cfg.margemObstaculo;

    const limiteZ =
      SPAWN_CONFIG.areaMetade -
      metadeZ -
      cfg.margemObstaculo;

    if (limiteX <= 0 || limiteZ <= 0) return null;

    const distanciaMinima2 =
      cfg.distanciaMinimaJogador *
      cfg.distanciaMinimaJogador;

    // Captura as posições dos inimigos existentes.
    // Inclui Magos cujo modelo ainda esteja carregando.
    const ocupados = [];

    for (const inimigo of this.inimigos) {
      if (inimigo.removido || inimigo.ativo === false) {
        continue;
      }

      const posicao = inimigo.getPosition();

      const corpo =
        inimigo.tipo === "tank"
          ? TANK_CONFIG.hitboxCorpo
          : MAGE_CONFIG.hitboxCorpo;

      ocupados.push({
        x: posicao.x,
        z: posicao.z,
        metadeX: corpo.largura * 0.5,
        metadeZ: corpo.profundidade * 0.5,
      });
    }

    for (
      let tentativa = 0;
      tentativa < cfg.maxTentativas;
      tentativa++
    ) {
      const x = Math.random() * 2 * limiteX - limiteX;
      const z = Math.random() * 2 * limiteZ - limiteZ;

      // Distância mínima em relação ao jogador.
      const dx = x - posJogador.x;
      const dz = z - posJogador.z;

      if (dx * dx + dz * dz < distanciaMinima2) {
        continue;
      }

      // Área ocupada pelo inimigo, incluindo margem.
      const minX = x - metadeX - cfg.margemObstaculo;
      const maxX = x + metadeX + cfg.margemObstaculo;

      const minZ = z - metadeZ - cfg.margemObstaculo;
      const maxZ = z + metadeZ + cfg.margemObstaculo;

      // Verifica paredes e troncos no plano XZ.
      const colideComObstaculo =
        this.hitboxesParedes.some((parede) => {
          return (
            minX <= parede.max.x &&
            maxX >= parede.min.x &&
            minZ <= parede.max.z &&
            maxZ >= parede.min.z
          );
        });

      if (colideComObstaculo) continue;

      // Impede sobreposição com outros inimigos.
      const colideComInimigo = ocupados.some(
        (outro) => {
          const distanciaX = Math.abs(x - outro.x);
          const distanciaZ = Math.abs(z - outro.z);

          return (
            distanciaX <=
              metadeX +
                outro.metadeX +
                cfg.margemInimigos &&
            distanciaZ <=
              metadeZ +
                outro.metadeZ +
                cfg.margemInimigos
          );
        },
      );

      if (colideComInimigo) continue;

      return { x, z };
    }

    // Nenhuma posição válida foi encontrada.
    return null;
  }
  gerarMago(posJogador) {
    if (!this.podeGerarMaisInimigos()) return false;

    const posicao = this.gerarPosicaoSpawn(
      "mago",
      posJogador,
    );

    if (!posicao) return false;

    const atributos = this.getAtributosInimigo("mago");

    const inicioConstrucao = performance.now();
    const novoInimigo = new Inimigo(
      "./inimigo/model.glb",
      this.scene,
      posicao.x,
      0.85,
      posicao.z,
      0,
      MAGE_CONFIG.recompensa,
      this.aoInimigoMorrer,
      this.particulas,
      atributos,
    );

    this.aoMedirSpawn?.(
      "Mago: construtor",
      inicioConstrucao,
      performance.now(),
    );

    novoInimigo.aoMedirSpawn = this.aoMedirSpawn;
    novoInimigo.aoTocarSom = this.aoTocarSom;

    novoInimigo.carregar();
    this.inimigos.push(novoInimigo);

    return true;
  }
  gerarTank(posJogador) {
    if (
      !this.poolTanksPronta ||
      !this.podeGerarMaisInimigos() ||
      this.poolTanks.length === 0
    ) {
      return false;
    }

    const posicao = this.gerarPosicaoSpawn(
      "tank",
      posJogador,
    );

    if (!posicao) return false;

    const atributos = this.getAtributosInimigo("tank");

    const tank = this.poolTanks.pop();
    const inicioAtivacao = performance.now();

    tank.ativar(posicao.x, 0, posicao.z, atributos);
    this.inimigos.push(tank);

    this.aoMedirSpawn?.(
      "Orc: ativacao do pool",
      inicioAtivacao,
      performance.now(),
    );

    return true;
  }
  setIntervaloMago(valor) {
    if (valor <= 0) return;
    this.intervaloMago = valor;
  }
  setIntervaloTank(valor) {
    if (valor <= 0) return;
    this.intervaloTank = valor;
  }
  getRoundAtual() {
    return this.roundAtual;
  }
  getRoundFinal() {
    return this.roundFinal;
  }
  getLimiteTotalAtual() {
    return this.limiteTotalAtual;
  }
  getTempoJogo() {
    return this.tempoJogo;
  }
  getTempoRoundAtual() {
    return this.tempoRoundAtual;
  }
  getQuantidadeMagos() {
    return this.contarInimigosPorTipo("mago");
  }
  getQuantidadeTanks() {
    return this.contarInimigosPorTipo("tank");
  }
  removerTodos() {
    this.ativo = false;

    const tanksUnicos = new Set();

    for (const inimigo of this.inimigos) {
      if (inimigo.tipo === "tank") {
        tanksUnicos.add(inimigo);
      } else {
        inimigo.remover();
      }
    }

    for (const tank of this.poolTanks) {
      tanksUnicos.add(tank);
    }

    for (const tank of tanksUnicos) {
      tank.remover();
    }

    this.inimigos.length = 0;
    this.poolTanks.length = 0;

    if (this.particulas) {
      this.particulas.dispose();
      this.particulas = null;
    }
  }
}
