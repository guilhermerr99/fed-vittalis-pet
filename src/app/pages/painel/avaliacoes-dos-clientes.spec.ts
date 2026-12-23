import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AvaliacoesDosClientes } from './avaliacoes-dos-clientes';

describe('Avaliações dos clientes', () => {
  const avaliacao = (animal: string, i = 0) => ({
    nota: 5,
    comentario: 'Bom atendimento',
    quando: '2026-12-1' + i + 'T10:00:00Z',
    animalId: 'p' + i,
    animal,
    tutor: 'Saumir da Silva',
    procedimento: 'Consulta',
  });

  function abrir() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(AvaliacoesDosClientes);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    return { fixture, http, el: fixture.nativeElement as HTMLElement };
  }

  it('pede 5 por página e mostra a foto do animal em cada avaliação', () => {
    const { fixture, http, el } = abrir();
    http.expectOne('/api/avaliacoes?pagina=0&tamanho=5').flush({ total: 12, media: 4.5, recentes: [avaliacao('Mia'), avaliacao('Luke', 1)] });
    fixture.detectChanges();
    http.expectOne('/api/tutores/animais/p0/foto');
    http.expectOne('/api/tutores/animais/p1/foto');
    expect(el.querySelectorAll('li').length).toBe(2);
    expect(el.querySelectorAll('li app-foto-do-animal').length).toBe(2);
    expect(el.textContent).toContain('Página 1 de 3 · 12 avaliações');
  });

  it('a próxima página é pedida ao servidor', () => {
    const { fixture, http, el } = abrir();
    http.expectOne('/api/avaliacoes?pagina=0&tamanho=5').flush({ total: 12, media: 4.5, recentes: [avaliacao('Mia')] });
    http.match(() => true);
    fixture.detectChanges();
    const proxima = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Próxima'))!;
    proxima.click();
    http.expectOne('/api/avaliacoes?pagina=1&tamanho=5').flush({ total: 12, media: 4.5, recentes: [avaliacao('Luke', 1)] });
    http.match(() => true);
    fixture.detectChanges();
    expect(el.textContent).toContain('Luke');
    expect(el.textContent).toContain('Página 2 de 3');
  });

  it('com poucas avaliações cabe numa página só e não mostra a paginação', () => {
    const { fixture, http, el } = abrir();
    http.expectOne('/api/avaliacoes?pagina=0&tamanho=5').flush({ total: 3, media: 5, recentes: [avaliacao('Mia')] });
    http.match(() => true);
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Próxima');
  });
});
