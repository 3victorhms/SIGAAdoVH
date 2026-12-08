const MINUSCULAS = new Set([
  'a',
  'à',
  'ao',
  'aos',
  'as',
  'com',
  'da',
  'das',
  'de',
  'do',
  'dos',
  'e',
  'em',
  'na',
  'nas',
  'no',
  'nos',
  'o',
  'os',
  'ou',
  'para',
  'por',
  'série'
]);
const ROMANOS = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i;
const SIGLAS = new Set(['TI', 'TCC', 'PP', 'IHS', 'SIHS', 'DBF']);

/** "DESENVOLVIMENTO BASEADO EM FRAMEWORKS" → "Desenvolvimento Baseado em Frameworks". */
export function formatarNome(texto: string): string {
  const palavras = texto
    .trim()
    .replace(/\s+-\s+/g, ' — ')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR')
    .split(' ');
  return palavras
    .map((p, i) => {
      if (!p) return p;
      if (ROMANOS.test(p)) return p.toUpperCase();
      if (SIGLAS.has(p.toUpperCase())) return p.toUpperCase();
      if (i > 0 && MINUSCULAS.has(p)) return p;
      // Mantém "3ª", "2º" e partes com hífen ("Pós-Graduação")
      return p
        .split('-')
        .map((parte) => (parte ? parte[0]!.toLocaleUpperCase('pt-BR') + parte.slice(1) : parte))
        .join('-');
    })
    .join(' ');
}

export function primeiroNome(nomeCompleto: string): string {
  return formatarNome(nomeCompleto.split(' ')[0] ?? '');
}

/** Iniciais para o avatar: "Maria Clara de Souza" → "MC". */
export function iniciais(nome: string): string {
  return nome
    .split(' ')
    .filter((p) => p && !MINUSCULAS.has(p.toLowerCase()))
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

/**
 * Grupo da turma a partir do número: "02" → "G2" (disciplinas técnicas com duas turmas)
 * ou "T2" (Projeto Prático, com três). O SIGAA já matricula cada aluno na turma certa,
 * então não é preciso calcular a divisão alfabética.
 */
export function rotuloGrupo(numeroTurma: string | null, prefixo: 'G' | 'T' = 'G'): string | null {
  if (!numeroTurma) return null;
  const n = Number(numeroTurma.replace(/\D/g, ''));
  return Number.isFinite(n) && n > 0 ? `${prefixo}${n}` : null;
}
