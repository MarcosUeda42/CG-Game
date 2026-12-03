export default class HistoricoPontuacao {
  constructor(storage) {
    this.chave = "historicoPontuacoes";
    this.storage = null;

    try {
      this.storage = storage ?? window.localStorage;
    } catch (erro) {
      console.warn(
        "Não foi possível acessar o armazenamento local do histórico.",
        erro,
      );
    }

    this.registros = this.carregar();

    if (storage === undefined) {
      this.migrarHistorico();
    }
  }

  carregar(storage = this.storage) {
    try {
      const dados = storage?.getItem(this.chave);
      const registros = JSON.parse(dados ?? "[]");

      return Array.isArray(registros) ? registros : [];
    } catch (erro) {
      console.warn(
        "Não foi possível carregar o histórico de pontuações.",
        erro,
      );
      return [];
    }
  }

  migrarHistorico() {
    try {
      const antigos = this.carregar(window.sessionStorage);
      if (antigos.length === 0) return;

      for (const registro of antigos) {
        const duplicado = this.registros.some(
          (r) =>
            r.data === registro.data &&
            r.pontos === registro.pontos,
        );

        if (!duplicado) {
          this.registros.push(registro);
        }
      }

      if (this.salvar()) {
        window.sessionStorage.removeItem(this.chave);
      }
    } catch (erro) {
      console.warn(
        "Não foi possível migrar o histórico da sessão.",
        erro,
      );
    }
  }

  salvar() {
    try {
      if (!this.storage) return false;

      this.storage.setItem(
        this.chave,
        JSON.stringify(this.registros),
      );

      return true;
    } catch (erro) {
      console.warn(
        "Não foi possível salvar o histórico.",
        erro,
      );
      return false;
    }
  }

  registrar({ pontos, magos, orcs, nivel, tempo }) {
    if (!Number.isFinite(pontos) || pontos < 0) {
      console.warn("Pontuação inválida; o histórico não foi registrado.");
      return;
    }

    const registro = {
      pontos,
      magos,
      orcs,
      nivel,
      tempo: Math.floor(tempo),
      data: new Date().toISOString(),
    };

    this.registros.push(registro);
    this.salvar();

    return registro;
  }

  getRegistros() {
    return [...this.registros];
  }

  limpar() {
    this.registros = [];
    this.salvar();
  }
}
