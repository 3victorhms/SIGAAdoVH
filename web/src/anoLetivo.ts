import { momentoDoCalendario, type CalendarioAcademico, type MomentoCalendario } from 'compartilhado';
import { useAgora, useDados } from './dados';

/** Onde estamos no ano letivo (bimestre, recesso, fim), pelo calendário do SIGAA. Null enquanto carrega. */
export function useMomentoDoAno(): MomentoCalendario | null {
  const { dados } = useDados<CalendarioAcademico>('/calendario');
  const agora = useAgora();
  return dados ? momentoDoCalendario(dados, agora) : null;
}

/**
 * Os bimestres já acabaram: não há mais aulas no ano, então avisos de "ainda pode faltar" não servem.
 * `null` enquanto o calendário carrega (no SIGAA de verdade isso demora): quem usa não deve afirmar
 * nada nesse meio-tempo. Se o calendário não abrir, considera que as aulas continuam.
 */
export function useAulasDoAnoAcabaram(): boolean | null {
  const { dados, erro } = useDados<CalendarioAcademico>('/calendario');
  const agora = useAgora();
  if (!dados) return erro ? false : null;
  const m = momentoDoCalendario(dados, agora);
  return m.tipo === 'fechamento' || m.tipo === 'encerrado';
}

const emDias = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);

/** Uma frase curta para a linha da data no Início ("4º bimestre termina em 3 dias"). */
export function fraseDoMomento(m: MomentoCalendario): string {
  if (m.tipo === 'etapa') return `${m.etapa.nome.replace(/^\w/, (c) => c.toUpperCase())} termina ${emDias(m.diasParaFim)}`;
  if (m.tipo === 'fechamento') return m.diasParaFim === 0 ? 'Último dia do ano letivo' : `Bimestres encerrados · o ano letivo termina ${emDias(m.diasParaFim)}`;
  if (m.tipo === 'encerrado') return 'Ano letivo encerrado';
  return `${m.tipo === 'pausa' ? 'Recesso' : 'Férias'} · ${m.proxima.nome} começa ${emDias(m.diasParaInicio)}`;
}
