import { Component, ElementRef, OnDestroy, afterNextRender, output, signal, viewChild } from '@angular/core';
import { petDoCodigo } from '../../shared/carteirinha';

const INTERVALO_MS = 180;
const LADO_MAXIMO = 640;

/** Abre a câmera (a do celular ou a webcam) e procura o QR da carteirinha. Fecha a câmera ao sair da tela. */
@Component({
  selector: 'app-leitor-de-carteirinha',
  template: `
    <div class="fundo" (click)="fechar.emit()"></div>
    <div class="janela" role="dialog" aria-modal="true" aria-labelledby="leitor-titulo">
      <div>
        <h2 id="leitor-titulo">Ler carteirinha</h2>
        <p>Aponte a câmera para o QR code no celular do cliente.</p>
      </div>
      @if (erro()) {
        <p class="falha" role="alert">{{ erro() }}</p>
      } @else {
        <div class="quadro">
          <video #video muted playsinline></video>
          <span class="mira" aria-hidden="true"></span>
        </div>
        @if (estranho()) {
          <p role="status">Esse QR code não é de uma carteirinha Vittalis Pet.</p>
        }
      }
      <button type="button" class="btn btn-ghost btn-block" (click)="fechar.emit()">Cancelar</button>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 60;
      display: grid;
      place-items: center;
      padding: 16px;
    }
    .fundo {
      position: absolute;
      inset: 0;
      background: rgb(16 24 34 / 0.55);
    }
    .janela {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--e3);
      width: 100%;
      max-width: 440px;
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      padding: 20px;
      background: var(--surface);
      border-radius: var(--r-lg);
      box-shadow: var(--sombra-3);
    }
    h2 {
      font-size: 20px;
    }
    p {
      margin-top: 4px;
      color: var(--ink-3);
      font-size: 14px;
    }
    .falha {
      margin: 0;
      padding: 12px 14px;
      border-radius: var(--r-md);
      background: var(--surface);
      border: 1px solid color-mix(in srgb, var(--bad) 32%, var(--line));
      color: var(--bad);
    }
    .quadro {
      position: relative;
      aspect-ratio: 1;
      overflow: hidden;
      border-radius: var(--r-md);
      background: #101822;
    }
    video {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .mira {
      position: absolute;
      inset: 18%;
      border: 3px solid rgb(255 255 255 / 0.85);
      border-radius: var(--r-md);
      pointer-events: none;
    }
  `,
})
export class LeitorDeCarteirinha implements OnDestroy {
  /** O id do animal da carteirinha lida. */
  readonly lido = output<string>();
  readonly fechar = output<void>();

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected readonly erro = signal<string | null>(null);
  protected readonly estranho = signal(false);

  private camera: MediaStream | null = null;
  private relogio: ReturnType<typeof setTimeout> | null = null;
  private encerrado = false;

  constructor() {
    afterNextRender(() => void this.abrir());
  }

  private async abrir(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.erro.set('Este navegador não dá acesso à câmera. Busque o cliente pelo nome ou CPF.');
      return;
    }
    try {
      const [{ default: jsQR }, camera] = await Promise.all([
        import('jsqr'),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
      ]);
      this.camera = camera;
      const video = this.video()?.nativeElement;
      if (this.encerrado || !video) {
        this.desligar();
        return;
      }
      // O atributo "muted" do template não basta: sem a propriedade, o navegador barra o vídeo de começar sozinho.
      video.muted = true;
      video.srcObject = camera;
      await video.play();
      const tela = document.createElement('canvas');
      const pincel = tela.getContext('2d', { willReadFrequently: true });
      if (!pincel) throw new Error('canvas');
      const olhar = () => {
        if (this.encerrado) return;
        const escala = Math.min(1, LADO_MAXIMO / Math.max(video.videoWidth, video.videoHeight, 1));
        const largura = Math.round(video.videoWidth * escala);
        const altura = Math.round(video.videoHeight * escala);
        if (largura && altura) {
          tela.width = largura;
          tela.height = altura;
          pincel.drawImage(video, 0, 0, largura, altura);
          const achado = jsQR(pincel.getImageData(0, 0, largura, altura).data, largura, altura);
          if (achado?.data) {
            const animal = petDoCodigo(achado.data);
            if (animal) {
              this.desligar();
              this.lido.emit(animal);
              return;
            }
            this.estranho.set(true);
          }
        }
        this.relogio = setTimeout(olhar, INTERVALO_MS);
      };
      olhar();
    } catch (e: unknown) {
      this.desligar();
      const nome = e instanceof DOMException ? e.name : '';
      this.erro.set(
        nome === 'NotAllowedError'
          ? 'A câmera está bloqueada. Libere a câmera para este site no navegador e tente de novo.'
          : nome === 'NotFoundError'
            ? 'Nenhuma câmera encontrada neste aparelho. Busque o cliente pelo nome ou CPF.'
            : 'Não foi possível abrir a câmera. Veja se outro programa está usando e tente de novo.',
      );
    }
  }

  private desligar(): void {
    if (this.relogio) clearTimeout(this.relogio);
    this.relogio = null;
    this.camera?.getTracks().forEach((faixa) => faixa.stop());
    this.camera = null;
  }

  ngOnDestroy(): void {
    this.encerrado = true;
    this.desligar();
  }
}
