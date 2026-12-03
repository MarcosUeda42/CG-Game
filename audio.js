import { AUDIO_CONFIG } from "./config.js";

export default class GerenciadorAudio {
  constructor(volumeInicial = AUDIO_CONFIG.volumePadrao) {
    this.context = null;
    this.masterGain = null;

    this.buffers = new Map();
    this.carregamentos = new Map();
    this.sonsAtivos = new Set();
    this.promessaPreload = null;

    this.volumeGeral = this.normalizarVolume(volumeInicial);

    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;

    this.disponivel = Boolean(AudioContextClass);

    if (!this.disponivel) {
      console.warn("Web Audio API indisponível.");
      return;
    }

    try {
      this.context = new AudioContextClass();

      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.calcularGanho();
      this.masterGain.connect(this.context.destination);
    } catch (erro) {
      console.warn("Falha ao inicializar áudio:", erro);

      this.context = null;
      this.masterGain = null;
      this.disponivel = false;
    }
  }

  normalizarVolume(volume) {
    if (!Number.isFinite(volume)) {
      return AUDIO_CONFIG.volumePadrao;
    }

    return Math.max(0, Math.min(100, volume));
  }

  calcularGanho() {
    return Math.pow(
      this.volumeGeral / 100,
      AUDIO_CONFIG.expoenteVolume,
    );
  }

  definirVolume(volume) {
    this.volumeGeral = this.normalizarVolume(volume);

    if (!this.masterGain || !this.context) return;

    const agora = this.context.currentTime;

    this.masterGain.gain.cancelScheduledValues(agora);

    this.masterGain.gain.setTargetAtTime(
      this.calcularGanho(),
      agora,
      0.02,
    );
  }

  async desbloquear() {
    if (!this.disponivel || !this.context) return false;

    try {
      if (this.context.state === "closed") {
        return false;
      }

      if (this.context.state !== "running") {
        await this.context.resume();
      }

      return this.context.state === "running";
    } catch (erro) {
      console.warn("Falha ao desbloquear áudio:", erro);
      return false;
    }
  }

  async carregar(nome) {
    const cfg = AUDIO_CONFIG.efeitos[nome];

    if (!cfg || !this.disponivel || !this.context) {
      return null;
    }

    if (this.buffers.has(nome)) {
      return this.buffers.get(nome);
    }

    if (this.carregamentos.has(nome)) {
      return this.carregamentos.get(nome);
    }

    const carga = (async () => {
      try {
        const resposta = await fetch(
          `./audio/${cfg.arquivo}`,
        );

        if (!resposta.ok) {
          throw new Error(`HTTP ${resposta.status}`);
        }

        const dados = await resposta.arrayBuffer();

        const buffer =
          await this.context.decodeAudioData(dados);

        this.buffers.set(nome, buffer);

        return buffer;
      } catch (erro) {
        console.warn(
          `Falha ao carregar áudio "${nome}":`,
          erro,
        );

        return null;
      } finally {
        this.carregamentos.delete(nome);
      }
    })();

    this.carregamentos.set(nome, carga);

    return carga;
  }

  preload() {
    if (!this.promessaPreload) {
      this.promessaPreload = Promise.all(
        Object.keys(AUDIO_CONFIG.efeitos).map(
          (nome) => this.carregar(nome),
        ),
      ).then(() => {
        console.info(
          `Áudios carregados: ${this.buffers.size}/` +
          Object.keys(AUDIO_CONFIG.efeitos).length,
        );
      });
    }

    return this.promessaPreload;
  }

  tocar(nome, grupo = "jogo") {
    return this.tocarSimultaneos([nome], grupo);
  }

  reproduzir(nome, grupo = "jogo") {
    return this.tocar(nome, grupo);
  }

  tocarSimultaneos(nomes, grupo = "jogo") {
    if (
      !this.disponivel ||
      !this.context ||
      !this.masterGain ||
      this.context.state !== "running" ||
      this.volumeGeral === 0
    ) {
      return false;
    }

    const efeitos = nomes
      .map((nome) => ({
        cfg: AUDIO_CONFIG.efeitos[nome],
        buffer: this.buffers.get(nome),
      }))
      .filter(({ cfg, buffer }) => cfg && buffer);

    if (!efeitos.length) return false;

    const limite = AUDIO_CONFIG.maxSonsSimultaneos;

    while (
      this.sonsAtivos.size + efeitos.length > limite
    ) {
      const antigo = [...this.sonsAtivos].find(
        (registro) => registro.grupo === "jogo",
      );

      if (!antigo) return false;

      this.pararFonte(antigo);
    }

    const fontes = [];

    try {
      for (const { cfg, buffer } of efeitos) {
        const source = this.context.createBufferSource();
        const gain = this.context.createGain();

        const registro = {
          source,
          gain,
          grupo,
        };

        fontes.push(registro);

        source.buffer = buffer;
        gain.gain.value = cfg.volume;

        source.connect(gain);
        gain.connect(this.masterGain);

        source.onended = () => {
          this.limparFonte(registro);
        };
      }

      const inicio = this.context.currentTime + 0.01;

      for (const registro of fontes) {
        this.sonsAtivos.add(registro);
        registro.source.start(inicio);
      }

      return true;
    } catch (erro) {
      for (const registro of fontes) {
        this.pararFonte(registro);
      }

      console.warn("Falha ao reproduzir áudio:", erro);
      return false;
    }
  }

  limparFonte(registro) {
    this.sonsAtivos.delete(registro);

    registro.source.onended = null;
    registro.source.disconnect();
    registro.gain.disconnect();
  }

  pararFonte(registro) {
    registro.source.onended = null;

    try {
      registro.source.stop();
    } catch {
      // A fonte pode já ter terminado.
    }

    this.limparFonte(registro);
  }

  pararGrupo(grupo) {
    for (const registro of [...this.sonsAtivos]) {
      if (registro.grupo === grupo) {
        this.pararFonte(registro);
      }
    }
  }
}
