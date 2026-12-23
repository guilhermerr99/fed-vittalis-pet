import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Assinar } from './assinar';

describe('Assinar (página do tutor)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ codigo: 'abc' }) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function abrir(situacao: string) {
    const fixture = TestBed.createComponent(Assinar);
    http.expectOne('/api/publico/assinaturas/abc').flush({ situacao, numero: 'VP-2026-0001', primeiroNome: 'Maria' });
    fixture.detectChanges();
    return { fixture, tela: fixture.nativeElement as HTMLElement };
  }

  it('pede o CPF antes de mostrar o contrato e só então mostra o botão de assinar', () => {
    const { fixture, tela } = abrir('PENDENTE');
    expect(tela.textContent).toContain('Olá, Maria!');
    expect(tela.querySelector('canvas')).toBeNull();

    const campo = tela.querySelector<HTMLInputElement>('#cpf')!;
    campo.value = '52998224725';
    campo.dispatchEvent(new Event('input'));
    expect(campo.value).toBe('529.982.247-25');
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));

    const pedido = http.expectOne('/api/publico/assinaturas/abc/abrir');
    expect(pedido.request.body).toEqual({ cpf: '529.982.247-25' });
    pedido.flush({ numero: 'VP-2026-0001', plano: 'Essencial', nome: 'Maria da Silva', mensalidadeCentavos: 8990, textoDoAceite: 'Aceito.', paginas: ['AAAA'] });
    fixture.detectChanges();

    const assinar = [...tela.querySelectorAll('button')].find((b) => b.textContent?.includes('Assinar contrato'))!;
    expect(assinar.disabled).toBe(true);
    expect(tela.querySelector('canvas')).not.toBeNull();
  });

  it('avisa quando o link venceu', () => {
    const { tela } = abrir('EXPIRADA');
    expect(tela.textContent).toContain('Link expirado');
    expect(tela.querySelector('#cpf')).toBeNull();
  });
});
