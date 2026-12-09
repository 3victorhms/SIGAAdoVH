import { HORARIOS_TIMOTEO, type TabelaHorarios } from './horario.js';
import type { DiaSigaa, Faixa, Turma } from './tipos.js';

/**
 * Horário ajustado à mão pelo aluno, para quando o SIGAA e o quadro do campus erram.
 * A interface guarda no aparelho; o servidor só recebe para montar o arquivo da agenda.
 */
export interface Ajuste {
  faixas: { dia: DiaSigaa; codigos: string[] }[];
  /** Horário que o app mostrava quando o ajuste foi feito (para avisar se ele mudar depois). */
  original: string;
  em: string;
}

export const chaveTurma = (t: Pick<Turma, 'codigo' | 'periodo'>) => `${t.codigo}|${t.periodo}`;

export const assinatura = (faixas: Pick<Faixa, 'dia' | 'codigos'>[]) =>
  faixas
    .map((f) => `${f.dia}${f.codigos.join('')}`)
    .sort()
    .join(';');

/** Turmas com os ajustes do aluno aplicados (fonteHorario = "manual"). */
export function aplicarAjustes(
  turmas: Turma[],
  ajustes: Record<string, Pick<Ajuste, 'faixas'> & Partial<Ajuste>>,
  horarios: TabelaHorarios = HORARIOS_TIMOTEO
): Turma[] {
  return turmas.map((t) => {
    const ajuste = ajustes[chaveTurma(t)];
    if (!ajuste) return t;
    const faixas: Faixa[] = ajuste.faixas.map((f) => {
      // Mantém a sala e o professor quando o dia e o horário batem com o original.
      const igual = t.faixas.find((o) => o.dia === f.dia && o.codigos.some((c) => f.codigos.includes(c)));
      return {
        dia: f.dia,
        codigos: f.codigos,
        inicio: horarios[f.codigos[0]!]?.[0] ?? null,
        fim: horarios[f.codigos[f.codigos.length - 1]!]?.[1] ?? null,
        sala: igual?.sala ?? null,
        professor: igual?.professor ?? null
      };
    });
    return {
      ...t,
      faixas,
      fonteHorario: 'manual',
      horarioAnterior: t.faixas,
      ajusteDesatualizado: ajuste.original !== undefined && assinatura(t.faixas) !== ajuste.original
    };
  });
}

/** Junta horários marcados numa grade (dia → códigos) em faixas de aulas seguidas. */
export function faixasDaGrade(marcados: Set<string>, ordem: string[]): Ajuste['faixas'] {
  const faixas: Ajuste['faixas'] = [];
  for (const dia of [2, 3, 4, 5, 6, 7] as DiaSigaa[]) {
    let atual: string[] = [];
    for (const codigo of ordem) {
      if (marcados.has(`${dia}${codigo}`)) atual.push(codigo);
      else if (atual.length) {
        faixas.push({ dia, codigos: atual });
        atual = [];
      }
    }
    if (atual.length) faixas.push({ dia, codigos: atual });
  }
  return faixas;
}

/**
 * Confere ajustes vindos de fora (o servidor recebe da interface): só dias e códigos válidos.
 * Devolve null se o formato não for o esperado.
 */
export function validarAjustes(entrada: unknown): Record<string, Pick<Ajuste, 'faixas'>> | null {
  if (entrada === undefined || entrada === null) return {};
  if (typeof entrada !== 'object' || Array.isArray(entrada)) return null;
  const saida: Record<string, Pick<Ajuste, 'faixas'>> = {};
  const chaves = Object.keys(entrada);
  if (chaves.length > 40) return null;
  for (const chave of chaves) {
    if (chave.length > 60 || !chave.includes('|')) return null;
    const faixas = (entrada as Record<string, { faixas?: unknown }>)[chave]?.faixas;
    if (!Array.isArray(faixas) || faixas.length > 12) return null;
    const lidas: Ajuste['faixas'] = [];
    for (const f of faixas as { dia?: unknown; codigos?: unknown }[]) {
      const dia = Number(f?.dia);
      if (!Number.isInteger(dia) || dia < 2 || dia > 7) return null;
      if (!Array.isArray(f.codigos) || f.codigos.length === 0 || f.codigos.length > 8) return null;
      if (!f.codigos.every((c) => typeof c === 'string' && /^[MTN][1-9]$/.test(c))) return null;
      lidas.push({ dia: dia as DiaSigaa, codigos: f.codigos as string[] });
    }
    saida[chave] = { faixas: lidas };
  }
  return saida;
}
