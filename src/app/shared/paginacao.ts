import { Component, Signal, computed, input, signal } from '@angular/core';

export interface Paginado<T> {
  /** As linhas da página atual. */
  itens: Signal<readonly T[]>;
  /** Começa em zero, e nunca passa da última página mesmo que a lista encolha. */
  pagina: Signal<number>;
  paginas: Signal<number>;
  total: Signal<number>;
  /** Posição, na lista inteira, da primeira linha da página. */
  inicio: Signal<number>;
  ir(pagina: number): void;
}

/** Divide em páginas uma lista que já está inteira na tela. */
export function paginar<T>(lista: () => readonly T[], tamanho = 8): Paginado<T> {
  const escolhida = signal(0);
  const total = computed(() => lista().length);
  const paginas = computed(() => Math.max(1, Math.ceil(total() / tamanho)));
  const pagina = computed(() => Math.min(escolhida(), paginas() - 1));
  const inicio = computed(() => pagina() * tamanho);
  return {
    itens: computed(() => lista().slice(inicio(), inicio() + tamanho)),
    pagina,
    paginas,
    total,
    inicio,
    ir: (p) => escolhida.set(Math.max(0, p)),
  };
}

@Component({
  selector: 'app-paginacao',
  template: `
    @if (de().paginas() > 1 || (sempre() && de().total() > 0)) {
      <div class="row" style="justify-content: flex-end">
        <span class="muted">Página {{ de().pagina() + 1 }} de {{ de().paginas() }} · {{ de().total() }} {{ rotulo() }}</span>
        <button type="button" class="btn btn-ghost btn-sm" [disabled]="de().pagina() === 0" (click)="de().ir(de().pagina() - 1)">Anterior</button>
        <button type="button" class="btn btn-ghost btn-sm" [disabled]="de().pagina() + 1 >= de().paginas()" (click)="de().ir(de().pagina() + 1)">Próxima</button>
      </div>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class Paginacao {
  readonly de = input.required<Paginado<unknown>>();
  readonly rotulo = input.required<string>();
  /** Mostra também quando tudo cabe numa página só. */
  readonly sempre = input(false);
}
