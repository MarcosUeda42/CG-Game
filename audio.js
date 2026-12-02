import { AUDIO_CONFIG } from "./config.js";

export default class GerenciadorAudio {
  constructor(volumeInicial = AUDIO_CONFIG.volumePadrao) {
    this.context = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.carregamentos = new Map();
    this.sonsAtivos = new Set();
    this.volumeGeral = this.normalizarVolume(volumeInicial);
    this.AudioContextClass =
      typeof window !== "undefined"
        ? window.AudioContext || window.webkitAudioContext
        : null;
    this.disponivel = Boolean(this.AudioContextClass);

    if (this.disponivel) {
      try {
        this.context = new this.AudioContextClass();
        this.masterGain = this.context.createGain();
        this.masterGain.gain.value = this.volumeGeral / 100;
        this.masterGain.connect(this.context.destination);
      } catch (erro) {
        console.warn("Não foi possível inicializar o áudio:", erro);
        this.disponivel = false;
        this.context = null;
        this.masterGain = null;
      }
    } else {
      console.info("Web Audio API não está disponível neste navegador.");
    }

    if (typeof document !== "undefined" && this.disponivel) {
      const desbloquearPorInteracao = () => {
        void this.desbloquear();
      };

      document.addEventListener("pointerdown", desbloquearPorInteracao);
      document.addEventListener("keydown", desbloquearPorInteracao);
      document.addEventListener("touchstart", desbloquearPorInteracao, {
        passive: true,
      });
    }
  }

  normalizarVolume(volume) {
    if (!Number.isFinite(volume)) return AUDIO_CONFIG.volumePadrao;
    return Math.max(0, Math.min(100, volume));
  }

  async desbloquear() {
    if (!this.disponivel || !this.context) return false;

    try {
      if (this.context.state === "suspended") {
        await this.context.resume();
      }
      return this.context.state === "running";
    } catch (erro) {
      console.warn("Não foi possível reativar o contexto de áudio:", erro);
      return false;
    }
  }

  async carregar(nome) {
    const cfg = AUDIO_CONFIG.efeitos[nome];
    if (!cfg || !this.disponivel || !this.context) return null;
    if (this.buffers.has(nome)) return this.buffers.get(nome);
    if (this.carregamentos.has(nome)) return this.carregamentos.get(nome);

    const carga = (async () => {
      try {
        const resposta = await fetch(`./audio/${cfg.arquivo}`);
        if (!resposta.ok) {
          throw new Error(`Resposta HTTP ${resposta.status}`);
        }

        const dados = await resposta.arrayBuffer();
        try {
          const buffer = await this.context.decodeAudioData(dados.slice(0));
          this.buffers.set(nome, buffer);
          return buffer;
        } catch (erro) {
          console.warn(`Falha ao decodificar o áudio "${nome}":`, erro);
          return null;
        }
      } catch (erro) {
        console.warn(`Falha ao carregar o áudio "${nome}":`, erro);
        return null;
      } finally {
        this.carregamentos.delete(nome);
      }
    })();

    this.carregamentos.set(nome, carga);
    return carga;
  }

  async preload() {
    if (!this.disponivel) return;

    await Promise.all(
      Object.entries(AUDIO_CONFIG.efeitos).map(([nome]) =>
        this.carregar(nome),
      ),
    );
  }

  async tocar(nome) {
    const cfg = AUDIO_CONFIG.efeitos[nome];
    if (!cfg) return false;

    return this.tocarSimultaneos([nome]);
  }

  async tocarSimultaneos(nomes) {
    if (!this.disponivel || !this.context || !this.masterGain) return false;

    const efeitos = nomes.map((nome) => ({
      nome,
      cfg: AUDIO_CONFIG.efeitos[nome],
    }));
    if (efeitos.some(({ cfg }) => !cfg)) return false;

    await this.desbloquear();

    const buffers = await Promise.all(
      efeitos.map(({ nome }) =>
        this.buffers.get(nome) || this.carregar(nome),
      ),
    );
    if (buffers.some((buffer) => !buffer)) return false;

    if (
      this.sonsAtivos.size + efeitos.length >
      AUDIO_CONFIG.maxSonsSimultaneos
    ) {
      return false;
    }

    const fontes = [];
    try {
      efeitos.forEach(({ cfg }, indice) => {
        const source = this.context.createBufferSource();
        const gainIndividual = this.context.createGain();
        gainIndividual.gain.value = cfg.volume;
        source.buffer = buffers[indice];
        source.connect(gainIndividual);
        gainIndividual.connect(this.masterGain);
        source.onended = () => this.sonsAtivos.delete(source);
        fontes.push(source);
      });

      const inicio = this.context.currentTime + 0.02;
      for (const source of fontes) {
        this.sonsAtivos.add(source);
        source.start(inicio);
      }
      return true;
    } catch (erro) {
      for (const source of fontes) {
        this.sonsAtivos.delete(source);
        source.onended = null;
        try {
          source.stop();
        } catch {
          // A fonte pode ainda não ter iniciado.
        }
      }
      console.warn("Falha ao reproduzir áudio:", erro);
      return false;
    }
  }

  reproduzir(nome) {
    return this.tocar(nome);
  }

  definirVolume(volume) {
    this.volumeGeral = this.normalizarVolume(volume);
    if (!this.masterGain) return;

    this.masterGain.gain.setTargetAtTime(
      this.volumeGeral / 100,
      this.context.currentTime,
      0.02,
    );
  }

  encerrar() {
    if (!this.context) return;

    try {
      if (typeof this.context.close === "function") {
        void this.context.close();
      }
    } catch (erro) {
      console.warn("Falha ao fechar o contexto de áudio:", erro);
    }

    this.buffers.clear();
    this.carregamentos.clear();
    this.sonsAtivos.clear();
  }
}
