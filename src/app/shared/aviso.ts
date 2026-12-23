import { ChangeDetectionStrategy, Component, computed, effect, input, linkedSignal } from '@angular/core';
import { Icone } from './icone';

export type TipoDeAviso = 'erro' | 'ok' | 'info';

const TITULOS: Record<TipoDeAviso, string> = { erro: 'Erro', ok: 'Sucesso', info: 'Atenção' };
const ICONES: Record<TipoDeAviso, string> = { erro: 'x', ok: 'visto', info: 'info' };

/** Quanto tempo toda notificação fica na tela (a pessoa pode fechar antes, no X). */
const DURACAO_PADRAO_MS = 5000;

/**
 * Notificação flutuante, no canto da tela: fica visível mesmo com a página rolada e some sozinha em 5 segundos. Recebe o
 * texto do que aconteceu (ou nulo, e não mostra nada). O estilo (.notificacao) é global.
 */
@Component({
  selector: 'app-aviso',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'notificacoes' },
  template: `
    @if (visivel(); as mensagem) {
      <div [class]="'notificacao ' + tipo()" [attr.role]="tipo() === 'erro' ? 'alert' : 'status'">
        <span class="sinal"><app-icone [nome]="icone()" [tamanho]="18" /></span>
        <p><b>{{ rotulo() }}</b><span>{{ mensagem }}</span></p>
        <ng-content />
        <button type="button" class="fechar" aria-label="Fechar aviso" (click)="fechada.set(true)"><app-icone nome="x" [tamanho]="16" /></button>
      </div>
    }
  `,
})
export class Aviso {
  readonly texto = input<string | null>(null);
  readonly tipo = input<TipoDeAviso>('erro');
  /** Título no lugar do padrão do tipo (Erro, Sucesso, Atenção). */
  readonly titulo = input<string | null>(null);
  /** Tempo na tela, em milissegundos. O padrão são 5 segundos para todas. */
  readonly duracao = input<number>(DURACAO_PADRAO_MS);

  /** Volta a falso sozinho quando chega um texto novo. */
  protected readonly fechada = linkedSignal({ source: this.texto, computation: () => false });
  protected readonly visivel = computed(() => (this.fechada() ? null : this.texto()));
  protected readonly rotulo = computed(() => this.titulo() ?? TITULOS[this.tipo()]);
  protected readonly icone = computed(() => ICONES[this.tipo()]);

  constructor() {
    effect((limpar) => {
      const espera = this.duracao();
      if (espera > 0 && this.texto()) {
        const relogio = setTimeout(() => this.fechada.set(true), espera);
        limpar(() => clearTimeout(relogio));
      }
    });
  }
}
