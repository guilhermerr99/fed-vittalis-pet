import { DatePipe } from '@angular/common';
import { Component, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Aviso } from '../../shared/aviso';
import { ReaisPipe } from '../../shared/dinheiro';
import { FotoDoAnimal } from '../../shared/foto-do-animal';
import { Icone } from '../../shared/icone';
import { Atendimento, AtendimentoService, LinhaDoHistorico } from '../atendimento/atendimento.service';
import { mensagemDeErro } from '../login/login';

/** A janela com tudo de um atendimento do histórico. Abre com o que a linha já traz e completa com o que vem da API. */
@Component({
  selector: 'app-detalhe-do-atendimento',
  imports: [DatePipe, RouterLink, ReaisPipe, Aviso, FotoDoAnimal, Icone],
  template: `
    @let l = linha();
    <div class="modal-fundo" (click)="fundoClicado($event)">
      <section class="modal modal-largo card stack" role="dialog" aria-modal="true" aria-labelledby="detalhe-titulo">
        <button #botaoFechar type="button" class="modal-fechar" aria-label="Fechar" (click)="fechar.emit()"><app-icone nome="x" [tamanho]="18" /></button>

        <header class="topo">
          <app-foto-do-animal style="--lado: 76px" [animalId]="l.animalId" [nome]="l.animalNome ?? '?'" />
          <div>
            <h2 id="detalhe-titulo">{{ l.animalNome ?? 'Atendimento' }}</h2>
            @if (l.tutorId) {
              <a [routerLink]="['/tutores', l.tutorId]">{{ l.tutorNome }}</a>
            }
          </div>
        </header>

        <div class="resumo">
          <b>{{ l.procedimentoNome }}</b>
          <span [class]="'chip ' + classe()">{{ atendimento()?.situacaoRotulo ?? l.situacaoRotulo }}</span>
        </div>

        <app-aviso tipo="erro" [texto]="erro()" />

        <section class="bloco">
          <h3>Atendimento</h3>
          <dl class="dlg">
            <div class="dlr"><dt>Data</dt><dd class="num">{{ l.data | date: 'dd/MM/yyyy' }}</dd></div>
            <div class="dlr"><dt>Atendido por</dt><dd>{{ l.responsavel ?? '—' }}</dd></div>
            @if (atendimento(); as a) {
              <div class="dlr"><dt>Autorizado em</dt><dd class="num">{{ a.criadoEm | date: "dd/MM/yyyy 'às' HH:mm" }}</dd></div>
              @if (a.concluidoEm) {
                <div class="dlr"><dt>Concluído em</dt><dd class="num">{{ a.concluidoEm | date: "dd/MM/yyyy 'às' HH:mm" }}</dd></div>
              }
              @if (a.limiteAnual > 0) {
                <div class="dlr"><dt>Usos no ano antes deste</dt><dd class="num">{{ a.usosNoPeriodo }} de {{ a.limiteAnual }}</dd></div>
              }
            }
            @if (l.porExcecao) {
              <div class="dlr"><dt>Liberação</dt><dd>Por exceção de carência</dd></div>
            }
            @if (atendimento()?.observacao; as obs) {
              <div class="dlr"><dt>Observação</dt><dd>{{ obs }}</dd></div>
            }
          </dl>
        </section>

        @if (l.situacao === 'CANCELADO') {
          <section class="bloco">
            <h3>Cancelamento</h3>
            <dl class="dlg">
              <div class="dlr"><dt>Motivo</dt><dd>{{ l.motivoDoCancelamento || 'Não informado' }}</dd></div>
            </dl>
          </section>
        } @else {
          <section class="bloco">
            <h3>Pagamento</h3>
            <dl class="dlg">
              <div class="dlr">
                <dt>Coparticipação</dt>
                <dd class="num">{{ l.coparticipacaoCentavos ? (l.coparticipacaoCentavos | reais) : 'Sem custo' }}</dd>
              </div>
              @if (l.coparticipacaoCentavos && l.situacao === 'CONCLUIDO') {
                <div class="dlr">
                  <dt>Situação</dt>
                  <dd>
                    @if (atendimento()?.coparticipacaoPendente ?? l.coparticipacaoPendente) {
                      <span class="chip warn">Pendente</span>
                    } @else {
                      <span class="chip ok">Paga</span>
                    }
                  </dd>
                </div>
              }
            </dl>
          </section>
        }

        @if (atendimento(); as a) {
          @if (a.situacao === 'CONCLUIDO') {
            <section class="bloco">
              <h3>SimplesVet</h3>
              <dl class="dlg">
                @if (a.lancadoSimplesVet) {
                  <div class="dlr"><dt>Lançado em</dt><dd class="num">{{ a.lancadoSimplesVetEm | date: "dd/MM/yyyy 'às' HH:mm" }}</dd></div>
                  @if (a.lancadoSimplesVetPor) {
                    <div class="dlr"><dt>Por</dt><dd>{{ a.lancadoSimplesVetPor }}</dd></div>
                  }
                } @else {
                  <div class="dlr"><dt>Situação</dt><dd>Ainda não lançado</dd></div>
                }
              </dl>
            </section>
          }
        }

        <footer class="rodape">
          <button type="button" class="btn btn-ghost" (click)="fechar.emit()">Fechar</button>
          <a class="btn btn-primary" [routerLink]="['/veterinario']" [queryParams]="{ animal: l.animalId }">Ir para o atendimento</a>
        </footer>
      </section>
    </div>
  `,
  styles: `
    .topo {
      display: flex;
      align-items: center;
      gap: 14px;
      padding-right: 40px;
    }
    .topo div {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    h2 {
      font-size: 22px;
      overflow-wrap: anywhere;
    }
    .topo a {
      font-size: 14px;
      color: var(--ink-3);
    }
    .topo a:hover {
      color: var(--ink);
    }
    .resumo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--surface-2);
    }
    .bloco {
      display: grid;
      gap: 8px;
    }
    h3 {
      font-size: 14px;
      color: var(--ink-3);
    }
    dd {
      overflow-wrap: anywhere;
    }
    .rodape {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
  host: { '(document:keydown.escape)': 'fechar.emit()' },
})
export class DetalheDoAtendimento {
  private readonly api = inject(AtendimentoService);

  readonly linha = input.required<LinhaDoHistorico>();
  readonly fechar = output<void>();

  protected readonly atendimento = signal<Atendimento | null>(null);
  protected readonly erro = signal<string | null>(null);
  private readonly botaoFechar = viewChild<ElementRef<HTMLButtonElement>>('botaoFechar');

  constructor() {
    effect((aoRefazer) => {
      const pedido = this.api.consultar(this.linha().id).subscribe({
        next: (a) => this.atendimento.set(a),
        error: (e: unknown) => this.erro.set(mensagemDeErro(e)),
      });
      aoRefazer(() => pedido.unsubscribe());
    });
    // A janela abre sobre a tela: o foco vai para o botão de fechar, para o Esc e o teclado já valerem.
    afterNextRender(() => this.botaoFechar()?.nativeElement.focus());
  }

  protected classe(): string {
    const situacao = this.atendimento()?.situacao ?? this.linha().situacao;
    return situacao === 'CONCLUIDO' ? 'ok' : situacao === 'AUTORIZADO' ? 'info' : '';
  }

  protected fundoClicado(evento: Event): void {
    if (evento.target === evento.currentTarget) {
      this.fechar.emit();
    }
  }
}
