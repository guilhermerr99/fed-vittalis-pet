import { ApplicationRef, Component, ElementRef, EnvironmentInjector, Injectable, createComponent, inject, input, output, viewChild } from '@angular/core';
import { Icone } from './icone';

export interface Pergunta {
  titulo: string;
  texto: string;
  /** O que está escrito no botão que confirma: o verbo da ação, como "Remover". */
  confirmar: string;
  /** Nome do ícone em app-icone. Sem ele, a lixeira. */
  icone?: string;
}

/** A janela de "tem certeza?" do sistema. Não use direto: chame {@link Confirmacao.perguntar}. */
@Component({
  selector: 'app-confirmacao',
  imports: [Icone],
  template: `
    <dialog
      #janela
      aria-labelledby="confirmacao-titulo"
      aria-describedby="confirmacao-texto"
      (cancel)="$event.preventDefault(); resposta.emit(false)"
      (click)="$event.target === janela && resposta.emit(false)"
      (keydown.escape)="$event.stopPropagation()"
    >
      <div class="caixa">
        <span class="selo" aria-hidden="true"><app-icone [nome]="pergunta().icone ?? 'lixeira'" [tamanho]="24" /></span>
        <h2 id="confirmacao-titulo">{{ pergunta().titulo }}</h2>
        <p id="confirmacao-texto">{{ pergunta().texto }}</p>
        <div class="botoes">
          <button type="button" class="btn btn-ghost" autofocus (click)="resposta.emit(false)">Cancelar</button>
          <button type="button" class="btn sim" (click)="resposta.emit(true)">{{ pergunta().confirmar }}</button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(380px, calc(100vw - 32px));
      margin: auto;
      padding: 0;
      border: 0;
      border-radius: 22px;
      background: var(--surface);
      color: var(--ink);
      box-shadow: 0 24px 60px rgb(16 24 34 / 0.22);
    }
    dialog[open] {
      animation: entrar 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    dialog::backdrop {
      background: rgb(16 24 34 / 0.5);
      backdrop-filter: blur(2px);
    }
    .caixa {
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 28px 24px 20px;
      text-align: center;
    }
    .selo {
      display: grid;
      place-items: center;
      width: 56px;
      height: 56px;
      border-radius: 50%;
      background: var(--bad-soft);
      color: var(--bad);
    }
    h2 {
      margin-top: 16px;
      font-size: 19px;
      line-height: 1.3;
      text-wrap: balance;
      overflow-wrap: anywhere;
    }
    p {
      margin-top: 6px;
      color: var(--ink-2);
      font-size: 14.5px;
      line-height: 1.5;
      text-wrap: pretty;
      overflow-wrap: anywhere;
    }
    .botoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      width: 100%;
      margin-top: 22px;
    }
    .sim {
      background: var(--bad);
      color: #fff;
    }
    .sim:hover {
      background: color-mix(in srgb, var(--bad) 86%, #000);
    }
    @keyframes entrar {
      from {
        opacity: 0;
        transform: translateY(6px) scale(0.98);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      dialog[open] {
        animation: none;
      }
    }
  `,
})
export class JanelaDeConfirmacao {
  readonly pergunta = input.required<Pergunta>();
  readonly resposta = output<boolean>();

  private readonly janela = viewChild.required<ElementRef<HTMLDialogElement>>('janela');

  abrir(): void {
    const janela = this.janela().nativeElement;
    // O ambiente de teste não tem showModal.
    if (janela.showModal) janela.showModal();
    else janela.setAttribute('open', '');
  }
}

/** Pergunta antes de fazer o que não dá para desfazer. Usar no lugar do confirm() do navegador. */
@Injectable({ providedIn: 'root' })
export class Confirmacao {
  private readonly app = inject(ApplicationRef);
  private readonly ambiente = inject(EnvironmentInjector);

  /** @return verdadeiro se a pessoa confirmou; falso se cancelou, apertou Esc ou clicou fora */
  perguntar(pergunta: Pergunta): Promise<boolean> {
    return new Promise((resolver) => {
      const antes = document.activeElement as HTMLElement | null;
      const janela = createComponent(JanelaDeConfirmacao, { environmentInjector: this.ambiente });
      janela.setInput('pergunta', pergunta);
      janela.instance.resposta.subscribe((sim) => {
        this.app.detachView(janela.hostView);
        janela.destroy();
        antes?.focus?.();
        resolver(sim);
      });
      this.app.attachView(janela.hostView);
      document.body.appendChild(janela.location.nativeElement);
      janela.changeDetectorRef.detectChanges();
      janela.instance.abrir();
    });
  }
}
