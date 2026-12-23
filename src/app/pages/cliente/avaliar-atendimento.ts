import { Component, inject, input, output, signal } from '@angular/core';
import { Aviso } from '../../shared/aviso';
import { mensagemDeErro } from '../login/login';
import { ClienteService, Uso } from './cliente.service';

/** As estrelas para o tutor avaliar um atendimento concluído. O comentário só aparece depois de escolher a nota. */
@Component({
  selector: 'app-avaliar-atendimento',
  imports: [Aviso],
  template: `
    <section class="caixa">
      <div>
        <h3>Como foi o atendimento de {{ pet() }}?</h3>
        <p>{{ uso().procedimento }} · {{ quando() }}</p>
      </div>
      <div class="estrelas" role="group" aria-label="Nota do atendimento">
        @for (n of [1, 2, 3, 4, 5]; track n) {
          <button
            type="button"
            [class.acesa]="n <= nota()"
            [attr.aria-pressed]="n === nota()"
            [attr.aria-label]="n === 1 ? '1 estrela' : n + ' estrelas'"
            (click)="nota.set(n)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m12 2.8 2.83 5.74 6.34.92-4.59 4.47 1.08 6.31L12 17.26l-5.66 2.98 1.08-6.31-4.59-4.47 6.34-.92z" />
            </svg>
          </button>
        }
      </div>
      @if (nota()) {
        <div class="field">
          <label for="comentario">Quer contar como foi? (opcional)</label>
          <textarea id="comentario" class="inp" rows="3" maxlength="240" [value]="comentario()" (input)="escrever($event)"></textarea>
        </div>
        <app-aviso tipo="erro" [texto]="erro()" />
        <button type="button" class="btn btn-primary btn-block" [disabled]="ocupado()" (click)="enviar()">
          {{ ocupado() ? 'Enviando…' : 'Enviar avaliação' }}
        </button>
      }
    </section>
  `,
  styles: `
    .caixa {
      display: flex;
      flex-direction: column;
      gap: var(--e3);
      padding: 18px;
      background: var(--surface);
      border-radius: 22px;
      box-shadow:
        0 0 0 1px rgb(17 28 41 / 0.05),
        0 6px 20px -8px rgb(17 28 41 / 0.12);
    }
    h3 {
      font-size: 16px;
    }
    p {
      margin-top: 2px;
      color: var(--ink-3);
      font-size: 13px;
    }
    .estrelas {
      display: flex;
      justify-content: space-between;
      max-width: 280px;
    }
    .estrelas button {
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      border: 0;
      border-radius: var(--r-md);
      background: transparent;
      color: var(--line-2);
      cursor: pointer;
    }
    .estrelas svg {
      width: 34px;
      height: 34px;
      fill: none;
      stroke: var(--ink-3);
      stroke-width: 1.6;
      stroke-linejoin: round;
    }
    .estrelas .acesa svg {
      fill: #c9a54c;
      stroke: #c9a54c;
    }
    textarea {
      resize: vertical;
    }
  `,
})
export class AvaliarAtendimento {
  private readonly servico = inject(ClienteService);

  readonly uso = input.required<Uso>();
  readonly pet = input.required<string>();
  readonly quando = input.required<string>();
  readonly avaliado = output<number>();

  protected readonly nota = signal(0);
  protected readonly comentario = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly ocupado = signal(false);

  protected escrever(evento: Event): void {
    this.comentario.set((evento.target as HTMLTextAreaElement).value);
  }

  protected enviar(): void {
    const id = this.uso().id;
    if (!id || !this.nota() || this.ocupado()) return;
    this.ocupado.set(true);
    this.erro.set(null);
    this.servico.avaliar(id, this.nota(), this.comentario().trim()).subscribe({
      next: () => this.avaliado.emit(this.nota()),
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }
}
