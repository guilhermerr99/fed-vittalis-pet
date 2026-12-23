import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Aviso, TipoDeAviso } from './aviso';

@Component({
  imports: [Aviso],
  template: `<app-aviso [tipo]="tipo()" [texto]="texto()" />`,
})
class Anfitriao {
  readonly tipo = signal<TipoDeAviso>('erro');
  readonly texto = signal<string | null>('Algo aconteceu.');
}

describe('Aviso', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function abrir(tipo: TipoDeAviso) {
    const f = TestBed.createComponent(Anfitriao);
    f.componentInstance.tipo.set(tipo);
    f.detectChanges();
    return f;
  }

  for (const tipo of ['erro', 'ok', 'info'] as const) {
    it(`notificação de ${tipo} some sozinha depois de 5 segundos`, () => {
      const f = abrir(tipo);
      const el = f.nativeElement as HTMLElement;
      expect(el.querySelector('.notificacao')).not.toBeNull();

      vi.advanceTimersByTime(4900);
      f.detectChanges();
      expect(el.querySelector('.notificacao')).not.toBeNull();

      vi.advanceTimersByTime(200);
      f.detectChanges();
      expect(el.querySelector('.notificacao')).toBeNull();
    });
  }

  it('um texto novo mostra a notificação de novo e reinicia a contagem', () => {
    const f = abrir('erro');
    const el = f.nativeElement as HTMLElement;
    vi.advanceTimersByTime(5100);
    f.detectChanges();
    expect(el.querySelector('.notificacao')).toBeNull();

    f.componentInstance.texto.set('Outra coisa aconteceu.');
    f.detectChanges();
    expect(el.querySelector('.notificacao')?.textContent).toContain('Outra coisa aconteceu.');
  });
});
