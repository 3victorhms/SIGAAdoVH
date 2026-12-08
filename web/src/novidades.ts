import type { Atividade, RespostaNotas, Turma } from 'compartilhado';

/**
 * "Novidades desde o último acesso": guarda no próprio navegador o que a pessoa já viu
 * (valores das notas e atividades) e compara com o que veio agora.
 * Nada disso vai para o servidor.
 */
export interface Foto {
  notas: Record<string, number | null>;
  atividades: string[];
  quando: string;
}

export interface Novidade {
  chave: string;
  tipo: 'nota' | 'atividade';
  titulo: string;
  detalhe: string;
  turmaId: string | null;
}

const PREFIXO = 'sigaadovh:visto:';

export function lerFoto(matricula: string): Foto | null {
  try {
    const bruto = localStorage.getItem(PREFIXO + matricula);
    return bruto ? (JSON.parse(bruto) as Foto) : null;
  } catch {
    return null;
  }
}

export function salvarFoto(matricula: string, foto: Foto): void {
  try {
    localStorage.setItem(PREFIXO + matricula, JSON.stringify(foto));
  } catch {
    // Navegador sem armazenamento (modo privado): as novidades só não ficam guardadas.
  }
}

const chaveNota = (turmaId: string, grupo: string) => `${turmaId}|${grupo}`;
const chaveAtividade = (a: Atividade) => `${a.tipo}|${a.turmaId ?? a.turmaNome}|${a.titulo}`;

export function tirarFoto(notas: RespostaNotas | undefined, atividades: Atividade[] | undefined, anterior: Foto | null): Foto {
  const foto: Foto = { notas: { ...(anterior?.notas ?? {}) }, atividades: [...(anterior?.atividades ?? [])], quando: new Date().toISOString() };
  for (const t of notas?.turmas ?? []) {
    if (!t.notas.ok) continue;
    for (const g of t.notas.dados) foto.notas[chaveNota(t.turmaId, g.nome)] = g.valor;
  }
  if (atividades) foto.atividades = [...new Set([...foto.atividades, ...atividades.map(chaveAtividade)])];
  return foto;
}

export function calcularNovidades(
  foto: Foto | null,
  notas: RespostaNotas | undefined,
  atividades: Atividade[] | undefined,
  turmas: Turma[]
): Novidade[] {
  if (!foto) return [];
  const nomeTurma = new Map(turmas.map((t) => [t.id, t.nome]));
  const lista: Novidade[] = [];

  for (const t of notas?.turmas ?? []) {
    if (!t.notas.ok) continue;
    for (const g of t.notas.dados) {
      const chave = chaveNota(t.turmaId, g.nome);
      if (g.valor === null) continue;
      if (!(chave in foto.notas) || foto.notas[chave] !== g.valor) {
        lista.push({
          chave: 'n:' + chave,
          tipo: 'nota',
          titulo: nomeTurma.get(t.turmaId) ?? 'Turma',
          detalhe: `${g.nome}: ${g.valor.toLocaleString('pt-BR')}`,
          turmaId: t.turmaId
        });
      }
    }
  }

  // Só conta como novidade se a turma já tinha sido vista antes (evita listar tudo no primeiro acesso).
  const vistas = new Set(foto.atividades);
  for (const a of atividades ?? []) {
    if (!vistas.has(chaveAtividade(a))) {
      lista.push({ chave: 'a:' + chaveAtividade(a), tipo: 'atividade', titulo: a.titulo, detalhe: a.turmaNome, turmaId: a.turmaId });
    }
  }
  return lista;
}
