import * as THREE from "three";

// classe do Renderizador (WebGL)
export default class Renderer {
  constructor(antialias = true) {
    this.renderer = new THREE.WebGLRenderer({ antialias });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(this.renderer.domElement);
  }

  get antialias() {
    return this.renderer.getContextAttributes()?.antialias ?? false;
  }

  alterarAntialias(ativo, scene, camera) {
    if (this.antialias === ativo) {
      return this.getDOMElement();
    }

    const anterior = this.renderer;
    const tamanho = anterior.getSize(new THREE.Vector2());

    let novo;

    try {
      novo = new THREE.WebGLRenderer({ antialias: ativo });

      if (novo.getContextAttributes()?.antialias !== ativo) {
        throw new Error("Configuração de antialiasing indisponível.");
      }

      novo.setPixelRatio(anterior.getPixelRatio());
      novo.setSize(tamanho.x, tamanho.y);

      novo.render(scene, camera);
    } catch (erro) {
      if (novo) {
        novo.dispose();
        novo.forceContextLoss();
      }

      throw erro;
    }

    anterior.domElement.replaceWith(novo.domElement);
    this.renderer = novo;

    anterior.dispose();
    anterior.forceContextLoss();

    return novo.domElement;
  }

  draw(scene, camera) {
    this.renderer.render(scene, camera);
  }

  getDOMElement() {
    return this.renderer.domElement;
  }
}
