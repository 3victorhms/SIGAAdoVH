import type { CalendarioAcademico, EtapaCalendario, EventoCalendario } from './tipos.js';

export type MomentoCalendario =
  | { tipo: 'etapa'; etapa: EtapaCalendario; diasParaFim: number; progresso: number }
  | { tipo: 'pausa'; proxima: EtapaCalendario; diasParaInicio: number }
  | { tipo: 'antes'; proxima: EtapaCalendario; diasParaInicio: number }
  | { tipo: 'fechamento'; fim: string; diasParaFim: number }
  | { tipo: 'encerrado'; fim: string | null };

const DIA = 86_400_000;
/** "2026-12-04" → meia-noite local desse dia. */
export const dataLocal = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a!, m! - 1, d!);
};
const hojeIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Em que parte do ano letivo estamos: dentro de um bimestre, nas férias entre dois, antes ou depois do ano. */
export function momentoDoCalendario(c: CalendarioAcademico, agora: Date): MomentoCalendario {
  const hoje = hojeIso(agora);
  const etapas = c.etapas.filter((e) => e.inicio && e.fim).sort((a, b) => a.inicio!.localeCompare(b.inicio!));
  const dias = (iso: string) => Math.round((dataLocal(iso).getTime() - dataLocal(hoje).getTime()) / DIA);
  for (const etapa of etapas) {
    if (hoje >= etapa.inicio! && hoje <= etapa.fim!) {
      const total = dias(etapa.fim!) - dias(etapa.inicio!) + 1;
      const passados = -dias(etapa.inicio!) + 1;
      return { tipo: 'etapa', etapa, diasParaFim: dias(etapa.fim!), progresso: Math.min(1, Math.max(0, passados / total)) };
    }
  }
  const proxima = etapas.find((e) => e.inicio! > hoje);
  if (proxima) return { tipo: proxima === etapas[0] ? 'antes' : 'pausa', proxima, diasParaInicio: dias(proxima.inicio!) };
  // Bimestres acabaram, mas o ano letivo ainda vai até o fim do lançamento de notas, recuperações etc.
  const letivo = c.periodos.find((p) => /letivo/i.test(p.nome));
  if (letivo && letivo.fim >= hoje) return { tipo: 'fechamento', fim: letivo.fim, diasParaFim: dias(letivo.fim) };
  return { tipo: 'encerrado', fim: letivo?.fim ?? etapas[etapas.length - 1]?.fim ?? null };
}

/** Próximas datas do calendário (de hoje em diante), sem repetir a mesma data e nome. */
export function proximasDatas(c: CalendarioAcademico, agora: Date, quantas = 4): (EventoCalendario & { etapa: string })[] {
  const hoje = hojeIso(agora);
  const todas = c.etapas.flatMap((e) => e.eventos.map((ev) => ({ ...ev, etapa: e.nome })));
  for (const p of c.periodos) todas.push({ nome: `Fim: ${p.nome}`, data: p.fim, etapa: '' });
  // A mesma data em vários bimestres (ex.: fim do lançamento de notas) aparece uma vez só, sem bimestre.
  const porChave = new Map<string, EventoCalendario & { etapa: string }>();
  for (const e of todas.filter((x) => x.data >= hoje).sort((a, b) => a.data.localeCompare(b.data))) {
    // "Fim: Período de Lançamento de Notas" (dos períodos) e "Fim do Período…" (dos bimestres) são a mesma data.
    const nome = e.nome
      .toLocaleLowerCase('pt-BR')
      .replace(/^fim:\s*/, 'fim do ')
      .replace(/\d+o?\.?\s*/g, '')
      .replace(/\s+/g, ' ');
    const chave = `${e.data}|${nome}`;
    const existente = porChave.get(chave);
    if (existente) existente.etapa = '';
    else porChave.set(chave, { ...e });
  }
  return [...porChave.values()].slice(0, quantas);
}
