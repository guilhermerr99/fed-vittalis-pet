import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, afterRenderEffect, computed, inject, signal, untracked, viewChild } from '@angular/core';
import { Aviso } from '../../shared/aviso';
import { ReaisPipe } from '../../shared/dinheiro';
import { qrDoPet } from '../../shared/carteirinha';
import { Icone } from '../../shared/icone';
import { AvaliarAtendimento } from './avaliar-atendimento';
import { ClienteService, Cobertura, Pagamento, Painel, Pet, PlanoDoCliente, Uso } from './cliente.service';
import { FotoDoPet, urlDaFoto } from './foto-do-pet';
import { MudarPlano } from './mudar-plano';
import { TrocarCartao } from './trocar-cartao';

type Passo = 'carregando' | 'cpf' | 'codigo' | 'area' | 'fora';
type Aba = 'inicio' | 'plano' | 'pagamentos' | 'mais';

/** Um pet dentro de um plano em andamento: é o que a carteirinha mostra. */
/** As coberturas que estão na mesma situação, do jeito que o cliente pergunta: posso usar ou não? */
interface Grupo {
  titulo: string;
  tom: string;
  icone: string;
  itens: Cobertura[];
}

const GRUPOS: (Omit<Grupo, 'itens'> & { inclui: (estado: string) => boolean })[] = [
  { titulo: 'Pode usar agora', tom: 'ok', icone: 'visto', inclui: (e) => e.startsWith('LIBERADO') },
  { titulo: 'Libera em breve', tom: '', icone: 'relogio', inclui: (e) => e === 'EM_CARENCIA' || e === 'INTERVALO_MINIMO' },
  { titulo: 'Já usou tudo este ano', tom: 'bad', icone: 'x', inclui: (e) => e === 'LIMITE_ESGOTADO' },
  { titulo: 'Indisponível por enquanto', tom: '', icone: 'escudo', inclui: () => true },
];

interface Carteira {
  chave: string;
  plano: PlanoDoCliente;
  pet: Pet;
}

const ABAS: { id: Aba; rotulo: string; icone: string }[] = [
  { id: 'inicio', rotulo: 'Início', icone: 'casa' },
  { id: 'plano', rotulo: 'Meu plano', icone: 'escudo' },
  { id: 'pagamentos', rotulo: 'Pagamentos', icone: 'cartao' },
  { id: 'mais', rotulo: 'Mais', icone: 'usuarios' },
];

const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ESPECIES: Record<string, string> = { cao: 'Cão', gato: 'Gato' };
const ENCERRADOS = ['CANCELADO'];

/** A área do cliente: o tutor entra com o CPF e um código enviado ao WhatsApp e vê o próprio plano. */
@Component({
  selector: 'app-cliente',
  imports: [DatePipe, NgTemplateOutlet, ReaisPipe, Aviso, Icone, AvaliarAtendimento, TrocarCartao, MudarPlano, FotoDoPet],
  templateUrl: './cliente.html',
  styleUrls: ['./cliente.scss', './cliente-entrada.scss', './cliente-cartoes.scss', './cliente-plano.scss'],
})
export class Cliente {
  private readonly servico = inject(ClienteService);

  protected readonly passo = signal<Passo>('carregando');
  protected readonly painel = signal<Painel | null>(null);
  protected readonly cpf = signal('');
  protected readonly codigo = signal('');
  protected readonly erro = signal('');
  protected readonly aviso = signal('');
  protected readonly ocupado = signal(false);

  protected readonly abas = ABAS;
  protected readonly aba = signal<Aba>('inicio');
  private readonly escolhida = signal('');

  protected readonly carteiras = computed<Carteira[]>(() =>
    (this.painel()?.contratos ?? [])
      .filter((plano) => !this.encerrado(plano))
      .flatMap((plano) => plano.animais.map((pet) => ({ chave: `${plano.id}:${pet.id}`, plano, pet }))),
  );
  protected readonly atual = computed(
    () => this.carteiras().find((c) => c.chave === this.escolhida()) ?? this.carteiras()[0] ?? null,
  );
  /** Os planos cancelados não têm pet no carrossel: o histórico deles fica recolhido em Pagamentos. */
  protected readonly encerrados = computed(() => (this.painel()?.contratos ?? []).filter((plano) => this.encerrado(plano)));
  protected readonly liberadas = computed(() => {
    const a = this.atual();
    return a ? this.incluidas(a.pet).filter((c) => c.estado.startsWith('LIBERADO')) : [];
  });
  protected readonly proximas = computed(() => {
    const a = this.atual();
    return a
      ? this.incluidas(a.pet)
          .filter((c) => c.estado === 'EM_CARENCIA' && c.liberaEm)
          .sort((x, y) => x.liberaEm!.localeCompare(y.liberaEm!))
      : [];
  });

  protected readonly parte = signal<'coberturas' | 'historico'>('coberturas');
  protected readonly busca = signal('');
  protected readonly grupos = computed<Grupo[]>(() => {
    const a = this.atual();
    if (!a) return [];
    const termo = semAcento(this.busca().trim());
    const restam = this.incluidas(a.pet).filter((c) => semAcento(c.procedimento).includes(termo));
    return GRUPOS.map(({ inclui, ...grupo }) => ({
      ...grupo,
      itens: restam
        .filter((c) => GRUPOS.find((g) => g.inclui(c.estado))!.titulo === grupo.titulo)
        .sort((x, y) => (x.liberaEm ?? '').localeCompare(y.liberaEm ?? '')),
    })).filter((grupo) => grupo.itens.length);
  });

  protected readonly qr = computed(() => {
    const a = this.atual();
    return a ? qrDoPet(a.pet.id) : null;
  });
  /** O QR de cada pet, para o carrossel não gerar de novo a cada desenho da tela. */
  protected readonly qrs = computed<Record<string, string>>(() =>
    Object.fromEntries(this.carteiras().map((c) => [c.pet.id, qrDoPet(c.pet.id)])),
  );
  protected readonly qrAberto = signal(false);
  private readonly trilho = viewChild<ElementRef<HTMLElement>>('trilho');
  private readonly pets = viewChild<ElementRef<HTMLElement>>('pets');
  protected readonly vendoContratos = signal(false);
  protected readonly fotografando = signal<Pet | null>(null);
  protected readonly urlDaFoto = urlDaFoto;
  /** Para onde o carrossel está indo depois de um toque nos pontos: até chegar, a rolagem não troca o pet. */
  private destino: number | null = null;
  /** O atendimento concluído mais recente do pet que ainda não tem nota. */
  protected readonly paraAvaliar = computed<Uso | null>(
    () => this.atual()?.pet.atendimentos.find((u) => u.id && !u.nota && u.situacao === 'CONCLUIDO') ?? null,
  );
  protected readonly agradecimento = signal<string | null>(null);
  protected readonly trocando = signal<PlanoDoCliente | null>(null);
  protected readonly mudando = signal<{ plano: PlanoDoCliente; modo: 'troca' | 'cancelar' } | null>(null);

  constructor() {
    this.carregar();
    // Ao voltar para o Início, o carrossel reabre na carteirinha que estava escolhida.
    afterRenderEffect(() => {
      const trilho = this.trilho()?.nativeElement;
      if (!trilho) return;
      untracked(() => {
        this.destino = null;
        trilho.scrollLeft = this.paradas(trilho)[this.indiceAtual()] ?? 0;
      });
    });
    // Em Meu plano, o nome do pet escolhido vem para a vista, inclusive quando a escolha foi nos pontos.
    afterRenderEffect(() => {
      const fila = this.pets()?.nativeElement;
      const chave = this.atual()?.chave;
      if (!fila || !chave || !fila.scrollTo) return;
      untracked(() => {
        const botao = fila.children[this.indiceAtual()] as HTMLElement | undefined;
        if (!botao) return;
        const caixa = fila.getBoundingClientRect();
        const alvo = botao.getBoundingClientRect();
        const calmo = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        fila.scrollBy({ left: alvo.left - caixa.left - (caixa.width - alvo.width) / 2, behavior: calmo ? 'auto' : 'smooth' });
      });
    });
  }

  private indiceAtual(): number {
    const chave = this.atual()?.chave;
    return Math.max(0, this.carteiras().findIndex((c) => c.chave === chave));
  }

  /** A rolagem em que cada carteirinha fica encaixada. A última para antes, no fim do trilho. */
  private paradas(trilho: HTMLElement): number[] {
    const cartoes = Array.from(trilho.children) as HTMLElement[];
    const fim = Math.max(0, trilho.scrollWidth - trilho.clientWidth);
    return cartoes.map((c) => Math.min(c.offsetLeft - cartoes[0].offsetLeft, fim));
  }

  protected rolou(): void {
    const trilho = this.trilho()?.nativeElement;
    if (!trilho) return;
    const distancias = this.paradas(trilho).map((x) => Math.abs(x - trilho.scrollLeft));
    const perto = distancias.indexOf(Math.min(...distancias));
    if (this.destino !== null) {
      if (distancias[this.destino] < 2) this.destino = null;
      return;
    }
    const c = this.carteiras()[perto];
    if (c && c.chave !== this.atual()?.chave) {
      this.agradecimento.set(null);
      this.escolher(c.chave);
    }
  }

  protected soltarDestino(): void {
    this.destino = null;
  }

  protected irPara(chave: string): void {
    this.agradecimento.set(null);
    this.escolher(chave);
    const trilho = this.trilho()?.nativeElement;
    if (!trilho?.scrollTo) return;
    const i = this.indiceAtual();
    const x = this.paradas(trilho)[i] ?? 0;
    if (Math.abs(trilho.scrollLeft - x) < 2) return;
    this.destino = i;
    const calmo = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    trilho.scrollTo({ left: x, behavior: calmo ? 'auto' : 'smooth' });
  }

  protected abrirQr(chave: string): void {
    this.escolher(chave);
    this.qrAberto.set(true);
  }

  protected carregar(): void {
    this.passo.set('carregando');
    this.servico.eu().subscribe({
      next: (p) => {
        this.painel.set(p);
        this.passo.set('area');
        window.scrollTo?.({ top: 0 });
      },
      // Sem sessão é o começo normal; qualquer outro erro não pode parecer que o cliente saiu.
      error: (e: HttpErrorResponse) => this.passo.set(e.status === 401 ? 'cpf' : 'fora'),
    });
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

  protected digitarCodigo(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    campo.value = campo.value.replace(/\D/g, '').slice(0, 6);
    this.codigo.set(campo.value);
    this.erro.set('');
  }

  protected pedirCodigo(evento?: Event): void {
    evento?.preventDefault();
    if (this.cpf().replace(/\D/g, '').length !== 11) {
      this.erro.set('Informe os 11 dígitos do CPF.');
      return;
    }
    const reenvio = this.passo() === 'codigo';
    this.ocupado.set(true);
    this.erro.set('');
    this.aviso.set('');
    this.servico.pedirCodigo(this.cpf()).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.codigo.set('');
        this.passo.set('codigo');
        if (reenvio) {
          this.aviso.set('Solicitação registrada. Reenvio permitido a cada 1 minuto.');
        }
      },
      error: (e: HttpErrorResponse) => this.falhar(e),
    });
  }

  protected entrar(evento: Event): void {
    evento.preventDefault();
    if (this.codigo().length !== 6) {
      this.erro.set('Informe os 6 dígitos do código.');
      return;
    }
    this.ocupado.set(true);
    this.aviso.set('');
    this.servico.entrar(this.cpf(), this.codigo()).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.codigo.set('');
        this.carregar();
      },
      error: (e: HttpErrorResponse) => this.falhar(e),
    });
  }

  protected trocarCpf(): void {
    this.codigo.set('');
    this.erro.set('');
    this.aviso.set('');
    this.passo.set('cpf');
  }

  protected avaliou(id: string | undefined, nota: number): void {
    this.painel.update(
      (p) =>
        p && {
          ...p,
          contratos: p.contratos.map((c) => ({
            ...c,
            animais: c.animais.map((pet) => ({ ...pet, atendimentos: pet.atendimentos.map((u) => (u.id === id ? { ...u, nota } : u)) })),
          })),
        },
    );
    this.agradecimento.set('Obrigado pela avaliação!');
  }

  protected trocou(): void {
    this.trocando.set(null);
    this.agradecimento.set('Cartão trocado. As próximas mensalidades vão no cartão novo.');
  }

  /** Depois de trocar de plano, cancelar ou aceitar o desconto: busca o plano de novo, sem piscar a tela. */
  protected mudou(recado: string): void {
    this.mudando.set(null);
    this.agradecimento.set(recado);
    window.scrollTo?.({ top: 0 });
    this.servico.eu().subscribe({
      next: (p) => this.painel.set(p),
      error: () => this.carregar(),
    });
  }

  protected fotografou(recado: string): void {
    this.fotografando.set(null);
    this.agradecimento.set(recado);
    this.servico.eu().subscribe({
      next: (p) => this.painel.set(p),
      error: () => this.carregar(),
    });
  }

  protected resolveSozinho(planos: PlanoDoCliente[]): boolean {
    return planos.some((plano) => plano.opcoes?.troca || plano.opcoes?.cancelamento);
  }

  protected linkDoWhatsapp(numero: string): string {
    return `https://wa.me/${numero}`;
  }

  protected ir(aba: Aba): void {
    this.agradecimento.set(null);
    this.aba.set(aba);
    this.parte.set('coberturas');
    this.busca.set('');
    window.scrollTo?.({ top: 0 });
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  protected escolher(chave: string): void {
    this.escolhida.set(chave);
  }

  protected sair(): void {
    this.servico.sair().subscribe(() => {
      this.painel.set(null);
      this.aba.set('inicio');
      this.escolhida.set('');
      this.agradecimento.set(null);
      this.trocando.set(null);
      this.mudando.set(null);
      this.vendoContratos.set(false);
      this.fotografando.set(null);
      this.qrAberto.set(false);
      this.cpf.set('');
      this.trocarCpf();
    });
  }

  private falhar(e: HttpErrorResponse): void {
    this.ocupado.set(false);
    this.erro.set(e.error?.detail ?? 'Não foi possível concluir. Tente novamente.');
  }

  protected primeiroNome(nome: string): string {
    return nome.split(' ')[0];
  }

  protected especie(pet: Pet): string {
    return ESPECIES[pet.especie] ?? pet.especie;
  }

  protected inicial(nome: string): string {
    return nome.trim().charAt(0).toUpperCase();
  }

  /** As letras do retrato do tutor: a do primeiro nome e a do último. */
  protected iniciais(nome: string): string {
    const partes = nome.trim().split(/\s+/);
    const ultima = partes.length > 1 ? this.inicial(partes[partes.length - 1]) : '';
    return this.inicial(partes[0]) + ultima;
  }

  protected iconeDoPagamento(situacao: string): string {
    if (situacao === 'PAGA') return 'visto';
    if (situacao === 'RECUSADA' || situacao === 'CANCELADA') return 'x';
    return 'relogio';
  }

  protected saudacao(): string {
    const hora = new Date().getHours();
    if (hora >= 5 && hora < 12) return 'Bom dia';
    if (hora >= 12 && hora < 18) return 'Boa tarde';
    return 'Boa noite';
  }

  /** A mensalidade em aberto mais antiga. Sem nenhuma em aberto, não há o que prometer de data. */
  protected proximaCobranca(plano: PlanoDoCliente): Pagamento | null {
    if (this.encerrado(plano)) return null;
    const abertas = plano.pagamentos.filter((x) => x.situacao === 'PENDENTE' || x.situacao === 'RECUSADA');
    return abertas.sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0] ?? null;
  }

  protected tomDoPagamento(situacao: string): string {
    if (situacao === 'PAGA') return 'ok';
    if (situacao === 'RECUSADA') return 'bad';
    if (situacao === 'CANCELADA') return '';
    return 'info';
  }

  /** "Mel e Luke", "Mel, Luke e Jade". */
  protected nomes(plano: PlanoDoCliente): string {
    const todos = plano.animais.map((pet) => pet.nome);
    return todos.length > 1 ? todos.slice(0, -1).join(', ') + ' e ' + todos[todos.length - 1] : (todos[0] ?? '');
  }

  protected comDocumento(planos: PlanoDoCliente[]): PlanoDoCliente[] {
    return this.ordenados(planos).filter((plano) => plano.temDocumento);
  }

  private diasAte(iso: string): number {
    const [ano, mes, dia] = iso.split('-').map(Number);
    const hoje = new Date();
    return Math.round((Date.UTC(ano, mes - 1, dia) - Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())) / 86_400_000);
  }

  protected prazo(c: Cobertura): string {
    const dias = this.diasAte(c.liberaEm!);
    if (dias <= 0) return 'hoje';
    return dias === 1 ? '1 dia' : `${dias} dias`;
  }

  /** O que sobra de cada cobertura, em poucas palavras: usos, dias de espera ou o motivo de não poder. */
  protected quantoResta(plano: PlanoDoCliente, c: Cobertura): string {
    if (c.estado.startsWith('LIBERADO')) {
      const n = Math.max(0, c.limiteAnual - c.usos);
      return `${n === 1 ? 'Resta' : 'Restam'} ${n} de ${c.limiteAnual}`;
    }
    if (c.estado === 'EM_CARENCIA' && c.liberaEm) {
      const dias = this.diasAte(c.liberaEm);
      if (dias <= 0) return 'Libera hoje';
      return dias === 1 ? 'Falta 1 dia' : `Faltam ${dias} dias`;
    }
    if (c.estado === 'INTERVALO_MINIMO') return 'Aguarde o intervalo';
    if (c.estado === 'LIMITE_ESGOTADO') return 'Limite do ano';
    if (c.estado === 'CONTRATO_INATIVO') return plano.situacao === 'SUSPENSO' ? 'Plano suspenso' : 'Ainda não ativo';
    return c.estadoRotulo;
  }

  /** Os planos encerrados vão para o fim da lista. */
  protected ordenados(planos: PlanoDoCliente[]): PlanoDoCliente[] {
    return [...planos].sort((a, b) => Number(this.encerrado(a)) - Number(this.encerrado(b)));
  }

  protected encerrado(plano: PlanoDoCliente): boolean {
    return ENCERRADOS.includes(plano.situacao);
  }

  /** Limite zero no ano quer dizer que o plano não inclui o procedimento: para o cliente, ele não aparece. */
  protected incluidas(pet: Pet): Cobertura[] {
    return pet.coberturas.filter((c) => c.limiteAnual > 0);
  }

  protected mes(competencia: string): string {
    const [ano, mes] = competencia.split('-');
    return `${mes}/${ano}`;
  }

  protected data(iso: string): string {
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
  }
}
