import { Component, DestroyRef, ElementRef, afterNextRender, effect, forwardRef, inject, input, model, signal, untracked, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Calendar } from 'vanilla-calendar-pro';
import { Icone } from './icone';

/** "2022-03-04" → "04/03/2022"; o que não for data vira vazio. */
function paraTexto(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** "04/03/2022" → "2022-03-04"; vazio se não for uma data que existe. */
function paraIso(texto: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!m) return '';
  const [, d, mes, a] = m;
  const data = new Date(Number(a), Number(mes) - 1, Number(d));
  const existe = data.getFullYear() === Number(a) && data.getMonth() === Number(mes) - 1 && data.getDate() === Number(d);
  return existe ? `${a}-${mes}-${d}` : '';
}

function mascarar(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 8);
  return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

const ALTURA_DO_CALENDARIO = 360;

import type { FormatDateString as Dia } from 'vanilla-calendar-pro';

/**
 * O campo de data do sistema: dá para digitar (dd/mm/aaaa) ou abrir um calendário em português, com mês e ano
 * escolhidos num clique. O valor é sempre o texto ISO (aaaa-mm-dd), como o campo de data do navegador entregava.
 */
@Component({
  selector: 'app-campo-data',
  imports: [Icone],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoData), multi: true }],
  template: `
    <div class="campo">
      <input
        class="inp"
        inputmode="numeric"
        placeholder="dd/mm/aaaa"
        maxlength="10"
        autocomplete="off"
        [id]="inputId()"
        [value]="texto()"
        [disabled]="desabilitado()"
        [attr.aria-invalid]="texto().length === 10 && !valor() ? 'true' : null"
        (input)="digitou($event)"
        (blur)="tocou()"
      />
      <button type="button" class="abrir" [disabled]="desabilitado()" aria-label="Abrir o calendário" [attr.aria-expanded]="aberto()" (click)="alternar($event)">
        <app-icone nome="calendario" [tamanho]="18" />
      </button>
    </div>
    @if (aberto()) {
      <div class="fundo" (click)="fechar()"></div>
      <div class="campo-data-pop" [style.top.px]="posicao().top" [style.left.px]="posicao().left"><div #calendario></div></div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .campo {
      position: relative;
    }
    .inp {
      padding-right: 46px;
    }
    .abrir {
      position: absolute;
      top: 50%;
      right: 6px;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      transform: translateY(-50%);
      border: 0;
      border-radius: 8px;
      background: none;
      color: var(--ink-3);
      cursor: pointer;
    }
    .abrir:hover:not(:disabled) {
      background: var(--surface-2);
      color: var(--ink);
    }
    .abrir:focus-visible {
      outline: 2px solid var(--brand);
    }
    .fundo {
      position: fixed;
      inset: 0;
      z-index: 69;
    }
  `,
  host: { '(keydown.escape)': 'aoEsc($event)' },
})
export class CampoData implements ControlValueAccessor {
  /** O id do campo de digitar, para o label apontar para ele. */
  readonly inputId = input('');
  readonly min = input('');
  readonly max = input('');
  /** O valor em aaaa-mm-dd; vazio enquanto a data não está completa e válida. */
  readonly valor = model('');

  protected readonly texto = signal('');
  protected readonly aberto = signal(false);
  protected readonly posicao = signal({ top: 0, left: 0 });
  protected readonly desabilitado = signal(false);

  private readonly eu = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly lugar = viewChild<ElementRef<HTMLElement>>('calendario');
  private calendario?: Calendar;
  private aoMudar: (v: string) => void = () => undefined;
  private aoTocar: () => void = () => undefined;
  private readonly fecharAoRolar = () => this.fechar();

  constructor() {
    // O que vem de fora (o formulário ou quem usa o campo) vira texto, sem apagar o que a pessoa está digitando.
    effect(() => {
      const v = this.valor();
      if (v !== paraIso(untracked(this.texto))) this.texto.set(paraTexto(v));
    });
    effect(() => {
      const el = this.lugar()?.nativeElement;
      if (!el) {
        this.desmontar();
        return;
      }
      untracked(() => this.montar(el));
    });
    inject(DestroyRef).onDestroy(() => {
      this.desmontar();
      document.removeEventListener('scroll', this.fecharAoRolar, true);
    });
    afterNextRender(() => undefined);
  }

  writeValue(v: string | null): void {
    this.valor.set(v ?? '');
  }
  registerOnChange(fn: (v: string) => void): void {
    this.aoMudar = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.aoTocar = fn;
  }
  setDisabledState(desabilitado: boolean): void {
    this.desabilitado.set(desabilitado);
  }

  protected tocou(): void {
    this.aoTocar();
  }

  protected digitou(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const texto = mascarar(campo.value);
    this.texto.set(texto);
    campo.value = texto;
    this.emitir(paraIso(texto));
  }

  private emitir(iso: string): void {
    const fora = !!iso && ((!!this.min() && iso < this.min()) || (!!this.max() && iso > this.max()));
    const final = fora ? '' : iso;
    if (final === this.valor()) return;
    this.valor.set(final);
    this.aoMudar(final);
  }

  protected alternar(evento: Event): void {
    if (this.aberto()) {
      this.fechar();
      return;
    }
    const campo = (evento.currentTarget as HTMLElement).closest('.campo')!.getBoundingClientRect();
    const cabeEmbaixo = campo.bottom + 6 + ALTURA_DO_CALENDARIO <= window.innerHeight;
    this.posicao.set({
      top: cabeEmbaixo ? campo.bottom + 6 : Math.max(8, campo.top - 6 - ALTURA_DO_CALENDARIO),
      left: Math.max(8, Math.min(campo.left, window.innerWidth - 300)),
    });
    document.addEventListener('scroll', this.fecharAoRolar, true);
    this.aberto.set(true);
  }

  protected fechar(): void {
    document.removeEventListener('scroll', this.fecharAoRolar, true);
    this.aberto.set(false);
    this.aoTocar();
  }

  protected aoEsc(evento: Event): void {
    if (this.aberto()) {
      evento.stopPropagation();
      this.fechar();
      this.eu.nativeElement.querySelector('input')?.focus();
    }
  }

  private montar(el: HTMLElement): void {
    this.desmontar();
    const iso = this.valor();
    const ref = iso ? new Date(iso + 'T00:00:00') : new Date();
    this.calendario = new Calendar(el, {
      selectionDatesMode: 'single',
      locale: 'pt-BR',
      selectedTheme: 'light',
      enableDateToggle: false,
      dateMin: (this.min() || '1970-01-01') as Dia,
      dateMax: (this.max() || '2100-12-31') as Dia,
      selectedDates: iso ? [iso as Dia] : [],
      selectedMonth: ref.getMonth() as never,
      selectedYear: ref.getFullYear(),
      onClickDate: (self) => {
        const escolhida = self.context.selectedDates[0];
        if (escolhida) {
          this.texto.set(paraTexto(escolhida));
          this.emitir(escolhida);
          this.fechar();
        }
      },
    });
    this.calendario.init();
  }

  private desmontar(): void {
    this.calendario?.destroy();
    this.calendario = undefined;
  }
}
