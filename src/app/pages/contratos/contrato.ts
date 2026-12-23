import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Observable, catchError, exhaustMap, filter, timer, fromEvent, merge } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { PedidosDoCliente } from './pedidos-do-cliente';
import { Paginacao, paginar } from '../../shared/paginacao';
import { Aviso, TipoDeAviso } from '../../shared/aviso';
import { ReaisPipe } from '../../shared/dinheiro';
import { mascaraTelefone, rotuloDaEspecie } from '../../shared/documentos';
import { Icone } from '../../shared/icone';
import { abrirPdf } from '../../shared/pdf';
import { mensagemDeErro } from '../login/login';
import {
  Assinatura,
  Cobranca,
  Contrato as ContratoDados,
  ContratosService,
  DetalheDoContrato,
  Gateway,
  Recorrencia,
  SituacaoDoContrato,
  Transicao,
  classeDaCobranca,
  classeDaSituacao,
} from './contratos.service';

/** Nome do botão para cada passagem do ciclo. Depende da situação de origem quando o destino é o mesmo. */
function rotuloDaAcao(destino: SituacaoDoContrato, atual: SituacaoDoContrato): string {
  switch (destino) {
    case 'AGUARDANDO_ASSINATURA':
      return 'Enviar para assinatura';
    case 'AGUARDANDO_PAGAMENTO':
      return 'Registrar assinatura manualmente';
    case 'ATIVO':
      return 'Regularizar';
    case 'EM_ATRASO':
      return 'Marcar em atraso';
    case 'SUSPENSO':
      return 'Suspender';
    case 'CANCELADO':
      return 'Cancelar contrato';
    default:
      return destino;
  }
}

/** Orientação para o motivo, conforme a passagem. */
function ajudaDoMotivo(destino: SituacaoDoContrato, atual: SituacaoDoContrato): string {
  if (destino === 'ATIVO') {
    return 'Informe como a cobrança foi regularizada.';
  }
  if (destino === 'CANCELADO') {
    return 'Informe o motivo do cancelamento.';
  }
  return 'Informe o motivo.';
}

type Aba = 'resumo' | 'assinatura' | 'pagamentos' | 'historico';

/** O recado do topo da tela: em que pé o contrato está e o que se espera de quem atende. */
interface SituacaoAtual {
  tom: 'ok' | 'info' | 'warn' | 'bad' | 'neutro';
  titulo: string;
  texto: string;
}

const SITUACOES: Record<SituacaoDoContrato, SituacaoAtual> = {
  RASCUNHO: {
    tom: 'info',
    titulo: 'Assinatura pendente de envio',
    texto: 'O link de assinatura será enviado ao tutor por WhatsApp.',
  },
  AGUARDANDO_ASSINATURA: {
    tom: 'info',
    titulo: 'Aguardando assinatura',
    texto: 'Atualização automática após a assinatura.',
  },
  AGUARDANDO_PAGAMENTO: {
    tom: 'warn',
    titulo: 'Aguardando primeiro pagamento',
    texto: 'O plano é ativado após o primeiro pagamento.',
  },
  ATIVO: { tom: 'ok', titulo: 'Plano ativo', texto: 'Nenhuma ação pendente.' },
  EM_ATRASO: { tom: 'bad', titulo: 'Pagamento em atraso', texto: 'Confirme com o tutor o pagamento da mensalidade atrasada.' },
  SUSPENSO: { tom: 'bad', titulo: 'Plano suspenso por falta de pagamento', texto: 'Cobertura suspensa até a regularização.' },
  CANCELADO: { tom: 'neutro', titulo: 'Contrato cancelado', texto: 'Animais liberados para novo contrato.' },
  EXPIRADO: { tom: 'neutro', titulo: 'Contrato expirado', texto: 'Prazo encerrado. Inicie uma nova contratação.' },
};

@Component({
  selector: 'app-contrato',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, ReaisPipe, Aviso, Icone, PedidosDoCliente, Paginacao],
  templateUrl: './contrato.html',
  host: { '(document:click)': 'fecharMenuFora($event)', '(document:keydown.escape)': 'menuAcoes.set(false)' },
})
export class Contrato implements OnInit {
  private readonly api = inject(ContratosService);
  private readonly rota = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly detalhe = signal<DetalheDoContrato | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Recado da tela. Verde só para o que deu certo: recusa sai em vermelho e pendência em azul. */
  protected readonly aviso = signal<{ texto: string; tom: TipoDeAviso } | null>(null);
  protected readonly salvando = signal(false);
  /** Passagem aguardando o motivo e a confirmação. */
  protected readonly acao = signal<Transicao | null>(null);
  protected readonly motivo = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(240)] });

  /** Parte do contrato que está aberta. */
  protected readonly aba = signal<Aba>('resumo');
  protected readonly abas: { id: Aba; rotulo: string }[] = [
    { id: 'resumo', rotulo: 'Resumo' },
    { id: 'assinatura', rotulo: 'Assinatura' },
    { id: 'pagamentos', rotulo: 'Pagamentos' },
    { id: 'historico', rotulo: 'Histórico' },
  ];
  protected readonly situacaoAtual = (c: ContratoDados): SituacaoAtual => SITUACOES[c.situacao];

  protected readonly classe = classeDaSituacao;
  protected readonly especie = rotuloDaEspecie;
  protected readonly telefone = mascaraTelefone;
  protected readonly rotuloDaAcao = rotuloDaAcao;
  protected readonly ajuda = ajudaDoMotivo;

  // ----- cobranças -----

  protected readonly cobrancas = signal<Cobranca[]>([]);
  protected readonly pagAnimais = paginar(() => this.detalhe()?.contrato.animais ?? []);
  protected readonly pagCobrancas = paginar(this.cobrancas);
  protected readonly pagHistorico = paginar(() => this.detalhe()?.historico ?? []);
  protected readonly gateway = signal<Gateway | null>(null);
  /** A cobrança recorrente no cartão (só com um gateway que cobra sozinho) e o último link enviado ao tutor. */
  protected readonly recorrencia = signal<Recorrencia | null>(null);
  protected readonly linkDoCartaoCopiado = signal(false);
  protected readonly ehGestao = computed(() => this.auth.perfil() === 'GESTAO');
  /** Cobrança cuja recusa está sendo simulada (precisa do motivo). */
  protected readonly recusando = signal<Cobranca | null>(null);
  protected readonly motivoDaRecusa = new FormControl('', { nonNullable: true });
  protected readonly classeCobranca = classeDaCobranca;
  /** "2026-11" → "11/2026". */
  protected readonly mes = (competencia: string): string => `${competencia.slice(5)}/${competencia.slice(0, 4)}`;
  protected readonly hoje = new Date().toISOString().slice(0, 10);

  /** Desconto do terceiro animal em diante, tirado do valor que ele paga (o contrato guarda os valores). */
  protected descontoDoTerceiro(c: ContratoDados): number {
    const terceiro = c.animais[2]?.mensalidadeCentavos ?? c.planoMensalidadeCentavos;
    return Math.round((1 - terceiro / c.planoMensalidadeCentavos) * 1000) / 10;
  }

  protected simular(c: Cobranca, resultado: 'APROVADA' | 'RECUSADA'): void {
    if (resultado === 'RECUSADA' && this.recusando()?.id !== c.id) {
      this.motivoDaRecusa.setValue('');
      this.recusando.set(c);
      return;
    }
    this.cobrancaEmAcao(
      this.api.simularCobranca(c.id, resultado, this.motivoDaRecusa.value.trim()),
      resultado === 'APROVADA' ? 'Pagamento aprovado (simulado).' : 'Pagamento recusado (simulado).',
      resultado === 'APROVADA' ? 'ok' : 'erro',
    );
  }

  protected novaTentativa(c: Cobranca): void {
    this.cobrancaEmAcao(this.api.novaTentativa(c.id), 'Cobrança reenviada.');
  }

  protected enviarLinkDoCartao(): void {
    this.cobrancaEmAcao(this.api.enviarLinkDePagamento(this.id), 'Link de pagamento enviado ao tutor.');
  }

  protected verificarPagamento(): void {
    this.erro.set(null);
    this.aviso.set(null);
    this.salvando.set(true);
    this.api.verificarPagamento(this.id).subscribe({
      next: (v) => {
        this.salvando.set(false);
        if (v.pagamento === 'APROVADO') {
          this.avisar('Última cobrança aprovada.');
        } else if (v.pagamento === 'RECUSADO') {
          this.avisar('Última cobrança recusada.', 'erro');
        } else {
          this.avisar(v.recorrencia.situacao === 'ATIVA' ? 'Cartão cadastrado. Cobrança pendente.' : 'Pagamento não identificado.', 'info');
        }
        this.carregar();
      },
      error: (e: unknown) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  protected copiarLinkDoCartao(): void {
    const link = this.recorrencia()?.link;
    if (!link) {
      return;
    }
    navigator.clipboard?.writeText(link).then(
      () => {
        this.linkDoCartaoCopiado.set(true);
        setTimeout(() => this.linkDoCartaoCopiado.set(false), 2500);
      },
      () => undefined,
    );
  }

  private carregarRecorrencia(): void {
    if (!this.gateway()?.recorrente) {
      return;
    }
    // 204: o contrato ainda não tem cobrança recorrente (o gateway pode ter estado fora do ar).
    this.api.recorrencia(this.id).subscribe({ next: (r) => this.recorrencia.set(r), error: () => this.recorrencia.set(null) });
  }

  private avisar(texto: string, tom: TipoDeAviso = 'ok'): void {
    this.aviso.set({ texto, tom });
  }

  private cobrancaEmAcao(chamada: Observable<unknown>, sucesso: string, tom: TipoDeAviso = 'ok'): void {
    this.erro.set(null);
    this.aviso.set(null);
    this.salvando.set(true);
    chamada.subscribe({
      next: () => {
        this.salvando.set(false);
        this.recusando.set(null);
        this.avisar(sucesso, tom);
        this.carregar();
      },
      error: (e: unknown) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  // ----- assinatura eletrônica -----

  protected readonly assinatura = signal<Assinatura | null>(null);
  protected readonly linkCopiado = signal(false);

  /** O menu de ações (os três pontinhos do cartão). */
  protected readonly menuAcoes = signal(false);

  protected alternarMenu(evento: Event): void {
    evento.stopPropagation();
    this.menuAcoes.update((aberto) => !aberto);
  }

  protected fecharMenuFora(evento: Event): void {
    if (this.menuAcoes() && !(evento.target as HTMLElement).closest('.acoes-menu')) {
      this.menuAcoes.set(false);
    }
  }

  protected escolherDoMenu(t: Transicao): void {
    this.menuAcoes.set(false);
    this.escolher(t);
  }

  /**
   * Passagens que o menu de ações oferece. O envio para assinatura tem botão próprio (gera o PDF e manda o WhatsApp), e a
   * assinatura em si é do tutor: só a gestão registra à mão, como reserva. Ativar o plano (pelo pagamento) e expirar (pelo
   * prazo) são do sistema: a equipe não faz isso à mão.
   */
  protected visiveis(d: DetalheDoContrato): Transicao[] {
    return d.transicoes.filter(
      (t) =>
        t.situacao !== 'AGUARDANDO_ASSINATURA' &&
        t.situacao !== 'EXPIRADO' &&
        !(t.situacao === 'ATIVO' && d.contrato.situacao === 'AGUARDANDO_PAGAMENTO') &&
        (t.situacao !== 'AGUARDANDO_PAGAMENTO' || this.ehGestao()),
    );
  }

  protected enviarParaAssinatura(): void {
    this.assinaturaEmAcao(this.api.enviarParaAssinatura(this.id), 'Contrato enviado para assinatura.');
  }

  protected verificarAssinatura(): void {
    this.assinaturaEmAcao(this.api.conferirAssinatura(this.id), null);
  }

  /** Só com o provedor simulado: faz de conta que o tutor assinou. */
  protected simularAssinatura(): void {
    this.assinaturaEmAcao(this.api.simularAssinatura(this.id), 'Assinatura simulada. Aguardando pagamento.');
  }

  /** Abre o PDF do contrato numa aba nova (a rota exige login, por isso baixa antes e abre o arquivo). */
  protected verContrato(): void {
    abrirPdf(this.api.documento(this.id), (e) => this.erro.set(e));
  }

  protected copiarLink(): void {
    const link = this.assinatura()?.link;
    if (!link) {
      return;
    }
    navigator.clipboard?.writeText(link).then(
      () => {
        this.linkCopiado.set(true);
        setTimeout(() => this.linkCopiado.set(false), 2500);
      },
      () => undefined,
    );
  }

  private assinaturaEmAcao(chamada: Observable<Assinatura>, sucesso: string | null): void {
    this.erro.set(null);
    this.aviso.set(null);
    this.salvando.set(true);
    chamada.subscribe({
      next: (a) => {
        this.salvando.set(false);
        this.assinatura.set(a);
        if (!sucesso && a.situacao === 'ENVIADA') {
          this.avisar('O tutor ainda não assinou.', 'info');
        } else {
          this.avisar(sucesso ?? 'Assinatura confirmada. Aguardando pagamento.');
        }
        this.carregar();
      },
      error: (e: unknown) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  /**
   * O tutor assina em outro aparelho. Enquanto a assinatura está pendente, a tela pergunta ao servidor a cada 5 segundos
   * e se atualiza sozinha.
   */
  private acompanharAssinatura(): void {
    timer(5000, 5000)
      .pipe(
        filter(() => this.assinatura()?.situacao === 'ENVIADA' && !this.salvando()),
        exhaustMap(() => this.api.assinatura(this.id).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((a) => {
        if (a.situacao === 'ENVIADA') {
          return;
        }
        this.assinatura.set(a);
        if (a.situacao === 'ASSINADA') {
          this.avisar('Contrato assinado. Aguardando pagamento.');
        }
        this.carregar();
      });
  }

  /**
   * O tutor paga em outro aparelho, e o aviso do gateway pode demorar ou não chegar. Enquanto o primeiro pagamento está
   * pendente, a tela consulta o gateway a cada 5 segundos e se atualiza sozinha.
   */
  private acompanharPagamento(): void {
    let visto = 'NENHUM';
    merge(
      timer(5000, 5000),
      // Ao voltar para a tela, confere na hora: o navegador atrasa os relógios de abas escondidas.
      fromEvent(window, 'focus'),
      fromEvent(document, 'visibilitychange').pipe(filter(() => !document.hidden)),
    )
      .pipe(
        filter(() => this.detalhe()?.contrato.situacao === 'AGUARDANDO_PAGAMENTO' && !!this.recorrencia() && !this.salvando()),
        exhaustMap(() => this.api.verificarPagamento(this.id).pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((v) => {
        if (v.pagamento === 'NENHUM' || v.pagamento === visto) {
          return;
        }
        visto = v.pagamento;
        if (v.pagamento === 'APROVADO') {
          this.avisar('Pagamento confirmado.');
        } else {
          this.avisar('Pagamento recusado.', 'erro');
        }
        this.carregar();
      });
  }

  private id = '';

  ngOnInit(): void {
    this.acompanharAssinatura();
    this.acompanharPagamento();
    this.id = this.rota.snapshot.paramMap.get('id') ?? '';
    if (this.rota.snapshot.queryParamMap.get('novo')) {
      this.avisar('Rascunho do contrato criado.');
    }
    this.api.gateway().subscribe({
      next: (g) => {
        this.gateway.set(g);
        this.carregarRecorrencia();
      },
      error: () => this.gateway.set(null),
    });
    this.carregar();
  }

  protected escolher(t: Transicao): void {
    this.erro.set(null);
    this.aviso.set(null);
    if (t.exigeMotivo) {
      this.motivo.reset('');
      this.acao.set(t);
    } else {
      this.executar(t);
    }
  }

  protected confirmar(): void {
    const t = this.acao();
    if (!t) {
      return;
    }
    if (!this.motivo.value.trim()) {
      this.motivo.markAsTouched();
      return;
    }
    this.executar(t);
  }

  protected desistir(): void {
    this.acao.set(null);
  }

  private executar(t: Transicao): void {
    this.salvando.set(true);
    this.erro.set(null);
    this.api.mudarSituacao(this.id, t.situacao, this.motivo.value.trim()).subscribe({
      next: (d) => {
        this.salvando.set(false);
        this.acao.set(null);
        this.detalhe.set(d);
        this.avisar(`Situação atualizada: ${d.contrato.situacaoRotulo}.`);
        this.api.cobrancas(this.id).subscribe({ next: (c) => this.cobrancas.set(c), error: () => this.cobrancas.set([]) });
        this.api.assinatura(this.id).subscribe({ next: (a) => this.assinatura.set(a), error: () => this.assinatura.set(null) });
        this.carregarRecorrencia();
      },
      error: (e: unknown) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  private carregar(): void {
    this.api.consultar(this.id).subscribe({
      next: (d) => {
        this.detalhe.set(d);
        this.carregando.set(false);
      },
      error: (e: unknown) => {
        this.carregando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
    this.api.cobrancas(this.id).subscribe({ next: (c) => this.cobrancas.set(c), error: () => this.cobrancas.set([]) });
    this.carregarRecorrencia();
    // 404: o contrato ainda não foi enviado para assinatura.
    this.api.assinatura(this.id).subscribe({ next: (a) => this.assinatura.set(a), error: () => this.assinatura.set(null) });
  }
}
