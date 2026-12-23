import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Aviso } from '../../shared/aviso';
import { mensagemDeErro } from '../login/login';

interface Regras {
  trocaLigada: boolean;
  trocaVale: string;
  carenciaAoSubir: string;
  descerAposMeses: number;
  cancelamentoLigado: boolean;
  encerra: string;
  fidelidadeMeses: number;
  multaPercentual: number;
  descontoPercentual: number;
  descontoMeses: number;
}

const URL = '/api/parametros/regras-do-cliente';

/** O que o tutor pode fazer sozinho na área do cliente. Salva na hora, fora do rascunho dos planos. */
@Component({
  selector: 'app-regras-do-cliente',
  imports: [Aviso],
  template: `
    <form class="card stack" (submit)="salvar($event)" novalidate>
      <h2>O que o cliente pode fazer pelo app</h2>
      @if (regras(); as r) {
        <h3>Trocar de plano</h3>
        <div class="field">
          <label for="rc-troca">O cliente pode trocar de plano pelo app?</label>
          <select id="rc-troca" class="inp" (change)="marcar('trocaLigada', $event)">
            <option value="nao" [selected]="!r.trocaLigada">Não</option>
            <option value="sim" [selected]="r.trocaLigada">Sim</option>
          </select>
        </div>
        @if (r.trocaLigada) {
          <div class="field">
            <label for="rc-vale">Quando a troca passa a valer?</label>
            <select id="rc-vale" class="inp" (change)="escolher('trocaVale', $event)">
              <option value="PROXIMA_MENSALIDADE" [selected]="r.trocaVale === 'PROXIMA_MENSALIDADE'">Na próxima mensalidade</option>
              <option value="NA_HORA" [selected]="r.trocaVale === 'NA_HORA'">Na hora</option>
            </select>
          </div>
          <div class="field">
            <label for="rc-carencia">Ao subir de plano, tem carência?</label>
            <select id="rc-carencia" class="inp" (change)="escolher('carenciaAoSubir', $event)">
              <option value="APROVEITA" [selected]="r.carenciaAoSubir === 'APROVEITA'">Não, vale o tempo que ele já tem</option>
              <option value="SO_O_NOVO" [selected]="r.carenciaAoSubir === 'SO_O_NOVO'">Só no que o plano antigo não cobria</option>
              <option value="TUDO" [selected]="r.carenciaAoSubir === 'TUDO'">Sim, em tudo, do zero</option>
            </select>
          </div>
          <div class="field">
            <label for="rc-descer">Pode descer de plano depois de quantos meses?</label>
            <select id="rc-descer" class="inp" (change)="numero('descerAposMeses', $event)">
              @for (m of opcoes([0, 3, 6, 12, 24], r.descerAposMeses); track m) {
                <option [value]="m" [selected]="r.descerAposMeses === m">{{ m === 0 ? 'Quando ele quiser' : 'Depois de ' + meses(m) }}</option>
              }
            </select>
          </div>
        }

        <h3>Cancelar o plano</h3>
        <div class="field">
          <label for="rc-cancela">O cliente pode cancelar pelo app?</label>
          <select id="rc-cancela" class="inp" (change)="marcar('cancelamentoLigado', $event)">
            <option value="nao" [selected]="!r.cancelamentoLigado">Não</option>
            <option value="sim" [selected]="r.cancelamentoLigado">Sim</option>
          </select>
        </div>
        @if (r.cancelamentoLigado) {
          <p class="muted">Quem cancela continua usando o plano até o fim do mês que já pagou. Depois disso o plano termina, e nada é devolvido.</p>
          <div class="field">
            <label for="rc-fidelidade">Tem fidelidade?</label>
            <select id="rc-fidelidade" class="inp" (change)="numero('fidelidadeMeses', $event)">
              @for (m of opcoes([0, 3, 6, 12, 18, 24], r.fidelidadeMeses); track m) {
                <option [value]="m" [selected]="r.fidelidadeMeses === m">{{ m === 0 ? 'Não' : 'Sim, de ' + meses(m) }}</option>
              }
            </select>
            <small>Vale só para contratos feitos daqui em diante, e precisa estar escrita no contrato que o cliente assina.</small>
          </div>
          @if (r.fidelidadeMeses > 0) {
            <div class="field">
              <label for="rc-multa">Quem sai antes paga multa?</label>
              <select id="rc-multa" class="inp" (change)="numero('multaPercentual', $event)">
                @for (p of opcoes([0, 10, 20, 30, 50], r.multaPercentual); track p) {
                  <option [value]="p" [selected]="r.multaPercentual === p">{{ p === 0 ? 'Não' : 'Sim, ' + p + '% das mensalidades que faltam' }}</option>
                }
              </select>
              <small>O sistema calcula e mostra o valor. A cobrança da multa é feita por você.</small>
            </div>
          }
          <div class="field">
            <label for="rc-desconto">Oferecer um desconto para ele ficar?</label>
            <select id="rc-desconto" class="inp" (change)="numero('descontoPercentual', $event)">
              @for (p of opcoes([0, 5, 10, 15, 20, 30, 50], r.descontoPercentual); track p) {
                <option [value]="p" [selected]="r.descontoPercentual === p">{{ p === 0 ? 'Não' : 'Sim, ' + p + '% de desconto' }}</option>
              }
            </select>
            <small>Cada contrato ganha esse desconto no máximo uma vez.</small>
          </div>
          @if (r.descontoPercentual > 0) {
            <div class="field">
              <label for="rc-desconto-meses">O desconto vale por quantos meses?</label>
              <select id="rc-desconto-meses" class="inp" (change)="numero('descontoMeses', $event)">
                @for (m of opcoes([1, 2, 3, 6, 12], r.descontoMeses); track m) {
                  <option [value]="m" [selected]="r.descontoMeses === m">{{ meses(m) }}</option>
                }
              </select>
            </div>
          }
        }
      }
      <app-aviso tipo="erro" [texto]="erro()" />
      <app-aviso tipo="ok" [texto]="aviso()" />
      <div>
        <button type="submit" class="btn btn-ghost" [disabled]="ocupado() || !regras()">{{ ocupado() ? 'Salvando…' : 'Salvar opções do app' }}</button>
      </div>
    </form>
  `,
  styles: `
    h3 {
      margin-top: var(--e2);
      font-size: 15px;
    }
  `,
})
export class RegrasDoCliente {
  private readonly http = inject(HttpClient);

  protected readonly regras = signal<Regras | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly ocupado = signal(false);

  constructor() {
    this.http.get<Regras>(URL).subscribe({
      next: (r) => this.regras.set(r),
      error: (e: unknown) => this.erro.set(mensagemDeErro(e)),
    });
  }

  /** As opções de um select, com o valor gravado junto mesmo que não seja um dos sugeridos. */
  protected opcoes(sugeridas: number[], atual: number): number[] {
    return [...new Set([...sugeridas, atual])].sort((a, b) => a - b);
  }

  protected meses(n: number): string {
    return n === 1 ? '1 mês' : n + ' meses';
  }

  private mudar(parte: Partial<Regras>): void {
    this.regras.update((r) => r && { ...r, ...parte });
    this.erro.set(null);
    this.aviso.set(null);
  }

  protected marcar(campo: 'trocaLigada' | 'cancelamentoLigado', evento: Event): void {
    this.mudar({ [campo]: (evento.target as HTMLSelectElement).value === 'sim' });
  }

  protected escolher(campo: 'trocaVale' | 'carenciaAoSubir' | 'encerra', evento: Event): void {
    this.mudar({ [campo]: (evento.target as HTMLSelectElement).value });
  }

  protected numero(campo: 'descerAposMeses' | 'fidelidadeMeses' | 'multaPercentual' | 'descontoPercentual' | 'descontoMeses', evento: Event): void {
    const valor = Number((evento.target as HTMLSelectElement).value);
    // Ao ligar o desconto, a duração já vem escolhida.
    const duracao = campo === 'descontoPercentual' && valor > 0 && !this.regras()?.descontoMeses ? { descontoMeses: 3 } : {};
    this.mudar({ [campo]: valor, ...duracao });
  }

  protected salvar(evento: Event): void {
    evento.preventDefault();
    const r = this.regras();
    if (!r || this.ocupado()) return;
    // O que está escondido na tela não vai junto: desligar o cancelamento desliga também fidelidade, multa e oferta.
    const fidelidade = r.cancelamentoLigado ? r.fidelidadeMeses : 0;
    const desconto = r.cancelamentoLigado ? r.descontoPercentual : 0;
    const corpo: Regras = {
      ...r,
      fidelidadeMeses: fidelidade,
      multaPercentual: fidelidade ? r.multaPercentual : 0,
      descontoPercentual: desconto,
      descontoMeses: desconto ? r.descontoMeses : 0,
    };
    this.ocupado.set(true);
    this.erro.set(null);
    this.aviso.set(null);
    this.http.put<Regras>(URL, corpo).subscribe({
      next: (salvas) => {
        this.ocupado.set(false);
        this.regras.set(salvas);
        this.aviso.set('Opções salvas.');
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }
}
