import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { Camera } from './camera';
import { Confirmacao } from './confirmacao';
import { prepararFoto, tipoDaFoto } from './foto';
import { Icone } from './icone';

/**
 * O retrato de um animal nas telas da clínica: a foto, ou a inicial do nome se ele não tem foto. Com `editavel`, tocar
 * no retrato escolhe uma foto nova. A foto vem por HttpClient porque o pedido precisa levar o login da equipe.
 */
@Component({
  selector: 'app-foto-do-animal',
  imports: [Icone, Camera],
  template: `
    @if (editavel()) {
      <button
        type="button"
        class="retrato"
        aria-haspopup="menu"
        [attr.aria-expanded]="!!menu()"
        [class.parado]="ocupado()"
        [disabled]="ocupado()"
        [title]="(url() ? 'Trocar a foto de ' : 'Colocar a foto de ') + nome()"
        [attr.aria-label]="(url() ? 'Trocar a foto de ' : 'Colocar a foto de ') + nome()"
        (click)="abrirMenu($event)"
      >
        @if (url(); as u) {
          <img [src]="u" alt="" />
        } @else {
          <span aria-hidden="true">{{ inicial() }}</span>
        }
        <i class="enviar" aria-hidden="true"><app-icone nome="upload" [tamanho]="18" /></i>
      </button>
      <input #arquivo type="file" accept="image/*" hidden (change)="escolheu($event)" />
      @if (menu(); as m) {
        <div class="fora" (click)="menu.set(null)"></div>
        <div class="menu" role="menu" [style.top.px]="m.top" [style.left.px]="m.left">
          <button type="button" role="menuitem" (click)="menu.set(null); arquivo.click()">
            <app-icone nome="upload" [tamanho]="17" /> Fazer upload
          </button>
          <button type="button" role="menuitem" (click)="menu.set(null); camera.set(true)">
            <app-icone nome="camera" [tamanho]="17" /> Usar a câmera
          </button>
        </div>
      }
      @if (camera()) {
        <app-camera [nome]="nome()" (foto)="camera.set(false); enviar($event)" (fechar)="camera.set(false)" />
      }
      @if (url()) {
        <button type="button" class="tirar" [disabled]="ocupado()" [attr.aria-label]="'Remover a foto de ' + nome()" (click)="remover()">Remover</button>
      }
    } @else {
      <span class="retrato" aria-hidden="true">
        @if (url(); as u) {
          <img [src]="u" alt="" />
        } @else {
          {{ inicial() }}
        }
      </span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      flex: none;
      gap: 3px;
    }
    .retrato {
      position: relative;
      display: grid;
      place-items: center;
      width: var(--lado, 58px);
      height: var(--lado, 58px);
      overflow: hidden;
      border-radius: 50%;
      background: var(--surface-2);
      border: 1px solid var(--line);
      font-family: var(--font-d);
      font-weight: 800;
      font-size: calc(var(--lado, 58px) * 0.38);
      color: var(--ink);
    }
    button.retrato {
      padding: 0;
      cursor: pointer;
    }
    button.retrato:hover {
      border-color: var(--ink-3);
    }
    button.retrato:focus-visible {
      outline: 2px solid var(--brand);
      outline-offset: 2px;
    }
    .parado {
      opacity: 0.6;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .fora {
      position: fixed;
      inset: 0;
      z-index: 50;
    }
    .menu {
      position: fixed;
      z-index: 51;
      display: flex;
      flex-direction: column;
      min-width: 180px;
      padding: 6px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 12px;
      box-shadow: 0 10px 28px rgb(16 24 34 / 0.14);
    }
    .menu button {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 40px;
      padding: 0 10px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: var(--ink);
      font: inherit;
      font-size: 14px;
      text-align: left;
      cursor: pointer;
    }
    .menu button:hover,
    .menu button:focus-visible {
      background: var(--surface-2);
    }
    .enviar {
      position: absolute;
      inset: 0;
      display: grid;
      place-items: center;
      background: rgb(16 24 34 / 0.55);
      color: #fff;
      opacity: 0;
      transition: opacity 150ms ease;
    }
    button.retrato:hover .enviar,
    button.retrato:focus-visible .enviar,
    button.retrato[aria-expanded='true'] .enviar,
    button.retrato.parado .enviar {
      opacity: 1;
    }
    @media (prefers-reduced-motion: reduce) {
      .enviar {
        transition: none;
      }
    }
    .tirar {
      font-size: 11.5px;
      color: var(--ink-3);
      white-space: nowrap;
    }
    .tirar {
      padding: 0;
      border: 0;
      background: none;
      font-family: inherit;
      text-decoration: underline;
      cursor: pointer;
    }
  `,
  host: { '(document:keydown.escape)': 'menu.set(null)' },
})
export class FotoDoAnimal {
  private readonly http = inject(HttpClient);
  private readonly confirmacao = inject(Confirmacao);

  readonly animalId = input.required<string>();
  readonly nome = input.required<string>();
  readonly editavel = input(false);
  readonly erro = output<string>();

  protected readonly url = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly menu = signal<{ top: number; left: number } | null>(null);
  protected readonly camera = signal(false);

  constructor() {
    effect((aoRefazer) => {
      const pedido = this.buscar(this.animalId());
      aoRefazer(() => pedido.unsubscribe());
    });
    inject(DestroyRef).onDestroy(() => this.trocarPor(null));
  }

  protected abrirMenu(evento: Event): void {
    const r = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    const altura = 96;
    this.menu.set({ top: r.bottom + 6 + altura > window.innerHeight ? r.top - 6 - altura : r.bottom + 6, left: r.left });
  }

  protected inicial(): string {
    return this.nome().trim().charAt(0).toUpperCase();
  }

  private endereco(id: string): string {
    return `/api/tutores/animais/${id}/foto`;
  }

  private buscar(id: string) {
    return this.http.get(this.endereco(id), { responseType: 'blob' }).subscribe({
      next: (foto) => this.trocarPor(foto && foto.size ? URL.createObjectURL(foto) : null),
      // Sem a foto a tela continua servindo: fica a inicial do nome.
      error: () => this.trocarPor(null),
    });
  }

  private trocarPor(nova: string | null): void {
    const antes = this.url.call(null);
    if (antes) URL.revokeObjectURL(antes);
    this.url.set(nova);
  }

  protected escolheu(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.enviar(arquivo);
  }

  protected async enviar(arquivo: Blob): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    let foto: Blob;
    try {
      foto = await prepararFoto(arquivo);
    } catch (e) {
      this.falhou((e as Error).message);
      return;
    }
    const id = this.animalId();
    this.http.put<void>(this.endereco(id), foto, { headers: { 'Content-Type': tipoDaFoto(foto) } }).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.buscar(id);
      },
      error: (e: HttpErrorResponse) => this.falhou(e.error?.detail),
    });
  }

  protected async remover(): Promise<void> {
    if (this.ocupado()) return;
    const sim = await this.confirmacao.perguntar({ titulo: 'Remover a foto?', texto: `A foto de ${this.nome()} vai ser apagada.`, confirmar: 'Remover' });
    if (!sim || this.ocupado()) return;
    this.ocupado.set(true);
    this.http.delete<void>(this.endereco(this.animalId())).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.trocarPor(null);
      },
      error: (e: HttpErrorResponse) => this.falhou(e.error?.detail),
    });
  }

  private falhou(motivo?: string): void {
    this.ocupado.set(false);
    this.erro.emit(motivo || 'Não foi possível salvar a foto. Tente novamente.');
  }
}
