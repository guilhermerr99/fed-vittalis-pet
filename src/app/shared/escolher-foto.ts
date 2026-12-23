import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { Camera } from './camera';
import { prepararFoto } from './foto';
import { Icone } from './icone';

/**
 * Escolher a foto de um animal que ainda não existe: por upload ou pela câmera. Só guarda a foto e avisa quem a usa;
 * quem salva o animal é que envia a foto depois.
 */
@Component({
  selector: 'app-escolher-foto',
  imports: [Icone, Camera],
  template: `
    <div class="campo">
      <span class="retrato" aria-hidden="true">
        @if (url(); as u) {
          <img [src]="u" alt="" />
        } @else {
          {{ inicial() }}
        }
      </span>
      <div class="textos">
        <b>Foto <small>(opcional)</small></b>
        <div class="botoes">
          <button type="button" class="btn btn-ghost btn-sm" (click)="arquivo.click()"><app-icone nome="upload" [tamanho]="16" />Fazer upload</button>
          <button type="button" class="btn btn-ghost btn-sm" (click)="camera.set(true)"><app-icone nome="camera" [tamanho]="16" />Usar a câmera</button>
          @if (url()) {
            <button type="button" class="btn btn-ghost btn-sm" (click)="tirar()">Remover</button>
          }
        </div>
        @if (problema(); as p) {
          <small class="erro" role="alert">{{ p }}</small>
        }
      </div>
    </div>
    <input #arquivo type="file" accept="image/*" hidden (change)="escolheu($event)" />
    @if (camera()) {
      <app-camera [nome]="nome() || 'o animal'" (foto)="camera.set(false); usar($event)" (fechar)="camera.set(false)" />
    }
  `,
  styles: `
    .campo {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .retrato {
      display: grid;
      place-items: center;
      flex: none;
      width: 72px;
      height: 72px;
      overflow: hidden;
      border-radius: 50%;
      background: var(--surface-2);
      border: 1px solid var(--line);
      font-family: var(--font-d);
      font-weight: 800;
      font-size: 27px;
      color: var(--ink);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .textos {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .textos small {
      font-weight: 400;
      color: var(--ink-3);
    }
    .textos small.erro {
      color: var(--bad, #b42318);
    }
    .botoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class EscolherFoto {
  /** O nome do animal, para a inicial e para o título da câmera. */
  readonly nome = input('');
  readonly escolhida = output<Blob | null>();

  protected readonly url = signal<string | null>(null);
  protected readonly camera = signal(false);
  protected readonly problema = signal<string | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.trocarPor(null));
  }

  protected inicial(): string {
    return this.nome().trim().charAt(0).toUpperCase();
  }

  protected escolheu(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.usar(arquivo);
  }

  protected async usar(arquivo: Blob): Promise<void> {
    this.problema.set(null);
    try {
      const pronta = await prepararFoto(arquivo);
      this.trocarPor(URL.createObjectURL(pronta));
      this.escolhida.emit(pronta);
    } catch (e) {
      this.problema.set((e as Error).message);
    }
  }

  protected tirar(): void {
    this.trocarPor(null);
    this.escolhida.emit(null);
  }

  private trocarPor(nova: string | null): void {
    const antes = this.url.call(null);
    if (antes) URL.revokeObjectURL(antes);
    this.url.set(nova);
  }
}
