import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export type SituacaoDoLink = 'PENDENTE' | 'ASSINADA' | 'EXPIRADA' | 'CANCELADA';

export interface Capa {
  situacao: SituacaoDoLink;
  numero: string;
  primeiroNome: string;
}

export interface Leitura {
  numero: string;
  plano: string;
  nome: string;
  mensalidadeCentavos: number;
  textoDoAceite: string;
  /** Cada página do contrato em PNG, em base64. */
  paginas: string[];
}

export interface Comprovante {
  numero: string;
  assinadoEm: string;
  codigo: string;
}

/** As chamadas da página em que o tutor assina. Não usam login: o código do link e o CPF é que abrem. */
@Injectable({ providedIn: 'root' })
export class AssinarService {
  private readonly http = inject(HttpClient);

  private base(codigo: string): string {
    return `/api/publico/assinaturas/${encodeURIComponent(codigo)}`;
  }

  capa(codigo: string) {
    return this.http.get<Capa>(this.base(codigo));
  }

  abrir(codigo: string, cpf: string) {
    return this.http.post<Leitura>(`${this.base(codigo)}/abrir`, { cpf });
  }

  assinar(codigo: string, cpf: string, desenho: string) {
    return this.http.post<Comprovante>(`${this.base(codigo)}/assinar`, { cpf, aceito: true, desenho });
  }

  copia(codigo: string, cpf: string) {
    return this.http.post(`${this.base(codigo)}/copia`, { cpf }, { responseType: 'blob' });
  }
}
