import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Aviso } from '../../shared/aviso';
import { Icone } from '../../shared/icone';
import { mensagemDeErro } from '../login/login';

/** As duas senhas precisam ser iguais. */
function senhasIguais(grupo: AbstractControl): ValidationErrors | null {
  const nova = grupo.get('novaSenha')?.value;
  const confirmacao = grupo.get('confirmacao')?.value;
  return nova === confirmacao ? null : { diferentes: true };
}

/**
 * "Esqueci minha senha", em duas telas que dividem o visual da entrada: pedir o link pelo e-mail e, com o link
 * recebido (/redefinir-senha?token=...), escolher a senha nova.
 */
@Component({
  selector: 'app-recuperar-senha',
  imports: [ReactiveFormsModule, RouterLink, Icone, Aviso],
  templateUrl: './recuperar-senha.html',
  styleUrl: '../login/login.scss',
})
export class RecuperarSenha {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly rota = inject(ActivatedRoute);

  protected readonly modo: 'pedir' | 'redefinir' = this.rota.snapshot.data['modo'] === 'redefinir' ? 'redefinir' : 'pedir';
  protected readonly token = this.rota.snapshot.queryParamMap.get('token') ?? '';

  protected readonly enviando = signal(false);
  protected readonly concluido = signal(false);
  protected readonly senhaVisivel = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly formPedido = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected readonly formNovaSenha = this.fb.nonNullable.group(
    {
      novaSenha: ['', [Validators.required, Validators.minLength(10)]],
      confirmacao: ['', [Validators.required]],
    },
    { validators: senhasIguais },
  );

  protected pedir(): void {
    this.erro.set(null);
    if (this.formPedido.invalid) {
      this.formPedido.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.auth.pedirRedefinicaoDeSenha(this.formPedido.getRawValue().email.trim()).subscribe({
      next: () => {
        this.enviando.set(false);
        this.concluido.set(true);
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }

  protected redefinir(): void {
    this.erro.set(null);
    if (this.formNovaSenha.invalid) {
      this.formNovaSenha.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.auth.redefinirSenha(this.token, this.formNovaSenha.getRawValue().novaSenha).subscribe({
      next: () => {
        this.enviando.set(false);
        // O servidor encerra todas as sessões: qualquer sessão guardada aqui deixou de valer.
        this.auth.encerrarLocalmente();
        this.concluido.set(true);
      },
      error: (e: unknown) => {
        this.enviando.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }
}
