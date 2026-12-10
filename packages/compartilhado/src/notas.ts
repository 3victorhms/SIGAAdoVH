/**
 * Regras de aprovação do ensino médio integrado do CEFET-MG usadas no "quanto falta":
 * quatro bimestres valendo 20, 30, 20 e 30 pontos (total 100) e média 60.
 */
export const VALOR_BIMESTRES = [20, 30, 20, 30] as const;
export const MEDIA_APROVACAO = 60;

/** Limite de faltas: 25% do total de aulas do ano (todas as disciplinas juntas). */
export const LIMITE_FALTAS = 0.25;

export interface Simulacao {
  /** Pontos já garantidos (bimestres fechados + avaliações já lançadas dos abertos). */
  garantidos: number;
  /** Pontos que ainda dá para ganhar (o que não foi lançado em nenhum bimestre). */
  emAberto: number;
  /** Quanto falta para chegar à média (0 se já chegou). */
  falta: number;
  /** Fração dos pontos em aberto que precisa tirar (0 a 1), ou null se não há pontos em aberto. */
  aproveitamentoNecessario: number | null;
  situacao: 'aprovado' | 'possivel' | 'impossivel' | 'reprovado';
}

/**
 * Um bimestre na simulação:
 * - número: nota final do bimestre;
 * - null: nada lançado ainda;
 * - { obtido, lancado }: bimestre em andamento, com avaliações já lançadas
 *   (ex.: tirou 4 numa prova de 10 → obtido 4, lancado 10; restam 20 dos 30).
 */
export type EntradaBimestre = number | null | { obtido: number; lancado: number };

/**
 * "Quanto falta": compara o que falta para 60 com os pontos que ainda podem ser ganhos.
 * Assim, precisar de 12 com 10 pontos já lançados no 4º bimestre (restam 20) é pior
 * do que precisar de 13 sem nada lançado (restam 30).
 */
export function simular(notas: EntradaBimestre[], valores: readonly number[] = VALOR_BIMESTRES): Simulacao {
  let garantidos = 0;
  let emAberto = 0;
  valores.forEach((valor, i) => {
    const nota = notas[i];
    if (nota === null || nota === undefined || (typeof nota === 'number' && Number.isNaN(nota))) emAberto += valor;
    else if (typeof nota === 'number') garantidos += limitar(nota, valor);
    else {
      const lancado = limitar(nota.lancado, valor);
      garantidos += limitar(nota.obtido, lancado);
      emAberto += valor - lancado;
    }
  });
  garantidos = arredondar(garantidos);
  emAberto = arredondar(emAberto);
  const falta = arredondar(Math.max(0, MEDIA_APROVACAO - garantidos));

  if (falta === 0) return { garantidos, emAberto, falta, aproveitamentoNecessario: emAberto ? 0 : null, situacao: 'aprovado' };
  if (emAberto === 0) return { garantidos, emAberto, falta, aproveitamentoNecessario: null, situacao: 'reprovado' };
  const fracao = falta / emAberto;
  return { garantidos, emAberto, falta, aproveitamentoNecessario: fracao, situacao: fracao > 1 ? 'impossivel' : 'possivel' };
}

function limitar(n: number, max: number): number {
  return Math.min(Math.max(n, 0), max);
}

/**
 * Transforma o grupo de notas de um bimestre (como vem do SIGAA) na entrada da simulação.
 * Se o bimestre ainda não fechou mas tem avaliações lançadas com valor máximo conhecido,
 * conta como bimestre em andamento.
 */
export function entradaDoBimestre(grupo: { valor: number | null; notas: { valor: number | null; maximo: number | null }[] } | null): EntradaBimestre {
  if (!grupo) return null;
  if (grupo.valor !== null) return grupo.valor;
  const lancadas = grupo.notas.filter((n) => n.valor !== null);
  if (lancadas.length === 0) return null;
  const obtido = lancadas.reduce((s, n) => s + (n.valor ?? 0), 0);
  // Sem o valor máximo, considera que a avaliação valia o que o aluno tirou (estimativa otimista).
  const lancado = lancadas.reduce((s, n) => s + (n.maximo ?? n.valor ?? 0), 0);
  return { obtido, lancado };
}

export interface ResumoFaltas {
  total: number;
  /** Total de aulas do ano usado para o limite, se conhecido. */
  aulasNoAno: number | null;
  limite: number | null;
  restantes: number | null;
  /** Fração de faltas (0 a 1). Com o boletim do SIGAA, é o percentual dele (sobre as aulas dadas). */
  percentual: number | null;
  /** O percentual veio do boletim do SIGAA (e não da conta do app). */
  oficial: boolean;
}

/** O que o boletim do SIGAA ("Emitir boletim") informa, mais quanto do ano letivo já passou. */
export interface FaltasOficiais {
  total: number;
  /** Percentual de faltas como o SIGAA mostra (ex.: 16 para 16%). */
  percentual: number;
  /** Fração do ano letivo que já passou (0 a 1), pelo calendário acadêmico; null se não souber. */
  fracaoDoAno: number | null;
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
  cargaHorariaEm: 'aulas' | 'horas' | null,
  oficial: FaltasOficiais | null = null
): ResumoFaltas {
  const somadas = faltas.reduce((s, f) => s + f, 0);
  const conhecidas = cargasHorarias.filter((c): c is number => typeof c === 'number' && c > 0);
  const previstas =
    cargaHorariaEm && conhecidas.length > 0 && conhecidas.length === cargasHorarias.length
      ? Math.round(cargaHorariaEm === 'aulas' ? conhecidas.reduce((s, c) => s + c, 0) : (conhecidas.reduce((s, c) => s + c, 0) * 60) / 50)
      : null;

  if (oficial) {
    // O SIGAA divide as faltas pelas aulas já dadas, que são menos que as previstas na carga horária.
    // Base do limite: as aulas dadas, projetadas até o fim do ano letivo, nunca mais que as previstas.
    const total = oficial.total;
    const p = oficial.percentual / 100;
    let base = previstas;
    if (p > 0) {
      // Com o percentual arredondado, usa o maior percentual possível: o limite fica do lado seguro.
      const dadas = total / (p + 0.005);
      const f = oficial.fracaoDoAno;
      const projetadas = f && f > 0.05 ? dadas / Math.min(1, f) : dadas;
      base = Math.round(previstas ? Math.min(previstas, projetadas) : projetadas);
    }
    if (base === null || base <= 0) return { total, aulasNoAno: null, limite: null, restantes: null, percentual: p, oficial: true };
    const limite = Math.floor(base * LIMITE_FALTAS);
    return { total, aulasNoAno: base, limite, restantes: Math.max(0, limite - total), percentual: p, oficial: true };
  }

  if (previstas === null) return { total: somadas, aulasNoAno: null, limite: null, restantes: null, percentual: null, oficial: false };
  const limite = Math.floor(previstas * LIMITE_FALTAS);
  return {
    total: somadas,
    aulasNoAno: previstas,
    limite,
    restantes: Math.max(0, limite - somadas),
    percentual: previstas ? somadas / previstas : null,
    oficial: false
  };
}

/** Quanto do ano letivo já passou (0 a 1), contando só os dias dentro dos bimestres. */
export function fracaoDoAnoLetivo(etapas: { inicio: string | null; fim: string | null }[], hoje: string): number | null {
  const dia = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
  let total = 0;
  let passados = 0;
  for (const e of etapas) {
    if (!e.inicio || !e.fim) continue;
    const dur = dia(e.fim) - dia(e.inicio) + 1;
    if (!(dur > 0)) continue;
    total += dur;
    passados += Math.min(dur, Math.max(0, dia(hoje) - dia(e.inicio) + 1));
  }
  return total > 0 ? passados / total : null;
}

function arredondar(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatarNota(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

export interface NotasSeparadas<T> {
  /** Os quatro bimestres, na ordem (null onde o SIGAA não trouxe o grupo). */
  bimestres: (T | null)[];
  /** Recuperações (R1, R2…). */
  recuperacoes: T[];
}

/**
 * O SIGAA do CEFET-MG mostra "1o. Bimestre" … "4o. Bimestre", depois R1 e R2.
 * Separa as duas coisas para o "quanto falta" usar só os bimestres.
 */
export function separarNotas<T extends { nome: string }>(grupos: T[]): NotasSeparadas<T> {
  const ehRecuperacao = (n: string) => /^\s*R\s*\d/i.test(n) || /recupera/i.test(n);
  const recuperacoes = grupos.filter((g) => ehRecuperacao(g.nome));
  const outros = grupos.filter((g) => !ehRecuperacao(g.nome) && !/resultado|situa|faltas/i.test(g.nome));
  const bimestres: (T | null)[] = [null, null, null, null];
  const porNumero = outros.filter((g) => /bim/i.test(g.nome));
  if (porNumero.length) {
    for (const g of porNumero) {
      const n = Number(g.nome.match(/(\d)/)?.[1]);
      if (n >= 1 && n <= 4 && !bimestres[n - 1]) bimestres[n - 1] = g;
    }
  } else {
    outros.slice(0, 4).forEach((g, i) => (bimestres[i] = g));
  }
  return { bimestres, recuperacoes };
}
