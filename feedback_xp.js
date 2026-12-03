import * as THREE from "three";
import { XP_CONFIG } from "./config.js";

const DURACAO_FEEDBACK = 1.2;
const VELOCIDADE_SUBIDA = 0.7;

export default class FeedbackXP {
  constructor(scene) {
    this.scene = scene;
    this.sprites = [];
  }

  mostrar(inimigo, quantidade) {
    if (!inimigo || quantidade <= 0) return;

    const posicao = inimigo.getPosition();
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.font = "bold 42px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
    ctx.fillStyle = XP_CONFIG.corFeedback;

    const texto = `+${quantidade} XP`;
    ctx.strokeText(texto, canvas.width / 2, canvas.height / 2);
    ctx.fillText(texto, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(posicao);
    sprite.position.y += 2.2;
    sprite.scale.set(2.2, 0.55, 1);
    sprite.renderOrder = 1000;

    this.scene.add(sprite);
    this.sprites.push({
      sprite,
      restante: DURACAO_FEEDBACK,
    });
  }

  atualizar(delta) {
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      const feedback = this.sprites[i];
      feedback.restante -= delta;
      feedback.sprite.position.y += VELOCIDADE_SUBIDA * delta;
      feedback.sprite.material.opacity = Math.max(
        0,
        feedback.restante / DURACAO_FEEDBACK,
      );

      if (feedback.restante <= 0) {
        this.descartar(i);
      }
    }
  }

  clear() {
    for (let i = this.sprites.length - 1; i >= 0; i--) {
      this.descartar(i);
    }
  }

  descartar(indice) {
    const [{ sprite }] = this.sprites.splice(indice, 1);
    this.scene.remove(sprite);
    sprite.material.map.dispose();
    sprite.material.dispose();
  }
}
