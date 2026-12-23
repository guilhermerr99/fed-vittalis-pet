import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from './auth.service';
import { sessaoDeTeste } from './testes';

const MARCA = 'vittalis.sessao';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('entrar guarda o usuário e o token de acesso em memória, sem nenhum token no armazenamento do navegador', () => {
    auth.entrar('a@b.com', 'senha').subscribe();
    const req = http.expectOne('/api/auth/login');
    expect(req.request.body).toEqual({ email: 'a@b.com', senha: 'senha' });
    req.flush(sessaoDeTeste('GESTAO'));

    expect(auth.autenticado()).toBe(true);
    expect(auth.perfil()).toBe('GESTAO');
    expect(auth.token()).toBe('acesso-1');
    expect(auth.inicioDoPerfil()).toBe('/gestao');

    // só uma marca sem segredo; nem o token de acesso nem o de renovação vão para o armazenamento
    expect(localStorage.getItem(MARCA)).toBe('1');
    const guardado = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(guardado).not.toContain('acesso-1');
    expect(guardado).not.toContain('renovacao');
  });

  it('retomar sem marca de sessão não chama a API', () => {
    let resultado: boolean | undefined;
    auth.retomar().subscribe((ok) => (resultado = ok));
    expect(resultado).toBe(false);
  });

  it('retomar chama a renovação sem corpo (o cookie vai sozinho) e restaura a sessão', () => {
    localStorage.setItem(MARCA, '1');
    let resultado: boolean | undefined;
    auth.retomar().subscribe((ok) => (resultado = ok));

    const req = http.expectOne('/api/auth/refresh');
    expect(req.request.body).toBeNull();
    req.flush(sessaoDeTeste('VETERINARIO', '2'));

    expect(resultado).toBe(true);
    expect(auth.token()).toBe('acesso-2');
    expect(auth.usuario()?.perfil).toBe('VETERINARIO');
  });

  it('retomar com a renovação recusada limpa tudo e devolve falso', () => {
    localStorage.setItem(MARCA, '1');
    let resultado: boolean | undefined;
    auth.retomar().subscribe((ok) => (resultado = ok));

    http.expectOne('/api/auth/refresh').flush({ codigo: 'sessao_invalida' }, { status: 401, statusText: 'Unauthorized' });

    expect(resultado).toBe(false);
    expect(auth.autenticado()).toBe(false);
    expect(localStorage.getItem(MARCA)).toBeNull();
  });

  it('renovações simultâneas compartilham uma única chamada', () => {
    localStorage.setItem(MARCA, '1');
    auth.renovar().subscribe();
    auth.renovar().subscribe();

    const req = http.expectOne('/api/auth/refresh');
    req.flush(sessaoDeTeste());
  });

  it('sair limpa a sessão local, avisa o servidor e leva para a tela de entrada', () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    auth.entrar('a@b.com', 's').subscribe();
    http.expectOne('/api/auth/login').flush(sessaoDeTeste());

    auth.sair();

    expect(navegar).toHaveBeenCalledWith('/entrar');
    expect(auth.autenticado()).toBe(false);
    expect(auth.token()).toBeNull();
    expect(localStorage.getItem(MARCA)).toBeNull();
    const logout = http.expectOne('/api/auth/logout');
    expect(logout.request.body).toBeNull();
    logout.flush(null);
  });
});
