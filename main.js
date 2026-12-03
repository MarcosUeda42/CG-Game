import * as THREE from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import Inimigo from "./inimigo.js";
import Cenario from "./cenario.js";
import Personagem from "./personagem.js";
import Camera from "./camera.js";
import Controles from "./controles.js";
import Renderer from "./renderer.js";
import GeradorInimigo from "./gerador_inimigo.js";
import UI from "./ui.js";
import Progressao from "./progressao.js";
import FeedbackXP from "./feedback_xp.js";
import Pontuacao from "./pontuacao.js";
import HistoricoPontuacao from "./historico_pontuacao.js";
import GerenciadorAudio from "./audio.js";
import { StrengthPowerUp, HealthPowerUp } from "./powerup.js";
import {
  AUDIO_CONFIG,
  MUSIC_CONFIG,
  POWERUP_CONFIG,
  SCENE_CONFIG,
  CAMERA_CONFIG,
  DEBUG_CONFIG,
  XP_CONFIG,
} from "./config.js";

function lerPreferencia(chave, padrao) {
  try {
    return localStorage.getItem(chave) ?? padrao;
  } catch {
    return padrao;
  }
}

function salvarPreferencia(chave, valor) {
  try {
    localStorage.setItem(chave, String(valor));
  } catch {
    // A indisponibilidade do armazenamento não deve impedir o jogo.
  }
}

// Inicialização das classes e loop de animação
// Personagem importado do MIXAMO Paladin W + Crouched Walking https://www.mixamo.com/#/
// Inimigo Maynard + Magic Attack 01 (não é mais usado)
class Jogo {
  constructor(historico, aoReiniciar, audio) {
    this.aoReiniciar = aoReiniciar;
    this.audio = audio;
    this.ultimoRoundSonoro = 0;
    this.eventos = new AbortController();
    this.animacaoId = null;
    this.encerrado = false;
    this.partidaIniciada = false;
    this.levelUpAtivo = false;

    // inicializa a cena
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("midnightblue");

    // inicializa a camera e renderizador
    this.camera = new Camera();
    this.debugAtivo = false;
    this.camera.camera.layers.disable(DEBUG_CONFIG.camada);

    const sensibilidadeSalva = Number(
      lerPreferencia("cg-game.sensibilidadeMouse", "100"),
    );

    this.sensibilidadePercentual =
      Number.isFinite(sensibilidadeSalva)
        ? THREE.MathUtils.clamp(sensibilidadeSalva, 50, 150)
        : 100;

    this.camera.sensibilidadeMouse =
      CAMERA_CONFIG.sensibilidadeMouse *
      (this.sensibilidadePercentual / 100);

    const antialias =
      lerPreferencia("cg-game.antialias", "true") !== "false";

    this.renderer = new Renderer(antialias);

    // inicializa o cenario
    this.cenario = new Cenario(this.scene);

    // inicializa os controles
    this.controles = new Controles(this.renderer.getDOMElement());

    // inicializa o personagem
    this.personagem = new Personagem(
      "./personagem/model.glb",
      this.scene,
      this.controles,
      this.cenario,
    );
    this.ui = new UI(this.personagem);
    this.progressao = new Progressao();
    this.feedbackXP = new FeedbackXP(this.scene);
    this.levelUpScreen = document.getElementById("level-up-screen");
    this.faseLevelUp = "inativo";
    this.levelUpTimer = null;
    this.botaoLevelUpPressionado = null;
    this.levelUpAnnouncement = document.getElementById(
      "level-up-announcement",
    );
    this.levelUpAnnouncement.style.setProperty(
      "--level-up-fade",
      `${XP_CONFIG.levelUp.duracaoFadeMs}ms`,
    );
    this.levelUpScreen.classList.add("hidden");
    this.ui.updateProgressao(this.progressao);
    this.personagem.aoTocarSom =
      (nome) => this.tocarEfeito(nome);

    this.personagem.aoBloquear =
      () => this.tocarEfeito("shieldHit");

    this.pontuacao = new Pontuacao();
    this.ui.updateScore(this.pontuacao.getValor());
    this.historico = historico;
    this.pontuacaoRegistrada = false;
    this.magosAbatidos = 0;
    this.orcsAbatidos = 0;

    this.geradorInimigo = new GeradorInimigo(
      this.scene,
      (pontos, inimigo) => {
        if (inimigo?.tipo === "mago") {
          this.magosAbatidos++;
        } else if (inimigo?.tipo === "tank") {
          this.orcsAbatidos++;
        }

        const novoValor = this.pontuacao.adicionar(pontos);
        this.ui.updateScore(novoValor);
        this.tocarEfeito(
          inimigo?.tipo === "tank" ? "orcDeath" : "mageDeath",
        );

        this.tentarDroparPowerUp(inimigo);
        this.receberExperiencia(inimigo);
      },
      (hitboxAtaque, dano) => {
        if (this.personagem.bloquear(hitboxAtaque)) {
          return true;
        }

        if (!hitboxAtaque.intersectsBox(this.personagem.hitbox)) {
          return false;
        }

        if (this.personagem.dano(dano)) {
          this.tocarEfeito("orcAttackHit");
        }

        return true;
      },
      (roundAtual, roundFinal) => {
        this.mostrarAvisoRound(roundAtual, roundFinal);
      },
      this.cenario.hitboxesParedes,
      (nome) => this.tocarEfeito(nome),
    );

    this.tempoDebugEstado = 0;
    this.framesDesempenho = 0;
    this.tempoDesempenho = 0;
    this.fpsMedio = 0;
    this.benchmark = null;
    this.geradorInimigo.aoMedirSpawn = (
      etapa,
      inicioMs,
      fimMs,
    ) => {
      if (!this.benchmark || this.pausado) return;

      this.benchmark.eventosSpawn.push({
        etapa,
        inicioMs,
        fimMs,
        duracaoMs: fimMs - inicioMs,
      });
    };

    window.iniciarBenchmark = (duracao = 30) => {
      this.iniciarBenchmark(duracao);
    };

    this.debugEstadoJogo = document.createElement("div");
    Object.assign(this.debugEstadoJogo.style, {
      display: "none",
      position: "fixed",
      left: "15px",
      top: "58px",
      bottom: "auto",
      maxWidth: "calc(100vw - 30px)",
      maxHeight: "calc(100vh - 200px)",
      boxSizing: "border-box",
      overflowY: "auto",
      overflowWrap: "anywhere",
      zIndex: "1000",
      padding: "10px 14px",
      background: "rgba(0, 0, 0, 0.65)",
      color: "white",
      fontFamily: "monospace",
      fontSize: "14px",
      lineHeight: "1.5",
      border: "1px solid rgba(255, 255, 255, 0.4)",
      borderRadius: "4px",
      pointerEvents: "none",
      userSelect: "none",
    });
    document.body.appendChild(this.debugEstadoJogo);

    this.avisoRound = document.createElement("div");
    Object.assign(this.avisoRound.style, {
      position: "fixed",
      left: "50%",
      top: "18%",
      transform: "translateX(-50%)",
      zIndex: "1000",
      pointerEvents: "none",
      userSelect: "none",
      display: "none",
      opacity: "0",
      transition: "opacity 0.5s ease",
      color: "#ffd700",
      fontFamily: "OptimusPrinceps",
      fontSize: "clamp(2rem, 5vw, 4rem)",
      letterSpacing: "0.12em",
      textAlign: "center",
      textShadow: "0 0 20px #000, 0 0 40px #600",
    });
    document.body.appendChild(this.avisoRound);
    this.avisoRoundTimer = null;
    this.avisoRoundFimTimer = null;

    this.atualizarDebugEstadoJogo();

    this.clock = new THREE.Clock();
    this.projeteis = [];

    this.gameOver = false;
    this.pausado = false;
    this.gameOverEl = document.getElementById("game-over");

    this.powerups = [
      new HealthPowerUp(
        this.scene,
        new THREE.Vector3(-2, 1.7, 3),
        POWERUP_CONFIG.health.cura,
        () => this.tocarEfeito("pickPowerup"),
      ),
      new StrengthPowerUp(
        this.scene,
        new THREE.Vector3(2, 1.5, 3),
        POWERUP_CONFIG.strength.multiplicador,
        POWERUP_CONFIG.strength.duracao,
        () => this.tocarEfeito("pickPowerup"),
      ),
    ];
  }
  tocarEfeito(nome) {
    if (
      this.encerrado ||
      this.pausado ||
      this.gameOver ||
      !this.partidaIniciada
    ) {
      return false;
    }

    const grupo =
      nome === "playerDeath" ? "morte" : "jogo";

    return this.audio.tocar(nome, grupo);
  }
  ouvir(alvo, tipo, callback) {
    alvo.addEventListener(tipo, callback, {
      signal: this.eventos.signal,
    });
  }
  receberExperiencia(inimigo) {
    if (
      !inimigo ||
      this.encerrado ||
      this.gameOver
    ) {
      return;
    }

    const quantidade = this.progressao.adicionarXP(inimigo.tipo);
    if (quantidade <= 0) return;

    this.ui.updateProgressao(this.progressao);
    this.feedbackXP.mostrar(inimigo, quantidade);
  }
  renderizarLevelUp() {
    const pontosPendentes = this.progressao.getPontosPendentes();
    const titulo = document.getElementById("level-up-title");
    const continuar = document.getElementById("level-up-continue");
    const nivelAlcancado =
      pontosPendentes > 0
        ? this.progressao.nivel - pontosPendentes + 1
        : this.progressao.nivel;
    titulo.textContent = `Level ${nivelAlcancado}`;

    for (const botao of this.levelUpScreen.querySelectorAll(
      "[data-level-up-attribute]",
    )) {
      const atributo = botao.dataset.levelUpAttribute;
      const cfg = XP_CONFIG.atributos[atributo];
      const nivel = this.progressao.getNivelAtributo(atributo);
      const maximoAtingido =
        nivel >=
        this.progressao.getNivelMaximoAtributo(atributo);
      const nome = botao.querySelector(".level-up-name");
      nome.textContent = `${cfg.nome} `;

      const nivelAtributo = document.createElement("span");
      nivelAtributo.className = "level-up-attribute-level";
      nivelAtributo.textContent = `LV${nivel}`;
      nome.appendChild(nivelAtributo);

      const descricao = botao.querySelector(".level-up-desc");

      switch (atributo) {
        case "vida":
          descricao.textContent = `+${cfg.incremento} HP`;
          break;
        case "stamina":
          descricao.textContent = `+${cfg.incremento} stamina`;
          break;
        case "dano":
          descricao.textContent =
            `+${Number((cfg.incremento * 100).toFixed(2))}% de dano`;
          break;
        default:
          descricao.textContent =
            `+${Number((cfg.incremento * 100).toFixed(2))}% de velocidade`;
          break;
      }

      botao.classList.toggle(
        "hidden",
        maximoAtingido || pontosPendentes <= 0,
      );
      botao.disabled =
        pontosPendentes <= 0 || maximoAtingido;
    }

    continuar.classList.toggle("hidden", pontosPendentes > 0);
  }
  cancelarTransicaoLevelUp() {
    clearTimeout(this.levelUpTimer);
    this.levelUpTimer = null;
    this.botaoLevelUpPressionado = null;
    this.faseLevelUp = "inativo";

    this.levelUpAnnouncement.classList.add("hidden");
    this.levelUpAnnouncement.classList.remove("fade-out");
    this.levelUpScreen.classList.remove("level-up-intro");
  }
  iniciarAvisoLevelUp() {
    if (
      !this.levelUpAtivo ||
      this.encerrado ||
      this.gameOver ||
      this.progressao.getPontosPendentes() <= 0
    ) {
      return;
    }

    this.cancelarTransicaoLevelUp();
    this.faseLevelUp = "aviso";
    this.levelUpScreen.classList.add("level-up-intro");
    this.levelUpAnnouncement.classList.remove(
      "hidden",
      "fade-out",
    );
    this.levelUpScreen.classList.remove("hidden");
    this.audio.tocar("levelUp", "levelup");

    this.levelUpTimer = setTimeout(() => {
      this.levelUpTimer = null;

      if (
        this.encerrado ||
        this.gameOver ||
        !this.levelUpAtivo
      ) {
        return;
      }

      this.levelUpAnnouncement.classList.add("fade-out");

      this.levelUpTimer = setTimeout(() => {
        this.levelUpTimer = null;

        if (
          this.encerrado ||
          this.gameOver ||
          !this.levelUpAtivo
        ) {
          return;
        }

        this.levelUpAnnouncement.classList.add("hidden");
        this.levelUpAnnouncement.classList.remove("fade-out");
        this.botaoLevelUpPressionado = null;
        this.renderizarLevelUp();
        this.levelUpScreen.classList.remove("level-up-intro");
        this.faseLevelUp = "selecao";
      }, XP_CONFIG.levelUp.duracaoFadeMs);
    }, XP_CONFIG.levelUp.duracaoAvisoMs);
  }
  abrirLevelUp() {
    if (
      this.levelUpAtivo ||
      this.encerrado ||
      this.gameOver ||
      this.personagem.morto ||
      this.progressao.getPontosPendentes() <= 0
    ) {
      return;
    }

    this.levelUpAtivo = true;
    this.pausado = true;
    this.audio.pararGrupo("jogo");
    this.audio.pararGrupo("aviso");
    this.audio.definirMultiplicadorMusicaTemporario(
      XP_CONFIG.levelUp.multiplicadorMusica,
    );
    this.controles.teclas = {};
    this.controles.mousePressionado = false;
    this.controles.mouseDireitoPressionado = false;
    document.getElementById("pause-menu").classList.add("hidden");

    const debugFoiDesativado =
      this.definirDebugMode(false);

    if (debugFoiDesativado) {
      this.renderer.draw(
        this.scene,
        this.camera.camera,
      );
    }

    this.iniciarAvisoLevelUp();
    this.controles.liberarMouse();
  }
  escolherAtributo(atributo) {
    if (
      !this.levelUpAtivo ||
      this.faseLevelUp !== "selecao" ||
      this.encerrado ||
      this.gameOver
    ) {
      return;
    }

    const pontosPendentes = this.progressao.getPontosPendentes();
    const nivelAtual = this.progressao.getNivelAtributo(atributo);
    const nivelMaximo =
      this.progressao.getNivelMaximoAtributo(atributo);

    if (pontosPendentes <= 0 || nivelAtual >= nivelMaximo) return;

    const novoNivel = nivelAtual + 1;
    if (!this.personagem.aplicarEvolucao(atributo, novoNivel)) {
      console.error(
        `Não foi possível aplicar a evolução do atributo "${atributo}".`,
      );
      return;
    }

    const nivelDistribuido =
      this.progressao.distribuirPonto(atributo);
    if (nivelDistribuido !== novoNivel) {
      console.error(
        `A progressão do atributo "${atributo}" ficou inconsistente.`,
      );
      return;
    }

    this.ui.updatePlayerHealth();
    this.ui.updatePlayerStamina();
    this.ui.updateProgressao(this.progressao);

    if (this.progressao.getPontosPendentes() > 0) {
      this.iniciarAvisoLevelUp();
    } else {
      this.faseLevelUp = "retomada";
      this.renderizarLevelUp();
      this.controles.capturarMouse();
    }
  }
  retomarAposLevelUp() {
    if (
      !this.levelUpAtivo ||
      this.encerrado ||
      this.gameOver ||
      this.progressao.getPontosPendentes() > 0 ||
      this.faseLevelUp !== "retomada" ||
      document.pointerLockElement !==
        this.renderer.getDOMElement()
    ) {
      return;
    }

    this.audio.definirMultiplicadorMusicaTemporario(1);
    this.cancelarTransicaoLevelUp();
    this.levelUpAtivo = false;
    this.pausado = false;
    this.levelUpScreen.classList.add("hidden");
    this.controles.teclas = {};
    this.controles.mousePressionado = false;
    this.controles.mouseDireitoPressionado = false;
    this.controles.consumirMovimentoMouse();
    this.controles.consumirDeltaRoda();
    this.clock.getDelta();
    this.personagem.clock.getDelta();
  }
  configurarLevelUp() {
    for (const botao of this.levelUpScreen.querySelectorAll(
      "[data-level-up-attribute]",
    )) {
      this.ouvir(botao, "pointerdown", (evento) => {
        this.botaoLevelUpPressionado = null;

        if (
          evento.isTrusted &&
          evento.button === 0 &&
          this.levelUpAtivo &&
          this.faseLevelUp === "selecao" &&
          !botao.disabled
        ) {
          this.botaoLevelUpPressionado = botao;
        }
      });

      this.ouvir(botao, "pointercancel", () => {
        this.botaoLevelUpPressionado = null;
      });

      this.ouvir(botao, "click", (evento) => {
        if (
          !evento.isTrusted ||
          !this.levelUpAtivo ||
          this.faseLevelUp !== "selecao" ||
          this.encerrado ||
          this.gameOver ||
          botao.disabled ||
          (
            evento.detail !== 0 &&
            this.botaoLevelUpPressionado !== botao
          )
        ) {
          return;
        }

        this.botaoLevelUpPressionado = null;
        this.escolherAtributo(
          evento.currentTarget.dataset.levelUpAttribute,
        );
      });
    }

    this.ouvir(
      document.getElementById("level-up-continue"),
      "click",
      (evento) => {
        if (
          !evento.isTrusted ||
          !this.levelUpAtivo ||
          this.faseLevelUp !== "retomada" ||
          this.progressao.getPontosPendentes() > 0
        ) {
          return;
        }

        this.controles.capturarMouse();
      },
    );
  }
  encerrar() {
    if (this.encerrado) return;

    this.encerrado = true;
    this.pausado = true;
    this.benchmark = null;
    this.cancelarTransicaoLevelUp();
    this.audio.definirMultiplicadorMusicaTemporario(1);
    this.audio.pararGrupo("jogo");
    this.audio.pararGrupo("aviso");
    this.audio.pararGrupo("morte");
    this.audio.pararGrupo("levelup");
    this.audio.pararMusica();
    this.levelUpAtivo = false;
    this.levelUpScreen.classList.add("hidden");
    this.feedbackXP.clear();

    this.eventos.abort();

    if (this.animacaoId !== null) {
      cancelAnimationFrame(this.animacaoId);
      this.animacaoId = null;
    }

    clearTimeout(this.avisoRoundTimer);
    clearTimeout(this.avisoRoundFimTimer);

    this.clock.stop();
    this.personagem.clock.stop();

    this.controles.liberarMouse();
    this.controles.destruir();

    this.removerInimigos();
    this.powerups.length = 0;

    this.personagem.mixer?.stopAllAction();

    this.debugEstadoJogo?.remove();
    this.avisoRound?.remove();

    this.cenario.descartarCeuNoturno();
    this.scene.clear();

    const renderer = this.renderer.renderer;

    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }
  formatarTempo(segundos) {
    const minutos = Math.floor(segundos / 60);
    const segundosRestantes = Math.floor(segundos % 60);

    return (
      String(minutos).padStart(2, "0") +
      ":" +
      String(segundosRestantes).padStart(2, "0")
    );
  }
  mostrarAvisoRound(round, roundFinal) {
    if (!this.avisoRound) return;

    if (
      this.partidaIniciada &&
      !this.pausado &&
      !this.gameOver &&
      !this.encerrado &&
      round > this.ultimoRoundSonoro
    ) {
      this.ultimoRoundSonoro = round;

      if (round >= roundFinal) {
        this.audio.definirMusica("finalRound");

        this.audio.tocarSimultaneos(
          ["finalRound1", "finalRound2"],
          "aviso",
        );
      } else {
        this.audio.tocar("newRound", "aviso");
      }
    }

    if (this.avisoRoundTimer) {
      clearTimeout(this.avisoRoundTimer);
    }
    if (this.avisoRoundFimTimer) {
      clearTimeout(this.avisoRoundFimTimer);
    }

    this.avisoRound.textContent =
      round >= roundFinal ? "FINAL ROUND" : `Round ${round}`;

    this.avisoRound.style.display = "block";
    this.avisoRound.style.opacity = "1";

    this.avisoRoundTimer = setTimeout(() => {
      this.avisoRound.style.opacity = "0";
      this.avisoRoundFimTimer = setTimeout(() => {
        this.avisoRound.style.display = "none";
      }, 500);
    }, 1500);
  }
  iniciarBenchmark(duracao = 30) {
    if (this.gameOver) {
      console.warn("Inicie o benchmark durante uma partida ativa.");
      return;
    }

    if (this.pausado) {
      console.log("Benchmark agendado. Retome o jogo para iniciar a coleta.");
    }

    if (!Number.isFinite(duracao) || duracao <= 0) {
      console.warn("Duração inválida.");
      return;
    }

    this.benchmark = {
      duracao,
      tempo: 0,
      amostras: [],
      eventosSpawn: [],
      instancing: SCENE_CONFIG.instancing,
    };

    console.log(
      `Benchmark iniciado: ${duracao}s | Instancing: ${
        SCENE_CONFIG.instancing ? "ON" : "OFF"
      }`,
    );
  }

  coletarBenchmark(delta, instanteFrame) {
    const b = this.benchmark;

    if (!b || delta <= 0) return;

    if (this.gameOver) {
      console.warn("Benchmark interrompido: fim de partida.");
      this.finalizarBenchmark();
      return;
    }

    const info = this.renderer.renderer.info.render;

    b.tempo += delta;

    b.amostras.push({
      ms: delta * 1000,
      instanteMs: instanteFrame,
      calls: info.calls,
      triangulos: info.triangles,
      inimigos: this.geradorInimigo.inimigos.length,
    });

    if (b.tempo >= b.duracao) {
      this.finalizarBenchmark();
    }
  }

  finalizarBenchmark() {
    const b = this.benchmark;
    this.benchmark = null;

    if (!b || b.amostras.length === 0) return;

    const n = b.amostras.length;
    const tempos = b.amostras
      .map((a) => a.ms)
      .sort((a, b) => a - b);

    const media = (chave) =>
      b.amostras.reduce((soma, a) => soma + a[chave], 0) / n;

    const percentil = (p) => tempos[Math.ceil(n * p) - 1];

    const qtdLentos = Math.max(1, Math.ceil(n * 0.01));
    const maisLentos = tempos.slice(-qtdLentos);

    const mediaLentos =
      maisLentos.reduce((soma, ms) => soma + ms, 0) / qtdLentos;

    console.group(
      `BENCHMARK — Instancing ${b.instancing ? "ON" : "OFF"}`,
    );

    console.table({
      "Duração (s)": b.tempo.toFixed(2),
      "Frames coletados": n,
      "FPS médio": (n / b.tempo).toFixed(2),
      "1% Low FPS": (1000 / mediaLentos).toFixed(2),
      "Frame médio (ms)": media("ms").toFixed(2),
      "Frame Time P95 (ms)": percentil(0.95).toFixed(2),
      "Frame Time P99 (ms)": percentil(0.99).toFixed(2),
      "Pior Frame Time (ms)": tempos[n - 1].toFixed(2),
      "Frames acima de 33.3 ms": tempos.filter((ms) => ms > 33.3).length,
      "Frames acima de 50 ms": tempos.filter((ms) => ms > 50).length,
      "Draw Calls médios": media("calls").toFixed(2),
      "Triângulos médios": media("triangulos").toFixed(0),
      "Inimigos médios": media("inimigos").toFixed(2),
    });

    const grupos = new Map();

    for (const a of b.amostras) {
      if (!grupos.has(a.inimigos)) {
        grupos.set(a.inimigos, {
          frames: 0,
          ms: 0,
          calls: 0,
          triangulos: 0,
        });
      }

      const g = grupos.get(a.inimigos);
      g.frames++;
      g.ms += a.ms;
      g.calls += a.calls;
      g.triangulos += a.triangulos;
    }

    console.log("Desempenho por quantidade de inimigos:");

    console.table(
      Array.from(grupos.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([inimigos, g]) => ({
          inimigos,
          frames: g.frames,
          fps: ((1000 * g.frames) / g.ms).toFixed(2),
          drawCalls: (g.calls / g.frames).toFixed(2),
          triangulos: (g.triangulos / g.frames).toFixed(0),
        })),
    );

    const referencia = b.amostras[0].instanteMs;

    console.log("Diagnostico de spawn:");

    console.table(
        b.eventosSpawn.map((evento) => {
          const framesProximos = b.amostras.filter(
            (a) =>
              a.instanteMs >= evento.inicioMs &&
              a.instanteMs <= evento.fimMs + 100,
          );

          const pico = framesProximos.reduce(
            (maior, a) => Math.max(maior, a.ms),
            0,
          );

          return {
            etapa: evento.etapa,
            tempoJogo_s: ((evento.inicioMs - referencia) / 1000).toFixed(2),
            processamento_ms: evento.duracaoMs.toFixed(2),
            picoProximo_ms: framesProximos.length ? pico.toFixed(2) : "--",
          };
        }),
    );

    console.log("Frames lentos e eventos de spawn proximos:");

    console.table(
        b.amostras
          .filter((a) => a.ms > 33.3)
          .sort((a, b) => b.ms - a.ms)
          .slice(0, 20)
          .map((a) => ({
            tempoJogo_s: ((a.instanteMs - referencia) / 1000).toFixed(2),
            frame_ms: a.ms.toFixed(2),
            inimigos: a.inimigos,
            eventos:
              b.eventosSpawn
                .filter(
                  (e) =>
                    e.inicioMs <= a.instanteMs &&
                    e.fimMs >= a.instanteMs - a.ms - 100,
                )
                .map((e) => e.etapa)
                .join(", ") || "Nenhum",
          })),
    );

    console.groupEnd();
  }

  definirDebugMode(ativo) {
    if (this.debugAtivo === ativo) return false;

    this.debugAtivo = ativo;

    if (ativo) {
      this.camera.camera.layers.enable(
        DEBUG_CONFIG.camada,
      );
    } else {
      this.camera.camera.layers.disable(
        DEBUG_CONFIG.camada,
      );
    }

    this.debugEstadoJogo.style.display =
      ativo ? "block" : "none";

    this.tempoDebugEstado = 0;

    if (ativo) {
      this.atualizarDebugEstadoJogo();
    }

    return true;
  }
  gerarInfoProgressao() {
    const progressao = this.progressao;
    const estadoProgressao = progressao.getEstado();
    const nivelPlayer =
      estadoProgressao.nivel >= XP_CONFIG.nivelMaximo
        ? "MAX"
        : estadoProgressao.nivel;
    const xpNecessaria = estadoProgressao.xpProximoNivel;
    const textoXp =
      nivelPlayer === "MAX"
        ? "MAX"
        : `${estadoProgressao.xp} / ${xpNecessaria}`;

    const textoAtributos = Object.entries(
      XP_CONFIG.atributos,
    )
      .map(([chave, cfg]) => {
        const nivel = estadoProgressao.niveisAtributos[chave];
        const bonus = nivel * cfg.incremento;
        let bonusFormatado;

        switch (chave) {
          case "vida":
            bonusFormatado = `+${bonus} HP`;
            break;
          case "stamina":
            bonusFormatado = `+${bonus}`;
            break;
          default:
            bonusFormatado =
              `+${Math.round(bonus * 100)}%`;
            break;
        }

        return (
          `${cfg.nome}: LV${nivel}` +
          ` | ${bonusFormatado}<br>`
        );
      })
      .join("");

    return (
      `<span style="color:${XP_CONFIG.corFeedback}">` +
      `Player Level: ${nivelPlayer}<br>` +
      `XP: ${textoXp}<br>` +
      `</span>` +
      textoAtributos
    );
  }
  atualizarDebugEstadoJogo() {
    if (!this.debugEstadoJogo || !this.geradorInimigo) {
      return;
    }

    const round = this.geradorInimigo.getRoundAtual();

    const roundFinal = this.geradorInimigo.getRoundFinal();

    const limite = this.geradorInimigo.getLimiteTotalAtual();

    const magos = this.geradorInimigo.getQuantidadeMagos();

    const tanks = this.geradorInimigo.getQuantidadeTanks();

    const tempoJogo = this.geradorInimigo.getTempoJogo();

    const tempoRound = this.geradorInimigo.getTempoRoundAtual();

    const textoRound = round >= roundFinal ? "FINAL" : round;

    const nivelDificuldade =
      this.geradorInimigo.getNivelDificuldadeFinal();

    const atributosMago =
      this.geradorInimigo.getAtributosInimigo("mago");

    const atributosOrc =
      this.geradorInimigo.getAtributosInimigo("tank");

    const textoDificuldade =
      round >= roundFinal
        ? `Escala FINAL: ${nivelDificuldade}<br>` +
          `Mago (spawn): ${atributosMago.vidaMaxima} HP / ${atributosMago.dano} DMG<br>` +
          `Orc (spawn): ${atributosOrc.vidaMaxima} HP / ${atributosOrc.dano} DMG<br>`
        : "";

    this.debugEstadoJogo.innerHTML =
      `Round: ${textoRound}<br>` +
      `Tempo de Jogo: ${this.formatarTempo(tempoJogo)}<br>` +
      `Tempo do Round: ${this.formatarTempo(tempoRound)}<br>` +
      textoDificuldade +
      `Qtd Máxima de Inimigos: ${limite}<br>` +
      `Qtd de Magos: ${magos}<br>` +
      `Qtd de Orcs: ${tanks}<br>` +
      `FPS: ${this.fpsMedio.toFixed(1)}<br>` +
      `Frame médio: ${
        this.fpsMedio > 0
          ? (1000 / this.fpsMedio).toFixed(1)
          : "--"
      } ms<br>` +
      `Draw Calls: ${this.renderer.renderer.info.render.calls}<br>` +
      `Triângulos: ${this.renderer.renderer.info.render.triangles}<br>` +
      `Benchmark: ${
       this.benchmark
         ? `${Math.floor(this.benchmark.tempo)}/${this.benchmark.duracao}s`
         : "Inativo"
      }` +
      `<hr style="border:0;border-top:1px solid #555">` +
      this.gerarInfoProgressao();
  }
  tentarDroparPowerUp(inimigo) {
    if (!inimigo) return;

    const posicao = inimigo.getPosition();
    const roll = Math.random();

    if (roll < POWERUP_CONFIG.chanceHealth) {
      posicao.y = 1.7;

      this.powerups.push(
        new HealthPowerUp(
          this.scene,
          posicao,
          POWERUP_CONFIG.health.cura,
          () => this.tocarEfeito("pickPowerup"),
        ),
      );

      return;
    }

    if (roll < POWERUP_CONFIG.chanceHealth + POWERUP_CONFIG.chanceStrength) {
      posicao.y = 1.5;

      this.powerups.push(
        new StrengthPowerUp(
          this.scene,
          posicao,
          POWERUP_CONFIG.strength.multiplicador,
          POWERUP_CONFIG.strength.duracao,
          () => this.tocarEfeito("pickPowerup"),
        ),
      );
    }
  }
  configurarGameOver() {
    this.ouvir(
      document.getElementById("restart-death-button"),
      "click",
      (evento) => this.aoReiniciar(evento),
    );

    this.ouvir(
      document.getElementById("gameover-quit-button"),
      "click",
      (evento) => {
        evento.currentTarget.disabled = true;

        setTimeout(() => {
          window.location.reload();
        }, 250);
      },
    );
  }
  configurarRestart() {
    this.ouvir(
      document.getElementById("restart-button"),
      "click",
      (evento) => this.aoReiniciar(evento),
    );
  }
  mostrarGameOver() {
    this.camera.modo = 1;
    this.gameOver = true;
    this.cancelarTransicaoLevelUp();
    this.audio.definirMultiplicadorMusicaTemporario(1);
    this.levelUpAtivo = false;
    this.levelUpScreen.classList.add("hidden");
    this.feedbackXP.clear();
    this.audio.pararGrupo("jogo");
    this.audio.pararGrupo("aviso");
    this.audio.pararGrupo("levelup");
    this.audio.definirMusica("gameOver");
    this.definirDebugMode(false);
    this.controles.liberarMouse();

    const pontosFinais = this.pontuacao.getValor();

    if (!this.pontuacaoRegistrada) {
      this.historico.registrar({
        pontos: pontosFinais,
        magos: this.magosAbatidos,
        orcs: this.orcsAbatidos,
        nivel: this.progressao.getEstado().nivel,
        tempo: this.geradorInimigo.getTempoJogo(),
      });
      this.pontuacaoRegistrada = true;
    }

    document.getElementById("game-over-pontuacao").textContent =
      `Pontuação final: ${pontosFinais}`;

    this.gameOverEl.classList.add("visivel");
    document.getElementById("stamina-bar").classList.add("hidden");
    document.getElementById("health-bar").classList.add("hidden");
    document.getElementById("buff-forca").classList.add("hidden");
    document.getElementById("xp-hud").classList.add("hidden");
    document.getElementById("score").classList.add("hidden");
    this.removerInimigos();
  }

  atualizarSpotGameOver() {
    const p = this.personagem.getPosition().clone();
    p.y += 0.9;
    p.project(this.camera.camera);

    const x = (p.x * 0.5 + 0.5) * 100;
    const y = (-p.y * 0.5 + 0.5) * 100;
    this.gameOverEl.style.setProperty("--x", `${x}%`);
    this.gameOverEl.style.setProperty("--y", `${y}%`);
  }
  async prepararGPU() {
    const inicio = performance.now();
    const renderer = this.renderer.renderer;

    let magoTemporario = null;

    const estadosVisibilidade = new Map();
    const estadosFrustum = new Map();

    const tornarVisivel = (objeto) => {
      if (!objeto) return;

      if (!estadosVisibilidade.has(objeto)) {
        estadosVisibilidade.set(objeto, objeto.visible);
      }

      objeto.visible = true;
    };

    const desativarFrustum = (raiz) => {
      if (!raiz) return;

      raiz.traverse((objeto) => {
        if (!objeto.isMesh && !objeto.isSprite) return;

        if (!estadosFrustum.has(objeto)) {
          estadosFrustum.set(objeto, objeto.frustumCulled);
        }

        objeto.frustumCulled = false;
      });
    };

    try {
      // Reutiliza o modelo do Mago já armazenado no cache.
      const gltf = await Inimigo.preload("./inimigo/model.glb");

      magoTemporario = SkeletonUtils.clone(gltf.scene);
      magoTemporario.scale.setScalar(0.0085);

      magoTemporario.position.copy(
        this.personagem.getPosition(),
      );

      magoTemporario.position.x += 3;

      this.scene.add(magoTemporario);
      desativarFrustum(magoTemporario);

      // Torna os modelos do pool temporariamente renderizáveis,
      // sem ativar os Orcs na lógica de gameplay.
      for (const tank of this.geradorInimigo.poolTanks) {
        tornarVisivel(tank.pivot);
        tornarVisivel(tank.healthSprite);

        desativarFrustum(tank.pivot);
        desativarFrustum(tank.healthSprite);
      }

      this.scene.updateMatrixWorld(true);

      // Compilação antecipada dos shaders.
      await renderer.compileAsync(
        this.scene,
        this.camera.camera,
      );

      // Inicializa recursos utilizados na renderização real.
      renderer.render(
        this.scene,
        this.camera.camera,
      );
    } finally {
      // Restaura todos os estados originais.
      for (const [objeto, estado] of estadosVisibilidade) {
        objeto.visible = estado;
      }

      for (const [objeto, estado] of estadosFrustum) {
        objeto.frustumCulled = estado;
      }

      if (magoTemporario) {
        this.scene.remove(magoTemporario);

        const esqueletos = new Set();

        magoTemporario.traverse((objeto) => {
          if (objeto.isSkinnedMesh && objeto.skeleton) {
            esqueletos.add(objeto.skeleton);
          }
        });

        // Libera somente os esqueletos da cópia temporária.
        for (const esqueleto of esqueletos) {
          esqueleto.dispose();
        }
      }

      this.scene.updateMatrixWorld(true);
    }

    console.log(
      "Warm-up GPU:",
      ((performance.now() - inicio) / 1000).toFixed(2) + "s",
    );
  }
  async iniciar() {
    const status =
      document.getElementById("loading-status");

    status.textContent =
      "Carregando modelos, texturas e áudio...";

    await Promise.all([
      this.cenario.renderizar(),
      this.personagem.carregar(),
      this.geradorInimigo.promessaCarregamento,
      this.audio.preload(),
      ...this.powerups.map(
        (p) => p.promessaCarregamento,
      ),
    ]);

    if (this.powerups.some((p) => !p.modelo)) {
      throw new Error(
        "Falha ao carregar os power-ups iniciais.",
      );
    }

    status.textContent =
      "Preparando a renderização...";

    await new Promise((resolve) => {
      requestAnimationFrame(resolve);
    });

    this.camera.atualizarPosicao(
      this.personagem.getPosition(),
    );

    if (SCENE_CONFIG.warmup) {
      status.textContent =
        "Preparando recursos gráficos...";

      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve);
        });
      });

      try {
        await this.prepararGPU();
      } catch (erro) {
        console.warn("Falha no warm-up da GPU:", erro);
      }
    }

    this.renderer.draw(
      this.scene,
      this.camera.camera,
    );

    const canvas = this.renderer.getDOMElement();

    if (document.pointerLockElement === canvas) {
      this.iniciarPartida();
      return;
    }

    document.getElementById("loading-title")
      .textContent = "Arena pronta";

    status.textContent =
      "Clique para iniciar a partida.";

    document.getElementById("loading-bar")
      .classList.add("hidden");

    const botao = document.getElementById(
      "loading-start-button",
    );

    botao.classList.remove("hidden");

    const aoCapturarMouse = () => {
      if (document.pointerLockElement !== canvas) return;

      document.removeEventListener(
        "pointerlockchange",
        aoCapturarMouse,
      );

      this.iniciarPartida();
    };

    this.ouvir(
      document,
      "pointerlockchange",
      aoCapturarMouse,
    );

    this.ouvir(botao, "click", () => {
      void this.audio.desbloquear();
      this.controles.capturarMouse();
    });
  }
  iniciarPartida() {
    if (this.partidaIniciada) return;

    if (
      document.pointerLockElement !==
      this.renderer.getDOMElement()
    ) {
      return;
    }

    this.partidaIniciada = true;
    this.pausado = false;

    this.audio.definirMusica("rounds");

    this.gameOverEl.classList.remove("hidden");

    this.ui.updatePlayerHealth();
    this.ui.updatePlayerStamina();
    this.ui.updateBuffForca();

    document.getElementById("loading-screen")
      .classList.add("hidden");

    document.getElementById("pause-menu")
      .classList.add("hidden");

    for (const id of [
      "health-bar",
      "stamina-bar",
      "xp-hud",
      "score",
    ]) {
      document.getElementById(id)
        .classList.remove("hidden");
    }

    this.controles.consumirMovimentoMouse();
    this.controles.consumirDeltaRoda();

    this.controles.teclas = {};
    this.controles.mousePressionado = false;
    this.controles.mouseDireitoPressionado = false;

    this.configurarPausa();
    this.configurarLevelUp();
    this.configurarGameOver();
    this.configurarRestart();

    this.mostrarAvisoRound(
      1,
      this.geradorInimigo.getRoundFinal(),
    );

    this.clock.start();
    this.personagem.clock.start();

    if (SCENE_CONFIG.benchmark.automatico) {
      this.iniciarBenchmark(
        SCENE_CONFIG.benchmark.duracao,
      );
    }

    this.animar();
  }
  configurarPausa() {
    const pauseMenu = document.getElementById("pause-menu");
    const resumeButton = document.getElementById("resume-button");
    const quitButton = document.getElementById("quit-button");

    const pausar = () => {
      if (this.gameOver || this.pausado || this.levelUpAtivo) return;

      this.pausado = true;
      this.audio.pararGrupo("jogo");
      this.audio.pararGrupo("aviso");
      this.controles.teclas[DEBUG_CONFIG.tecla] = false;

      const debugFoiDesativado =
        this.definirDebugMode(false);

      if (debugFoiDesativado) {
        this.renderer.draw(
          this.scene,
          this.camera.camera,
        );
      }

      document.getElementById("pause-attributes").innerHTML =
        this.gerarInfoProgressao();

      pauseMenu.classList.remove("hidden");
    };

    const tentarRetomar = () => {
      if (
        this.gameOver ||
        !this.pausado ||
        this.levelUpAtivo
      ) {
        return;
      }

      this.controles.capturarMouse();
    };

    this.ouvir(document, "pointerlockchange", () => {
      const mouseCapturado =
        document.pointerLockElement ===
        this.renderer.getDOMElement();

      if (!mouseCapturado) {
        if (this.levelUpAtivo) return;

        if (!this.gameOver) {
          pausar();
        }
      } else if (this.levelUpAtivo) {
        if (
          this.progressao.getPontosPendentes() > 0 ||
          this.faseLevelUp !== "retomada"
        ) {
          this.controles.liberarMouse();
          return;
        }

        this.retomarAposLevelUp();
      } else {
        if (this.pausado && !this.gameOver) {
          this.pausado = false;
          pauseMenu.classList.add("hidden");

        }
      }
    });

    this.ouvir(window, "keyup", (e) => {
      const titleScreen = document.getElementById("title-screen");
      const jogoRodando = titleScreen.classList.contains("hidden");

      if (!jogoRodando || this.gameOver || this.levelUpAtivo) return;

      if (e.code === "Escape" && this.pausado) {
        tentarRetomar();
      }
    });

    this.ouvir(resumeButton, "click", () => {
      tentarRetomar();
    });

    this.ouvir(quitButton, "click", () => {
      quitButton.disabled = true;

      setTimeout(() => {
        window.location.reload();
      }, 250);
    });
  }

  animar = () => {
    if (this.encerrado) return;

    this.animacaoId = requestAnimationFrame(this.animar);

    const mostrarDebug =
      this.partidaIniciada &&
      !this.pausado &&
      !this.gameOver &&
      this.controles.getKeyStatus(DEBUG_CONFIG.tecla) === true;

    this.definirDebugMode(mostrarDebug);

    if (this.pausado) {
      this.clock.getDelta();
      this.personagem.clock.getDelta();
      if (
        this.benchmark &&
        this.benchmark.amostras.length > 0 &&
        !this.levelUpAtivo
      ) {
        this.benchmark = null;
        console.warn("Benchmark cancelado por pausa.");
      }
      return;
    }

    const delta = this.clock.getDelta();
    const instanteFrame = performance.now();
    this.framesDesempenho++;
    this.tempoDesempenho += delta;

    if (this.tempoDesempenho >= 1) {
      this.fpsMedio = this.framesDesempenho / this.tempoDesempenho;
      this.framesDesempenho = 0;
      this.tempoDesempenho = 0;
    }

    const movimentoMouse = this.controles.consumirMovimentoMouse();

    if (!this.gameOver) {
      this.camera.moverComMouse(movimentoMouse.x, movimentoMouse.y);
    }

    if (this.controles.teclas["KeyQ"] && !this.gameOver)
      this.camera.orbitarDireita(this.personagem.getPosition());
    else if (this.controles.teclas["KeyE"] && !this.gameOver)
      this.camera.orbitarEsquerda(this.personagem.getPosition());
    const deltaRoda = this.controles.consumirDeltaRoda();

    if (deltaRoda !== 0 && !this.gameOver) {
      this.camera.ajustarZoom(deltaRoda);
    }

    if (this.controles.teclas["KeyC"] && !this.gameOver) {
      this.camera.modo = (this.camera.modo + 1) % 2;
      this.controles.teclas["KeyC"] = false;
    }

    this.personagem.atualizar(this.camera);
    if (this.personagem.morto && !this.gameOver) this.mostrarGameOver();

    if (!this.gameOver) {
      this.geradorInimigo.atualizar(
        delta,
        this.personagem.getPosition(),
        this.projeteis,
      );

      if (this.debugAtivo) {
        this.tempoDebugEstado += delta;

        if (this.tempoDebugEstado >= 0.1) {
          this.tempoDebugEstado = 0;
          this.atualizarDebugEstadoJogo();
        }
      }
    }

    for (const inimigo of this.geradorInimigo.inimigos)
      this.personagem.verificarAcerto(inimigo, this.scene);

    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.atualizar(delta);

      if (p.verificarColeta(this.personagem)) {
        this.powerups.splice(i, 1);
      }
    }

    for (let i = this.projeteis.length - 1; i >= 0; i--) {
      const p = this.projeteis[i];

      p.atualizar(delta);

      if (!p.ativo) {
        this.projeteis.splice(i, 1);
        continue;
      }

      let atingiuObstaculo = false;

      for (const obstaculo of this.cenario.hitboxesParedes) {
        if (p.hitbox.intersectsBox(obstaculo)) {
          this.tocarEfeito("fireballHit");

          p.destruir();
          this.projeteis.splice(i, 1);
          atingiuObstaculo = true;
          break;
        }
      }

      if (atingiuObstaculo) continue;

      if (this.personagem.bloquear(p.hitbox)) {
        this.tocarEfeito("fireballHit");

        p.destruir();
        this.projeteis.splice(i, 1);
        continue;
      }

      if (p.hitbox.intersectsBox(this.personagem.hitbox)) {
        this.tocarEfeito("fireballHit");

        this.personagem.dano(p.dano);

        p.destruir();
        this.projeteis.splice(i, 1);
        continue;
      }
    }

    if (this.personagem.morto && !this.gameOver) {
      this.mostrarGameOver();
    }

    if (!this.gameOver) {
      this.feedbackXP.atualizar(delta);
    }

    this.camera.atualizarPosicao(this.personagem.getPosition());
    this.renderer.draw(this.scene, this.camera.camera);
    this.coletarBenchmark(delta, instanteFrame);
    if (this.gameOver) this.atualizarSpotGameOver();
    this.ui.updatePlayerHealth();
    this.ui.updatePlayerStamina();
    this.ui.updateBuffForca();

    if (
      !this.gameOver &&
      !this.personagem.morto &&
      this.progressao.getPontosPendentes() > 0 &&
      !this.levelUpAtivo
    ) {
      this.abrirLevelUp();
    }
  };

  removerInimigos() {
    this.geradorInimigo.removerTodos();

    for (const p of this.projeteis) p.destruir();
    this.projeteis.length = 0;
  }
}

window.addEventListener("DOMContentLoaded", () => {
  const menuBackground =
    document.getElementById("menu-background");

  const menuVideo =
    document.getElementById("menu-background-video");

  menuVideo.muted = true;
  menuVideo.defaultMuted = true;

  function reproduzirVideoMenu() {
    if (
      menuBackground.classList.contains("hidden")
    ) {
      return;
    }

    if (!menuVideo.paused) return;

    const reproducao = menuVideo.play();

    if (reproducao) {
      reproducao.catch((erro) => {
        if (erro.name !== "AbortError") {
          console.warn(
            "Não foi possível reproduzir o vídeo do menu:",
            erro,
          );
        }
      });
    }
  }

  function ocultarVideoMenu() {
    menuVideo.pause();

    menuBackground.classList.add("hidden");
  }

  reproduzirVideoMenu();

  document.addEventListener(
    "pointerdown",
    (evento) => {
      if (evento.isTrusted) {
        reproduzirVideoMenu();
      }
    },
    true,
  );

  const volumeSalvo = Number(
    lerPreferencia(
      "cg-game.volume",
      String(AUDIO_CONFIG.volumePadrao),
    ),
  );

  const volumeMusicaSalvo = Number(
    lerPreferencia(
      "cg-game.volumeMusica",
      String(MUSIC_CONFIG.volumePadrao),
    ),
  );

  const audio = new GerenciadorAudio(
    volumeSalvo,
    volumeMusicaSalvo,
  );

  void audio.preload();

  audio.definirMusica("menu");

  const ativarAudio = () => {
    const desbloqueio = audio.desbloquear();

    audio.sincronizarMusica();

    return desbloqueio.then((desbloqueado) => {
      if (desbloqueado) {
        audio.sincronizarMusica();
      }

      return desbloqueado;
    });
  };

  document.addEventListener(
    "pointerdown",
    (evento) => {
      if (evento.isTrusted) {
        void ativarAudio();
      }
    },
    true,
  );

  document.addEventListener(
    "keydown",
    (evento) => {
      if (evento.isTrusted) {
        void ativarAudio();
      }
    },
    true,
  );

  document.addEventListener(
    "click",
    (evento) => {
      if (!evento.isTrusted) return;

      const desbloqueio = ativarAudio();

      const botao =
        evento.target instanceof Element
          ? evento.target.closest("button")
          : null;

      if (!botao || botao.disabled) return;

      const instanteClique = performance.now();

      if (audio.tocar("buttonClick", "interface")) {
        return;
      }

      void Promise.all([
        desbloqueio,
        audio.carregar("buttonClick"),
      ]).then(([desbloqueado, buffer]) => {
        if (!desbloqueado || !buffer) return;

        if (performance.now() - instanteClique > 500) {
          return;
        }

        audio.tocar("buttonClick", "interface");
      }).catch((erro) => {
        console.warn("Falha no áudio do botão:", erro);
      });
    },
    true,
  );

  const startButton = document.getElementById("start-button");
  const titleScreen = document.getElementById("title-screen");
  const historyButton = document.getElementById("history-button");
  const historyScreen = document.getElementById("history-screen");
  const historyList = document.getElementById("history-list");
  const historyBackButton = document.getElementById("history-back-button");
  const historico = new HistoricoPontuacao();

  const renderizarHistorico = () => {
    const registros = historico.getRegistros().sort(
      (a, b) => new Date(b.data) - new Date(a.data),
    );

    historyList.replaceChildren();

    if (registros.length === 0) {
      const mensagem = document.createElement("p");
      mensagem.textContent = "Nenhuma partida registrada.";
      historyList.appendChild(mensagem);
      return;
    }

    const formatarTempo = (tempo) => {
      if (!Number.isFinite(tempo)) return "—";

      const horas = Math.floor(tempo / 3600);
      const minutos = Math.floor((tempo % 3600) / 60);
      const segundos = Math.floor(tempo % 60);

      const mmss =
        String(minutos).padStart(2, "0") + ":" +
        String(segundos).padStart(2, "0");

      return horas > 0 ? `${horas}:${mmss}` : mmss;
    };

    for (const registro of registros) {
      const item = document.createElement("div");
      item.className = "history-item";

      const cabecalho = document.createElement("div");
      cabecalho.className = "history-item-header";

      const pontos = document.createElement("strong");
      pontos.className = "history-score";
      pontos.textContent =
        `${registro.pontos.toLocaleString("pt-BR")} pontos`;

      const data = document.createElement("span");
      data.className = "history-date";
      data.textContent =
        new Date(registro.data).toLocaleString("pt-BR");

      cabecalho.append(data, pontos);

      const stats = document.createElement("div");
      stats.className = "history-stats";

      const valores = [
        ["Magos abatidos", registro.magos ?? "—"],
        ["Orcs abatidos", registro.orcs ?? "—"],
        ["Level", registro.nivel ?? "—"],
        ["Tempo de Sobrevivência", formatarTempo(registro.tempo)],
      ];

      for (const [rotulo, valor] of valores) {
        const stat = document.createElement("div");
        const numero = document.createElement("strong");
        const label = document.createElement("span");

        numero.textContent = valor;
        label.textContent = rotulo;

        stat.append(numero, label);
        stats.appendChild(stat);
      }

      item.append(cabecalho, stats);
      historyList.appendChild(item);
    }
  };

  let iniciandoJogo = false;
  let jogoAtual = null;

  const settingsButton =
    document.getElementById("settings-button");

  const settingsScreen =
    document.getElementById("settings-screen");

  const settingsBackButton =
    document.getElementById("settings-back-button");

  const settingsSlot =
    document.getElementById("settings-slot");

  const sharedSettings =
    document.getElementById("shared-settings");

  const pauseContent =
    document.querySelector("#pause-menu .pause-content");

  const restartButton =
    document.getElementById("restart-button");

  const antialiasButton =
    document.getElementById("antialias-button");

  const sensitivitySlider =
    document.getElementById("mouse-sensitivity");

  const sensitivityValue =
    document.getElementById("mouse-sensitivity-value");

  const volumeSlider =
    document.getElementById("audio-volume");

  const volumeValue =
    document.getElementById("audio-volume-value");

  const audioMuteButton =
    document.getElementById("audio-mute-button");

  const musicaSlider =
    document.getElementById("music-volume");

  const musicaValue =
    document.getElementById("music-volume-value");

  const musicMuteButton =
    document.getElementById("music-mute-button");

  let antialias =
    lerPreferencia(
      "cg-game.antialias",
      "true",
    ) !== "false";

  const sensibilidadeSalva = Number(
    lerPreferencia(
      "cg-game.sensibilidadeMouse",
      "100",
    ),
  );

  let sensibilidadePercentual =
    Number.isFinite(sensibilidadeSalva)
      ? THREE.MathUtils.clamp(
          sensibilidadeSalva,
          50,
          150,
        )
      : 100;

  function lerUltimoVolume(chave, padrao) {
    const valor = Number(
      lerPreferencia(chave, String(padrao)),
    );

    if (!Number.isFinite(valor) || valor <= 0) {
      return padrao;
    }

    return Math.min(100, valor);
  }

  const controlesVolume = [
    {
      slider: volumeSlider,
      valor: volumeValue,
      botao: audioMuteButton,

      descricao: "efeitos",

      chave: "cg-game.volume",
      chaveUltimo: "cg-game.ultimoVolumeSFX",

      ultimoVolume:
        audio.volumeGeral > 0
          ? audio.volumeGeral
          : lerUltimoVolume(
              "cg-game.ultimoVolumeSFX",
              AUDIO_CONFIG.volumePadrao,
            ),

      obterVolume: () => audio.volumeGeral,

      definirVolume: (volume) =>
        audio.definirVolume(volume),
    },

    {
      slider: musicaSlider,
      valor: musicaValue,
      botao: musicMuteButton,

      descricao: "música",

      chave: "cg-game.volumeMusica",
      chaveUltimo: "cg-game.ultimoVolumeMusica",

      ultimoVolume:
        audio.volumeMusica > 0
          ? audio.volumeMusica
          : lerUltimoVolume(
              "cg-game.ultimoVolumeMusica",
              MUSIC_CONFIG.volumePadrao,
            ),

      obterVolume: () => audio.volumeMusica,

      definirVolume: (volume) =>
        audio.definirVolumeMusica(volume),
    },
  ];

  function atualizarControleVolume(controle) {
    const volume = controle.obterVolume();
    const mutado = volume === 0;

    controle.slider.value = volume;

    controle.valor.textContent =
      `${volume}%`;

    controle.botao.textContent =
      mutado ? "🔇" : "🔊";

    controle.botao.classList.toggle(
      "muted",
      mutado,
    );

    controle.botao.setAttribute(
      "aria-pressed",
      String(mutado),
    );

    const descricao = mutado
      ? `Reativar ${controle.descricao}`
      : `Silenciar ${controle.descricao}`;

    controle.botao.title = descricao;

    controle.botao.setAttribute(
      "aria-label",
      descricao,
    );
  }

  function aplicarVolume(controle, volume) {
    const anterior = controle.obterVolume();

    controle.definirVolume(volume);

    const aplicado = controle.obterVolume();

    if (aplicado > 0) {
      controle.ultimoVolume = aplicado;
    } else if (anterior > 0) {
      controle.ultimoVolume = anterior;
    }

    salvarPreferencia(
      controle.chave,
      aplicado,
    );

    salvarPreferencia(
      controle.chaveUltimo,
      controle.ultimoVolume,
    );

    atualizarControleVolume(controle);
  }

  for (const controle of controlesVolume) {
    controle.slider.addEventListener(
      "input",
      () => {
        aplicarVolume(
          controle,
          Number(controle.slider.value),
        );
      },
    );

    controle.botao.addEventListener(
      "click",
      () => {
        const volume = controle.obterVolume();

        aplicarVolume(
          controle,
          volume > 0
            ? 0
            : controle.ultimoVolume,
        );
      },
    );
  }

  function atualizarAntialias() {
    antialiasButton.textContent =
      `Antialiasing: ${
        antialias ? "Ativado" : "Desativado"
      }`;

    antialiasButton.setAttribute(
      "aria-pressed",
      String(antialias),
    );
  }

  function atualizarSensibilidade() {
    sensitivitySlider.value =
      sensibilidadePercentual;

    sensitivityValue.textContent =
      `${sensibilidadePercentual}%`;
  }

  function atualizarConfiguracoes() {
    atualizarAntialias();
    atualizarSensibilidade();

    for (const controle of controlesVolume) {
      atualizarControleVolume(controle);
    }
  }

  antialiasButton.addEventListener(
    "click",
    () => {
      const novoEstado = !antialias;

      if (jogoAtual) {
        if (
          !jogoAtual.pausado ||
          jogoAtual.gameOver ||
          jogoAtual.encerrado
        ) {
          return;
        }

        try {
          const novoCanvas =
            jogoAtual.renderer.alterarAntialias(
              novoEstado,
              jogoAtual.scene,
              jogoAtual.camera.camera,
            );

          jogoAtual.controles.definirCanvas(
            novoCanvas,
          );

          antialias =
            jogoAtual.renderer.antialias;
        } catch (erro) {
          console.warn(
            "Não foi possível alterar o antialiasing:",
            erro,
          );

          antialias =
            jogoAtual.renderer.antialias;
        }
      } else {
        antialias = novoEstado;
      }

      salvarPreferencia(
        "cg-game.antialias",
        antialias,
      );

      atualizarAntialias();
    },
  );

  sensitivitySlider.addEventListener(
    "input",
    () => {
      sensibilidadePercentual =
        Number(sensitivitySlider.value);

      if (jogoAtual && !jogoAtual.encerrado) {
        jogoAtual.sensibilidadePercentual =
          sensibilidadePercentual;

        jogoAtual.camera.sensibilidadeMouse =
          CAMERA_CONFIG.sensibilidadeMouse *
          (sensibilidadePercentual / 100);
      }

      salvarPreferencia(
        "cg-game.sensibilidadeMouse",
        sensibilidadePercentual,
      );

      atualizarSensibilidade();
    },
  );

  function devolverPainelParaPausa() {
    pauseContent.insertBefore(
      sharedSettings,
      restartButton,
    );
  }

  function abrirConfiguracoes() {
    if (jogoAtual || iniciandoJogo) return;

    settingsSlot.appendChild(
      sharedSettings,
    );

    atualizarConfiguracoes();

    titleScreen.classList.add("hidden");

    settingsScreen.classList.remove(
      "hidden",
    );
  }

  function fecharConfiguracoes() {
    settingsScreen.classList.add(
      "hidden",
    );

    devolverPainelParaPausa();

    titleScreen.classList.remove(
      "hidden",
    );
  }

  settingsButton.addEventListener(
    "click",
    abrirConfiguracoes,
  );

  settingsBackButton.addEventListener(
    "click",
    fecharConfiguracoes,
  );

  atualizarConfiguracoes();

  const reiniciarJogo = (evento) => {
    if (iniciandoJogo || !jogoAtual) return;

    jogoAtual.encerrar();
    jogoAtual = null;

    iniciarJogo(evento);
  };

  const iniciarJogo = async (evento) => {
    if (iniciandoJogo) return;
    iniciandoJogo = true;

    ocultarVideoMenu();

    settingsScreen.classList.add("hidden");

    devolverPainelParaPausa();

    document.getElementById("pause-menu")
      .classList.add("hidden");

    const gameOver = document.getElementById("game-over");

    gameOver.classList.remove("visivel");
    gameOver.classList.add("hidden");

    for (const id of [
      "health-bar",
      "stamina-bar",
      "xp-hud",
      "score",
      "buff-forca",
    ]) {
      document.getElementById(id).classList.add("hidden");
    }
    document.getElementById("level-up-screen")
      .classList.add("hidden");

    document.getElementById("loading-title").textContent =
      "Carregando";

    document.getElementById("loading-status").textContent =
      "Preparando a arena...";

    document.getElementById("loading-bar")
      .classList.remove("hidden");

    document.getElementById("loading-fill").style.width = "0%";

    const botaoCarregamento =
      document.getElementById("loading-start-button");

    botaoCarregamento.textContent = "Iniciar partida";
    botaoCarregamento.onclick = null;
    botaoCarregamento.classList.add("hidden");

    titleScreen.classList.add("hidden");

    const loadingScreen =
      document.getElementById("loading-screen");

    loadingScreen.classList.remove("hidden");

    const inicioCarregamento = performance.now();

    try {
      const jogo = new Jogo(
        historico,
        reiniciarJogo,
        audio,
      );
      jogoAtual = jogo;

      if (evento?.isTrusted) {
        jogo.controles.capturarMouse();
      }

      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(resolve);
        });
      });

      await jogo.iniciar();

      console.log(
        "Carregamento inicial:",
        (
          (performance.now() - inicioCarregamento)
          / 1000
        ).toFixed(2) + "s",
      );
    } catch (erro) {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }

      console.error("Erro na inicialização:", erro);
      audio.pararMusica();

      document.getElementById("loading-title")
        .textContent = "Erro de carregamento";

      document.getElementById("loading-status")
        .textContent = "Não foi possível preparar a arena.";

      document.getElementById("loading-bar")
        .classList.add("hidden");

      const botao = document.getElementById(
        "loading-start-button",
      );

      botao.textContent = "Tentar novamente";
      botao.classList.remove("hidden");

      botao.onclick = () => window.location.reload();
    } finally {
      iniciandoJogo = false;
    }
  };

  startButton.addEventListener("click", (evento) => {
    void iniciarJogo(evento);
  });
  historyButton.addEventListener("click", () => {
    renderizarHistorico();

    titleScreen.classList.add("hidden");
    historyScreen.classList.remove("hidden");
  });

  historyBackButton.addEventListener("click", () => {
    historyScreen.classList.add("hidden");
    titleScreen.classList.remove("hidden");
  });

});
