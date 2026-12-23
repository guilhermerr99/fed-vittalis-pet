import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Aviso } from '../../shared/aviso';
import { Camera } from '../../shared/camera';
import { Confirmacao } from '../../shared/confirmacao';
import { prepararFoto } from '../../shared/foto';
import { ClienteService, Pet } from './cliente.service';

/** O endereço da foto do pet na área do cliente, ou null se ele não tem foto. */
export function urlDaFoto(pet: Pet): string | null {
  return pet.foto ? `/api/portal/animais/${pet.id}/foto?v=${pet.foto}` : null;
}

/** A folha em que o tutor põe, troca ou tira a foto do pet. */
@Component({
  selector: 'app-foto-do-pet',
  imports: [Aviso, Camera],
  template: `
    <div class="fundo" (click)="ocupado() || fechar.emit()"></div>
    <div class="folha" role="dialog" aria-modal="true" aria-labelledby="foto-titulo">
      <h2 id="foto-titulo">Foto de {{ pet().nome }}</h2>
      <span class="retrato" aria-hidden="true">
        @if (url(); as u) {
          <img [src]="u" alt="" />
        } @else {
          {{ pet().nome.charAt(0).toUpperCase() }}
        }
      </span>
      <p>Ela aparece na carteirinha e ajuda a clínica a reconhecer {{ pet().nome }}.</p>
      <app-aviso tipo="erro" [texto]="erro()" />
      <button type="button" class="btn btn-primary btn-block" [disabled]="ocupado()" (click)="camera.set(true)">
        {{ ocupado() ? 'Aguarde…' : 'Usar a câmera' }}
      </button>
      <label class="btn btn-ghost btn-block" [class.parado]="ocupado()">
        Fazer upload
        <input type="file" accept="image/*" [disabled]="ocupado()" (change)="escolheu($event)" />
      </label>
      @if (url()) {
        <button type="button" class="btn btn-ghost btn-block tirar" [disabled]="ocupado()" (click)="remover()">Remover a foto</button>
      }
      <button type="button" class="btn btn-ghost btn-block" [disabled]="ocupado()" (click)="fechar.emit()">Agora não</button>
    </div>
    @if (camera()) {
      <app-camera [nome]="pet().nome" (foto)="camera.set(false); enviar($event)" (fechar)="camera.set(false)" />
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 30;
      display: grid;
      align-items: end;
      justify-items: center;
    }
    .fundo {
      position: absolute;
      inset: 0;
      background: rgb(16 24 34 / 0.5);
    }
    .folha {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: var(--e3);
      width: 100%;
      max-width: 480px;
      max-height: 92dvh;
      overflow-y: auto;
      padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
      background: var(--surface);
      border-radius: 28px 28px 0 0;
      text-align: center;
    }
    h2 {
      font-size: 20px;
      overflow-wrap: anywhere;
    }
    p {
      color: var(--ink-3);
      font-size: 14px;
    }
    .retrato {
      display: grid;
      place-items: center;
      align-self: center;
      flex: none;
      width: 148px;
      height: 148px;
      overflow: hidden;
      border-radius: 50%;
      background: var(--surface-2);
      box-shadow:
        0 0 0 4px var(--surface),
        0 0 0 6px var(--ouro);
      color: var(--noite);
      font-size: 56px;
      font-weight: 800;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    label {
      position: relative;
      cursor: pointer;
    }
    label:focus-within {
      outline: 2px solid var(--brand);
      outline-offset: 2px;
    }
    label.parado {
      opacity: 0.6;
    }
    input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }
    .tirar {
      color: var(--bad);
    }
  `,
  host: { '(document:keydown.escape)': 'ocupado() || camera() || fechar.emit()' },
})
export class FotoDoPet {
  private readonly servico = inject(ClienteService);
  private readonly confirmacao = inject(Confirmacao);

  readonly pet = input.required<Pet>();
  readonly fechar = output<void>();
  readonly feito = output<string>();

  protected readonly url = computed(() => urlDaFoto(this.pet()));
  protected readonly erro = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly camera = signal(false);

  protected escolheu(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.enviar(arquivo);
  }

  protected async enviar(arquivo: Blob): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set(null);
    let foto: Blob;
    try {
      foto = await prepararFoto(arquivo);
    } catch (e) {
      this.falhou((e as Error).message);
      return;
    }
    this.servico.guardarFoto(this.pet().id, foto).subscribe({
      next: () => this.feito.emit('Foto de ' + this.pet().nome + ' salva.'),
      error: (e: HttpErrorResponse) => this.falhou(e.error?.detail),
    });
  }

  protected async remover(): Promise<void> {
    if (this.ocupado()) return;
    const sim = await this.confirmacao.perguntar({ titulo: 'Remover a foto?', texto: `A foto de ${this.pet().nome} vai ser apagada.`, confirmar: 'Remover' });
    if (!sim || this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set(null);
    this.servico.removerFoto(this.pet().id).subscribe({
      next: () => this.feito.emit('Foto de ' + this.pet().nome + ' removida.'),
      error: (e: HttpErrorResponse) => this.falhou(e.error?.detail),
    });
  }

  private falhou(motivo?: string): void {
    this.ocupado.set(false);
    this.erro.set(motivo || 'Não foi possível salvar. Tente novamente.');
  }
}
