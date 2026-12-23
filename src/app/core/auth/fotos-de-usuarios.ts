import { HttpClient } from '@angular/common/http';
import { Injectable, Signal, WritableSignal, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { tipoDaFoto } from '../../shared/foto';

/**
 * As fotos de quem usa o sistema, buscadas uma vez por pessoa e divididas entre o menu e a auditoria. Vêm por
 * HttpClient porque o pedido precisa levar o login.
 */
@Injectable({ providedIn: 'root' })
export class FotosDeUsuarios {
  private readonly http = inject(HttpClient);
  private readonly urls = new Map<string, WritableSignal<string | null>>();
  private readonly buscadas = new Set<string>();

  /** Endereço da foto para usar num <img>, ou nulo enquanto carrega e quando a pessoa não tem foto. */
  de(id: string): Signal<string | null> {
    const foto = this.sinal(id);
    if (!this.buscadas.has(id)) this.buscar(id);
    return foto.asReadonly();
  }

  guardar(id: string, foto: Blob): Observable<void> {
    return this.http.put<void>(endereco(id), foto, { headers: { 'Content-Type': tipoDaFoto(foto) } }).pipe(tap(() => this.buscar(id)));
  }

  remover(id: string): Observable<void> {
    return this.http.delete<void>(endereco(id)).pipe(tap(() => this.trocar(id, null)));
  }

  private sinal(id: string): WritableSignal<string | null> {
    let foto = this.urls.get(id);
    if (!foto) {
      foto = signal(null);
      this.urls.set(id, foto);
    }
    return foto;
  }

  private buscar(id: string): void {
    this.buscadas.add(id);
    this.http.get(endereco(id), { responseType: 'blob' }).subscribe({
      next: (foto) => this.trocar(id, foto && foto.size ? URL.createObjectURL(foto) : null),
      // Sem a foto ficam as iniciais; a próxima tela que precisar tenta de novo.
      error: () => this.buscadas.delete(id),
    });
  }

  private trocar(id: string, nova: string | null): void {
    const foto = this.sinal(id);
    const antes = foto();
    if (antes) URL.revokeObjectURL(antes);
    foto.set(nova);
  }
}

function endereco(id: string): string {
  return `/api/usuarios/${id}/foto`;
}
