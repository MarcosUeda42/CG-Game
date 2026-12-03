import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import Projetil from "./projetil.js";
import { MAGE_CONFIG, DEBUG_CONFIG } from "./config.js";

const ESCALA_MODELO = 0.0085;
const loaderModeloInimigo = new GLTFLoader();
const cacheModelosInimigos = new Map();

function carregarModeloInimigo(url) {
  if (!cacheModelosInimigos.has(url)) {
    const promessa = new Promise((resolve, reject) => {
      loaderModeloInimigo.load(url, resolve, undefined, reject);
    });

    cacheModelosInimigos.set(url, promessa);
  }

  return cacheModelosInimigos.get(url);
}

export default class Inimigo {
  static preload(url) {
    return carregarModeloInimigo(url);
  }

  constructor(
    url,
    scene,
    x,
    y,
    z,
    rotacaoY,
    valorPontos = MAGE_CONFIG.recompensa,
    aoMorrer = null,
    particulas = null,
    atributos = {},
  ) {
    this.tipo = "mago";
    this.aoMedirSpawn = null;
    this.aoTocarSom = null;
    this.url = url;
    this.inimigo = null;
    this.mixer = null;
    this.scene = scene;
    this.clock = new THREE.Clock();
    this.currentAction = null;
    this.posX = x;
    this.posY = y;
    this.posZ = z;
    this.rotacaoY = rotacaoY;
    this.velocidade = MAGE_CONFIG.movimento.velocidade;
    this.distanciaMinima = MAGE_CONFIG.movimento.distanciaMinima;

    this.damageMode = false;
    this.attackMode = false;
    this.tempoDano = 0;
    this.disparoPendente = null;

    this.cooldownAtaque = MAGE_CONFIG.ataque.cooldown;
    this.tempoDesdeUltimoAtaque =
      Math.random() * MAGE_CONFIG.ataque.atrasoInicialAleatorioMax;
    this.tempoRecuperacaoAposDano = 0;
    this.distanciaDisparo = MAGE_CONFIG.ataque.distanciaDisparo;

    this.hitbox = new THREE.Box3();
    this.offsetHitbox = new THREE.Vector3(0, 0, 0);
    this.tamanhoHitbox = new THREE.Vector3(
      MAGE_CONFIG.hitboxCorpo.largura,
      MAGE_CONFIG.hitboxCorpo.altura,
      MAGE_CONFIG.hitboxCorpo.profundidade,
    );

    this.actions = {};

    this.healthMax =
      atributos.vidaMaxima ?? MAGE_CONFIG.healthMax;

    this.health = this.healthMax;

    this.danoProjetil =
      atributos.dano ?? MAGE_CONFIG.projetil.dano;
    this.removido = false;

    this.valorPontos = valorPontos;
    this.aoMorrer = aoMorrer;
    this.morteContabilizada = false;

    this.canvas = document.createElement("canvas");
    this.canvas.width = 256;
    this.canvas.height = 32;
    this.ctx = this.canvas.getContext("2d");

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.spriteMaterial = new THREE.SpriteMaterial({
      map: this.texture,
      transparent: true,
      depthTest: false,
    });
    this.healthSprite = new THREE.Sprite(this.spriteMaterial);
    this.healthSprite.renderOrder = 999;

    this.healthSprite.scale.set(1.5 / ESCALA_MODELO, 0.19 / ESCALA_MODELO, 1);
    this.healthSprite.position.set(0, 1.0 / ESCALA_MODELO, 0); // ajuste a altura aqui

    this.particulas = particulas;
    this.carregandoMagia = false;
    this.mao = null;
    this._posMao = new THREE.Vector3();
    this.offsetMao = new THREE.Vector3(0, 0, 15);
    this._tmpDirecao = new THREE.Vector3();
    this._tmpFrente = new THREE.Vector3();
    this._tmpParaAlvo = new THREE.Vector3();
    this._tmpDirecaoGiro = new THREE.Vector3();
    this._tmpQuatAlvo = new THREE.Quaternion();
    this._tmpCentro = new THREE.Vector3();
    this._tmpTamanho = new THREE.Vector3();
    this._tmpAlvoProjeteil = new THREE.Vector3();
    this._tmpDirecaoProjeteil = new THREE.Vector3();
    this._tmpAxisY = new THREE.Vector3(0, 1, 0);

    this.desenharBarra();
  }
  desenharBarra() {
    const { ctx, canvas } = this;
    const ratio = Math.max(0, this.health) / this.healthMax;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // fundo
    ctx.fillStyle = "#33333357";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // preenchimento
    ctx.fillStyle =
      ratio > 0.5 ? "#00ff00" : ratio > 0.25 ? "#fb8c00" : "#ff0000";
    ctx.fillRect(0, 0, canvas.width * ratio, canvas.height);

    // borda
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

    this.texture.needsUpdate = true; // envia o novo desenho para a GPU
  }
  dano(valor) {
    if (this.health <= 0 || this.damageMode) return false;

    this.health = Math.max(0, this.health - valor);
    this.desenharBarra();
    this.cancelarDisparoPendente();
    this.attackMode = false;

    if (this.health <= 0) {
      this.registrarMorte();
      return true;
    }

    this.damageMode = true;

    const acaoDano = this.actions["Damage"];

    if (acaoDano) {
      const duracao = acaoDano.getClip().duration;

      this.tempoDano = Number.isFinite(duracao) && duracao > 0
        ? duracao + 0.2
        : MAGE_CONFIG.ataque.duracaoDanoFallback;

      this.mudarAnimacao("Damage");
    } else {
      this.tempoDano =
        MAGE_CONFIG.ataque.duracaoDanoFallback;
    }

    return true;
  }
  registrarMorte() {
    if (this.morteContabilizada) return;

    this.morteContabilizada = true;

    if (typeof this.aoMorrer === "function") {
      this.aoMorrer(this.valorPontos, this);
    }
  }
  terminarDano() {
    if (!this.damageMode || this.health <= 0 || this.removido) {
      return;
    }

    this.damageMode = false;
    this.tempoDano = 0;
    this.tempoRecuperacaoAposDano =
      MAGE_CONFIG.ataque.recuperacaoAposDano;
    this.mudarAnimacao("Idle");
  }
  mudarAnimacao(nome, duracao = 0.1) {
    const nextAction = this.actions[nome];
    if (!nextAction || nextAction === this.currentAction) return;

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (this.currentAction) {
      const envolveDano =
        nome === "Damage" ||
        this.currentAction === this.actions["Damage"];

      this.currentAction.crossFadeTo(
        nextAction,
        duracao,
        !envolveDano,
      );
    }
    this.currentAction = nextAction;
  }
  carregar() {
    carregarModeloInimigo(this.url)
      .then((gltf) => {
        if (this.removido) return;

        const inicioClone = performance.now();

        this.inimigo = SkeletonUtils.clone(gltf.scene);

        const fimClone = performance.now();

        this.inimigo.scale.setScalar(ESCALA_MODELO);
        this.inimigo.position.set(this.posX, this.posY, this.posZ);
        this.inimigo.add(this.healthSprite);

        this.scene.add(this.inimigo);

        this.mao = this.inimigo.getObjectByName("mixamorigRightHand");

        this.helper = new THREE.Box3Helper(this.hitbox, 0xff0000);
        this.helper.layers.set(DEBUG_CONFIG.camada);
        this.scene.add(this.helper);

        this.mixer = new THREE.AnimationMixer(this.inimigo);
        gltf.animations.forEach((clip) => {
          this.actions[clip.name] = this.mixer.clipAction(clip);
        });

        const acaoDano = this.actions["Damage"];
        if (acaoDano) {
          acaoDano.setLoop(THREE.LoopOnce, 1);
          acaoDano.clampWhenFinished = true;
        }

        const acaoMorte = this.actions["Death"];
        if (acaoMorte) {
          acaoMorte.setLoop(THREE.LoopOnce, 1);
          acaoMorte.clampWhenFinished = true;
        }

        const acaoDisparo = this.actions["MagicAttack"];
        if (acaoDisparo) {
          acaoDisparo.setLoop(THREE.LoopOnce, 1);
          acaoDisparo.clampWhenFinished = true;
        }

        // quando a animação de dano termina, sai do damageMode
        this.mixer.addEventListener("finished", (e) => {
          if (this.removido) return;

          if (e.action === this.actions["Damage"]) {
            if (
              this.damageMode &&
              this.health > 0 &&
              this.currentAction === e.action
            ) {
              this.terminarDano();
            }
          } else if (e.action === this.actions["Death"]) {
            this.remover();
          } else if (e.action === this.actions["MagicAttack"]) {
            if (
              this.attackMode &&
              !this.damageMode &&
              this.health > 0 &&
              this.currentAction === e.action
            ) {
              this.terminarDisparo();
            }
          }
        });

        if (this.actions["Idle"]) {
          this.currentAction = this.actions["Idle"];
          this.currentAction.play();
        }

        const fimInicializacao = performance.now();

        this.aoMedirSpawn?.(
          "Mago: clone do modelo",
          inicioClone,
          fimClone,
        );

        this.aoMedirSpawn?.(
          "Mago: inicializacao e animacoes",
          fimClone,
          fimInicializacao,
        );
      })
      .catch((erro) => {
        console.error("Erro ao carregar modelo do inimigo:", erro);
      });
  }
  remover() {
    if (this.removido) return;
    this.removido = true;
    this.cancelarDisparoPendente();
    this.attackMode = false;

    if (this.mixer && this.inimigo) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.inimigo);
    }

    if (this.inimigo) {
      this.scene.remove(this.inimigo);
      this.inimigo = null;
    }
    this.mao = null;

    if (this.helper) this.scene.remove(this.helper);
    this.hitbox.makeEmpty();

    this.texture.dispose();
    this.spriteMaterial.dispose();
  }
  atualizar(target, delta, listaProjeteis) {
    if (this.mixer) this.mixer.update(delta);

    if (this.particulas && this.carregandoMagia && this.inimigo) {
      this.particulas.convergir(this.getPosicaoMao(), 2, 0.5, 0.25);
    }

    if (this.health <= 0) {
      this.spriteMaterial.visible = false;
      this.mudarAnimacao("Death");
      return;
    }

    if (!this.inimigo || !target) return;

    this.atualizarDisparoPendente(delta, listaProjeteis);

    if (this.damageMode) {
      this.tempoDano -= delta;

      if (this.tempoDano <= 0) {
        if (this.actions["Damage"]) {
          console.warn(
            "Mago: recuperação de dano por timeout.",
            {
              animacaoAtual: this.currentAction?.getClip().name,
              tempoAnimacao: this.actions["Damage"].time,
              pausada: this.actions["Damage"].paused,
              habilitada: this.actions["Damage"].enabled,
              vida: this.health,
            },
          );
        }

        this.terminarDano();
      }

      this.atualizarHitbox();
      return;
    }

    if (this.tempoRecuperacaoAposDano > 0) {
      this.tempoRecuperacaoAposDano = Math.max(
        0,
        this.tempoRecuperacaoAposDano - delta,
      );
    }

    if (this.attackMode) return;

    const direcao = this._tmpDirecao;
    direcao.subVectors(target, this.inimigo.position).setY(0);

    const distancia = direcao.length();

    if (distancia > this.distanciaMinima) {
      direcao.normalize();

      this.inimigo.position.addScaledVector(direcao, this.velocidade * delta);

      const alvo = Math.atan2(direcao.x, direcao.z);
      let diferenca = alvo - this.inimigo.rotation.y;
      diferenca = Math.atan2(Math.sin(diferenca), Math.cos(diferenca));
      this.inimigo.rotation.y +=
        diferenca * MAGE_CONFIG.movimento.velocidadeGiro * delta;

      this.mudarAnimacao("Run");
    } else this.mudarAnimacao("Idle");

    this.tempoDesdeUltimoAtaque += delta;
    const dist = this.inimigo.position.distanceTo(target);
    if (
      dist <= this.distanciaDisparo &&
      this.tempoDesdeUltimoAtaque >= this.cooldownAtaque &&
      this.tempoRecuperacaoAposDano <= 0
    ) {
      if (this.estaNaFrente(target)) {
        this.dispararBolaDeFogo(target);
        this.tempoDesdeUltimoAtaque = 0;
      } else this.girarParaAlvo(target, delta);
    }

    this.atualizarHitbox();
  }
  estaNaFrente(
    alvoPos,
    anguloMaxGraus = MAGE_CONFIG.ataque.anguloMaximoDisparo,
  ) {
    const frente = this._tmpFrente
      .set(0, 0, 1)
      .applyQuaternion(this.inimigo.quaternion)
      .setY(0)
      .normalize();

    const paraAlvo = this._tmpParaAlvo
      .subVectors(alvoPos, this.inimigo.position)
      .setY(0)
      .normalize();

    const limite = Math.cos(THREE.MathUtils.degToRad(anguloMaxGraus));
    return frente.dot(paraAlvo) >= limite;
  }
  atualizarHitbox() {
    if (this.health <= 0 || !this.inimigo) return;

    const centro = this._tmpCentro
      .copy(this.inimigo.position)
      .add(this.offsetHitbox);

    const metade = this._tmpTamanho
      .copy(this.tamanhoHitbox)
      .multiplyScalar(0.5);

    this.hitbox.min.copy(centro).sub(metade);
    this.hitbox.max.copy(centro).add(metade);
  }
  terminarDisparo() {
    this.cancelarDisparoPendente();
    this.attackMode = false;
    this.mudarAnimacao("Idle");
  }
  cancelarDisparoPendente() {
    this.disparoPendente = null;
    this.carregandoMagia = false;
  }
  girarParaAlvo(
    alvoPos,
    delta,
    velocidade = MAGE_CONFIG.movimento.velocidadeGiroAtaque,
  ) {
    const direcao = this._tmpDirecaoGiro
      .subVectors(alvoPos, this.inimigo.position)
      .setY(0);
    if (direcao.lengthSq() < 0.0001) return;

    const anguloAlvo = Math.atan2(direcao.x, direcao.z);
    const quatAlvo = this._tmpQuatAlvo.setFromAxisAngle(
      this._tmpAxisY,
      anguloAlvo,
    );

    this.inimigo.quaternion.slerp(quatAlvo, Math.min(1, velocidade * delta));
  }
  dispararBolaDeFogo(alvoPos) {
    this.attackMode = true;
    this.carregandoMagia = true;
    this.mudarAnimacao("MagicAttack");

    this.aoTocarSom?.("fireballCast");

    this.disparoPendente = {
      alvo: alvoPos.clone(),
      restante: MAGE_CONFIG.ataque.atrasoProjecao / 1000,
    };
  }
  atualizarDisparoPendente(delta, listaProjeteis) {
    if (!this.disparoPendente) return;

    this.disparoPendente.restante = Math.max(
      0,
      this.disparoPendente.restante - delta,
    );

    if (this.disparoPendente.restante > 0) return;

    const alvoTravado = this.disparoPendente.alvo;
    this.disparoPendente = null;
    this.carregandoMagia = false;

    if (
      !this.attackMode ||
      this.damageMode ||
      this.health <= 0 ||
      this.removido ||
      !this.inimigo
    ) {
      return;
    }

    const origem = this.getPosicaoMao();
    const alvo = this._tmpAlvoProjeteil.copy(alvoTravado).setY(origem.y);
    const direcao = this._tmpDirecaoProjeteil.subVectors(alvo, origem);
    if (direcao.lengthSq() < 0.0001) return;

    const anguloDesvio =
      (Math.random() - 0.5) * Math.PI * MAGE_CONFIG.ataque.desvioMaximo;
    direcao.applyAxisAngle(this._tmpAxisY, anguloDesvio).normalize();

    this.particulas?.explosao(origem, 25, 2.5, 0.5);
    listaProjeteis.push(
      new Projetil(
        this.scene,
        origem,
        direcao,
        MAGE_CONFIG.projetil.velocidade,
        MAGE_CONFIG.projetil.tempoVida,
        this.danoProjetil,
      ),
    );
  }
  getPosition() {
    if (this.inimigo) {
      return this.inimigo.position.clone();
    }

    return new THREE.Vector3(this.posX, this.posY, this.posZ);
  }
  isDead() {
    return this.health <= 0;
  }
  getPosicaoMao(destino = this._posMao) {
    if (this.mao) {
      // converte o offset local do osso para o mundo (acompanha a rotação da mão)
      destino.copy(this.offsetMao);
      this.mao.localToWorld(destino);
    } else {
      destino.copy(this.inimigo.position).setY(1);
    }
    return destino;
  }
}
