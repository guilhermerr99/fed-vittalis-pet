import { Component, computed, input } from '@angular/core';
import { FotoDoAnimal } from './foto-do-animal';
import { AnimalDaLinha, resumoDosAnimais } from './resumo-dos-animais';

/** Os animais de uma linha de tabela: retratos juntos, os nomes e o resumo por espécie embaixo. */
@Component({
  selector: 'app-animais-da-linha',
  imports: [FotoDoAnimal],
  template: `
    @if (animais().length) {
      @let r = resumo();
      <div class="pets">
        <span class="fotos" aria-hidden="true">
          @for (a of r.mostrados; track a.id + versao()) {
            <app-foto-do-animal style="--lado: 36px" [class.inativo]="a.ativo === false" [animalId]="a.id" [nome]="a.nome ?? '?'" />
          }
          @if (r.resto) {
            <span class="resto">+{{ r.resto }}</span>
          }
        </span>
        <span class="quem">
          <b [title]="r.todos">{{ r.nomes }}</b>
          <small>{{ r.detalhe }}</small>
        </span>
      </div>
    } @else {
      <span class="vazio">Nenhum animal</span>
    }
  `,
  styles: `
    .pets {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .fotos {
      display: flex;
      align-items: center;
      flex: none;
    }

    .fotos > * {
      border-radius: 50%;
      box-shadow: 0 0 0 2px var(--surface);
    }

    .fotos > * + * {
      margin-left: -10px;
    }

    app-foto-do-animal {
      position: relative;
      background: var(--surface);
    }

    app-foto-do-animal.inativo {
      filter: grayscale(1);
    }

    .resto {
      position: relative;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      background: var(--surface-2);
      border: 1px solid var(--line);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink-2);
    }

    .quem {
      display: flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.35;
    }

    .quem b {
      font-weight: 600;
      color: var(--ink);
    }

    .quem small {
      font-size: 12.5px;
      color: var(--ink-3);
    }

    .vazio {
      color: var(--ink-3);
    }
  `,
})
export class AnimaisDaLinha {
  readonly animais = input.required<readonly AnimalDaLinha[]>();
  /** Muda quando as fotos podem ter mudado, para serem buscadas de novo. */
  readonly versao = input(0);

  protected readonly resumo = computed(() => resumoDosAnimais(this.animais()));
}
