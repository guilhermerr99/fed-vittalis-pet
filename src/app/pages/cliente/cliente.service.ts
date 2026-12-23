import { tipoDaFoto } from '../../shared/foto';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export interface Cobertura {
  procedimento: string;
  categoria: string;
  estado: string;
  estadoRotulo: string;
  carenciaDias: number;
  liberaEm?: string;
  usos: number;
  limiteAnual: number;
  coparticipacaoCentavos: number;
}

export interface Uso {
  id?: string;
  /** A nota que o tutor já deu, de 1 a 5. */
  nota?: number;
  data: string;
  procedimento: string;
  situacao: string;
  situacaoRotulo: string;
  coparticipacaoCentavos: number;
  pendente: boolean;
}

export interface Pet {
  id: string;
  nome: string;
  especie: string;
  raca?: string;
  sexo?: string;
  nascimento: string;
  microchip?: string;
  /** Muda a cada foto nova. Falta enquanto o pet não tem foto. */
  foto?: number | null;
  coberturas: Cobertura[];
  atendimentos: Uso[];
}

export interface Pagamento {
  competencia: string;
  valorCentavos: number;
  vencimento: string;
  situacao: string;
  situacaoRotulo: string;
  pagaEm?: string;
}

export interface PlanoParaTroca {
  id: string;
  nome: string;
  descricao?: string;
  mensalidadeCentavos: number;
  subir: boolean;
  /** A partir de quando pode ser escolhido. Falta = já pode. */
  liberaEm?: string;
}

/** O que o tutor pode fazer com o plano agora, e o que já está marcado. O servidor só manda o que se aplica. */
export interface OpcoesDoPlano {
  troca?: { valeEm?: string; carencia: string; planos: PlanoParaTroca[] };
  cancelamento?: {
    encerraEm: string;
    multaCentavos: number;
    fidelidadeAte?: string;
    oferta?: { percentual: number; meses: number; mensalidadeCentavos: number };
  };
  trocaMarcada?: { planoNome: string; valeEm: string };
  encerraEm?: string;
  desconto?: { percentual: number; ate: string };
}

export interface PlanoDoCliente {
  id: string;
  numero: string;
  nome: string;
  situacao: string;
  situacaoRotulo: string;
  mensalidadeCentavos: number;
  ativadoEm?: string;
  vigenciaFim?: string;
  temDocumento: boolean;
  linkDePagamento?: string;
  podeTrocarCartao?: boolean;
  opcoes?: OpcoesDoPlano;
  animais: Pet[];
  pagamentos: Pagamento[];
}

export interface Painel {
  nome: string;
  cpf: string;
  telefone: string;
  email?: string;
  /** Só dígitos, com o 55. Falta enquanto a clínica não informa o número. */
  whatsappDaClinica?: string;
  chavePublicaDoCartao?: string;
  contratos: PlanoDoCliente[];
}

/** A área do cliente. Não usa o login da equipe: a sessão fica num cookie que o navegador manda sozinho. */
@Injectable({ providedIn: 'root' })
export class ClienteService {
  private readonly http = inject(HttpClient);

  pedirCodigo(cpf: string) {
    return this.http.post<unknown>('/api/portal/codigo', { cpf });
  }

  entrar(cpf: string, codigo: string) {
    return this.http.post<void>('/api/portal/entrar', { cpf, codigo });
  }

  sair() {
    return this.http.post<void>('/api/portal/sair', {});
  }

  eu() {
    return this.http.get<Painel>('/api/portal/eu');
  }

  avaliar(atendimentoId: string, nota: number, comentario: string) {
    return this.http.post<void>(`/api/portal/atendimentos/${atendimentoId}/avaliacao`, { nota, comentario });
  }

  guardarFoto(animalId: string, foto: Blob) {
    return this.http.put<void>(`/api/portal/animais/${animalId}/foto`, foto, { headers: { 'Content-Type': tipoDaFoto(foto) } });
  }

  removerFoto(animalId: string) {
    return this.http.delete<void>(`/api/portal/animais/${animalId}/foto`);
  }

  trocarDePlano(contratoId: string, planoId: string) {
    return this.http.post<void>(`/api/portal/contratos/${contratoId}/troca`, { planoId });
  }

  cancelarPlano(contratoId: string, multaCentavos: number, motivo: string) {
    return this.http.post<void>(`/api/portal/contratos/${contratoId}/cancelamento`, { multaCentavos, motivo });
  }

  aceitarDesconto(contratoId: string) {
    return this.http.post<void>(`/api/portal/contratos/${contratoId}/desconto`, {});
  }

  trocarCartao(contratoId: string, token: string) {
    return this.http.post<void>(`/api/portal/contratos/${contratoId}/cartao`, { token });
  }
}
