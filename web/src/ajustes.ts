import { useSyncExternalStore } from 'react';
import { HORARIOS_TIMOTEO, type DiaSigaa, type Faixa, type TabelaHorarios, type Turma } from 'compartilhado';

/**
 * Horários ajustados à mão pelo aluno, para quando o SIGAA e o quadro do campus erram.
 * Ficam só neste aparelho (localStorage), por disciplina e ano.
 */

export interface Ajuste {
  faixas: { dia: DiaSigaa; codigos: string[] }[];
  /** Horário que o app mostrava quando o ajuste foi feito (para avisar se ele mudar depois). */
  original: string;
  em: string;
}

const CHAVE = 'sigaadovh:ajustes:v1';
const ouvintes = new Set<() => void>();
let versao = 0;

export const chaveTurma = (t: Pick<Turma, 'codigo' | 'periodo'>) => `${t.codigo}|${t.periodo}`;
export const assinatura = (faixas: Pick<Faixa, 'dia' | 'codigos'>[]) =>
  faixas
    .map((f) => `${f.dia}${f.codigos.join('')}`)
    .sort()
    .join(';');

export function lerAjustes(): Record<string, Ajuste> {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Record<string, Ajuste>;
  } catch {
    return {};
  }
}

function gravar(ajustes: Record<string, Ajuste>) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(ajustes));
  } catch {
    // Sem armazenamento (modo privado): o ajuste vale só até fechar a aba.
  }
  versao++;
  ouvintes.forEach((f) => f());
}

export function salvarAjuste(turma: Turma, faixas: Ajuste['faixas']) {
  const ajustes = lerAjustes();
  ajustes[chaveTurma(turma)] = { faixas, original: assinatura(turma.faixas), em: new Date().toISOString() };
  gravar(ajustes);
}

export function removerAjuste(turma: Turma) {
  const ajustes = lerAjustes();
  delete ajustes[chaveTurma(turma)];
  gravar(ajustes);
}

/** Re-renderiza quando um ajuste muda (em qualquer tela). */
export function useAjustes(): Record<string, Ajuste> {
  useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => versao
  );
  return lerAjustes();
}

/** Turmas com os ajustes do aluno aplicados (fonteHorario = "manual"). */
export function aplicarAjustes(turmas: Turma[], ajustes: Record<string, Ajuste>, horarios: TabelaHorarios = HORARIOS_TIMOTEO): Turma[] {
  return turmas.map((t) => {
    const ajuste = ajustes[chaveTurma(t)];
    if (!ajuste) return t;
    const faixas: Faixa[] = ajuste.faixas.map((f) => ({
      dia: f.dia,
      codigos: f.codigos,
      inicio: horarios[f.codigos[0]!]?.[0] ?? null,
      fim: horarios[f.codigos[f.codigos.length - 1]!]?.[1] ?? null,
      // Mantém a sala quando o dia e o horário batem com o original.
      sala: t.faixas.find((o) => o.dia === f.dia && o.codigos.some((c) => f.codigos.includes(c)))?.sala ?? null
    }));
    return { ...t, faixas, fonteHorario: 'manual', horarioAnterior: t.faixas, ajusteDesatualizado: assinatura(t.faixas) !== ajuste.original };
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
