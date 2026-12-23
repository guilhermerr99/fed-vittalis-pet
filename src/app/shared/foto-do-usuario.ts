import { Component, computed, inject, input, untracked } from '@angular/core';
import { FotosDeUsuarios } from '../core/auth/fotos-de-usuarios';

/** O retrato de quem usa o sistema: a foto, ou as iniciais se a pessoa não tem foto. O tamanho vem de --lado. */
@Component({
  selector: 'app-foto-do-usuario',
  template: `
    @if (url(); as u) {
      <img [src]="u" alt="" />
    } @else {
      {{ sigla() }}
    }
  `,
  styles: `
    :host {
      display: grid;
      place-items: center;
      flex: none;
      width: var(--lado, 38px);
      height: var(--lado, 38px);
      overflow: hidden;
      border-radius: 50%;
      background: var(--brand);
      color: var(--on-brand);
      font-family: var(--font-d);
      font-size: calc(var(--lado, 38px) * 0.34);
      font-weight: 600;
      line-height: 1;
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class FotoDoUsuario {
  private readonly fotos = inject(FotosDeUsuarios);

  /** Sem id (ações do sistema, login recusado) ficam só as iniciais. */
  readonly usuarioId = input<string | null | undefined>();
  /** O nome ou, na falta dele, o e-mail. */
  readonly nome = input.required<string | null | undefined>();

  private readonly foto = computed(() => {
    const id = this.usuarioId();
    return id ? untracked(() => this.fotos.de(id)) : null;
  });
  protected readonly url = computed(() => this.foto()?.() ?? null);
  protected readonly sigla = computed(() => iniciais(this.nome() ?? ''));
}

export function iniciais(nome: string): string {
  const texto = nome.split('@')[0];
  return (
    texto
      .split(/[\s._-]+/)
      .map((p) => p.replace(/[^\p{L}]/gu, ''))
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('') || '?'
  );
}
