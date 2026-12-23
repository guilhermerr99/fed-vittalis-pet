import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Cliente } from './cliente';
import { Painel } from './cliente.service';

const PAINEL: Painel = {
  nome: 'Maria da Silva',
  cpf: '***.982.247-**',
  telefone: '(11) •••••-5678',
  contratos: [
    {
      id: 'c1',
      numero: 'VP-2026-0001',
      nome: 'Essencial',
      situacao: 'ATIVO',
      situacaoRotulo: 'Ativo',
      mensalidadeCentavos: 8990,
      ativadoEm: '2026-12-01',
      vigenciaFim: '2027-12-01',
      temDocumento: true,
      animais: [
        {
          id: 'a1',
          nome: 'Mel',
          especie: 'cao',
          nascimento: '2022-03-04',
          coberturas: [
            {
              procedimento: 'Vacina V10',
              categoria: 'vacina',
              estado: 'EM_CARENCIA',
              estadoRotulo: 'Em carência',
              carenciaDias: 30,
              liberaEm: '2026-12-31',
              usos: 0,
              limiteAnual: 1,
              coparticipacaoCentavos: 0,
            },
          ],
          atendimentos: [],
        },
      ],
      pagamentos: [
        { competencia: '2026-12', valorCentavos: 8990, vencimento: '2026-12-01', situacao: 'PAGA', situacaoRotulo: 'Paga', pagaEm: '2026-12-01T12:00:00Z' },
      ],
    },
  ],
};

describe('Cliente (área do tutor)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  function digitar(tela: HTMLElement, id: string, valor: string) {
    const campo = tela.querySelector<HTMLInputElement>(id)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  }

  function enviar(tela: HTMLElement) {
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
  }

  function clicar(fixture: { detectChanges(): void; nativeElement: HTMLElement }, seletor: string, texto: string) {
    const botao = [...fixture.nativeElement.querySelectorAll<HTMLButtonElement>(seletor)].find((b) => b.textContent!.trim() === texto)!;
    botao.click();
    fixture.detectChanges();
  }

  function abrir(painel: Painel) {
    const fixture = TestBed.createComponent(Cliente);
    http.expectOne('/api/portal/eu').flush(painel);
    fixture.detectChanges();
    return { fixture, tela: fixture.nativeElement as HTMLElement };
  }

  it('sem sessão pede o CPF, depois o código, e só então mostra o plano', () => {
    const fixture = TestBed.createComponent(Cliente);
    const tela = fixture.nativeElement as HTMLElement;
    http.expectOne('/api/portal/eu').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();

    digitar(tela, '#cpf', '52998224725');
    enviar(tela);
    const pedido = http.expectOne('/api/portal/codigo');
    expect(pedido.request.body).toEqual({ cpf: '529.982.247-25' });
    pedido.flush({ codigoDeTeste: '123456' });
    fixture.detectChanges();
    expect(tela.textContent).not.toContain('123456');

    digitar(tela, '#codigo', '123456');
    enviar(tela);
    const entrada = http.expectOne('/api/portal/entrar');
    expect(entrada.request.body).toEqual({ cpf: '529.982.247-25', codigo: '123456' });
    entrada.flush(null);
    http.expectOne('/api/portal/eu').flush(PAINEL);
    fixture.detectChanges();

    expect(tela.querySelector('.saudacao')?.textContent).toContain('Maria');
    expect(tela.querySelector('.carteirinha')?.textContent).toContain('Mel');
    expect(tela.textContent).toContain('a partir de 31/12/2026');

    clicar(fixture, '.abas button', 'Meu plano');
    expect(tela.textContent).toContain('Libera em 31/12/2026');

    clicar(fixture, '.abas button', 'Pagamentos');
    expect(tela.textContent).toContain('12/2026');
    expect(tela.textContent).toContain('Paga em 01/12/2026');
    expect(tela.textContent).not.toContain('Próxima cobrança');

    clicar(fixture, '.abas button', 'Mais');
    expect(tela.querySelector('a[href="/api/portal/contratos/c1/documento"]')).toBeNull();
    tela.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!.click();
    fixture.detectChanges();
    expect(tela.querySelector('.folha-contratos a[href="/api/portal/contratos/c1/documento"]')).not.toBeNull();
    http.verify();
  });

  it('esconde o que o plano não inclui e não fala em carência cumprida num plano parado', () => {
    const base = PAINEL.contratos[0];
    const coberturas = [
      { ...base.animais[0].coberturas[0], procedimento: 'Consulta', estado: 'CONTRATO_INATIVO', carenciaDias: 0 },
      { ...base.animais[0].coberturas[0], procedimento: 'Castração', estado: 'CONTRATO_INATIVO', limiteAnual: 0 },
    ];
    const { fixture, tela } = abrir({
      ...PAINEL,
      contratos: [{ ...base, situacao: 'AGUARDANDO_PAGAMENTO', animais: [{ ...base.animais[0], coberturas }] }],
    });
    clicar(fixture, '.abas button', 'Meu plano');

    expect(tela.textContent).toContain('Consulta');
    expect(tela.textContent).toContain('Ainda não ativo');
    expect(tela.textContent).not.toContain('Castração');
  });

  it('com mais de um pet, a carteirinha troca pelo nome, e plano cancelado não entra', () => {
    const base = PAINEL.contratos[0];
    const { fixture, tela } = abrir({
      ...PAINEL,
      contratos: [
        { ...base, animais: [base.animais[0], { ...base.animais[0], id: 'a2', nome: 'Luke' }] },
        { ...base, id: 'c9', situacao: 'CANCELADO', animais: [{ ...base.animais[0], id: 'a9', nome: 'Jade' }] },
      ],
    });

    expect([...tela.querySelectorAll('.carteirinha h2')].map((h) => h.textContent)).toEqual(['Mel', 'Luke']);
    expect(tela.querySelector('.carteirinha.atual h2')?.textContent).toBe('Mel');

    tela.querySelector<HTMLButtonElement>('.pontos button[aria-label="Carteirinha de Luke"]')!.click();
    fixture.detectChanges();
    expect(tela.querySelector('.carteirinha.atual h2')?.textContent).toBe('Luke');
    expect(tela.querySelector('.titulo .sub')?.textContent).toContain('Luke');

    clicar(fixture, '.abas button', 'Meu plano');
    expect(tela.querySelector('.pets button[aria-pressed="true"]')?.textContent?.trim()).toBe('Luke');
    tela.querySelector<HTMLButtonElement>('.escolha-pet .pontos button[aria-label="Ver Mel"]')!.click();
    fixture.detectChanges();
    expect(tela.querySelector('.pets button[aria-pressed="true"]')?.textContent?.trim()).toBe('Mel');
  });

  it('pagamentos mostra só o plano do pet escolhido, e os cancelados ficam recolhidos', () => {
    const base = PAINEL.contratos[0];
    const paga = base.pagamentos[0];
    const { fixture, tela } = abrir({
      ...PAINEL,
      contratos: [
        base,
        { ...base, id: 'c2', numero: 'VP-2026-0002', nome: 'Coparticipativo', animais: [{ ...base.animais[0], id: 'a2', nome: 'Luke' }], pagamentos: [{ ...paga, valorCentavos: 5900 }] },
        { ...base, id: 'c3', numero: 'VP-2026-0003', situacao: 'CANCELADO', pagamentos: [{ ...paga, situacao: 'CANCELADA', situacaoRotulo: 'Cancelada', pagaEm: undefined }] },
      ],
    });
    clicar(fixture, '.abas button', 'Pagamentos');

    const numeros = () => [...tela.querySelectorAll('.tela > .secao .cabeca .leve')].map((e) => e.textContent);
    expect(numeros()).toEqual(['VP-2026-0001']);
    clicar(fixture, '.pets button', 'Luke');
    expect(numeros()).toEqual(['VP-2026-0002']);

    const encerrados = tela.querySelector<HTMLDetailsElement>('details.encerrados')!;
    expect(encerrados.open).toBe(false);
    expect(encerrados.textContent).toContain('VP-2026-0003');
  });

  it('a foto do pet se põe tocando no retrato da carteirinha, e se tira pelo mesmo lugar, depois de confirmar', async () => {
    const base = PAINEL.contratos[0];
    const comFoto: Painel = { ...PAINEL, contratos: [{ ...base, animais: [{ ...base.animais[0], foto: 123 }] }] };
    const { fixture, tela } = abrir(PAINEL);
    expect(tela.querySelector('.carteirinha .avatar img')).toBeNull();

    tela.querySelector<HTMLButtonElement>('button[aria-label="Colocar a foto de Mel"]')!.click();
    fixture.detectChanges();
    expect(tela.querySelector('app-foto-do-pet')?.textContent).toContain('Usar a câmera');
    expect(tela.querySelector('app-foto-do-pet')?.textContent).toContain('Fazer upload');
    expect(tela.querySelector('app-foto-do-pet')?.textContent).not.toContain('Remover a foto');

    clicar(fixture, 'app-foto-do-pet button', 'Agora não');
    expect(tela.querySelector('app-foto-do-pet')).toBeNull();

    const outra = abrir(comFoto);
    expect(outra.tela.querySelector('.carteirinha .avatar img')?.getAttribute('src')).toBe('/api/portal/animais/a1/foto?v=123');
    outra.tela.querySelector<HTMLButtonElement>('button[aria-label="Trocar a foto de Mel"]')!.click();
    outra.fixture.detectChanges();
    const responder = async (botao: string) => {
      clicar(outra.fixture, 'app-foto-do-pet button', 'Remover a foto');
      const janela = document.querySelector('app-confirmacao')!;
      expect(janela.textContent).toContain('A foto de Mel vai ser apagada.');
      Array.from(janela.querySelectorAll('button')).find((b) => b.textContent?.trim() === botao)!.click();
      await new Promise((r) => setTimeout(r));
      expect(document.querySelector('app-confirmacao')).toBeNull();
    };
    await responder('Cancelar');
    http.expectNone('/api/portal/animais/a1/foto');
    await responder('Remover');
    const pedido = http.expectOne('/api/portal/animais/a1/foto');
    expect(pedido.request.method).toBe('DELETE');
    pedido.flush(null);
    http.expectOne('/api/portal/eu').flush(PAINEL);
    outra.fixture.detectChanges();

    expect(outra.tela.querySelector('app-foto-do-pet')).toBeNull();
    expect(outra.tela.textContent).toContain('Foto de Mel removida.');
  });

  it('esperando pagamento, o botão de cadastrar o cartão aparece já no início, com a cobrança em aberto', () => {
    const base = PAINEL.contratos[0];
    const { tela } = abrir({
      ...PAINEL,
      contratos: [
        {
          ...base,
          situacao: 'AGUARDANDO_PAGAMENTO',
          linkDePagamento: 'https://exemplo.test/pagar',
          pagamentos: [{ competencia: '2026-12', valorCentavos: 8990, vencimento: '2026-12-20', situacao: 'PENDENTE', situacaoRotulo: 'Pendente' }],
        },
      ],
    });

    expect(tela.querySelector('.destaque a')?.getAttribute('href')).toBe('https://exemplo.test/pagar');
    expect(tela.textContent).toContain('Vence em 20/12/2026');
  });

  it('atendimento concluído sem nota pede as estrelas, e some depois de avaliar', () => {
    const base = PAINEL.contratos[0];
    const uso = { id: 'u1', data: '2026-12-10', procedimento: 'Consulta', situacao: 'CONCLUIDO', situacaoRotulo: 'Concluído', coparticipacaoCentavos: 0, pendente: false };
    const { fixture, tela } = abrir({ ...PAINEL, contratos: [{ ...base, animais: [{ ...base.animais[0], atendimentos: [uso] }] }] });
    fixture.detectChanges();

    expect(tela.textContent).toContain('Como foi o atendimento de Mel?');
    tela.querySelector<HTMLButtonElement>('button[aria-label="4 estrelas"]')!.click();
    fixture.detectChanges();
    clicar(fixture, 'app-avaliar-atendimento button', 'Enviar avaliação');
    const pedido = http.expectOne('/api/portal/atendimentos/u1/avaliacao');
    expect(pedido.request.body).toEqual({ nota: 4, comentario: '' });
    pedido.flush(null);
    fixture.detectChanges();

    expect(tela.textContent).not.toContain('Como foi o atendimento');
    expect(tela.textContent).toContain('Obrigado pela avaliação');
  });

  it('falar com a clínica e trocar o cartão só aparecem quando o servidor libera', () => {
    const base = PAINEL.contratos[0];
    const sem = abrir(PAINEL);
    clicar(sem.fixture, '.abas button', 'Mais');
    expect(sem.tela.textContent).not.toContain('Falar com a clínica');
    clicar(sem.fixture, '.abas button', 'Pagamentos');
    expect(sem.tela.textContent).not.toContain('Trocar o cartão');

    const com = abrir({
      ...PAINEL,
      whatsappDaClinica: '5561999990000',
      chavePublicaDoCartao: 'TEST-chave',
      contratos: [{ ...base, podeTrocarCartao: true }],
    });
    clicar(com.fixture, '.abas button', 'Mais');
    expect(com.tela.querySelector('a[href="https://wa.me/5561999990000"]')).not.toBeNull();
    clicar(com.fixture, '.abas button', 'Pagamentos');
    expect(com.tela.textContent).toContain('Trocar o cartão');
  });

  it('trocar de plano e cancelar só aparecem quando a clínica deixa', () => {
    const { fixture, tela } = abrir(PAINEL);
    clicar(fixture, '.abas button', 'Meu plano');
    expect(tela.textContent).not.toContain('Trocar de plano');
    expect(tela.textContent).not.toContain('Cancelar o plano');
  });

  it('a troca manda o plano escolhido, e plano ainda travado não dá para escolher', () => {
    const base = PAINEL.contratos[0];
    const planos = [
      { id: 'p2', nome: 'Completo', mensalidadeCentavos: 14990, subir: true },
      { id: 'p3', nome: 'Básico', mensalidadeCentavos: 4990, subir: false, liberaEm: '2027-03-10' },
    ];
    const { fixture, tela } = abrir({ ...PAINEL, contratos: [{ ...base, opcoes: { troca: { valeEm: '2027-01-10', carencia: 'SO_O_NOVO', planos } } }] });
    clicar(fixture, '.abas button', 'Meu plano');
    tela.querySelector<HTMLButtonElement>('.acoes .linha-acao')!.click();
    fixture.detectChanges();

    const opcoes = tela.querySelectorAll<HTMLButtonElement>('app-mudar-plano .opcao');
    expect(opcoes[1].disabled).toBe(true);
    expect(opcoes[1].textContent).toContain('Disponível a partir de 10/03/2027');
    opcoes[0].click();
    fixture.detectChanges();
    expect(tela.textContent).toContain('A troca vale a partir de 10/01/2027');
    expect(tela.textContent).toContain('passa por carência');

    clicar(fixture, 'app-mudar-plano button', 'Confirmar a troca');
    const pedido = http.expectOne(`/api/portal/contratos/${base.id}/troca`);
    expect(pedido.request.body).toEqual({ planoId: 'p2' });
    pedido.flush(null);
    http.expectOne('/api/portal/eu').flush({ ...PAINEL, contratos: [{ ...base, opcoes: { trocaMarcada: { planoNome: 'Completo', valeEm: '2027-01-10' } } }] });
    fixture.detectChanges();

    expect(tela.querySelector('app-mudar-plano')).toBeNull();
    expect(tela.textContent).toContain('Troca marcada: o plano Completo começa em 10/01/2027.');
    http.verify();
  });

  it('antes de cancelar aparece o desconto; recusando, o cancelamento mostra a multa e manda o valor visto', () => {
    const base = PAINEL.contratos[0];
    const cancelamento = {
      encerraEm: '2999-01-10',
      multaCentavos: 18000,
      fidelidadeAte: '2999-12-01',
      oferta: { percentual: 20, meses: 3, mensalidadeCentavos: 7192 },
    };
    const { fixture, tela } = abrir({ ...PAINEL, contratos: [{ ...base, opcoes: { cancelamento } }] });
    clicar(fixture, '.abas button', 'Meu plano');
    clicar(fixture, '.acoes .linha-acao', 'Cancelar o plano');

    expect(tela.textContent).toContain('20% de desconto por 3 meses');
    expect(tela.textContent).not.toContain('Confirmar o cancelamento');
    clicar(fixture, 'app-mudar-plano button', 'Continuar o cancelamento');
    expect(tela.textContent).toContain('Você continua coberto até');
    expect(tela.textContent).toContain('multa de');

    clicar(fixture, 'app-mudar-plano button', 'Confirmar o cancelamento');
    const pedido = http.expectOne(`/api/portal/contratos/${base.id}/cancelamento`);
    expect(pedido.request.body).toEqual({ multaCentavos: 18000, motivo: '' });
    pedido.flush({ detail: 'As condições do cancelamento mudaram.' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(tela.querySelector('app-mudar-plano')).not.toBeNull();
    http.verify();
  });

  it('meu plano agrupa as coberturas pela situação, acha pelo nome sem acento e separa o histórico', () => {
    const base = PAINEL.contratos[0];
    const uma = base.animais[0].coberturas[0];
    const coberturas = [
      { ...uma, procedimento: 'Consulta', estado: 'LIBERADO', liberaEm: undefined, usos: 2, limiteAnual: 6 },
      { ...uma, procedimento: 'Castração', estado: 'EM_CARENCIA' },
      { ...uma, procedimento: 'Raio-X', estado: 'LIMITE_ESGOTADO', liberaEm: undefined, usos: 2, limiteAnual: 2 },
    ];
    const uso = { data: '2026-12-10', procedimento: 'Hemograma', situacao: 'CONCLUIDO', situacaoRotulo: 'Concluído', coparticipacaoCentavos: 0, pendente: false };
    const { fixture, tela } = abrir({ ...PAINEL, contratos: [{ ...base, animais: [{ ...base.animais[0], coberturas, atendimentos: [uso] }] }] });
    clicar(fixture, '.abas button', 'Meu plano');

    const titulos = () => [...tela.querySelectorAll('.grupo h3')].map((e) => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(titulos()).toEqual(['Pode usar agora · 1', 'Libera em breve · 1', 'Já usou tudo este ano · 1']);
    expect(tela.textContent).toContain('Restam 4 de 6');
    expect(tela.textContent).not.toContain('Hemograma');

    digitar(tela, '.busca input', 'castracao');
    fixture.detectChanges();
    expect(titulos()).toEqual(['Libera em breve · 1']);

    digitar(tela, '.busca input', 'ressonância');
    fixture.detectChanges();
    expect(titulos()).toEqual([]);
    expect(tela.querySelector('.nada')?.textContent).toContain('Não achamos “ressonância”');

    clicar(fixture, '.seletor button', 'Histórico');
    expect(tela.textContent).toContain('Hemograma');
    expect(tela.querySelector('.busca')).toBeNull();
  });

  it('código errado mostra o motivo e continua na tela', () => {
    const fixture = TestBed.createComponent(Cliente);
    const tela = fixture.nativeElement as HTMLElement;
    http.expectOne('/api/portal/eu').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    digitar(tela, '#cpf', '52998224725');
    enviar(tela);
    http.expectOne('/api/portal/codigo').flush({});
    fixture.detectChanges();

    digitar(tela, '#codigo', '000000');
    enviar(tela);
    http.expectOne('/api/portal/entrar').flush({ detail: 'Código errado ou vencido.' }, { status: 422, statusText: 'Unprocessable' });
    fixture.detectChanges();

    expect(tela.querySelector('[role="alert"]')?.textContent).toContain('Código errado');
    expect(tela.querySelector('#codigo')).not.toBeNull();
  });
});
