import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Aviso } from '../../shared/aviso';
import { mensagemDeErro } from '../login/login';

interface Resposta {
  numero?: string | null;
}

const URL = '/api/parametros/whatsapp-da-clinica';

/** O número do botão "Falar com a clínica", na área do cliente. Salva na hora, fora do rascunho dos planos. */
@Component({
  selector: 'app-whatsapp-da-clinica',
  imports: [Aviso],
  template: `
    <form class="card stack" (submit)="salvar($event)" novalidate>
      <h2>WhatsApp da clínica</h2>
      <div class="field">
        <label for="g-whatsapp">Número para o cliente falar com a clínica</label>
        <input id="g-whatsapp" class="inp" inputmode="tel" placeholder="(61) 99999-9999" autocomplete="off" [value]="numero()" (input)="digitar($event)" />
        <small>Aparece na área do cliente, em Mais. Em branco, o botão não aparece.</small>
      </div>
      <app-aviso tipo="erro" [texto]="erro()" />
      <app-aviso tipo="ok" [texto]="aviso()" />
      <div>
        <button type="submit" class="btn btn-ghost" [disabled]="ocupado()">{{ ocupado() ? 'Salvando…' : 'Salvar número' }}</button>
      </div>
    </form>
  `,
})
export class WhatsappDaClinica {
  private readonly http = inject(HttpClient);

  protected readonly numero = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly ocupado = signal(false);

  constructor() {
    this.http.get<Resposta>(URL).subscribe({
      next: (r) => this.numero.set(formatar(r?.numero)),
      error: (e: unknown) => this.erro.set(mensagemDeErro(e)),
    });
  }

  protected digitar(evento: Event): void {
    this.numero.set((evento.target as HTMLInputElement).value);
    this.aviso.set(null);
  }

  protected salvar(evento: Event): void {
    evento.preventDefault();
    this.ocupado.set(true);
    this.erro.set(null);
    this.aviso.set(null);
    this.http.put<Resposta>(URL, { numero: this.numero() }).subscribe({
      next: (r) => {
        this.ocupado.set(false);
        this.numero.set(formatar(r.numero));
        this.aviso.set(r.numero ? 'Número salvo.' : 'Número removido.');
      },
      error: (e: unknown) => {
        this.ocupado.set(false);
        this.erro.set(mensagemDeErro(e));
      },
    });
  }
}

function formatar(numero?: string | null): string {
  if (!numero) return '';
  const local = numero.replace(/^55/, '');
  return `(${local.slice(0, 2)}) ${local.slice(2, -4)}-${local.slice(-4)}`;
}
