import { Component, computed, inject, input, output, signal } from '@angular/core';
import { Aviso } from '../../shared/aviso';
import { ReaisPipe } from '../../shared/dinheiro';
import { mensagemDeErro } from '../login/login';
import { ClienteService, PlanoDoCliente, PlanoParaTroca } from './cliente.service';

const data = (iso: string) => iso.split('-').reverse().join('/');

const CARENCIA: Record<string, string> = {
  APROVEITA: 'O tempo que você já tem de plano continua valendo.',
  SO_O_NOVO: 'O que o seu plano atual não cobre passa por carência antes de liberar. O resto continua como está.',
  TUDO: 'A carência recomeça do zero, para todos os procedimentos.',
};

/** Trocar de plano ou cancelar, pelo próprio tutor. O que aparece aqui é o que a clínica deixou ligado. */
@Component({
  selector: 'app-mudar-plano',
  imports: [Aviso, ReaisPipe],
  template: `
    <div class="fundo" (click)="!ocupado() && fechar.emit()"></div>
    <div class="folha" role="dialog" aria-modal="true" aria-labelledby="mudar-titulo">
      @let o = plano().opcoes;
      @if (modo() === 'troca' && o?.troca; as t) {
        <div>
          <h2 id="mudar-titulo">Trocar de plano</h2>
          <p>Hoje: {{ plano().nome }}, {{ plano().mensalidadeCentavos | reais }} por mês.</p>
        </div>
        <ul>
          @for (p of t.planos; track p.id) {
            <li>
              <button type="button" class="opcao" [disabled]="!!p.liberaEm || ocupado()" [attr.aria-pressed]="escolhido()?.id === p.id" (click)="escolhido.set(p)">
                <span class="alto"><b>{{ p.nome }}</b><span>{{ p.mensalidadeCentavos | reais }}/mês</span></span>
                @if (p.liberaEm) {
                  <small>Disponível a partir de {{ dia(p.liberaEm) }}</small>
                } @else if (p.descricao) {
                  <small>{{ p.descricao }}</small>
                }
              </button>
            </li>
          }
        </ul>
        @if (escolhido(); as p) {
          <div class="nota" role="status">
            <p>{{ t.valeEm ? 'A troca vale a partir de ' + dia(t.valeEm) + ', na próxima mensalidade.' : 'A troca vale assim que você confirmar.' }}</p>
            <p>{{ p.subir ? carencia() : 'Alguns procedimentos podem deixar de ser cobertos ou passar a ter menos usos por ano.' }}</p>
          </div>
        }
        <app-aviso tipo="erro" [texto]="erro()" />
        <button type="button" class="btn btn-primary btn-block" [disabled]="!escolhido() || ocupado()" (click)="trocar()">
          {{ ocupado() ? 'Trocando…' : 'Confirmar a troca' }}
        </button>
        <button type="button" class="btn btn-ghost btn-block" [disabled]="ocupado()" (click)="fechar.emit()">Agora não</button>
      } @else if (modo() === 'cancelar' && o?.cancelamento; as c) {
        @if (c.oferta && !recusouOferta()) {
          <div>
            <h2 id="mudar-titulo">Antes de ir, fica com a gente?</h2>
            <p>Você ganha {{ c.oferta.percentual }}% de desconto {{ c.oferta.meses === 1 ? 'por 1 mês' : 'por ' + c.oferta.meses + ' meses' }}, e o seu plano continua igual.</p>
          </div>
          <div class="preco">
            <s>{{ plano().mensalidadeCentavos | reais }}</s>
            <b>{{ c.oferta.mensalidadeCentavos | reais }}</b>
            <span>por mês</span>
          </div>
          <app-aviso tipo="erro" [texto]="erro()" />
          <button type="button" class="btn btn-primary btn-block" [disabled]="ocupado()" (click)="aceitar()">
            {{ ocupado() ? 'Aplicando…' : 'Quero o desconto' }}
          </button>
          <button type="button" class="btn btn-ghost btn-block" [disabled]="ocupado()" (click)="recusouOferta.set(true)">Continuar o cancelamento</button>
        } @else {
          <div>
            <h2 id="mudar-titulo">Cancelar o plano {{ plano().nome }}</h2>
            <p>Vale para {{ pets() }}.</p>
          </div>
          <div class="nota">
            @if (naHora()) {
              <p>O plano termina agora: a partir de hoje não há mais cobertura nem novas mensalidades.</p>
            } @else {
              <p>Você continua coberto até <b>{{ dia(c.encerraEm) }}</b>, que é o mês que você já pagou. Depois disso o plano termina, sem novas mensalidades. O valor já pago não é devolvido.</p>
            }
            @if (c.multaCentavos > 0 && c.fidelidadeAte) {
              <p>O seu contrato tem fidelidade até {{ dia(c.fidelidadeAte) }}. Cancelando agora, há uma multa de <b>{{ c.multaCentavos | reais }}</b>. A clínica vai falar com você sobre o pagamento.</p>
            }
          </div>
          <div class="field">
            <label for="mudar-motivo">Quer contar o motivo? (opcional)</label>
            <textarea id="mudar-motivo" class="inp" maxlength="240" [value]="motivo()" (input)="escrever($event)"></textarea>
          </div>
          <app-aviso tipo="erro" [texto]="erro()" />
          <button type="button" class="btn btn-primary btn-block" [disabled]="ocupado()" (click)="fechar.emit()">Manter o meu plano</button>
          <button type="button" class="btn btn-danger btn-block" [disabled]="ocupado()" (click)="cancelar()">
            {{ ocupado() ? 'Cancelando…' : 'Confirmar o cancelamento' }}
          </button>
        }
      }
    </div>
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
    h2 + p {
      margin-top: 4px;
      color: var(--ink-3);
      font-size: 14px;
    }
    ul {
      display: grid;
      gap: var(--e2);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .opcao {
      display: grid;
      gap: 3px;
      width: 100%;
      min-height: 56px;
      padding: 12px 14px;
      text-align: left;
      color: inherit;
      font: inherit;
      background: var(--surface);
      border: 1px solid var(--line-2);
      border-radius: var(--r-md);
      cursor: pointer;
      transition: border-color 0.18s ease, box-shadow 0.18s ease;
    }
    .opcao[aria-pressed='true'] {
      border-color: currentColor;
      box-shadow: inset 0 0 0 1px currentColor;
    }
    .opcao:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .alto {
      display: flex;
      justify-content: space-between;
      gap: var(--e2);
      font-variant-numeric: tabular-nums;
    }
    small {
      color: var(--ink-3);
      font-size: 13px;
    }
    .nota {
      display: grid;
      gap: var(--e2);
      color: var(--ink-2);
      font-size: 14px;
    }
    .preco {
      display: flex;
      align-items: baseline;
      gap: var(--e2);
      font-variant-numeric: tabular-nums;
    }
    .preco b {
      font-size: 28px;
    }
    .preco s,
    .preco span {
      color: var(--ink-3);
    }
    textarea {
      min-height: 76px;
    }
  `,
})
export class MudarPlano {
  private readonly servico = inject(ClienteService);

  readonly plano = input.required<PlanoDoCliente>();
  readonly modo = input.required<'troca' | 'cancelar'>();
  readonly fechar = output<void>();
  /** O que foi feito, na frase que a tela mostra ao tutor. */
  readonly feito = output<string>();

  protected readonly escolhido = signal<PlanoParaTroca | null>(null);
  protected readonly recusouOferta = signal(false);
  protected readonly motivo = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly ocupado = signal(false);

  protected readonly carencia = computed(() => CARENCIA[this.plano().opcoes?.troca?.carencia ?? ''] ?? '');
  protected readonly naHora = computed(() => {
    const hoje = new Date();
    const iso = [hoje.getFullYear(), String(hoje.getMonth() + 1).padStart(2, '0'), String(hoje.getDate()).padStart(2, '0')].join('-');
    return (this.plano().opcoes?.cancelamento?.encerraEm ?? '') <= iso;
  });
  protected readonly pets = computed(() => {
    const nomes = this.plano().animais.map((a) => a.nome);
    if (nomes.length < 2) return nomes[0] ?? 'o seu pet';
    return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  });

  protected dia(iso: string): string {
    return data(iso);
  }

  protected escrever(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  protected trocar(): void {
    const p = this.escolhido();
    const t = this.plano().opcoes?.troca;
    if (!p || !t || this.ocupado()) return;
    this.enviar(this.servico.trocarDePlano(this.plano().id, p.id), t.valeEm ? `Pronto. O plano ${p.nome} começa em ${data(t.valeEm)}.` : `Pronto. Agora o seu plano é o ${p.nome}.`);
  }

  protected aceitar(): void {
    const oferta = this.plano().opcoes?.cancelamento?.oferta;
    if (!oferta || this.ocupado()) return;
    this.enviar(this.servico.aceitarDesconto(this.plano().id), `Que bom que você fica! O desconto de ${oferta.percentual}% já está no seu plano.`);
  }

  protected cancelar(): void {
    const c = this.plano().opcoes?.cancelamento;
    if (!c || this.ocupado()) return;
    this.enviar(
      this.servico.cancelarPlano(this.plano().id, c.multaCentavos, this.motivo().trim()),
      this.naHora() ? 'O seu plano foi cancelado.' : `Cancelamento registrado. O seu plano vale até ${data(c.encerraEm)}.`,
    );
  }

  private enviar(chamada: ReturnType<ClienteService['aceitarDesconto']>, recado: string): void {
    this.ocupado.set(true);
    this.erro.set(null);
    chamada.subscribe({
      next: () => this.feito.emit(recado),
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }
}
