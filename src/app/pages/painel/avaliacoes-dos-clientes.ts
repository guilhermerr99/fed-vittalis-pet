import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FotoDoAnimal } from '../../shared/foto-do-animal';
import { Paginacao, Paginado } from '../../shared/paginacao';

interface Avaliacao {
  nota: number;
  comentario?: string | null;
  quando: string;
  animalId: string;
  animal: string;
  tutor: string;
  procedimento: string;
}

interface Resumo {
  total: number;
  media: number;
  recentes: Avaliacao[];
}

/** Quantas avaliações aparecem de cada vez. */
const POR_PAGINA = 5;

/** As notas que os clientes deram aos atendimentos. É um complemento do painel: se a consulta falhar, não aparece. */
@Component({
  selector: 'app-avaliacoes-dos-clientes',
  imports: [DatePipe, DecimalPipe, FotoDoAnimal, Paginacao],
  template: `
    @if (resumo(); as r) {
      <section class="card stack" aria-label="Avaliações dos clientes">
        <div>
          <h2>Avaliações dos clientes</h2>
          @if (r.total) {
            <p class="sub">Média {{ (r.media | number: '1.1-1' : 'en-US')?.replace('.', ',') }} de 5, em {{ r.total }} {{ r.total === 1 ? 'avaliação' : 'avaliações' }}.</p>
          } @else {
            <p class="sub">Os clientes avaliam os atendimentos pela área do cliente.</p>
          }
        </div>
        @if (r.recentes.length) {
          <ul>
            @for (a of r.recentes; track $index) {
              <li>
                <span class="quem">
                  <app-foto-do-animal class="foto" [animalId]="a.animalId" [nome]="a.animal" />
                  <span class="estrelas" role="img" [attr.aria-label]="a.nota + ' de 5'">{{ '★★★★★'.slice(0, a.nota) }}<i>{{ '★★★★★'.slice(a.nota) }}</i></span>
                </span>
                <span class="texto">
                  <b>{{ a.animal }} · {{ a.procedimento }}</b>
                  @if (a.comentario) {
                    <span>{{ a.comentario }}</span>
                  }
                  <small>{{ a.tutor }} · {{ a.quando | date: 'dd/MM/yyyy' }}</small>
                </span>
              </li>
            }
          </ul>
          <app-paginacao [de]="paginado" rotulo="avaliações" />
        } @else {
          <p class="muted">Nenhuma avaliação ainda.</p>
        }
      </section>
    }
  `,
  styles: `
    .sub {
      color: var(--ink-3);
      font-size: 14px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      align-items: flex-start;
      gap: var(--e3);
      padding: 12px 0;
      border-top: 1px solid var(--line);
    }
    li:first-child {
      border-top: 0;
    }
    .quem {
      display: flex;
      flex: none;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      width: 76px;
    }
    .foto {
      --lado: 48px;
    }
    .texto {
      display: flex;
      flex-direction: column;
      flex: 1;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .estrelas {
      color: #c9a54c;
      font-size: 12px;
      letter-spacing: 0;
      white-space: nowrap;
    }
    .estrelas i {
      font-style: normal;
      color: var(--line-2);
    }
    small {
      color: var(--ink-3);
    }
  `,
})
export class AvaliacoesDosClientes {
  private readonly http = inject(HttpClient);

  protected readonly resumo = signal<Resumo | null>(null);
  private readonly escolhida = signal(0);

  /** As páginas vêm do servidor, uma de cada vez; isto só dá à paginação o que ela precisa saber. */
  protected readonly paginado: Paginado<Avaliacao> = {
    itens: computed(() => this.resumo()?.recentes ?? []),
    pagina: this.escolhida,
    paginas: computed(() => Math.max(1, Math.ceil((this.resumo()?.total ?? 0) / POR_PAGINA))),
    total: computed(() => this.resumo()?.total ?? 0),
    inicio: computed(() => this.escolhida() * POR_PAGINA),
    ir: (pagina) => this.carregar(pagina),
  };

  constructor() {
    this.carregar(0);
  }

  private carregar(pagina: number): void {
    this.http.get<Resumo>('/api/avaliacoes', { params: { pagina, tamanho: POR_PAGINA } }).subscribe({
      next: (r) => {
        if (!r || !Array.isArray(r.recentes)) {
          this.resumo.set(null);
          return;
        }
        this.resumo.set(r);
        this.escolhida.set(pagina);
      },
      // Se uma página nova falha, fica a que já está na tela; só some se nunca carregou.
      error: () => this.resumo.update((atual) => (pagina === 0 ? null : atual)),
    });
  }
}
