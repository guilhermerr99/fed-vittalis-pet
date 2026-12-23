import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Historico } from './historico';

describe('Histórico de atendimentos', () => {
  const linha = {
    id: 'a1',
    data: '2026-12-16',
    animalId: 'p1',
    animalNome: 'Mia',
    tutorId: 't1',
    tutorNome: 'Saumir da Silva',
    procedimentoNome: 'Consulta',
    situacao: 'CONCLUIDO',
    situacaoRotulo: 'Concluído',
    coparticipacaoCentavos: 2500,
    coparticipacaoPendente: true,
    porExcecao: false,
    motivoDoCancelamento: null,
    responsavel: 'Jordana',
  };

  function abrir(itens: unknown[] = [linha]) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    const fixture = TestBed.createComponent(Historico);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/atendimentos/historico?pagina=0&tamanho=8').flush({ itens, pagina: 0, tamanho: 15, total: itens.length });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const escolher = (id: string, valor: string) => {
      const campo = el.querySelector<HTMLSelectElement | HTMLInputElement>('#' + id)!;
      campo.value = valor;
      campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input'));
    };
    return { fixture, http, el, escolher };
  }

  it('mostra o atendimento com animal, tutor, a foto e o pagamento pendente', () => {
    const { el, http } = abrir();
    http.expectOne('/api/tutores/animais/p1/foto');
    const texto = el.querySelector('tbody')!.textContent!;
    expect(texto).toContain('16/12/2026');
    expect(texto).toContain('Mia');
    expect(texto).toContain('Saumir da Silva');
    expect(texto).toContain('Pagamento pendente');
    expect(texto).not.toContain('Jordana');
    http.verify();
  });

  it('Abrir mostra tudo do atendimento numa janela, que fecha', () => {
    const { fixture, el, http } = abrir();
    http.match('/api/tutores/animais/p1/foto');
    el.querySelector<HTMLButtonElement>('tbody button.btn')!.click();
    fixture.detectChanges();
    http.expectOne('/api/atendimentos/a1').flush({
      ...linha,
      usosNoPeriodo: 1,
      limiteAnual: 4,
      criadoEm: '2026-12-16T13:00:00Z',
      concluidoEm: '2026-12-16T14:00:00Z',
      observacao: 'Voltar em dez dias',
      lancadoSimplesVet: false,
    });
    fixture.detectChanges();

    const janela = el.querySelector('[role="dialog"]')!;
    for (const esperado of ['Mia', 'Saumir da Silva', 'Consulta', 'Jordana', '25,00', 'Pendente', '1 de 4', 'Voltar em dez dias', 'Ainda não lançado']) {
      expect(janela.textContent).toContain(esperado);
    }
    expect(janela.querySelector('a.btn-primary')!.getAttribute('href')).toBe('/veterinario?animal=p1');

    el.querySelector<HTMLButtonElement>('.modal-fechar')!.click();
    fixture.detectChanges();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('sem atendimentos, diz que ainda não há nenhum', () => {
    const { el } = abrir([]);
    expect(el.querySelector('.vazio')!.textContent).toContain('Nenhum atendimento ainda.');
  });

  it('envia os filtros para a consulta', async () => {
    const { http, escolher } = abrir();
    http.match('/api/tutores/animais/p1/foto');
    escolher('coparticipacao', 'pendente');
    await new Promise((r) => setTimeout(r, 20));
    http.expectOne('/api/atendimentos/historico?pagina=0&tamanho=8&coparticipacaoPendente=true').flush({ itens: [], pagina: 0, tamanho: 15, total: 0 });

    escolher('de', '01/12/2026');
    await new Promise((r) => setTimeout(r, 20));
    http.expectOne('/api/atendimentos/historico?pagina=0&tamanho=8&de=2026-12-01&coparticipacaoPendente=true').flush({ itens: [], pagina: 0, tamanho: 15, total: 0 });
    http.verify();
  });

  it('a busca espera a pessoa parar de digitar', async () => {
    const { http, escolher } = abrir();
    http.match('/api/tutores/animais/p1/foto');
    escolher('busca', 'mi');
    escolher('busca', 'mia');
    await new Promise((r) => setTimeout(r, 100));
    http.expectNone(() => true);
    await new Promise((r) => setTimeout(r, 350));
    http.expectOne('/api/atendimentos/historico?pagina=0&tamanho=8&busca=mia').flush({ itens: [], pagina: 0, tamanho: 15, total: 0 });
    http.verify();
  });
});
