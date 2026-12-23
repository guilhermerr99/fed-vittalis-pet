import { sessaoDeTeste } from '../../core/auth/testes';
import { AuthService } from '../../core/auth/auth.service';
import { Confirmacao } from '../../shared/confirmacao';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Tutor } from './tutor';
import { TutorNovo } from './tutor-novo';
import { Tutores } from './tutores';
import { TutoresService } from './tutores.service';
import { resumoDosAnimais } from '../../shared/resumo-dos-animais';

const animal = { id: 'a1', tutorId: 't1', nome: 'Thor', especie: 'cao', raca: 'SRD', sexo: 'M' as const, nascimento: '2023-05-10', ativo: true };

describe('Tutores e animais', () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 't1' }), queryParamMap: convertToParamMap({}) } } },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
  });

  it('lista mostra tutor, CPF mascarado e os animais', () => {
    const f = TestBed.createComponent(Tutores);
    f.detectChanges();
    ctrl.expectOne((r) => r.url === '/api/tutores').flush({
      itens: [{ id: 't1', nome: 'Maria da Silva', cpfMascarado: '***.982.247-**', telefone: '11912345678', ativo: true, animais: [animal] }],
      pagina: 0,
      tamanho: 15,
      total: 1,
    });
    f.detectChanges();
    const t = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(t).toContain('Maria da Silva');
    expect(t).toContain('***.982.247-**');
    expect(t).toContain('(11) 91234-5678');
    expect(t).toContain('Thor');
    expect(t).toContain('Cão');
    expect(t).toContain('1 tutores');
  });

  it('resume os animais da linha: nomes, contagem por espécie e inativos por último', () => {
    const a = (nome: string, especie: string, ativo = true) => ({ ...animal, id: nome, nome, especie, ativo });
    expect(resumoDosAnimais([a('Bidu', 'cao')])).toMatchObject({ nomes: 'Bidu', detalhe: 'Cão', resto: 0 });
    expect(resumoDosAnimais([a('BOB', 'cao'), a('Mia', 'gato')])).toMatchObject({ nomes: 'BOB e Mia', detalhe: '1 cão e 1 gato' });
    expect(resumoDosAnimais([a('Pet', 'gato', false), a('Romarinho', 'cao')])).toMatchObject({ nomes: 'Romarinho e Pet', detalhe: '1 cão · 1 inativo' });
    expect(resumoDosAnimais([a('A', 'cao'), a('B', 'cao'), a('C', 'cao'), a('D', 'cao')])).toMatchObject({ nomes: 'A, B e mais 2', detalhe: '4 cães', resto: 2 });
  });

  it('cadastrar com foto: cria o animal e envia a foto em seguida, e a foto que falha não desfaz o cadastro', () => {
    const api = TestBed.inject(TutoresService);
    const dados = { nome: 'Bidu', especie: 'cao', raca: '', sexo: '', nascimento: '2022-03-04', microchip: '' };
    const foto = new Blob(['x'], { type: 'image/jpeg' });
    let feito: { fotoSalva: boolean } | undefined;
    api.cadastrarAnimalComFoto('t1', dados, foto).subscribe((r) => (feito = r));
    ctrl.expectOne('/api/tutores/t1/animais').flush({ ...animal, id: 'novo' });
    const envio = ctrl.expectOne('/api/tutores/animais/novo/foto');
    expect(envio.request.method).toBe('PUT');
    expect(envio.request.headers.get('Content-Type')).toBe('image/jpeg');
    envio.flush(null);
    expect(feito?.fotoSalva).toBe(true);

    api.cadastrarAnimalComFoto('t1', dados, foto).subscribe((r) => (feito = r));
    ctrl.expectOne('/api/tutores/t1/animais').flush({ ...animal, id: 'outro' });
    ctrl.expectOne('/api/tutores/animais/outro/foto').flush('erro', { status: 500, statusText: 'x' });
    expect(feito?.fotoSalva).toBe(false);

    api.cadastrarAnimalComFoto('t1', dados, null).subscribe((r) => (feito = r));
    ctrl.expectOne('/api/tutores/t1/animais').flush({ ...animal, id: 'sem' });
    ctrl.expectNone('/api/tutores/animais/sem/foto');
    expect(feito?.fotoSalva).toBe(true);
  });

  it('o Abrir da lista abre a ficha num modal, com os contratos', () => {
    const f = TestBed.createComponent(Tutores);
    f.detectChanges();
    ctrl.expectOne((r) => r.url === '/api/tutores').flush({
      itens: [{ id: 't9', nome: 'Ana de Teste', cpfMascarado: '***', telefone: '11912345678', ativo: true, animais: [] }],
      pagina: 0,
      tamanho: 15,
      total: 1,
    });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Abrir')!.click();
    f.detectChanges();
    ctrl.expectOne('/api/tutores/t9').flush({
      id: 't9', nome: 'Ana de Teste', cpf: '', cpfFormatado: '529.982.247-25', telefone: '11912345678',
      lgpdConsentidoEm: '2026-11-16T12:00:00Z', ativo: true, animais: [],
    });
    ctrl.expectOne((r) => r.url === '/api/contratos' && r.params.get('tutorId') === 't9').flush({
      itens: [{ id: 'c1', numero: 'VP-2026-0001', situacao: 'ATIVO', situacaoRotulo: 'Ativo', planoNome: 'Essencial', mensalidadeTotalCentavos: 9000, animais: [] }],
      pagina: 0,
      tamanho: 50,
      total: 1,
    });
    f.detectChanges();
    const modal = el.querySelector('app-tutor [role=dialog]')!;
    expect(modal.textContent).toContain('529.982.247-25');
    expect(modal.textContent).toContain('VP-2026-0001');
    el.querySelector<HTMLButtonElement>('app-tutor .x')!.click();
    f.detectChanges();
    expect(el.querySelector('app-tutor')).toBeNull();
  });

  it('excluir: só a gestão vê os botões, e nada é enviado antes de confirmar', async () => {
    const auth = TestBed.inject(AuthService);
    const entrarComo = (perfil: 'VETERINARIO' | 'GESTAO') => {
      auth.entrar('a@b.com', 's').subscribe();
      ctrl.expectOne('/api/auth/login').flush(sessaoDeTeste(perfil));
    };
    entrarComo('VETERINARIO');
    const f = TestBed.createComponent(Tutor);
    f.detectChanges();
    const c = TestBed.inject(HttpTestingController);
    const ficha = {
      id: 't1', nome: 'Ana de Teste', cpf: '', cpfFormatado: '529.982.247-25', telefone: '11912345678',
      lgpdConsentidoEm: '2026-11-16T12:00:00Z', ativo: true,
      animais: [{ id: 'a1', tutorId: 't1', nome: 'Bidu', especie: 'cao', nascimento: '2022-03-04', ativo: true }],
    };
    c.expectOne('/api/tutores/t1').flush(ficha);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const botao = (texto: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === texto);
    expect(botao('Excluir')).toBeUndefined();
    expect(botao('Excluir tutor')).toBeUndefined();

    entrarComo('GESTAO');
    f.detectChanges();
    const perguntar = vi.spyOn(TestBed.inject(Confirmacao), 'perguntar').mockResolvedValueOnce(false).mockResolvedValue(true);

    botao('Excluir')!.click();
    await f.whenStable();
    expect(perguntar).toHaveBeenCalledTimes(1);
    c.expectNone('/api/tutores/animais/a1');

    botao('Excluir')!.click();
    await f.whenStable();
    const animal = c.expectOne('/api/tutores/animais/a1');
    expect(animal.request.method).toBe('DELETE');
    animal.flush({ detail: 'Bidu tem um plano em aberto.' }, { status: 409, statusText: 'Conflict' });
    f.detectChanges();
    expect(el.textContent).toContain('Bidu tem um plano em aberto.');

    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    botao('Excluir tutor')!.click();
    await f.whenStable();
    const tutor = c.expectOne('/api/tutores/t1');
    expect(tutor.request.method).toBe('DELETE');
    tutor.flush(null, { status: 204, statusText: 'No Content' });
    expect(navegar).toHaveBeenCalledWith(['/tutores']);
  });

  it('novo tutor: não envia com CPF inválido nem sem a ciência do aviso', () => {
    const f = TestBed.createComponent(TutorNovo);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const digitar = (id: string, v: string) => {
      const i = el.querySelector('#' + id) as HTMLInputElement;
      i.value = v;
      i.dispatchEvent(new Event('input'));
    };
    digitar('nome', 'Maria da Silva');
    digitar('cpf', '11111111111');
    digitar('telefone', '11912345678');
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    f.detectChanges();
    ctrl.expectNone('/api/tutores');
    expect(el.textContent).toContain('CPF inválido');
    expect(el.textContent).toContain('Confirmação obrigatória');
  });

  it('novo tutor: aplica as máscaras e envia os dados', () => {
    const f = TestBed.createComponent(TutorNovo);
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const digitar = (id: string, v: string) => {
      const i = el.querySelector('#' + id) as HTMLInputElement;
      i.value = v;
      i.dispatchEvent(new Event('input'));
    };
    digitar('nome', 'Maria da Silva');
    digitar('cpf', '52998224725');
    digitar('telefone', '11912345678');
    expect((el.querySelector('#cpf') as HTMLInputElement).value).toBe('529.982.247-25');
    expect((el.querySelector('#telefone') as HTMLInputElement).value).toBe('(11) 91234-5678');
    const aviso = el.querySelector('#aviso') as HTMLInputElement;
    aviso.click();
    f.detectChanges();
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const req = ctrl.expectOne('/api/tutores');
    expect(req.request.body).toEqual({
      nome: 'Maria da Silva',
      cpf: '529.982.247-25',
      telefone: '(11) 91234-5678',
      email: '',
      avisoDePrivacidadeCiente: true,
    });
    req.flush({ id: 't1' });
    expect(navegar).toHaveBeenCalledWith(['/tutores', 't1'], { queryParams: { novo: 1 } });
  });

  it('detalhe: mostra os dados e abre o cadastro de animal quando não há nenhum', () => {
    const f = TestBed.createComponent(Tutor);
    f.detectChanges();
    ctrl.expectOne('/api/parametros').flush({ especiesAceitas: ['cao', 'gato'], atrasoDiasSuspensao: 15, atrasoDiasAvisos: [], descontoSegundoAnimalPercentual: 0 });
    ctrl.expectOne('/api/tutores/t1').flush({
      id: 't1',
      nome: 'Maria da Silva',
      cpf: '52998224725',
      cpfFormatado: '529.982.247-25',
      telefone: '11912345678',
      lgpdConsentidoEm: '2026-11-16T12:00:00Z',
      ativo: true,
      animais: [],
    });
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('529.982.247-25');
    expect(el.textContent).toContain('Novo animal');
    expect(Array.from(el.querySelectorAll('#ae option')).map((o) => o.textContent?.trim())).toEqual(['Selecione', 'Cão', 'Gato']);
  });
});
