import { useSyncExternalStore } from 'react';
import { assinatura, chaveTurma, type Ajuste, type Turma } from 'compartilhado';

export { aplicarAjustes, assinatura, chaveTurma, faixasDaGrade, type Ajuste } from 'compartilhado';

/**
 * Horários ajustados à mão pelo aluno, para quando o SIGAA e o quadro do campus erram.
 * Ficam só neste aparelho (localStorage), por disciplina e ano.
 */

const CHAVE = 'sigaadovh:ajustes:v1';
const ouvintes = new Set<() => void>();
let versao = 0;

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
