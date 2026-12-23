import { HttpClient, HttpParams } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { FotoDoUsuario } from '../../shared/foto-do-usuario';
import { Icone } from '../../shared/icone';
import { PERFIS, interpretar, rotuloDoObjeto } from './auditoria-detalhes';
import { mensagemDeErro } from '../login/login';
import { Aviso } from '../../shared/aviso';
import { AuthService } from '../../core/auth/auth.service';

interface Registro {
  id: string;
  quando: string;
  acao: string;
  autorId?: string;
  autorEmail?: string;
  autorPerfil?: string;
  ip?: string;
  objetoTipo?: string;
  objetoId?: string;
  detalhes?: Record<string, unknown>;
}

interface Pagina {
  itens: Registro[];
  pagina: number;
  tamanho: number;
  total: number;
}

const ACOES: Record<string, string> = {
  LOGIN_SUCESSO: 'Login',
  LOGIN_FALHA: 'Login recusado',
  LOGOUT: 'Logout',
  SESSAO_RENOVADA: 'Sessão renovada',
  SESSAO_REUSO_DETECTADO: 'Reuso de sessão detectado',
  SENHA_ALTERADA: 'Senha alterada',
  USUARIO_CRIADO: 'Usuário cadastrado',
  USUARIO_ATIVADO: 'Usuário ativado',
  USUARIO_DESATIVADO: 'Usuário desativado',
  USUARIO_NOME_ALTERADO: 'Nome do usuário alterado',
  USUARIO_FOTO_ALTERADA: 'Foto do usuário alterada',
  USUARIO_FOTO_REMOVIDA: 'Foto do usuário removida',
  ADMINISTRADOR_INICIAL_CRIADO: 'Administrador inicial criado',
  PLANO_CRIADO: 'Plano criado',
  PLANO_ALTERADO: 'Plano alterado',
  PLANO_SITUACAO_ALTERADA: 'Situação do plano alterada',
  PROCEDIMENTO_CRIADO: 'Procedimento criado',
  PROCEDIMENTO_ALTERADO: 'Procedimento alterado',
  PROCEDIMENTO_SITUACAO_ALTERADA: 'Situação do procedimento alterada',
  COBERTURA_ALTERADA: 'Cobertura alterada',
  COBERTURA_REMOVIDA: 'Cobertura removida',
  COBERTURA_IMPORTADA: 'Cobertura importada por planilha',
  PARAMETRO_ALTERADO: 'Parâmetro alterado',
  TUTOR_CRIADO: 'Tutor cadastrado',
  TUTOR_CONSULTADO: 'Ficha do tutor aberta',
  TUTOR_ALTERADO: 'Tutor alterado',
  TUTOR_EXCLUIDO: 'Tutor excluído',
  ANIMAL_EXCLUIDO: 'Animal excluído',
  ANIMAL_CADASTRADO: 'Animal cadastrado',
  ANIMAL_ALTERADO: 'Animal alterado',
  ANIMAL_SITUACAO_ALTERADA: 'Situação do animal alterada',
  ANIMAL_FOTO_ALTERADA: 'Foto do animal alterada',
  ANIMAL_FOTO_REMOVIDA: 'Foto do animal removida',
  CONTRATO_CRIADO: 'Contrato criado',
  CONTRATO_SITUACAO_ALTERADA: 'Situação do contrato alterada',
  CONTRATO_RENOVADO: 'Contrato renovado',
  ATENDIMENTO_AUTORIZADO: 'Atendimento autorizado',
  ATENDIMENTO_NEGADO: 'Atendimento negado',
  ATENDIMENTO_CONCLUIDO: 'Atendimento concluído',
  ATENDIMENTO_LANCADO_SIMPLES_VET: 'Atendimento cadastrado no SimplesVet',
  ATENDIMENTO_CANCELADO: 'Atendimento cancelado',
  ASSINATURA_ENVIADA: 'Contrato enviado para assinatura',
  ASSINATURA_CONFIRMADA: 'Assinatura confirmada',
  ASSINATURA_RECUSADA: 'Assinatura recusada',
  ASSINATURA_CANCELADA: 'Assinatura cancelada',
  MODELO_CONTRATO_PUBLICADO: 'Modelo do contrato publicado',
  COPARTICIPACAO_QUITADA: 'Coparticipação quitada',
  PIX_GERADO: 'Pix da coparticipação gerado',
  PIX_PAGO: 'Pix da coparticipação recebido',
  EXCECAO_SOLICITADA: 'Exceção de carência solicitada',
  EXCECAO_APROVADA: 'Exceção de carência aprovada',
  EXCECAO_RECUSADA: 'Exceção de carência recusada',
  EXCECAO_EXPIRADA: 'Exceção de carência expirada',
  ROTINAS_EXECUTADAS: 'Rotinas automáticas executadas',
  PORTAL_ENTROU: 'Cliente entrou na área do cliente',
  CLIENTE_TROCOU_DE_PLANO: 'Cliente trocou de plano pelo app',
  CLIENTE_PEDIU_CANCELAMENTO: 'Cliente cancelou pelo app',
  CLIENTE_ACEITOU_DESCONTO: 'Cliente aceitou o desconto para ficar',
  COBRANCA_GERADA: 'Cobrança gerada',
  COBRANCA_PAGA: 'Cobrança paga',
  COBRANCA_RECUSADA: 'Cobrança recusada',
  COBRANCA_NOVA_TENTATIVA: 'Nova tentativa de cobrança',
  COBRANCA_CANCELADA: 'Cobrança cancelada',
  COBRANCA_REVERTIDA_NO_GATEWAY: 'Cobrança revertida no Mercado Pago',
  RECORRENCIA_CRIADA: 'Cobrança mensal criada',
  RECORRENCIA_FALHOU: 'Cobrança mensal não criada',
  RECORRENCIA_CANCELADA: 'Cobrança mensal cancelada',
  RECORRENCIA_CANCELADA_NO_GATEWAY: 'Cobrança mensal cancelada no Mercado Pago',
  SENHA_REDEFINICAO_PEDIDA: 'Redefinição de senha pedida',
  SENHA_REDEFINIDA: 'Senha redefinida',
};

@Component({
  selector: 'app-auditoria',
  imports: [ReactiveFormsModule, DatePipe, Icone, Aviso, FotoDoUsuario],
  templateUrl: './auditoria.html',
  styles: `
    .autor {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .quem {
      display: flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.25;
    }
    .quem b {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .quem small {
      color: var(--ink-3);
      font-size: 12.5px;
    }
    app-foto-do-usuario {
      --lado: 36px;
    }
  `,
  host: { '(document:keydown.escape)': 'fechar()' },
})
export class Auditoria implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  // A renovação de sessão não é mais gravada; os registros antigos só aparecem em "Acessos a dados" e "Tudo".
  protected readonly acoes = Object.entries(ACOES).filter(([codigo]) => codigo !== 'SESSAO_RENOVADA');
  protected readonly dados = signal<Pagina | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** O registro guarda o e-mail de quem agiu; o nome vem do cadastro de usuários. */
  private readonly nomes = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly pagina = signal(0);
  protected readonly totalDePaginas = computed(() => {
    const d = this.dados();
    return d ? Math.max(1, Math.ceil(d.total / d.tamanho)) : 1;
  });

  protected readonly aberto = signal<Registro | null>(null);
  protected readonly detalhe = computed(() => {
    const r = this.aberto();
    return interpretar(r?.acao ?? '', r?.detalhes);
  });

  /** "acoes" (padrão): só o que foi feito; "acessos": quem viu dado pessoal; "tudo"; ou o código de uma ação. */
  protected readonly filtro = this.fb.nonNullable.group({ acao: ['acoes'] });

  ngOnInit(): void {
    this.carregar();
    this.http.get<{ id: string; nome: string }[]>('/api/usuarios').subscribe({
      next: (lista) => this.nomes.set(new Map(lista.map((u) => [u.id, u.nome]))),
      // Sem os nomes a tela continua servindo: aparece o e-mail.
      error: () => undefined,
    });
  }

  /** O que o cliente faz pelo app (trocar de plano, cancelar) é gravado pelo sistema; o tutor vem nos detalhes. */
  protected tutorDaAcao(r: Registro): string | null {
    const tutor = r.detalhes?.['tutor'];
    return r.acao.startsWith('CLIENTE_') && typeof tutor === 'string' && tutor ? tutor : null;
  }

  protected perfilDe(r: Registro): string {
    return this.tutorDaAcao(r) ? 'Cliente' : this.perfil(r.autorPerfil);
  }

  protected autor(r: Registro): string {
    const tutor = this.tutorDaAcao(r);
    if (tutor) return tutor;
    if (!r.autorEmail || r.autorEmail === 'sistema') return 'Sistema';
    // O meu nome vem da sessão: se eu acabei de trocar, a tabela já acompanha.
    const eu = this.auth.usuario();
    if (eu && eu.id === r.autorId) return eu.nome;
    return (r.autorId && this.nomes().get(r.autorId)) || r.autorEmail;
  }

  protected rotulo(acao: string): string {
    return ACOES[acao] ?? acao;
  }

  protected filtrar(): void {
    this.pagina.set(0);
    this.carregar();
  }

  protected irPara(delta: number): void {
    this.pagina.update((p) => Math.max(0, Math.min(this.totalDePaginas() - 1, p + delta)));
    this.carregar();
  }

  protected origem(ip?: string): string {
    return !ip ? '—' : ip === '0:0:0:0:0:0:0:1' || ip === '::1' || ip === '127.0.0.1' ? 'este computador' : ip;
  }

  protected perfil(perfil?: string): string {
    return perfil ? (PERFIS[perfil] ?? perfil) : '';
  }

  protected objeto(tipo?: string): string {
    return rotuloDoObjeto(tipo);
  }

  protected abrir(registro: Registro): void {
    this.aberto.set(registro);
    // A janela abre sobre a tela: o foco vai para o botão de fechar, para o Esc e o teclado já valerem.
    setTimeout(() => document.querySelector<HTMLElement>('.modal .modal-fechar')?.focus());
  }

  protected fechar(): void {
    this.aberto.set(null);
  }

  protected fundoClicado(evento: Event): void {
    if (evento.target === evento.currentTarget) {
      this.fechar();
    }
  }

  private carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    let params = new HttpParams().set('pagina', this.pagina()).set('tamanho', 8);
    const escolha = this.filtro.getRawValue().acao;
    if (escolha === 'acoes') {
      params = params.set('acesso', false);
    } else if (escolha === 'acessos') {
      params = params.set('acesso', true);
    } else if (escolha !== 'tudo') {
      params = params.set('acao', escolha);
    }
    this.http.get<Pagina>('/api/auditoria', { params }).subscribe({
      next: (d) => {
        this.dados.set(d);
        this.carregando.set(false);
      },
      error: (e: unknown) => {
        this.carregando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }
}
