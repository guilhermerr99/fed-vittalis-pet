import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';

/** A câmera do aparelho (ou a webcam) numa janela: tira a foto, mostra como ficou e devolve a escolhida. */
@Component({
  selector: 'app-camera',
  template: `
    <div class="fundo" (click)="fechar.emit()"></div>
    <div class="caixa" role="dialog" aria-modal="true" aria-labelledby="camera-titulo">
      <h2 id="camera-titulo">Foto de {{ nome() }}</h2>
      @if (erro(); as e) {
        <p class="erro" role="alert">{{ e }}</p>
      } @else {
        <div class="visor">
          <video #video playsinline autoplay [muted]="true" [hidden]="!!tirada()" (loadeddata)="pronta.set(true)"></video>
          @if (tirada(); as t) {
            <img [src]="t.url" alt="A foto que você tirou" />
          } @else if (!pronta()) {
            <span>Abrindo a câmera…</span>
          }
        </div>
        @if (tirada(); as t) {
          <button type="button" class="btn btn-primary btn-block" (click)="foto.emit(t.blob)">Usar esta foto</button>
          <button type="button" class="btn btn-ghost btn-block" (click)="refazer()">Tirar outra</button>
        } @else {
          <button type="button" class="btn btn-primary btn-block" [disabled]="!pronta()" (click)="tirar()">Tirar foto</button>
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
      white-space: normal;
      text-align: center;
      font-weight: 400;
    }
    .fundo {
      position: absolute;
      inset: 0;
      background: rgb(16 24 34 / 0.6);
    }
    .caixa {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: 100%;
      max-width: 380px;
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      padding: 20px;
      background: var(--surface);
      color: var(--ink);
      border-radius: 20px;
    }
    h2 {
      font-size: 19px;
      overflow-wrap: anywhere;
    }
    .visor {
      position: relative;
      display: grid;
      place-items: center;
      width: 100%;
      aspect-ratio: 1;
      overflow: hidden;
      border-radius: 14px;
      background: #101822;
      color: #fff;
      font-size: 14px;
    }
    video,
    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    video[hidden] {
      display: none;
    }
    .erro {
      color: var(--bad);
      font-size: 14px;
    }
  `,
  host: { '(document:keydown.escape)': 'fechar.emit()' },
})
export class Camera {
  readonly nome = input.required<string>();
  /** Abre a câmera da frente, para a pessoa fotografar a si mesma. */
  readonly frontal = input(false);
  readonly foto = output<Blob>();
  readonly fechar = output<void>();

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  protected readonly pronta = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly tirada = signal<{ blob: Blob; url: string } | null>(null);
  private fluxo: MediaStream | null = null;
  private fechada = false;

  constructor() {
    afterNextRender(() => void this.abrir());
    inject(DestroyRef).onDestroy(() => {
      this.fechada = true;
      this.fluxo?.getTracks().forEach((t) => t.stop());
      this.refazer();
    });
  }

  private async abrir(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      this.erro.set('Este navegador não abre a câmera por aqui. Faça o upload de uma foto.');
      return;
    }
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: this.frontal() ? 'user' : 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } },
      });
      const video = this.video()?.nativeElement;
      if (this.fechada || !video) {
        fluxo.getTracks().forEach((t) => t.stop());
        return;
      }
      this.fluxo = fluxo;
      video.srcObject = fluxo;
      await video.play().catch(() => undefined);
    } catch (e) {
      const nome = (e as DOMException)?.name;
      this.erro.set(
        nome === 'NotAllowedError'
          ? 'A câmera está bloqueada. Libere a câmera nas permissões do navegador, ou faça o upload de uma foto.'
          : nome === 'NotFoundError'
            ? 'Não encontramos uma câmera neste aparelho. Faça o upload de uma foto.'
            : 'Não conseguimos abrir a câmera. Veja se outro programa está usando, ou faça o upload de uma foto.',
      );
    }
  }

  protected tirar(): void {
    const video = this.video()?.nativeElement;
    if (!video?.videoWidth) return;
    const corte = Math.min(video.videoWidth, video.videoHeight);
    const tela = document.createElement('canvas');
    tela.width = corte;
    tela.height = corte;
    tela.getContext('2d')?.drawImage(video, (video.videoWidth - corte) / 2, (video.videoHeight - corte) / 2, corte, corte, 0, 0, corte, corte);
    tela.toBlob(
      (blob) => {
        if (blob && !this.fechada) this.tirada.set({ blob, url: URL.createObjectURL(blob) });
      },
      'image/jpeg',
      0.9,
    );
  }

  protected refazer(): void {
    const t = this.tirada();
    if (t) URL.revokeObjectURL(t.url);
    this.tirada.set(null);
  }
}
