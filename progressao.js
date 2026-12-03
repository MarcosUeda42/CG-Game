import { XP_CONFIG } from "./config.js";

export default class Progressao {
  constructor() {
    this.nivel = 0;
    this.xp = 0;
    this.xpProximoNivel = XP_CONFIG.xpInicial;
    this.pontosPendentes = 0;
    this.niveisAtributos = Object.fromEntries(
      Object.keys(XP_CONFIG.atributos).map((atributo) => [
        atributo,
        0,
      ]),
    );
  }

  adicionarXP(tipoInimigo) {
    if (this.nivel >= XP_CONFIG.nivelMaximo) return 0;

    const recompensa = XP_CONFIG.recompensas[tipoInimigo];
    if (!Number.isFinite(recompensa) || recompensa <= 0) return 0;

    this.xp += recompensa;

    while (
      this.nivel < XP_CONFIG.nivelMaximo &&
      this.xp >= this.xpProximoNivel
    ) {
      this.xp -= this.xpProximoNivel;
      this.nivel += 1;
      this.pontosPendentes += 1;
      this.xpProximoNivel += XP_CONFIG.incrementoXPPorNivel;
    }

    if (this.nivel >= XP_CONFIG.nivelMaximo) {
      this.xp = 0;
    }

    return recompensa;
  }

  distribuirPonto(atributo) {
    const cfg = XP_CONFIG.atributos[atributo];
    if (!cfg || this.pontosPendentes <= 0) return null;

    const nivelAtual = this.niveisAtributos[atributo];
    if (nivelAtual >= cfg.nivelMaximo) return null;

    const novoNivel = nivelAtual + 1;
    const niveisTotais = Object.values(this.niveisAtributos).reduce(
      (total, nivel) => total + nivel,
      0,
    );

    if (niveisTotais >= XP_CONFIG.nivelMaximo) return null;

    this.niveisAtributos[atributo] = novoNivel;
    this.pontosPendentes -= 1;

    return novoNivel;
  }

  getEstado() {
    return {
      nivel: this.nivel,
      xp: this.xp,
      xpProximoNivel:
        this.nivel >= XP_CONFIG.nivelMaximo
          ? 0
          : this.xpProximoNivel,
      pontosPendentes: this.pontosPendentes,
      niveisAtributos: { ...this.niveisAtributos },
    };
  }

  getNivelAtributo(atributo) {
    return this.niveisAtributos[atributo] ?? 0;
  }

  getNivelMaximoAtributo(atributo) {
    return XP_CONFIG.atributos[atributo]?.nivelMaximo ?? 0;
  }

  getPontosPendentes() {
    return this.pontosPendentes;
  }
}
