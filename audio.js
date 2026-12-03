import {
  AUDIO_CONFIG,
  MUSIC_CONFIG,
} from "./config.js";

export default class GerenciadorAudio {
  constructor(
    volumeInicial = AUDIO_CONFIG.volumePadrao,
    volumeMusicaInicial = MUSIC_CONFIG.volumePadrao,
  ) {
    this.context = null;
    this.masterGain = null;
    this.musicGain = null;
    this.multiplicadorMusicaTemporario = 1;

    this.volumeMusica =
      this.normalizarVolumeMusica(volumeMusicaInicial);

    this.musicas = new Map();
    this.musicaDesejada = null;
    this.musicaAtual = null;
    this.musicaPausada = false;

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

    if (this.disponivel && this.context) {
      this.prepararMusicas();
    }
  }

  normalizarVolumeMusica(volume) {
    if (!Number.isFinite(volume)) {
      return MUSIC_CONFIG.volumePadrao;
    }

    return Math.max(0, Math.min(100, volume));
  }

  calcularGanhoMusica() {
    return Math.pow(
      this.volumeMusica / 100,
      MUSIC_CONFIG.expoenteVolume,
    ) * this.multiplicadorMusicaTemporario;
  }

  definirVolumeMusica(volume) {
    this.volumeMusica =
      this.normalizarVolumeMusica(volume);

    if (!this.musicGain || !this.context) return;

    const agora = this.context.currentTime;

    this.musicGain.gain.cancelScheduledValues(agora);

    if (this.volumeMusica === 0) {
      this.musicGain.gain.setValueAtTime(
        0,
        agora,
      );
    } else {
      this.musicGain.gain.setTargetAtTime(
        this.calcularGanhoMusica(),
        agora,
        0.02,
      );
    }
  }

  definirMultiplicadorMusicaTemporario(valor) {
    this.multiplicadorMusicaTemporario =
      Number.isFinite(valor)
        ? Math.max(0, Math.min(1, valor))
        : 1;

    this.definirVolumeMusica(this.volumeMusica);
  }

  prepararMusicas() {
    if (!this.context || this.musicGain) return;

    try {
      this.musicGain = this.context.createGain();

      this.musicGain.gain.value =
        this.calcularGanhoMusica();

      this.musicGain.connect(
        this.context.destination,
      );
    } catch (erro) {
      console.warn(
        "Falha ao inicializar volume musical:",
        erro,
      );

      this.musicGain = null;
      return;
    }

    for (const [nome, cfg] of Object.entries(
      MUSIC_CONFIG.faixas,
    )) {
      try {
        const elemento = new Audio();

        elemento.preload = "auto";
        elemento.loop = true;
        elemento.volume = 1;

        const source =
          this.context.createMediaElementSource(
            elemento,
          );

        const gain = this.context.createGain();

        gain.gain.value = 0;

        source.connect(gain);
        gain.connect(this.musicGain);

        const registro = {
          nome,
          cfg,
          elemento,
          source,
          gain,
          timerFade: null,
          tentativa: null,
        };

        elemento.addEventListener("error", () => {
          console.warn(
            `Falha ao carregar música "${nome}".`,
            elemento.error,
          );
        });

        this.musicas.set(nome, registro);

        elemento.src = `./audio/${cfg.arquivo}`;
      } catch (erro) {
        console.warn(
          `Falha ao preparar música "${nome}":`,
          erro,
        );
      }
    }
  }

  ajustarFadeMusica(registro, destino, duracao) {
    const agora = this.context.currentTime;
    const parametro = registro.gain.gain;

    if (
      typeof parametro.cancelAndHoldAtTime ===
      "function"
    ) {
      parametro.cancelAndHoldAtTime(agora);
    } else {
      const ganhoAtual = parametro.value;

      parametro.cancelScheduledValues(agora);

      parametro.setValueAtTime(
        ganhoAtual,
        agora,
      );
    }

    if (duracao <= 0) {
      parametro.setValueAtTime(
        destino,
        agora,
      );
    } else {
      parametro.linearRampToValueAtTime(
        destino,
        agora + duracao,
      );
    }
  }

  pararFaixaMusical(registro, reiniciar = true) {
    if (!registro) return;

    clearTimeout(registro.timerFade);
    registro.timerFade = null;
    registro.tentativa = null;

    registro.elemento.pause();

    this.ajustarFadeMusica(
      registro,
      0,
      0,
    );

    if (reiniciar) {
      try {
        registro.elemento.currentTime = 0;
      } catch {
        // O arquivo pode não estar carregado.
      }
    }
  }

  desvanecerMusica(registro) {
    if (!registro) return;

    clearTimeout(registro.timerFade);
    registro.timerFade = null;
    registro.tentativa = null;

    const duracao = Math.max(
      0,
      MUSIC_CONFIG.duracaoFade,
    );

    if (
      registro.elemento.paused ||
      duracao === 0
    ) {
      this.pararFaixaMusical(registro);
      return;
    }

    this.ajustarFadeMusica(
      registro,
      0,
      duracao,
    );

    registro.timerFade = setTimeout(() => {
      if (this.musicaAtual === registro) return;

      this.pararFaixaMusical(registro);
    }, duracao * 1000 + 30);
  }

  definirMusica(nome) {
    if (!this.musicas.has(nome)) return false;

    if (this.musicaDesejada !== nome) {
      const registro = this.musicas.get(nome);

      this.pararFaixaMusical(registro);

      this.musicaDesejada = nome;
      this.musicaPausada = false;
    }

    return this.sincronizarMusica();
  }

  sincronizarMusica() {
    if (
      !this.disponivel ||
      !this.context ||
      !this.musicGain ||
      this.musicaPausada ||
      !this.musicaDesejada
    ) {
      return false;
    }

    const registro = this.musicas.get(
      this.musicaDesejada,
    );

    if (!registro) return false;

    if (
      this.musicaAtual === registro &&
      (
        registro.tentativa ||
        !registro.elemento.paused
      )
    ) {
      return true;
    }

    const anterior = this.musicaAtual;

    // Interrompe faixas residuais de transições
    // anteriores, mantendo apenas a atual e
    // a próxima música.
    for (const outra of this.musicas.values()) {
      if (
        outra !== registro &&
        outra !== anterior
      ) {
        this.pararFaixaMusical(outra);
      }
    }

    this.musicaAtual = registro;

    if (anterior && anterior !== registro) {
      this.desvanecerMusica(anterior);
    }

    clearTimeout(registro.timerFade);
    registro.timerFade = null;

    this.ajustarFadeMusica(
      registro,
      0,
      0,
    );

    const tentativa = {};
    registro.tentativa = tentativa;

    const confirmarReproducao = () => {
      if (registro.tentativa !== tentativa) {
        return;
      }

      registro.tentativa = null;

      if (
        this.musicaAtual !== registro ||
        this.musicaPausada ||
        this.musicaDesejada !== registro.nome
      ) {
        return;
      }

      this.ajustarFadeMusica(
        registro,
        registro.cfg.volume,
        MUSIC_CONFIG.duracaoFade,
      );
    };

    const tratarFalha = (erro) => {
      if (registro.tentativa !== tentativa) {
        return;
      }

      registro.tentativa = null;

      if (this.musicaAtual === registro) {
        this.musicaAtual = null;

        this.pararFaixaMusical(
          registro,
          false,
        );
      }

      if (
        erro?.name !== "NotAllowedError" &&
        erro?.name !== "AbortError"
      ) {
        console.warn(
          `Falha ao reproduzir "${registro.nome}":`,
          erro,
        );
      }
    };

    try {
      // play() é chamado diretamente, permitindo
      // o desbloqueio durante um gesto do usuário.
      const reproducao = registro.elemento.play();

      Promise.resolve(reproducao)
        .then(confirmarReproducao)
        .catch(tratarFalha);

      return true;
    } catch (erro) {
      tratarFalha(erro);
      return false;
    }
  }

  pausarMusica() {
    this.musicaPausada = true;

    for (const registro of this.musicas.values()) {
      const preservarPosicao =
        registro.nome === this.musicaDesejada;

      this.pararFaixaMusical(
        registro,
        !preservarPosicao,
      );
    }

    this.musicaAtual = null;
  }

  retomarMusica() {
    this.musicaPausada = false;

    return this.sincronizarMusica();
  }

  pararMusica() {
    this.musicaDesejada = null;
    this.musicaAtual = null;
    this.musicaPausada = false;

    for (const registro of this.musicas.values()) {
      this.pararFaixaMusical(registro);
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

    if (this.volumeGeral === 0) {
      this.masterGain.gain.setValueAtTime(
        0,
        agora,
      );
    } else {
      this.masterGain.gain.setTargetAtTime(
        this.calcularGanho(),
        agora,
        0.02,
      );
    }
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
