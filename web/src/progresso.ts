import type { EstruturaCurricular, Turma } from 'compartilhado';

export type Estado = 'aprovada' | 'reprovada' | 'cursada' | 'cursando' | 'falta';

export interface Materia {
  codigo: string;
  nome: string;
  estado: Estado;
  /** Ano letivo da turma mais recente desta disciplina (ex.: "2025"). */
  periodo: string | null;
  turmaId: string | null;
  /** Situação final como o SIGAA escreveu, quando não é aprovado/reprovado (ex.: "TRANC"). */
  situacao: string | null;
}

export interface AnoDoCurso {
  ano: number;
  materias: Materia[];
  selo: 'Concluído' | 'Cursado' | 'Em curso' | 'Com pendência' | 'A cursar';
}

export interface Progresso {
  anos: AnoDoCurso[];
  total: number;
  /** Já cursadas e não reprovadas (aprovadas ou com a situação ainda não conferida). */
  feitas: number;
  cursando: number;
  reprovadas: number;
  /** Quantas cursadas ainda não tiveram a situação final conferida. */
  semConferir: number;
}

/** Nome comparável: sem acento, caixa e pontuação ("Química — 1ª série" = "QUIMICA - 1A SERIE"). */
export function nomeComparavel(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[ªº°]/g, 'a')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Cruza a estrutura curricular com as turmas de todos os anos. Liga pela disciplina (código) e,
 * se o código mudou entre versões da estrutura, pelo nome. `situacoes` são as situações finais
 * já lidas do boletim de cada ano (turmaId → "APR", "REP"…).
 */
export function calcularProgresso(estrutura: EstruturaCurricular, turmas: Turma[], periodoAtual: string, situacoes: Record<string, string | null>): Progresso {
  const porCodigo = new Map<string, Turma[]>();
  const porNome = new Map<string, Turma[]>();
  for (const t of turmas) {
    porCodigo.set(t.codigo, [...(porCodigo.get(t.codigo) ?? []), t]);
    const n = nomeComparavel(t.nome);
    porNome.set(n, [...(porNome.get(n) ?? []), t]);
  }

  const anos = [...estrutura.anos]
    .sort((a, b) => a.ano - b.ano)
    .map((a): AnoDoCurso => {
      const materias = a.disciplinas.map((d): Materia => {
        const achadas = porCodigo.get(d.codigo) ?? porNome.get(nomeComparavel(d.nome)) ?? [];
        const ultima = [...achadas].sort((x, y) => y.periodo.localeCompare(x.periodo))[0];
        const base = { codigo: d.codigo, nome: d.nome, periodo: ultima?.periodo ?? null, turmaId: ultima?.id ?? null, situacao: null };
        if (!ultima) return { ...base, estado: 'falta' };
        if (ultima.periodo === periodoAtual) return { ...base, estado: 'cursando' };
        const sit = situacoes[ultima.id];
        if (sit === undefined || sit === null) return { ...base, estado: 'cursada' };
        if (/^APR/i.test(sit)) return { ...base, estado: 'aprovada' };
        if (/^REP/i.test(sit)) return { ...base, estado: 'reprovada' };
        return { ...base, estado: 'cursada', situacao: sit };
      });
      const conta = (e: Estado) => materias.filter((m) => m.estado === e).length;
      const selo: AnoDoCurso['selo'] = conta('reprovada')
        ? 'Com pendência'
        : conta('cursando')
          ? 'Em curso'
          : conta('falta') === materias.length
            ? 'A cursar'
            : conta('aprovada') === materias.length
              ? 'Concluído'
              : conta('falta')
                ? 'Com pendência'
                : 'Cursado';
      return { ano: a.ano, materias, selo };
    });

  const todas = anos.flatMap((a) => a.materias);
  const conta = (e: Estado) => todas.filter((m) => m.estado === e).length;
  return {
    anos,
    total: todas.length,
    feitas: conta('aprovada') + conta('cursada'),
    cursando: conta('cursando'),
    reprovadas: conta('reprovada'),
    semConferir: conta('cursada')
  };
}
