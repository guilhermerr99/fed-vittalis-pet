import { Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, catchError, exhaustMap, interval } from 'rxjs';
import { Aviso } from '../../shared/aviso';
import { ReaisPipe } from '../../shared/dinheiro';
import { Icone } from '../../shared/icone';
import { mensagemDeErro } from '../login/login';
import { AtendimentoService, Pix } from './atendimento.service';

const CONFERIR_A_CADA_MS = 5000;

/**
 * Janela do Pix da coparticipação: gera o código, mostra se ele chegou ao WhatsApp do tutor e fica conferindo até o
 * pagamento entrar. A baixa quem faz é o servidor; aqui só se avisa a tela para se atualizar.
 */
@Component({
  selector: 'app-pix-coparticipacao',
  imports: [Aviso, Icone, ReaisPipe],
  template: `
    <div class="modal-fundo">
      <section class="modal card stack" role="dialog" aria-modal="true" aria-label="Pix da coparticipação">
        <button type="button" class="modal-fechar" aria-label="Fechar" (click)="fechar.emit()"><app-icone nome="x" [tamanho]="18" /></button>
        <div class="modal-topo">
          <h2>Pix da coparticipação</h2>
          <p class="muted">{{ descricao() }}</p>
        </div>

        <app-aviso tipo="erro" [texto]="erro()" />

        @if (pix(); as p) {
          <div class="modal-valor">
            <span>Valor do Pix</span>
            <small>{{ p.situacaoRotulo }}</small>
            <b>{{ p.valorCentavos | reais }}</b>
          </div>

          @if (p.situacao === 'PAGO') {
            <p class="modal-situacao ok" role="status"><span class="ponto"></span>Pagamento confirmado.</p>
          } @else if (p.situacao === 'EXPIRADO') {
            <p class="modal-situacao erro"><span class="ponto"></span>Código expirado. Gere um novo.</p>
          } @else {
            @switch (whatsapp()) {
              @case ('ENVIADA') {
                <p class="modal-situacao ok" role="status"><span class="ponto"></span>Código enviado ao tutor por WhatsApp.</p>
              }
              @case ('SIMULADA') {
                <p class="modal-situacao info" role="status"><span class="ponto"></span>WhatsApp em modo de teste. Copie e envie o código ao tutor.</p>
              }
              @case ('FALHOU') {
                <p class="modal-situacao erro"><span class="ponto"></span>Falha no envio por WhatsApp. Copie e envie o código ao tutor.</p>
              }
            }
            @if (p.qrCodeBase64) {
              <img class="modal-qr" [src]="'data:image/png;base64,' + p.qrCodeBase64" alt="QR Code do Pix" width="180" height="180" />
            }
            <div class="modal-codigo">
              <div class="topo">
                <label for="codigo-pix">Pix copia e cola</label>
                <button type="button" class="link-acao destaque" (click)="copiar(p.copiaECola)">
                  {{ copiado() ? 'Copiado' : 'Copiar código' }} <app-icone nome="seta" [tamanho]="14" />
                </button>
              </div>
              <textarea id="codigo-pix" readonly rows="3" [value]="p.copiaECola"></textarea>
            </div>
            <p class="muted modal-nota">A baixa é automática após o pagamento.</p>
          }
        } @else if (ocupado()) {
          <p class="muted">Gerando o código…</p>
        }

        <div class="modal-rodape">
          @if (pix(); as p) {
            @if (p.situacao === 'AGUARDANDO') {
              @if (p.simulacao) {
                <button type="button" class="link-acao" [disabled]="ocupado()" (click)="simular()">Simular pagamento (teste) <app-icone nome="seta" [tamanho]="14" /></button>
              }
              <button type="button" class="link-acao" [disabled]="ocupado()" (click)="gerar()">Reenviar no WhatsApp <app-icone nome="seta" [tamanho]="14" /></button>
            } @else {
              @if (p.situacao === 'EXPIRADO') {
                <button type="button" class="link-acao" [disabled]="ocupado()" (click)="gerar()">Gerar novo <app-icone nome="seta" [tamanho]="14" /></button>
              }
              <button type="button" class="btn btn-primary" (click)="fechar.emit()">Fechar</button>
            }
          } @else {
            @if (!ocupado()) {
              <button type="button" class="link-acao" (click)="gerar()">Tentar novamente <app-icone nome="seta" [tamanho]="14" /></button>
            }
            <button type="button" class="btn btn-ghost" (click)="fechar.emit()">Fechar</button>
          }
        </div>
      </section>
    </div>
  `,
})
export class PixDaCoparticipacao implements OnInit {
  private readonly api = inject(AtendimentoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly atendimentoId = input.required<string>();
  readonly descricao = input('');
  readonly fechar = output<void>();
  readonly pago = output<void>();

  protected readonly pix = signal<Pix | null>(null);
  protected readonly whatsapp = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);
  protected readonly ocupado = signal(false);
  protected readonly copiado = signal(false);

  ngOnInit(): void {
    this.gerar();
    interval(CONFERIR_A_CADA_MS)
      .pipe(
        // Uma conferência que falha não interrompe as próximas.
        exhaustMap(() => (this.pix()?.situacao === 'AGUARDANDO' ? this.api.pix(this.atendimentoId()).pipe(catchError(() => EMPTY)) : EMPTY)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((p) => this.receber(p));
  }

  protected gerar(): void {
    this.chamar(this.api.gerarPix(this.atendimentoId()));
  }

  protected simular(): void {
    this.chamar(this.api.simularPix(this.atendimentoId()));
  }

  protected copiar(codigo: string): void {
    void navigator.clipboard.writeText(codigo).then(() => this.copiado.set(true));
  }

  private chamar(chamada: Observable<Pix>): void {
    this.erro.set(null);
    this.ocupado.set(true);
    chamada.subscribe({
      next: (p) => {
        this.ocupado.set(false);
        this.receber(p);
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  private receber(p: Pix | null): void {
    if (!p) {
      return;
    }
    const jaEstavaPago = this.pix()?.situacao === 'PAGO';
    this.pix.set(p);
    if (p.whatsapp) {
      this.whatsapp.set(p.whatsapp.situacao);
    }
    if (p.situacao === 'PAGO' && !jaEstavaPago) {
      this.pago.emit();
    }
  }
}
