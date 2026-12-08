/**
 * Regras de aprovação do ensino médio integrado do CEFET-MG usadas no "quanto falta":
 * quatro bimestres valendo 20, 30, 20 e 30 pontos (total 100) e média 60.
 */
export const VALOR_BIMESTRES = [20, 30, 20, 30] as const;
export const MEDIA_APROVACAO = 60;

/** Limite de faltas: 25% do total de aulas do ano (todas as disciplinas juntas). */
export const LIMITE_FALTAS = 0.25;

export interface Simulacao {
  /** Pontos já garantidos nos bimestres com nota. */
  garantidos: number;
  /** Pontos que ainda dá para ganhar nos bimestres sem nota. */
  emAberto: number;
  /** Quanto falta para chegar à média (0 se já chegou). */
  falta: number;
  /** Fração dos pontos em aberto que precisa tirar (0 a 1), ou null se não há bimestre em aberto. */
  aproveitamentoNecessario: number | null;
  situacao: 'aprovado' | 'possivel' | 'impossivel' | 'reprovado';
}

/**
 * @param notas nota de cada bimestre (já em pontos, ex.: 17,5 de 20), ou null se ainda não saiu.
 *              Uma nota simulada pelo aluno entra aqui do mesmo jeito.
 */
export function simular(notas: (number | null)[], valores: readonly number[] = VALOR_BIMESTRES): Simulacao {
  let garantidos = 0;
  let emAberto = 0;
  valores.forEach((valor, i) => {
    const nota = notas[i];
    if (nota === null || nota === undefined || Number.isNaN(nota)) emAberto += valor;
    else garantidos += Math.min(Math.max(nota, 0), valor);
  });
  garantidos = arredondar(garantidos);
  const falta = arredondar(Math.max(0, MEDIA_APROVACAO - garantidos));

  if (falta === 0) return { garantidos, emAberto, falta, aproveitamentoNecessario: emAberto ? 0 : null, situacao: 'aprovado' };
  if (emAberto === 0) return { garantidos, emAberto, falta, aproveitamentoNecessario: null, situacao: 'reprovado' };
  const fracao = falta / emAberto;
  return {
    garantidos,
    emAberto,
    falta,
    aproveitamentoNecessario: fracao,
    situacao: fracao > 1 ? 'impossivel' : 'possivel'
  };
}

export interface ResumoFaltas {
  total: number;
  /** Total de aulas do ano, se conhecido. */
  aulasNoAno: number | null;
  limite: number | null;
  restantes: number | null;
  percentual: number | null;
}

/**
 * Soma as faltas de todas as disciplinas e compara com 25% do total de aulas do ano.
 * O total de aulas vem da carga horária: cada aula tem 50 minutos, então
 * `aulas = horas × 60 / 50` quando a carga está em horas-relógio, ou `aulas = horas`
 * quando o SIGAA já mostra em aulas. Sem essa informação, só o total é calculado.
 */
export function resumirFaltas(
  faltas: number[],
  cargasHorarias: (number | null)[],
  cargaHorariaEm: 'aulas' | 'horas' | null
): ResumoFaltas {
  const total = faltas.reduce((s, f) => s + f, 0);
  const conhecidas = cargasHorarias.filter((c): c is number => typeof c === 'number' && c > 0);
  if (!cargaHorariaEm || conhecidas.length === 0 || conhecidas.length !== cargasHorarias.length) {
    return { total, aulasNoAno: null, limite: null, restantes: null, percentual: null };
  }
  const horas = conhecidas.reduce((s, c) => s + c, 0);
  const aulasNoAno = Math.round(cargaHorariaEm === 'aulas' ? horas : (horas * 60) / 50);
  const limite = Math.floor(aulasNoAno * LIMITE_FALTAS);
  return {
    total,
    aulasNoAno,
    limite,
    restantes: Math.max(0, limite - total),
    percentual: aulasNoAno ? total / aulasNoAno : null
  };
}

function arredondar(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatarNota(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}
