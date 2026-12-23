import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { RecuperarSenha } from './recuperar-senha';

describe('RecuperarSenha', () => {
  let ctrl: HttpTestingController;

  async function abrir(modo: 'pedir' | 'redefinir', token?: string) {
    sessionStorage.clear();
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [RecuperarSenha],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { modo }, queryParamMap: convertToParamMap(token ? { token } : {}) } } },
      ],
    }).compileComponents();
    ctrl = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RecuperarSenha);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const digitar = (id: string, valor: string) => {
      const campo = el.querySelector<HTMLInputElement>('#' + id)!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    const enviar = () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    };
    return { fixture, el, digitar, enviar };
  }

  it('não pede o link sem um e-mail válido', async () => {
    const { el, digitar, enviar } = await abrir('pedir');
    digitar('email', 'isto-nao-e-email');
    enviar();

    ctrl.expectNone('/api/auth/senha/esqueci');
    expect(el.textContent).toContain('Informe um e-mail válido.');
  });

  it('pede o link e mostra a mesma confirmação, sem dizer se o e-mail existe', async () => {
    const { fixture, el, digitar, enviar } = await abrir('pedir');
    digitar('email', ' vet@vittalis.local ');
    enviar();

    const req = ctrl.expectOne('/api/auth/senha/esqueci');
    expect(req.request.body).toEqual({ email: 'vet@vittalis.local' });
    req.flush(null, { status: 202, statusText: 'Accepted' });
    fixture.detectChanges();

    expect(el.textContent).toContain('Se o endereço estiver cadastrado');
  });

  it('com o link, as duas senhas precisam ser iguais e ter 10 caracteres', async () => {
    const { el, digitar, enviar } = await abrir('redefinir', 'tok-123');
    digitar('novaSenha', 'Senha-Nova-12');
    digitar('confirmacao', 'Outra-Coisa-12');
    enviar();

    ctrl.expectNone('/api/auth/senha/redefinir');
    expect(el.textContent).toContain('As duas senhas não são iguais.');
  });

  it('troca a senha com o token do link e avisa que pode entrar', async () => {
    const { fixture, el, digitar, enviar } = await abrir('redefinir', 'tok-123');
    digitar('novaSenha', 'Senha-Nova-12');
    digitar('confirmacao', 'Senha-Nova-12');
    enviar();

    const req = ctrl.expectOne('/api/auth/senha/redefinir');
    expect(req.request.body).toEqual({ token: 'tok-123', novaSenha: 'Senha-Nova-12' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(el.textContent).toContain('Senha alterada');
  });

  it('link vencido mostra o motivo do servidor e oferece pedir outro', async () => {
    const { fixture, el, digitar, enviar } = await abrir('redefinir', 'tok-velho');
    digitar('novaSenha', 'Senha-Nova-12');
    digitar('confirmacao', 'Senha-Nova-12');
    enviar();

    ctrl.expectOne('/api/auth/senha/redefinir').flush(
      { detail: 'Este link venceu ou já foi usado. Peça um novo na tela de entrada.' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    fixture.detectChanges();

    expect(el.textContent).toContain('Este link venceu ou já foi usado.');
    expect(el.textContent).toContain('Solicitar novo link');
  });

  it('sem token no endereço, explica e leva a pedir um link novo', async () => {
    const { el } = await abrir('redefinir');

    expect(el.textContent).toContain('Link incompleto');
    expect(el.querySelector('form')).toBeNull();
  });
});
