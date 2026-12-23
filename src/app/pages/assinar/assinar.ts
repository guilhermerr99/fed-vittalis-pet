import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Aviso } from '../../shared/aviso';
import { ReaisPipe } from '../../shared/dinheiro';
import { AssinarService, Capa, Comprovante, Leitura } from './assinar.service';

type Passo = 'carregando' | 'cpf' | 'ler' | 'assinado' | 'encerrado';

/** A página que o tutor abre pelo link do WhatsApp: confirma o CPF, lê o contrato e assina com o dedo. */
@Component({
  selector: 'app-assinar',
  imports: [DatePipe, ReaisPipe, Aviso],
  templateUrl: './assinar.html',
  styleUrl: './assinar.scss',
})
export class Assinar {
  private readonly servico = inject(AssinarService);
  private readonly codigo = inject(ActivatedRoute).snapshot.paramMap.get('codigo') ?? '';
  private readonly quadro = viewChild<ElementRef<HTMLCanvasElement>>('quadro');

  protected readonly passo = signal<Passo>('carregando');
  protected readonly capa = signal<Capa | null>(null);
  protected readonly leitura = signal<Leitura | null>(null);
  protected readonly comprovante = signal<Comprovante | null>(null);
  protected readonly motivo = signal('');
  protected readonly erro = signal('');
  protected readonly ocupado = signal(false);
  protected readonly cpf = signal('');
  protected readonly aceito = signal(false);
  protected readonly desenhou = signal(false);

  private desenhando = false;

  constructor() {
    this.servico.capa(this.codigo).subscribe({
      next: (c) => {
        this.capa.set(c);
        if (c.situacao === 'PENDENTE' || c.situacao === 'ASSINADA') {
          this.passo.set('cpf');
          return;
        }
        this.encerrar(c.situacao === 'EXPIRADA' ? 'Link expirado. Solicite um novo à clínica.' : 'Link inválido. Contate a clínica.');
      },
      error: (e: HttpErrorResponse) =>
        this.encerrar(e.status === 404 ? 'Link não encontrado. Verifique o endereço.' : 'Não foi possível abrir. Tente novamente.'),
    });
  }

  private encerrar(motivo: string): void {
    this.motivo.set(motivo);
    this.passo.set('encerrado');
  }

  protected digitarCpf(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const d = campo.value.replace(/\D/g, '').slice(0, 11);
    const formatado = d
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
    campo.value = formatado;
    this.cpf.set(formatado);
    this.erro.set('');
  }

  protected continuar(evento: Event): void {
    evento.preventDefault();
    if (this.cpf().replace(/\D/g, '').length !== 11) {
      this.erro.set('Informe os 11 dígitos do CPF.');
      return;
    }
    if (this.capa()?.situacao === 'ASSINADA') {
      this.baixarCopia();
      return;
    }
    this.ocupado.set(true);
    this.servico.abrir(this.codigo, this.cpf()).subscribe({
      next: (l) => {
        this.ocupado.set(false);
        this.leitura.set(l);
        this.passo.set('ler');
        window.scrollTo({ top: 0 });
      },
      error: (e: HttpErrorResponse) => this.falhar(e),
    });
  }

  // ----- o desenho da assinatura -----

  private ponto(evento: PointerEvent, quadro: HTMLCanvasElement): [number, number] {
    const r = quadro.getBoundingClientRect();
    return [((evento.clientX - r.left) / r.width) * quadro.width, ((evento.clientY - r.top) / r.height) * quadro.height];
  }

  protected comecar(evento: PointerEvent): void {
    const quadro = this.quadro()?.nativeElement;
    const tinta = quadro?.getContext('2d');
    if (!quadro || !tinta) {
      return;
    }
    quadro.setPointerCapture(evento.pointerId);
    this.desenhando = true;
    tinta.lineWidth = 3.5;
    tinta.lineCap = 'round';
    tinta.lineJoin = 'round';
    tinta.strokeStyle = '#0f1722';
    tinta.beginPath();
    tinta.moveTo(...this.ponto(evento, quadro));
  }

  protected riscar(evento: PointerEvent): void {
    const quadro = this.quadro()?.nativeElement;
    const tinta = quadro?.getContext('2d');
    if (!this.desenhando || !quadro || !tinta) {
      return;
    }
    tinta.lineTo(...this.ponto(evento, quadro));
    tinta.stroke();
    this.desenhou.set(true);
  }

  protected parar(): void {
    this.desenhando = false;
  }

  protected limpar(): void {
    const quadro = this.quadro()?.nativeElement;
    quadro?.getContext('2d')?.clearRect(0, 0, quadro.width, quadro.height);
    this.desenhou.set(false);
  }

  // ----- assinar e guardar a cópia -----

  protected assinar(): void {
    const quadro = this.quadro()?.nativeElement;
    if (!quadro || !this.aceito() || !this.desenhou()) {
      return;
    }
    this.ocupado.set(true);
    this.erro.set('');
    this.servico.assinar(this.codigo, this.cpf(), quadro.toDataURL('image/png')).subscribe({
      next: (c) => {
        this.ocupado.set(false);
        this.comprovante.set(c);
        this.passo.set('assinado');
        window.scrollTo({ top: 0 });
      },
      error: (e: HttpErrorResponse) => this.falhar(e),
    });
  }

  protected baixarCopia(): void {
    this.ocupado.set(true);
    this.erro.set('');
    this.servico.copia(this.codigo, this.cpf()).subscribe({
      next: (pdf) => {
        this.ocupado.set(false);
        const endereco = URL.createObjectURL(pdf);
        const link = document.createElement('a');
        link.href = endereco;
        link.download = `contrato-${this.capa()?.numero ?? ''}.pdf`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(endereco), 30_000);
      },
      error: (e: HttpErrorResponse) => this.falhar(e),
    });
  }

  private falhar(e: HttpErrorResponse): void {
    this.ocupado.set(false);
    // No download o corpo do erro vem como arquivo, sem o texto: só o código de status diz o que houve.
    const detalhe = (e.error as { detail?: string } | null)?.detail;
    const semDetalhe = e.status === 422 ? 'O CPF não confere com o do contrato.' : 'Não foi possível concluir. Tente novamente.';
    this.erro.set(detalhe ?? semDetalhe);
  }
}
