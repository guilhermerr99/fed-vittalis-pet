import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ReaisPipe } from '../../shared/dinheiro';
import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { Confirmacao } from '../../shared/confirmacao';
import { Icone } from '../../shared/icone';
import { classeDaSituacao } from '../contratos/contratos.service';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { emailValido, idadeEmTexto, mascaraTelefone, rotuloDaEspecie, telefoneValido } from '../../shared/documentos';
import { ConfiguracoesService } from '../configuracoes/configuracoes.service';
import { mensagemDeErro } from '../login/login';
import { AnimalForm, AnimalPreenchido } from './animal-form';
import { map } from 'rxjs';
import { Animal, ContratoDoTutor, DadosDoAnimal, Tutor as TutorDto, TutoresService } from './tutores.service';
import { Aviso } from '../../shared/aviso';
import { FotoDoAnimal } from '../../shared/foto-do-animal';

const telefone = (c: AbstractControl): ValidationErrors | null => (telefoneValido(c.value) ? null : { telefone: true });
const email = (c: AbstractControl): ValidationErrors | null => (emailValido(c.value) ? null : { email: true });
const nomeCompleto = (c: AbstractControl): ValidationErrors | null =>
  String(c.value ?? '').trim().split(/\s+/).length >= 2 ? null : { nome: true };

/**
 * A ficha do tutor: dados, animais e contratos, com tudo o que dá para fazer com eles. Abre como página
 * (/tutores/:id) ou, com `tutorId`, como modal por cima da lista.
 */
@Component({
  selector: 'app-tutor',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, ReaisPipe, NgTemplateOutlet, AnimalForm, Aviso, FotoDoAnimal, Icone],
  templateUrl: './tutor.html',
  styleUrl: './tutor.scss',
  host: {
    '[class.no-modal]': 'noModal()',
    '(document:keydown.escape)': 'escapou()',
  },
})
export class Tutor implements OnInit {
  private readonly api = inject(TutoresService);
  private readonly config = inject(ConfiguracoesService);
  private readonly fb = inject(FormBuilder);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly confirmacao = inject(Confirmacao);
  private readonly destroyRef = inject(DestroyRef);

  /** Com um id aqui, a ficha abre como modal. Sem ele, o id vem do endereço. */
  readonly tutorId = input<string | null>(null);
  readonly fechar = output<void>();
  /** Algo foi salvo ou excluído: a lista por trás precisa se atualizar. */
  readonly mudou = output<void>();
  /** O tutor foi excluído, com a mensagem para mostrar. */
  readonly excluido = output<string>();

  protected readonly noModal = computed(() => !!this.tutorId());
  protected readonly podeExcluir = computed(() => this.auth.perfil() === 'GESTAO');
  protected readonly contratos = signal<ContratoDoTutor[] | null>(null);
  protected readonly classeDaSituacao = classeDaSituacao;
  protected readonly nomesDe = (c: ContratoDoTutor): string =>
    c.animais.map((a) => a.nome).filter(Boolean).join(', ');

  protected readonly tutor = signal<TutorDto | null>(null);
  protected readonly especies = signal<string[]>([]);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly salvando = signal(false);
  protected readonly editandoTutor = signal(false);
  /** null = fechado; 'novo' = cadastro; senão, o id do animal em edição. */
  protected readonly editandoAnimal = signal<string | 'novo' | null>(null);
  protected readonly animalEmEdicao = signal<Animal | null>(null);
  protected readonly carregando = signal(true);

  protected readonly rotuloEspecie = rotuloDaEspecie;
  protected readonly formatarTelefone = mascaraTelefone;
  protected readonly idade = (a: Animal): string => idadeEmTexto(a.nascimento);

  protected readonly formTutor = this.fb.nonNullable.group({
    nome: ['', [Validators.required, nomeCompleto]],
    telefone: ['', [Validators.required, telefone]],
    email: ['', [email]],
  });

  private id = '';

  ngOnInit(): void {
    const doModal = this.tutorId();
    this.id = doModal ?? this.rota.snapshot.paramMap.get('id') ?? '';
    if (doModal) {
      // A página por trás não rola enquanto o modal está aberto.
      document.body.style.overflow = 'hidden';
      this.destroyRef.onDestroy(() => (document.body.style.overflow = ''));
    } else if (this.rota.snapshot.queryParamMap.get('novo')) {
      this.aviso.set('Tutor cadastrado.');
    }
    this.config.parametros().subscribe({ next: (p) => this.especies.set(p.especiesAceitas) });
    this.carregar(() => {
      if (!doModal && !this.tutor()?.animais.length) {
        this.novoAnimal(true);
      }
    });
    this.api.contratos(this.id).subscribe({
      next: (p) => this.contratos.set(p.itens),
      error: () => this.contratos.set([]),
    });
  }

  protected clicouFora(): void {
    // Com um formulário aberto, um clique fora não joga fora o que foi digitado.
    if (!this.editandoTutor() && !this.editandoAnimal()) {
      this.fechar.emit();
    }
  }

  protected escapou(): void {
    // O Esc é primeiro da pergunta de confirmação ou da câmera, se uma delas estiver aberta.
    if (this.noModal() && !document.querySelector('app-confirmacao, app-camera')) {
      this.fechar.emit();
    }
  }

  // ----- excluir -----

  protected async excluirAnimal(a: Animal): Promise<void> {
    const sim = await this.confirmacao.perguntar({
      titulo: `Excluir ${a.nome}?`,
      texto: `${a.nome} sai do cadastro. Os atendimentos e contratos antigos continuam no histórico.`,
      confirmar: 'Excluir',
    });
    if (!sim) return;
    this.erro.set(null);
    this.aviso.set(null);
    this.api.excluirAnimal(a.id).subscribe({
      next: () => {
        this.aviso.set(`${a.nome} foi excluído.`);
        this.carregar();
      },
      error: (e: unknown) => this.erro.set(mensagemDeErro(e)),
    });
  }

  protected async excluirTutor(): Promise<void> {
    const t = this.tutor()!;
    const nomes = t.animais.map((a) => a.nome);
    const quem = nomes.length === 0 ? '' : ` e ${nomes.length === 1 ? 'o animal' : 'os animais'} ${new Intl.ListFormat('pt-BR').format(nomes)}`;
    const sim = await this.confirmacao.perguntar({
      titulo: 'Excluir o tutor?',
      texto: `${t.nome}${quem} ${nomes.length ? 'saem' : 'sai'} do cadastro. Os atendimentos e contratos antigos continuam no histórico.`,
      confirmar: 'Excluir',
    });
    if (!sim) return;
    this.erro.set(null);
    this.aviso.set(null);
    this.api.excluir(t.id).subscribe({
      next: () => {
        if (this.noModal()) {
          this.excluido.emit(`O cadastro de ${t.nome} foi excluído.`);
        } else {
          void this.router.navigate(['/tutores']);
        }
      },
      error: (e: unknown) => this.erro.set(mensagemDeErro(e)),
    });
  }

  // ----- tutor -----

  protected editarTutor(): void {
    const t = this.tutor()!;
    this.aviso.set(null);
    this.erro.set(null);
    this.formTutor.reset({ nome: t.nome, telefone: mascaraTelefone(t.telefone), email: t.email ?? '' });
    this.editandoTutor.set(true);
  }

  protected mascararTelefone(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const valor = mascaraTelefone(entrada.value);
    this.formTutor.controls.telefone.setValue(valor);
    entrada.value = valor;
  }

  protected salvarTutor(): void {
    if (this.formTutor.invalid) {
      this.formTutor.markAllAsTouched();
      return;
    }
    this.erro.set(null);
    this.salvando.set(true);
    this.api.alterar(this.id, this.formTutor.getRawValue()).subscribe({
      next: () => {
        this.salvando.set(false);
        this.editandoTutor.set(false);
        this.aviso.set('Dados do tutor atualizados.');
        this.carregar();
      },
      error: (e: unknown) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  // ----- animais -----

  protected novoAnimal(manterAviso = false): void {
    if (!manterAviso) {
      this.aviso.set(null);
    }
    this.erro.set(null);
    this.animalEmEdicao.set(null);
    this.editandoAnimal.set('novo');
  }

  protected editarAnimal(a: Animal): void {
    this.aviso.set(null);
    this.erro.set(null);
    this.animalEmEdicao.set(a);
    this.editandoAnimal.set(a.id);
  }

  protected cancelarAnimal(): void {
    this.editandoAnimal.set(null);
    this.animalEmEdicao.set(null);
  }

  protected salvarAnimal({ dados, foto }: AnimalPreenchido): void {
    this.erro.set(null);
    this.salvando.set(true);
    const alvo = this.editandoAnimal();
    const chamada =
      alvo === 'novo'
        ? this.api.cadastrarAnimalComFoto(this.id, dados, foto)
        : this.api.alterarAnimal(alvo as string, dados).pipe(map((animal) => ({ animal, fotoSalva: true })));
    chamada.subscribe({
      next: ({ animal: a, fotoSalva }) => {
        this.salvando.set(false);
        this.cancelarAnimal();
        this.aviso.set(
          alvo === 'novo'
            ? `${a.nome} cadastrado.${fotoSalva ? '' : ' A foto não foi salva: coloque de novo tocando no retrato.'}`
            : `Dados de ${a.nome} atualizados.`,
        );
        this.carregar();
      },
      error: (e: unknown) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  protected alternarAnimal(a: Animal): void {
    this.erro.set(null);
    this.aviso.set(null);
    this.api.situacaoDoAnimal(a.id, !a.ativo).subscribe({
      next: () => this.carregar(),
      error: (e: unknown) => this.erro.set(mensagemDeErro(e)),
    });
  }

  private carregar(depois?: () => void): void {
    this.api.consultar(this.id).subscribe({
      next: (t) => {
        const primeira = this.tutor() === null;
        this.tutor.set(t);
        this.carregando.set(false);
        depois?.();
        if (!primeira) {
          this.mudou.emit();
        }
      },
      error: (e: unknown) => {
        this.carregando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }
}
