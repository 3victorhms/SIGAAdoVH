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

/** Dia com aula ou não, pelo calendário (bimestres e feriados/recessos marcados nele). */
export type DiaLetivo =
  | { aula: true }
  | {
      aula: false;
      /** feriado: só este dia; pausa: entre bimestres; antes/fim: antes do 1º ou depois do último bimestre. */
      tipo: 'feriado' | 'pausa' | 'antes' | 'fim';
      /** Frase pronta, como "O 4º bimestre terminou em 04/12." */
      motivo: string;
      /** Quando as aulas voltam (AAAA-MM-DD), se o calendário disser. */
      volta: string | null;
    };

const SEM_AULA = /feriado|recesso|f[ée]rias|ponto facultativo|sem aula|suspens/i;
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const minusculo = (nome: string) => nome.toLocaleLowerCase('pt-BR');

/**
 * Se há aula na data, pelo calendário: fora dos bimestres (antes do 1º, entre dois, depois do último)
 * ou num feriado/recesso marcado no calendário, não há. Sem bimestres com datas, não dá para saber:
 * considera que há aula (quem chama mostra o horário normal).
 */
export function diaLetivo(c: CalendarioAcademico, data: Date): DiaLetivo {
  const dia = hojeIso(data);
  const etapas = c.etapas.filter((e) => e.inicio && e.fim).sort((a, b) => a.inicio!.localeCompare(b.inicio!));
  if (etapas.length === 0) return { aula: true };
  const evento = c.etapas.flatMap((e) => e.eventos).find((e) => e.data === dia && SEM_AULA.test(e.nome));
  const periodo = c.periodos.find((p) => p.inicio <= dia && p.fim >= dia && SEM_AULA.test(p.nome) && !/letivo/i.test(p.nome));
  const dentro = etapas.find((e) => dia >= e.inicio! && dia <= e.fim!);
  if (dentro) {
    if (evento) return { aula: false, tipo: 'feriado', motivo: `${evento.nome}.`, volta: null };
    if (periodo) return { aula: false, tipo: 'pausa', motivo: `${periodo.nome}.`, volta: periodo.fim };
    return { aula: true };
  }
  const proxima = etapas.find((e) => e.inicio! > dia);
  const anterior = [...etapas].reverse().find((e) => e.fim! < dia);
  if (!anterior) return { aula: false, tipo: 'antes', motivo: `O ano letivo começa em ${ddmm(proxima!.inicio!)}.`, volta: proxima!.inicio };
  if (proxima)
    return {
      aula: false,
      tipo: 'pausa',
      motivo: `Recesso: o ${minusculo(anterior.nome)} terminou em ${ddmm(anterior.fim!)} e o ${minusculo(proxima.nome)} começa em ${ddmm(proxima.inicio!)}.`,
      volta: proxima.inicio
    };
  return { aula: false, tipo: 'fim', motivo: `O ${minusculo(anterior.nome)} terminou em ${ddmm(anterior.fim!)}.`, volta: null };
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
