import { rotuloDaEspecie } from './documentos';

/** O mínimo que a linha de uma lista precisa saber de cada animal. */
export interface AnimalDaLinha {
  id: string;
  nome: string | null;
  especie: string | null;
  /** Sem a informação, vale como ativo. */
  ativo?: boolean;
}

const PLURAIS: Record<string, string> = { cao: 'cães', gato: 'gatos', reptil: 'répteis', ave: 'aves', animal: 'animais' };

function lista(itens: string[]): string {
  return itens.length < 2 ? itens.join('') : itens.slice(0, -1).join(', ') + ' e ' + itens[itens.length - 1];
}

function contagem(animais: AnimalDaLinha[]): string {
  const porEspecie = new Map<string, number>();
  for (const a of animais) {
    const especie = a.especie ?? 'animal';
    porEspecie.set(especie, (porEspecie.get(especie) ?? 0) + 1);
  }
  return lista(
    [...porEspecie].map(([especie, n]) => {
      const nome = rotuloDaEspecie(especie).toLowerCase();
      return n + ' ' + (n === 1 ? nome : (PLURAIS[especie] ?? nome + 's'));
    }),
  );
}

/** O que a linha de uma lista mostra dos animais: até três retratos, os nomes e quantos são de cada espécie. */
export function resumoDosAnimais(animais: readonly AnimalDaLinha[]) {
  const ativoDe = (a: AnimalDaLinha) => a.ativo !== false;
  const ordem = [...animais].sort((a, b) => Number(ativoDe(b)) - Number(ativoDe(a)));
  const nomes = ordem.map((a) => a.nome ?? '—');
  const cabem = ordem.length > 3 ? 2 : 3;
  const ativos = ordem.filter(ativoDe);
  const inativos = ordem.length - ativos.length;
  let detalhe: string;
  if (ordem.length === 1) {
    detalhe = (ordem[0].especie ? rotuloDaEspecie(ordem[0].especie) : 'Animal') + (inativos ? ' · inativo' : '');
  } else {
    detalhe = [ativos.length ? contagem(ativos) : '', inativos ? inativos + (inativos === 1 ? ' inativo' : ' inativos') : '']
      .filter(Boolean)
      .join(' · ');
  }
  return {
    mostrados: ordem.slice(0, cabem),
    resto: ordem.length - Math.min(ordem.length, cabem),
    nomes: nomes.length > 3 ? nomes.slice(0, 2).join(', ') + ' e mais ' + (nomes.length - 2) : lista(nomes),
    todos: lista(nomes),
    detalhe,
  };
}
