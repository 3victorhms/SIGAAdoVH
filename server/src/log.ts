/**
 * Log em JSON, uma linha por evento. Nunca registra usuário, senha, nome, matrícula,
 * notas ou o identificador da sessão: só o que ajuda a saber se o sistema está funcionando.
 */
type Nivel = 'info' | 'aviso' | 'erro';

export function log(nivel: Nivel, evento: string, dados: Record<string, string | number | boolean | null> = {}): void {
  if (process.env.NODE_ENV === 'test') return;
  const linha = JSON.stringify({ hora: new Date().toISOString(), nivel, evento, ...dados });
  if (nivel === 'erro') console.error(linha);
  else console.log(linha);
}
