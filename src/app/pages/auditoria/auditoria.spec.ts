import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Auditoria } from './auditoria';

describe('Auditoria', () => {
  it('o que o cliente faz pelo app mostra o tutor como autor, e não "Sistema"', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(Auditoria);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/usuarios').flush([]);
    http.expectOne((r) => r.url === '/api/auditoria').flush({
      pagina: 0,
      tamanho: 8,
      total: 2,
      itens: [
        {
          id: 'r1',
          quando: '2026-12-18T12:07:09Z',
          acao: 'CLIENTE_TROCOU_DE_PLANO',
          autorEmail: 'sistema',
          autorPerfil: 'SISTEMA',
          detalhes: { contrato: 'VP-2026-0023', de: 'Premium', para: 'Essencial', tutor: 'Guilherme Ramos Rodrigues', animais: 'Dognaldo' },
        },
        { id: 'r2', quando: '2026-12-18T11:00:00Z', acao: 'ROTINAS_EXECUTADAS', autorEmail: 'sistema', autorPerfil: 'SISTEMA', detalhes: {} },
      ],
    });
    fixture.detectChanges();
    const linhas = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(linhas[0].textContent).toContain('Guilherme Ramos Rodrigues');
    expect(linhas[0].textContent).toContain('Cliente');
    expect(linhas[0].textContent).not.toContain('Sistema');
    expect(linhas[1].textContent).toContain('Sistema');
  });
});
