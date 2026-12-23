import { Component, OnDestroy, afterNextRender, inject, input, output, signal } from '@angular/core';
import { Aviso } from '../../shared/aviso';
import { mensagemDeErro } from '../login/login';
import { ClienteService, PlanoDoCliente } from './cliente.service';

interface Campo {
  mount(id: string): Campo;
  unmount(): void;
}

interface MercadoPagoSdk {
  fields: {
    create(tipo: string, opcoes: { placeholder: string }): Campo;
    createCardToken(dados: { cardholderName: string; identificationType: string; identificationNumber: string }): Promise<{ id: string }>;
  };
}

type ComSdk = Window & { MercadoPago?: new (chave: string, opcoes: { locale: string }) => MercadoPagoSdk };

const SDK = 'https://sdk.mercadopago.com/js/v2';

function carregarSdk(): Promise<void> {
  if ((window as ComSdk).MercadoPago) return Promise.resolve();
  return new Promise((ok, falhou) => {
    const script = document.createElement('script');
    script.src = SDK;
    script.onload = () => ok();
    script.onerror = () => {
      script.remove();
      falhou(new Error('sdk'));
    };
    document.head.appendChild(script);
  });
}

/**
 * Troca o cartão da mensalidade. Número, validade e código são campos do próprio Mercado Pago (iframes): o cartão vai
 * direto para lá, e o nosso servidor recebe só o token.
 */
@Component({
  selector: 'app-trocar-cartao',
  imports: [Aviso],
  template: `
    <div class="fundo" (click)="fechar.emit()"></div>
    <form class="folha" role="dialog" aria-modal="true" aria-labelledby="troca-titulo" (submit)="enviar($event)" novalidate>
      <div>
        <h2 id="troca-titulo">Trocar o cartão</h2>
        <p>Plano {{ plano().nome }} · {{ plano().numero }}. As próximas mensalidades passam a ser cobradas no cartão novo.</p>
      </div>
      <div class="field">
        <span class="rotulo">Número do cartão</span>
        <div id="mp-numero" class="campo"></div>
      </div>
      <div class="dupla">
        <div class="field">
          <span class="rotulo">Validade</span>
          <div id="mp-validade" class="campo"></div>
        </div>
        <div class="field">
          <span class="rotulo">Código de segurança</span>
          <div id="mp-codigo" class="campo"></div>
        </div>
      </div>
      <div class="field">
        <label for="troca-nome">Nome impresso no cartão</label>
        <input id="troca-nome" class="inp" autocomplete="cc-name" [value]="nome()" (input)="nome.set(valor($event))" />
      </div>
      <div class="field">
        <label for="troca-cpf">CPF do titular do cartão</label>
        <input id="troca-cpf" class="inp" inputmode="numeric" autocomplete="off" maxlength="14" [value]="cpf()" (input)="cpf.set(valor($event))" />
      </div>
      <app-aviso tipo="erro" [texto]="erro()" />
      <button type="submit" class="btn btn-primary btn-block" [disabled]="!pronto() || ocupado()">
        {{ ocupado() ? 'Trocando…' : pronto() ? 'Usar este cartão' : 'Carregando…' }}
      </button>
      <button type="button" class="btn btn-ghost btn-block" [disabled]="ocupado()" (click)="fechar.emit()">Cancelar</button>
    </form>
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
      max-height: 94dvh;
      overflow-y: auto;
      padding: 22px 20px calc(20px + env(safe-area-inset-bottom));
      background: var(--surface);
      border-radius: 28px 28px 0 0;
    }
    h2 {
      font-size: 20px;
    }
    p {
      margin-top: 4px;
      color: var(--ink-3);
      font-size: 14px;
    }
    .rotulo {
      font-size: 13px;
      font-weight: 600;
      color: var(--ink-2);
    }
    .campo {
      height: 52px;
      padding: 0 14px;
      border: 1px solid var(--line-2);
      border-radius: var(--r-md);
      background: var(--surface);
    }
    .dupla {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--e3);
    }
  `,
})
export class TrocarCartao implements OnDestroy {
  private readonly servico = inject(ClienteService);

  readonly plano = input.required<PlanoDoCliente>();
  readonly chave = input.required<string>();
  readonly fechar = output<void>();
  readonly trocado = output<void>();

  protected readonly nome = signal('');
  protected readonly cpf = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly pronto = signal(false);
  protected readonly ocupado = signal(false);

  private mp: MercadoPagoSdk | null = null;
  private campos: Campo[] = [];
  private destruido = false;

  constructor() {
    afterNextRender(() => void this.montar());
  }

  private async montar(): Promise<void> {
    try {
      await carregarSdk();
      if (this.destruido) return;
      const Sdk = (window as ComSdk).MercadoPago!;
      this.mp = new Sdk(this.chave(), { locale: 'pt-BR' });
      this.campos = [
        this.mp.fields.create('cardNumber', { placeholder: '0000 0000 0000 0000' }).mount('mp-numero'),
        this.mp.fields.create('expirationDate', { placeholder: 'MM/AA' }).mount('mp-validade'),
        this.mp.fields.create('securityCode', { placeholder: '123' }).mount('mp-codigo'),
      ];
      this.pronto.set(true);
    } catch {
      this.erro.set('Não foi possível abrir o formulário do cartão. Verifique a internet e tente de novo.');
    }
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected async enviar(evento: Event): Promise<void> {
    evento.preventDefault();
    if (!this.mp || this.ocupado()) return;
    const cpf = this.cpf().replace(/\D/g, '');
    if (!this.nome().trim() || cpf.length !== 11) {
      this.erro.set('Preencha o nome impresso no cartão e o CPF do titular.');
      return;
    }
    this.ocupado.set(true);
    this.erro.set(null);
    let token: string;
    try {
      token = (await this.mp.fields.createCardToken({ cardholderName: this.nome().trim(), identificationType: 'CPF', identificationNumber: cpf })).id;
    } catch {
      this.ocupado.set(false);
      this.erro.set('Confira o número, a validade e o código de segurança do cartão.');
      return;
    }
    this.servico.trocarCartao(this.plano().id, token).subscribe({
      next: () => this.trocado.emit(),
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  ngOnDestroy(): void {
    this.destruido = true;
    for (const campo of this.campos) {
      try {
        campo.unmount();
      } catch {
        // O SDK já tirou o campo da tela.
      }
    }
  }
}
