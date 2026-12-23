import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, input, signal } from '@angular/core';
import { ReaisPipe } from '../../shared/dinheiro';

interface Pedido {
  id: string;
  tipo: 'TROCA_DE_PLANO' | 'CANCELAMENTO' | 'DESCONTO_PARA_FICAR';
  situacao: 'AGENDADO' | 'FEITO' | 'DESFEITO';
  valeEm: string;
  planoNome?: string;
  planoAnteriorNome?: string;
  multaCentavos: number;
  reembolsoIntegral: boolean;
  descontoPercentual?: number;
  motivo?: string;
  criadoEm: string;
}

/** O que o tutor fez sozinho na área do cliente, neste contrato. Sem nenhum pedido, não ocupa lugar na tela. */
@Component({
  selector: 'app-pedidos-do-cliente',
  imports: [DatePipe, ReaisPipe],
  template: `
    @if (pedidos().length) {
      <section class="card stack" aria-label="Pedidos do cliente pelo app">
        <h2>Pedidos do cliente pelo app</h2>
        <ul>
          @for (p of pedidos(); track p.id) {
            <li>
              <span class="muted num">{{ p.criadoEm | date: 'dd/MM/yyyy' }}</span>
              <div>
                @switch (p.tipo) {
                  @case ('TROCA_DE_PLANO') {
                    <b>Troca de plano:</b> {{ p.planoAnteriorNome }} → {{ p.planoNome }}
                    <div class="muted">
                      {{ p.situacao === 'AGENDADO' ? 'Vale a partir de ' : p.situacao === 'DESFEITO' ? 'Não chegou a valer. Estava marcada para ' : 'Marcada para ' }}{{ p.valeEm | date: 'dd/MM/yyyy' }}
                    </div>
                  }
                  @case ('CANCELAMENTO') {
                    <b>Cancelamento</b>
                    <div class="muted">{{ p.situacao === 'AGENDADO' ? 'O plano termina em ' : 'O plano terminou em ' }}{{ p.valeEm | date: 'dd/MM/yyyy' }}</div>
                    @if (p.motivo) {
                      <div class="muted">Motivo: {{ p.motivo }}</div>
                    }
                    @if (p.reembolsoIntegral) {
                      <span class="chip warn">Desistiu em até 7 dias: devolver o que foi pago</span>
                    }
                    @if (p.multaCentavos > 0) {
                      <span class="chip warn">Multa a cobrar: {{ p.multaCentavos | reais }}</span>
                    }
                  }
                  @case ('DESCONTO_PARA_FICAR') {
                    <b>Ia cancelar e ficou com {{ p.descontoPercentual }}% de desconto</b>
                    <div class="muted">Até {{ p.valeEm | date: 'dd/MM/yyyy' }}</div>
                  }
                }
              </div>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: `
    :host:empty {
      display: none;
    }
    ul {
      display: grid;
      gap: var(--e3);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 6rem minmax(0, 1fr);
      gap: var(--e2);
    }
    .chip {
      margin-top: 6px;
      white-space: normal;
    }
  `,
})
export class PedidosDoCliente {
  private readonly http = inject(HttpClient);

  readonly contratoId = input.required<string>();
  /** Muda quando a situação do contrato muda, para a lista ser buscada de novo. */
  readonly situacao = input<string>('');

  protected readonly pedidos = signal<Pedido[]>([]);

  constructor() {
    effect((limpar) => {
      this.situacao();
      const busca = this.http.get<Pedido[]>(`/api/contratos/${this.contratoId()}/pedidos-do-cliente`).subscribe({
        next: (lista) => this.pedidos.set(Array.isArray(lista) ? lista : []),
        // É informação a mais: se não vier, o resto da tela do contrato continua.
        error: () => this.pedidos.set([]),
      });
      limpar(() => busca.unsubscribe());
    });
  }
}
