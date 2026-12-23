import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Subject, catchError, debounce, of, startWith, switchMap, tap, timer } from 'rxjs';
import { Aviso } from '../../shared/aviso';
import { FotoDoAnimal } from '../../shared/foto-do-animal';
import { DetalheDoAtendimento } from './detalhe-do-atendimento';
import { AtendimentoService, LinhaDoHistorico } from '../atendimento/atendimento.service';
import { mensagemDeErro } from '../login/login';
import { Pagina } from '../tutores/tutores.service';

/** Todos os atendimentos da clínica, do mais recente para o mais antigo, com busca, período e coparticipação pendente. */
import { CampoData } from '../../shared/campo-data';

@Component({
  selector: 'app-historico',
  imports: [ReactiveFormsModule, DatePipe, Aviso, FotoDoAnimal, DetalheDoAtendimento, CampoData],
  templateUrl: './historico.html',
  styleUrl: './historico.scss',
})
export class Historico implements OnInit {
  private readonly api = inject(AtendimentoService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly filtros = new FormGroup({
    busca: new FormControl('', { nonNullable: true }),
    de: new FormControl('', { nonNullable: true }),
    ate: new FormControl('', { nonNullable: true }),
    situacao: new FormControl('', { nonNullable: true }),
    coparticipacao: new FormControl('', { nonNullable: true }),
  });
  protected readonly dados = signal<Pagina<LinhaDoHistorico> | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly pagina = signal(0);
  protected readonly filtrando = signal(false);
  protected readonly aberto = signal<LinhaDoHistorico | null>(null);
  protected readonly totalDePaginas = computed(() => {
    const d = this.dados();
    return d ? Math.max(1, Math.ceil(d.total / d.tamanho)) : 1;
  });

  private readonly trocaDePagina = new Subject<void>();

  ngOnInit(): void {
    let buscaAnterior = '';
    // Digitando na busca espera a pessoa parar; data e listas valem na hora. O switchMap descarta a resposta atrasada.
    this.filtros.valueChanges
      .pipe(
        debounce(() => {
          const digitou = this.filtros.controls.busca.value !== buscaAnterior;
          buscaAnterior = this.filtros.controls.busca.value;
          return timer(digitou ? 300 : 0);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.pagina.set(0);
        this.trocaDePagina.next();
      });

    this.trocaDePagina
      .pipe(
        startWith(undefined),
        tap(() => {
          this.carregando.set(true);
          this.erro.set(null);
          const f = this.filtros.getRawValue();
          this.filtrando.set(Object.values(f).some((v) => !!v.trim()));
        }),
        switchMap(() => {
          const f = this.filtros.getRawValue();
          return this.api
            .historico({ ...f, busca: f.busca.trim(), coparticipacaoPendente: f.coparticipacao === 'pendente', pagina: this.pagina() })
            .pipe(
              catchError((e: unknown) => {
                this.erro.set(mensagemDeErro(e));
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((d) => {
        this.dados.set(d);
        this.carregando.set(false);
      });
  }

  protected irPara(delta: number): void {
    this.pagina.update((p) => Math.max(0, Math.min(this.totalDePaginas() - 1, p + delta)));
    this.trocaDePagina.next();
  }

  protected limpar(): void {
    this.filtros.reset();
  }

  protected classe(situacao: LinhaDoHistorico['situacao']): string {
    return situacao === 'CONCLUIDO' ? 'ok' : situacao === 'AUTORIZADO' ? 'info' : '';
  }
}
