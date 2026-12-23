import { signal } from '@angular/core';
import { paginar } from './paginacao';

describe('paginar', () => {
  it('mostra 8 por página e volta para a última quando a lista encolhe', () => {
    const lista = signal(Array.from({ length: 23 }, (_, i) => i));
    const p = paginar(lista);
    expect(p.paginas()).toBe(3);
    expect(p.itens()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    p.ir(2);
    expect(p.itens()).toEqual([16, 17, 18, 19, 20, 21, 22]);
    expect(p.inicio()).toBe(16);
    lista.set([0, 1, 2]);
    expect(p.pagina()).toBe(0);
    expect(p.itens()).toEqual([0, 1, 2]);
  });
});
