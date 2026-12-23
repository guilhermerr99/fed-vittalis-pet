import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Pix } from './atendimento.service';
import { PixDaCoparticipacao } from './pix-coparticipacao';

const pix = (mudancas: Partial<Pix> = {}): Pix => ({
  situacao: 'AGUARDANDO',
  situacaoRotulo: 'Aguardando pagamento',
  valorCentavos: 2500,
  copiaECola: '000201-codigo',
  qrCodeBase64: null,
  expiraEm: '2026-12-15T12:00:00Z',
  pagoEm: null,
  simulacao: true,
  whatsapp: null,
  ...mudancas,
});

describe('PixDaCoparticipacao', () => {
  function abrir() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const tela = TestBed.createComponent(PixDaCoparticipacao);
    tela.componentRef.setInput('atendimentoId', 'a1');
    const pagos: true[] = [];
    tela.componentInstance.pago.subscribe(() => pagos.push(true));
    tela.detectChanges();
    return { tela, pagos, http: TestBed.inject(HttpTestingController) };
  }

  const botao = (raiz: HTMLElement, texto: string) =>
    [...raiz.querySelectorAll('button')].find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;

  it('gera o Pix ao abrir, mostra o código e avisa que o WhatsApp não enviou', () => {
    const { tela, http } = abrir();
    http.expectOne('/api/atendimentos/a1/pix').flush(pix({ whatsapp: { situacao: 'FALHOU', situacaoRotulo: 'Não foi enviada' } }));
    tela.detectChanges();

    const raiz = tela.nativeElement as HTMLElement;
    expect(raiz.querySelector('textarea')?.value).toBe('000201-codigo');
    expect(raiz.textContent).toContain('Falha no envio por WhatsApp');
    tela.destroy();
  });

  it('quando o pagamento entra, avisa a tela de atendimento uma vez', () => {
    const { tela, pagos, http } = abrir();
    http.expectOne('/api/atendimentos/a1/pix').flush(pix());
    tela.detectChanges();

    botao(tela.nativeElement, 'Simular pagamento').click();
    http.expectOne('/api/atendimentos/a1/pix/simular').flush(pix({ situacao: 'PAGO', situacaoRotulo: 'Pago' }));
    tela.detectChanges();

    expect((tela.nativeElement as HTMLElement).textContent).toContain('Pagamento confirmado');
    expect(pagos.length).toBe(1);
    tela.destroy();
  });
});
