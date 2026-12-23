import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, defer, finalize, firstValueFrom, from, map, of, shareReplay, tap, throwError } from 'rxjs';
import { INICIO_POR_PERFIL, Perfil, Sessao, Usuario } from './auth.models';

/** Marca (sem segredo nenhum) de que este navegador já abriu uma sessão: evita chamar a API à toa. */
const MARCA_DE_SESSAO = 'vittalis.sessao';
const TRAVA_DE_RENOVACAO = 'vittalis-renovacao';

/**
 * Sessão do usuário da equipe. O token de acesso (curto) fica só em memória. O token de renovação vive num
 * cookie HttpOnly que o servidor define: o JavaScript da página nunca o enxerga, então um XSS não o rouba. O
 * navegador o manda sozinho a /api/auth; fechar o navegador o apaga, o que convém a um computador compartilhado
 * entre consultórios.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _usuario = signal<Usuario | null>(null);
  private tokenAcesso: string | null = null;
  private renovando$: Observable<Sessao> | null = null;

  readonly usuario = this._usuario.asReadonly();
  readonly autenticado = computed(() => this._usuario() !== null);
  readonly perfil = computed<Perfil | null>(() => this._usuario()?.perfil ?? null);

  token(): string | null {
    return this.tokenAcesso;
  }

  entrar(email: string, senha: string): Observable<Sessao> {
    return this.http.post<Sessao>('/api/auth/login', { email, senha }).pipe(tap((s) => this.guardar(s)));
  }

  /** Tenta retomar a sessão ao abrir a página, usando o cookie de renovação (o navegador o manda sozinho). */
  retomar(): Observable<boolean> {
    if (this.tokenAcesso) {
      return of(true);
    }
    if (!this.temMarca()) {
      return of(false);
    }
    return this.renovar().pipe(
      map(() => true),
      catchError(() => of(false)),
    );
  }

  /** Troca o cookie de renovação por um novo par. Chamadas simultâneas compartilham a mesma requisição. */
  renovar(): Observable<Sessao> {
    if (!this.temMarca()) {
      return throwError(() => new Error('sem sessão'));
    }
    if (!this.renovando$) {
      this.renovando$ = this.chamarRenovacao().pipe(
        tap((s) => this.guardar(s)),
        catchError((erro) => {
          this.limpar();
          return throwError(() => erro);
        }),
        finalize(() => (this.renovando$ = null)),
        shareReplay(1),
      );
    }
    return this.renovando$;
  }

  sair(): void {
    const tinhaSessao = this.temMarca();
    this.limpar();
    if (tinhaSessao) {
      this.http.post('/api/auth/logout', null).subscribe({ error: () => undefined });
    }
    void this.router.navigateByUrl('/entrar');
  }

  /** Muda o próprio nome. O menu e as telas passam a mostrar o nome novo na hora. */
  alterarNome(nome: string): Observable<Usuario> {
    return this.http.put<Usuario>('/api/auth/me/nome', { nome }).pipe(tap((u) => this._usuario.set(u)));
  }

  alterarSenha(senhaAtual: string, novaSenha: string): Observable<void> {
    return this.http.put<void>('/api/auth/senha', { senhaAtual, novaSenha });
  }

  /** "Esqueci minha senha": o servidor responde igual exista ou não o e-mail. */
  pedirRedefinicaoDeSenha(email: string): Observable<void> {
    return this.http.post<void>('/api/auth/senha/esqueci', { email });
  }

  /** Define a senha nova com o token do link recebido por e-mail. */
  redefinirSenha(token: string, novaSenha: string): Observable<void> {
    return this.http.post<void>('/api/auth/senha/redefinir', { token, novaSenha });
  }

  /** Encerra a sessão local sem avisar o servidor (por exemplo, depois de trocar a senha). */
  encerrarLocalmente(): void {
    this.limpar();
  }

  inicioDoPerfil(): string {
    const perfil = this.perfil();
    return perfil ? INICIO_POR_PERFIL[perfil] : '/entrar';
  }

  /**
   * Cada renovação gira o cookie, e usar um cookie já girado derruba todas as sessões. Com duas abas abertas ao
   * mesmo tempo, a trava do navegador faz uma esperar a outra e mandar o cookie já novo.
   */
  private chamarRenovacao(): Observable<Sessao> {
    const renovar = () => this.http.post<Sessao>('/api/auth/refresh', null);
    const trava = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return trava ? defer(() => from(trava.request(TRAVA_DE_RENOVACAO, () => firstValueFrom(renovar())))) : renovar();
  }

  private guardar(s: Sessao): void {
    this.tokenAcesso = s.tokenAcesso;
    this._usuario.set(s.usuario);
    try {
      localStorage.setItem(MARCA_DE_SESSAO, '1');
    } catch {
      /* sem armazenamento: a sessão dura até recarregar a página */
    }
  }

  private temMarca(): boolean {
    if (this.tokenAcesso) {
      return true;
    }
    try {
      return localStorage.getItem(MARCA_DE_SESSAO) === '1';
    } catch {
      return false;
    }
  }

  private limpar(): void {
    this.tokenAcesso = null;
    this._usuario.set(null);
    try {
      localStorage.removeItem(MARCA_DE_SESSAO);
    } catch {
      /* ignora */
    }
  }
}
