import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal, untracked } from '@angular/core';
import { mensagemDeErro } from '../pages/login/login';
import { AuthService } from '../core/auth/auth.service';
import { FotosDeUsuarios } from '../core/auth/fotos-de-usuarios';
import { Usuario } from '../core/auth/auth.models';
import { Aviso } from './aviso';
import { Camera } from './camera';
import { Confirmacao } from './confirmacao';
import { prepararFoto } from './foto';
import { FotoDoUsuario } from './foto-do-usuario';
import { Icone } from './icone';

/** A janela em que a pessoa logada edita o próprio perfil: o nome e a foto. */
@Component({
  selector: 'app-editar-perfil',
  imports: [Aviso, Camera, FotoDoUsuario, Icone],
  template: `
    <div class="fundo" (click)="fechar.emit()"></div>
    <div class="caixa" role="dialog" aria-modal="true" aria-labelledby="perfil-titulo">
      <h2 id="perfil-titulo">Editar perfil</h2>
      <app-foto-do-usuario [usuarioId]="usuario().id" [nome]="usuario().nome" />
      <input #arquivo type="file" accept="image/*" hidden (change)="escolheu($event)" />
      <div class="foto-acoes">
        <button type="button" class="btn btn-ghost btn-sm" [disabled]="ocupado()" (click)="arquivo.click()">
          <app-icone nome="upload" [tamanho]="16" /> Fazer upload
        </button>
        <button type="button" class="btn btn-ghost btn-sm" [disabled]="ocupado()" (click)="camera.set(true)">
          <app-icone nome="camera" [tamanho]="16" /> Usar a câmera
        </button>
      </div>
      @if (url()) {
        <button type="button" class="remover" [disabled]="ocupado()" (click)="remover()">Remover a foto</button>
      }
      <form (submit)="salvar($event)" novalidate>
        <div class="field">
          <label for="perfil-nome">Seu nome</label>
          <input id="perfil-nome" class="inp" maxlength="120" autocomplete="name" [value]="nome()" (input)="escrever($event)" />
          <small>É o nome que aparece no menu e na auditoria.</small>
        </div>
        <app-aviso tipo="erro" [texto]="erro()" />
        <div class="botoes">
          <button type="button" class="btn btn-ghost" (click)="fechar.emit()">Cancelar</button>
          <button type="submit" class="btn btn-primary" [disabled]="ocupado() || !nome().trim()">{{ ocupado() ? 'Salvando…' : 'Salvar' }}</button>
        </div>
      </form>
    </div>
    @if (camera()) {
      <app-camera [nome]="usuario().nome" [frontal]="true" (foto)="camera.set(false); enviar($event)" (fechar)="camera.set(false)" />
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 55;
      display: grid;
      place-items: center;
      padding: 16px;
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
      align-items: center;
      width: 100%;
      max-width: 400px;
      max-height: calc(100dvh - 32px);
      overflow-y: auto;
      padding: 22px 22px 20px;
      background: var(--surface);
      color: var(--ink);
      border-radius: 22px;
    }
    h2 {
      font-size: 19px;
    }
    app-foto-do-usuario {
      --lado: 120px;
      margin-top: 18px;
    }
    .foto-acoes {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 14px;
    }
    .remover {
      margin-top: 8px;
      min-height: 32px;
      padding: 0 8px;
      border: 0;
      background: none;
      color: var(--ink-3);
      font: inherit;
      font-size: 13px;
      text-decoration: underline;
      cursor: pointer;
    }
    .remover:hover {
      color: var(--bad);
    }
    form {
      display: flex;
      flex-direction: column;
      gap: 14px;
      width: 100%;
      margin-top: 18px;
      padding-top: 18px;
      border-top: 1px solid var(--line);
    }
    .botoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
  `,
  host: { '(document:keydown.escape)': 'escapou()' },
})
export class EditarPerfil {
  private readonly fotos = inject(FotosDeUsuarios);
  private readonly auth = inject(AuthService);
  private readonly confirmacao = inject(Confirmacao);

  readonly usuario = input.required<Usuario>();
  readonly fechar = output<void>();

  private readonly foto = computed(() => {
    const id = this.usuario().id;
    return untracked(() => this.fotos.de(id));
  });
  protected readonly url = computed(() => this.foto()());
  protected readonly camera = signal(false);
  protected readonly ocupado = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly nome = linkedSignal(() => this.usuario().nome);

  protected escrever(evento: Event): void {
    this.nome.set((evento.target as HTMLInputElement).value);
  }

  protected salvar(evento: Event): void {
    evento.preventDefault();
    const nome = this.nome().trim();
    if (this.ocupado() || !nome) return;
    if (nome === this.usuario().nome) {
      this.fechar.emit();
      return;
    }
    this.ocupado.set(true);
    this.erro.set(null);
    this.auth.alterarNome(nome).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.fechar.emit();
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  protected escapou(): void {
    // Com a câmera aberta, o Esc fecha só a câmera.
    if (!this.camera()) this.fechar.emit();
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
    this.erro.set(null);
    let foto: Blob;
    try {
      foto = await prepararFoto(arquivo);
    } catch (e) {
      this.falhou((e as Error).message);
      return;
    }
    this.fotos.guardar(this.usuario().id, foto).subscribe({
      next: () => this.ocupado.set(false),
      error: (e: HttpErrorResponse) => this.falhou(e.error?.detail),
    });
  }

  protected async remover(): Promise<void> {
    if (this.ocupado()) return;
    const sim = await this.confirmacao.perguntar({ titulo: 'Remover a sua foto?', texto: 'No lugar dela voltam a aparecer as suas iniciais.', confirmar: 'Remover' });
    if (!sim || this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set(null);
    this.fotos.remover(this.usuario().id).subscribe({
      next: () => this.ocupado.set(false),
      error: (e: HttpErrorResponse) => this.falhou(e.error?.detail),
    });
  }

  private falhou(motivo?: string): void {
    this.ocupado.set(false);
    this.erro.set(motivo || 'Não foi possível salvar a foto. Tente novamente.');
  }
}
