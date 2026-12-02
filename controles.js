export default class Controles {
  constructor(canvas = null) {
    this.teclas = {};
    this.mousePressionado = false;
    this.mouseDireitoPressionado = false;
    this.deltaRoda = 0;
    this.movimentoMouseX = 0;
    this.movimentoMouseY = 0;
    this.canvas = null;
    this.eventos = new AbortController();

    this.aoClicarCanvas = () => {
      this.capturarMouse();
    };

    window.focus();

    const ouvir = (alvo, tipo, callback) => {
      alvo.addEventListener(tipo, callback, {
        signal: this.eventos.signal,
      });
    };

    ouvir(window, "pointerdown", () => window.focus());

    ouvir(window, "keydown", (e) => {
      this.teclas[e.code] = true;
    });

    ouvir(window, "keyup", (e) => {
      this.teclas[e.code] = false;
    });

    ouvir(window, "mousedown", (e) => {
      if (e.button === 0) this.mousePressionado = true;
      else if (e.button === 2) this.mouseDireitoPressionado = true;
    });

    ouvir(window, "mouseup", (e) => {
      if (e.button === 0) this.mousePressionado = false;
      else if (e.button === 2) this.mouseDireitoPressionado = false;
    });

    ouvir(window, "contextmenu", (e) => e.preventDefault());

    ouvir(window, "wheel", (e) => {
      this.deltaRoda += e.deltaY;
    });

    ouvir(document, "mousemove", (e) => {
      if (document.pointerLockElement !== this.canvas) return;

      this.movimentoMouseX += e.movementX;
      this.movimentoMouseY += e.movementY;
    });

    ouvir(window, "blur", () => {
      this.teclas = {};
      this.mousePressionado = false;
      this.mouseDireitoPressionado = false;
    });

    this.definirCanvas(canvas, true);
  }
  definirCanvas(canvas, focar = false) {
    if (this.canvas) {
      this.canvas.removeEventListener(
        "click",
        this.aoClicarCanvas,
      );
    }

    this.canvas = canvas;

    if (!canvas) return;

    canvas.tabIndex = 0;
    canvas.style.outline = "none";

    canvas.addEventListener(
      "click",
      this.aoClicarCanvas,
    );

    if (focar) {
      canvas.focus();
    }
  }
  destruir() {
    this.eventos.abort();
    this.definirCanvas(null);

    this.teclas = {};
    this.mousePressionado = false;
    this.mouseDireitoPressionado = false;
    this.deltaRoda = 0;
    this.movimentoMouseX = 0;
    this.movimentoMouseY = 0;
  }
  getMouseState() {
    return this.mousePressionado;
  }
  getRightMouseState() {
    return this.mouseDireitoPressionado;
  }
  consumirDeltaRoda() {
    const delta = this.deltaRoda;
    this.deltaRoda = 0;
    return delta;
  }
  getKeyStatus(key) {
    return this.teclas[key];
  }
  consumirMovimentoMouse() {
    const movimento = {
      x: this.movimentoMouseX,
      y: this.movimentoMouseY,
    };

    this.movimentoMouseX = 0;
    this.movimentoMouseY = 0;

    return movimento;
  }

  capturarMouse() {
    if (!this.canvas) return;
    if (document.pointerLockElement === this.canvas) return;

    try {
      const resultado = this.canvas.requestPointerLock();

      resultado?.catch?.((erro) => {
        console.warn("Falha ao capturar mouse:", erro);
      });
    } catch (erro) {
      console.warn("Falha ao capturar mouse:", erro);
    }
  }

  liberarMouse() {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }
}
