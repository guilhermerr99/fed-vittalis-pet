import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Pagina } from '../tutores/tutores.service';

export type EstadoDoProcedimento =
  | 'LIBERADO'
  | 'LIBERADO_COM_COPARTICIPACAO'
  | 'LIBERADO_POR_EXCECAO'
  | 'EM_CARENCIA'
  | 'LIMITE_ESGOTADO'
  | 'INTERVALO_MINIMO'
  | 'CONTRATO_INATIVO'
  | 'NAO_COBERTO';

export type SituacaoDaExcecao = 'SOLICITADA' | 'APROVADA' | 'RECUSADA' | 'USADA' | 'EXPIRADA';

export const SITUACOES_DA_EXCECAO: { valor: SituacaoDaExcecao; rotulo: string }[] = [
  { valor: 'SOLICITADA', rotulo: 'Aguardando a gestão' },
  { valor: 'APROVADA', rotulo: 'Aprovada' },
  { valor: 'USADA', rotulo: 'Usada' },
  { valor: 'RECUSADA', rotulo: 'Recusada' },
  { valor: 'EXPIRADA', rotulo: 'Expirada' },
];

/** Cor do estado: verde liberado, amarelo carência, vermelho sem cobertura; o resto fica neutro. */
export function classeDoEstado(estado: string): string {
  switch (estado) {
    case 'LIBERADO':
    case 'LIBERADO_COM_COPARTICIPACAO':
    case 'LIBERADO_POR_EXCECAO':
      return 'ok';
    case 'EM_CARENCIA':
    case 'INTERVALO_MINIMO':
      return 'warn';
    case 'LIMITE_ESGOTADO':
    case 'CONTRATO_INATIVO':
      return 'bad';
    default:
      return '';
  }
}

export function classeDaExcecao(situacao: string): string {
  switch (situacao) {
    case 'APROVADA':
      return 'ok';
    case 'SOLICITADA':
      return 'info';
    case 'RECUSADA':
      return 'bad';
    default:
      return '';
  }
}

export interface AnimalDaFicha {
  id: string;
  tutorId: string;
  nome: string;
  especie: string;
  raca?: string | null;
  sexo?: string | null;
  nascimento: string;
  microchip?: string | null;
}

export interface ContratoDaFicha {
  id: string;
  numero: string;
  situacao: string;
  situacaoRotulo: string;
  planoNome: string;
  ativadoEm?: string | null;
  vigenciaFim?: string | null;
  inicioCarencia?: string | null;
  autoriza: boolean;
}

export interface ProcedimentoDaFicha {
  procedimentoId: string;
  nome: string;
  categoria: string;
  precoParticularCentavos: number;
  estado: EstadoDoProcedimento;
  estadoRotulo: string;
  liberado: boolean;
  coberto: boolean;
  carenciaDias?: number | null;
  limiteAnual?: number | null;
  usosNoPeriodo: number;
  coparticipacaoCentavos: number;
  liberacaoEm?: string | null;
  intervaloMinimoDias?: number | null;
  proximoUsoEm?: string | null;
  excecao?: { id: string; situacao: SituacaoDaExcecao; situacaoRotulo: string; data: string } | null;
}

export interface Atendimento {
  id: string;
  animalId: string;
  animalNome?: string | null;
  procedimentoId: string;
  procedimentoNome: string;
  data: string;
  situacao: 'AUTORIZADO' | 'CONCLUIDO' | 'CANCELADO';
  situacaoRotulo: string;
  decisao: string;
  coparticipacaoCentavos: number;
  coparticipacaoPaga?: boolean | null;
  coparticipacaoPendente: boolean;
  usosNoPeriodo: number;
  limiteAnual: number;
  porExcecao: boolean;
  observacao?: string | null;
  motivoDoCancelamento?: string | null;
  criadoPor?: string | null;
  criadoEm: string;
  concluidoEm?: string | null;
  /** O atendimento já foi cadastrado à mão no SimplesVet? A confirmação é de quem fez o cadastro. */
  lancadoSimplesVet: boolean;
  lancadoSimplesVetEm?: string | null;
  lancadoSimplesVetPor?: string | null;
}

export interface Ficha {
  animal: AnimalDaFicha;
  tutor: { id: string; nome: string; telefone: string };
  contrato: ContratoDaFicha | null;
  procedimentos: ProcedimentoDaFicha[];
  abertos: Atendimento[];
  recentes: Atendimento[];
}

export interface Pix {
  situacao: 'AGUARDANDO' | 'PAGO' | 'EXPIRADO';
  situacaoRotulo: string;
  valorCentavos: number;
  copiaECola: string;
  qrCodeBase64: string | null;
  expiraEm: string;
  pagoEm: string | null;
  /** Só no gateway simulado: a tela oferece "simular pagamento". */
  simulacao: boolean;
  /** Situação do envio ao tutor; só vem na resposta de quem acabou de enviar. */
  whatsapp: { situacao: 'SIMULADA' | 'ENVIADA' | 'FALHOU'; situacaoRotulo: string } | null;
}

export interface LinhaDoHistorico {
  id: string;
  data: string;
  animalId: string;
  animalNome?: string | null;
  tutorId?: string | null;
  tutorNome?: string | null;
  procedimentoNome: string;
  situacao: 'AUTORIZADO' | 'CONCLUIDO' | 'CANCELADO';
  situacaoRotulo: string;
  coparticipacaoCentavos: number;
  coparticipacaoPendente: boolean;
  porExcecao: boolean;
  motivoDoCancelamento?: string | null;
  responsavel?: string | null;
}

export interface Excecao {
  id: string;
  animalId: string;
  animalNome?: string | null;
  procedimentoId: string;
  procedimentoNome: string;
  data: string;
  justificativa: string;
  situacao: SituacaoDaExcecao;
  situacaoRotulo: string;
  solicitadaPor?: string | null;
  solicitadaEm: string;
  decididaPor?: string | null;
  decididaEm?: string | null;
  motivoDaDecisao?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AtendimentoService {
  private readonly http = inject(HttpClient);

  ficha(animalId: string): Observable<Ficha> {
    return this.http.get<Ficha>(`/api/atendimentos/animal/${animalId}`);
  }

  consultar(id: string): Observable<Atendimento> {
    return this.http.get<Atendimento>(`/api/atendimentos/${id}`);
  }

  autorizar(animalId: string, procedimentoId: string): Observable<Atendimento> {
    return this.http.post<Atendimento>('/api/atendimentos', { animalId, procedimentoId });
  }

  concluir(id: string, coparticipacaoPaga: boolean | null): Observable<Atendimento> {
    return this.http.post<Atendimento>(`/api/atendimentos/${id}/concluir`, { coparticipacaoPaga });
  }

  cancelar(id: string, motivo: string): Observable<Atendimento> {
    return this.http.post<Atendimento>(`/api/atendimentos/${id}/cancelar`, { motivo });
  }

  /** Confirma que o atendimento concluído já foi cadastrado no SimplesVet. Só registra: nada é enviado para lá. */
  lancarNoSimplesVet(id: string): Observable<Atendimento> {
    return this.http.post<Atendimento>(`/api/atendimentos/${id}/simples-vet`, {});
  }

  /** Como está o Pix do atendimento; nulo se nunca houve um. */
  pix(id: string): Observable<Pix | null> {
    return this.http.get<Pix | null>(`/api/atendimentos/${id}/pix`);
  }

  /** Gera o Pix (ou reaproveita o aberto) e envia ao WhatsApp do tutor. */
  gerarPix(id: string): Observable<Pix> {
    return this.http.post<Pix>(`/api/atendimentos/${id}/pix`, {});
  }

  simularPix(id: string): Observable<Pix> {
    return this.http.post<Pix>(`/api/atendimentos/${id}/pix/simular`, {});
  }

  quitarCoparticipacao(id: string): Observable<Atendimento> {
    return this.http.post<Atendimento>(`/api/atendimentos/${id}/coparticipacao/quitar`, {});
  }

  historico(filtro: { busca: string; de: string; ate: string; situacao: string; coparticipacaoPendente: boolean; pagina: number }): Observable<Pagina<LinhaDoHistorico>> {
    let params = new HttpParams().set('pagina', filtro.pagina).set('tamanho', 8);
    for (const campo of ['busca', 'de', 'ate', 'situacao'] as const) {
      if (filtro[campo]) {
        params = params.set(campo, filtro[campo]);
      }
    }
    if (filtro.coparticipacaoPendente) {
      params = params.set('coparticipacaoPendente', true);
    }
    return this.http.get<Pagina<LinhaDoHistorico>>('/api/atendimentos/historico', { params });
  }

  excecoes(filtro: { situacao: string; pagina: number }): Observable<Pagina<Excecao>> {
    let params = new HttpParams().set('pagina', filtro.pagina).set('tamanho', 8);
    if (filtro.situacao) {
      params = params.set('situacao', filtro.situacao);
    }
    return this.http.get<Pagina<Excecao>>('/api/excecoes', { params });
  }

  solicitarExcecao(animalId: string, procedimentoId: string, justificativa: string, data: string): Observable<Excecao> {
    return this.http.post<Excecao>('/api/excecoes', { animalId, procedimentoId, justificativa, data: data || null });
  }

  aprovarExcecao(id: string, motivo: string): Observable<Excecao> {
    return this.http.post<Excecao>(`/api/excecoes/${id}/aprovar`, { motivo });
  }

  recusarExcecao(id: string, motivo: string): Observable<Excecao> {
    return this.http.post<Excecao>(`/api/excecoes/${id}/recusar`, { motivo });
  }
}
