import type { DiaSigaa, Faixa, Turma } from './tipos.js';

/**
 * Horário de cada código do SIGAA no CEFET-MG, campus Timóteo.
 * Aulas de 50 minutos, com intervalos de 15 minutos entre M2/M3, M4/M5 e T2/T3.
 *
 * Conferir com a coordenação se mudar o turno; os códigos da noite (N) ainda não estão aqui
 * e aparecem só com o código.
 */
export const HORARIOS_TIMOTEO: Record<string, [string, string]> = {
  M1: ['07:00', '07:50'],
  M2: ['07:50', '08:40'],
  M3: ['08:55', '09:45'],
  M4: ['09:45', '10:35'],
  M5: ['10:50', '11:40'],
  M6: ['11:40', '12:30'],
  // 12:30–13:50 é almoço no diurno; T1 só aparece se alguma turma usar.
  T1: ['13:00', '13:50'],
  T2: ['13:50', '14:40'],
  // Intervalo de 15 min depois de cada par de aulas (M2, M4 e T3). O PDF do campus imprime
  // T3 como 14:55–15:45, mas na prática T2 e T3 são seguidas e o intervalo vem antes de T4.
  T3: ['14:40', '15:30'],
  T4: ['15:45', '16:35'],
  T5: ['16:35', '17:25'],
  T6: ['17:25', '18:15'],
  // Noite (técnico noturno e graduação): intervalo de 15 min depois de N2.
  N1: ['18:10', '19:00'],
  N2: ['19:00', '19:50'],
  N3: ['20:05', '20:55'],
  N4: ['20:55', '21:45'],
  N5: ['21:45', '22:35']
};

/** Tabela de horários: código → [início, fim] ("HH:MM"). */
export type TabelaHorarios = Record<string, [string, string]>;

export const NOME_DIA: Record<DiaSigaa, string> = {
  2: 'Segunda',
  3: 'Terça',
  4: 'Quarta',
  5: 'Quinta',
  6: 'Sexta',
  7: 'Sábado'
};

export const SIGLA_DIA: Record<DiaSigaa, string> = { 2: 'Seg', 3: 'Ter', 4: 'Qua', 5: 'Qui', 6: 'Sex', 7: 'Sáb' };

const ORDEM_TURNO: Record<string, number> = { M: 0, T: 1, N: 2 };

/**
 * Lê a coluna "Horário" do SIGAA, no formato padrão "dias + turno + aulas":
 * "2T23" = segunda, aulas T2 e T3; "35M12" = terça e quinta, M1 e M2.
 * Vários blocos podem vir separados por espaço; períodos entre parênteses são ignorados.
 */
export function lerHorario(texto: string, hoje: Date = new Date(), tabela = HORARIOS_TIMOTEO): Faixa[] {
  const limpo = trechoValido(texto, hoje)
    .replace(/\([^)]*\)/g, ' ')
    .toUpperCase();
  const blocos = limpo.match(/[2-7]+[MTN][1-9]+/g) ?? [];
  const porDia = new Map<DiaSigaa, Set<string>>();

  for (const bloco of blocos) {
    const [, dias = '', turno = '', aulas = ''] = bloco.match(/^([2-7]+)([MTN])([1-9]+)$/) ?? [];
    for (const d of dias) {
      const dia = Number(d) as DiaSigaa;
      const conjunto = porDia.get(dia) ?? new Set<string>();
      for (const a of aulas) conjunto.add(turno + a);
      porDia.set(dia, conjunto);
    }
  }

  const faixas: Faixa[] = [];
  for (const [dia, conjunto] of [...porDia.entries()].sort((a, b) => a[0] - b[0])) {
    const codigos = [...conjunto].sort(compararCodigos);
    // Junta códigos seguidos do mesmo turno (T2, T3 → uma faixa); separa se pular (M1, M3).
    let atual: string[] = [];
    const fechar = () => {
      if (atual.length === 0) return;
      const primeiro = tabela[atual[0]!];
      const ultimo = tabela[atual[atual.length - 1]!];
      faixas.push({ dia, codigos: atual, inicio: primeiro ? primeiro[0] : null, fim: ultimo ? ultimo[1] : null });
      atual = [];
    };
    for (const codigo of codigos) {
      const anterior = atual[atual.length - 1];
      if (anterior && !seguidos(anterior, codigo)) fechar();
      atual.push(codigo);
    }
    fechar();
  }
  return faixas;
}

interface Trecho {
  codigos: string;
  inicio: number;
  fim: number;
}

/**
 * O SIGAA pode listar o horário por períodos do ano, quando ele muda no meio do ano:
 * "4M56 (23/02/2026 - 15/08/2026), 2M12 (16/08/2026 - 04/12/2026)".
 * Vale o período de hoje; nas férias entre dois períodos, o próximo; depois do fim, o último;
 * antes do começo, o primeiro. Sem datas, vale o texto todo.
 */
function trechoValido(texto: string, hoje: Date): string {
  return escolherTrecho(texto, hoje)?.codigos ?? texto;
}

function escolherTrecho(texto: string, hoje: Date): Trecho | null {
  const trechos: Trecho[] = [];
  const regex = /([^()]*?)\(\s*(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2})\/(\d{2})\/(\d{4})\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(texto)) !== null) {
    trechos.push({
      codigos: m[1]!.replace(/^[\s,;]+/, ''),
      inicio: Date.UTC(Number(m[4]), Number(m[3]) - 1, Number(m[2])),
      fim: Date.UTC(Number(m[7]), Number(m[6]) - 1, Number(m[5]))
    });
  }
  if (trechos.length === 0) return null;
  const dia = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const ordenados = [...trechos].sort((a, b) => a.inicio - b.inicio);
  return ordenados.find((t) => t.inicio <= dia && dia <= t.fim) ?? ordenados.find((t) => t.inicio > dia) ?? ordenados[ordenados.length - 1]!;
}

/** Datas (AAAA-MM-DD) do período do horário que vale hoje, quando o SIGAA informa ("(03/08/2026 - 04/12/2026)"). */
export function periodoDoHorario(texto: string, hoje: Date = new Date()): { inicio: string; fim: string } | null {
  const t = escolherTrecho(texto, hoje);
  if (!t) return null;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { inicio: iso(t.inicio), fim: iso(t.fim) };
}

function compararCodigos(a: string, b: string): number {
  return (ORDEM_TURNO[a[0]!] ?? 9) - (ORDEM_TURNO[b[0]!] ?? 9) || Number(a.slice(1)) - Number(b.slice(1));
}

function seguidos(a: string, b: string): boolean {
  return a[0] === b[0] && Number(b.slice(1)) === Number(a.slice(1)) + 1;
}

/** "M1–M2" ou "T4–T5" para mostrar ao lado do horário. */
export function rotuloCodigos(faixa: Faixa): string {
  const c = faixa.codigos;
  return c.length === 1 ? c[0]! : `${c[0]}–${c[c.length - 1]}`;
}

/** "13:50–15:45", ou os códigos se o horário não for conhecido. */
export function rotuloHorario(faixa: Faixa): string {
  if (!faixa.inicio || !faixa.fim) return rotuloCodigos(faixa);
  return `${tirarZero(faixa.inicio)}–${tirarZero(faixa.fim)}`;
}

export function tirarZero(hora: string): string {
  return hora.replace(/^0/, '');
}

// ---------- "agora" e "próxima aula"

export interface AulaNoDia {
  turma: Turma;
  faixa: Faixa;
}

/** Dia do SIGAA (2 = segunda) a partir de uma data local. Domingo vira null. */
export function diaSigaa(data: Date): DiaSigaa | null {
  const d = data.getDay(); // 0 = domingo
  return d === 0 ? null : ((d + 1) as DiaSigaa);
}

function minutos(hora: string): number {
  const [h = '0', m = '0'] = hora.split(':');
  return Number(h) * 60 + Number(m);
}

export function aulasDoDia(turmas: Turma[], dia: DiaSigaa): AulaNoDia[] {
  const lista: AulaNoDia[] = [];
  for (const turma of turmas) {
    for (const faixa of turma.faixas) if (faixa.dia === dia) lista.push({ turma, faixa });
  }
  return lista.sort((a, b) => compararCodigos(a.faixa.codigos[0]!, b.faixa.codigos[0]!));
}

export type EstadoAula = 'concluida' | 'agora' | 'futura';

export function estadoDaAula(faixa: Faixa, agora: Date): EstadoAula {
  if (!faixa.inicio || !faixa.fim) return 'futura';
  const m = agora.getHours() * 60 + agora.getMinutes();
  if (m >= minutos(faixa.fim)) return 'concluida';
  if (m >= minutos(faixa.inicio)) return 'agora';
  return 'futura';
}

export interface Agora {
  aula: AulaNoDia;
  /** Se está no intervalo entre duas aulas da faixa, a hora em que volta. */
  voltaAs: string | null;
}

export interface Proxima {
  aula: AulaNoDia;
  /** 0 = hoje, 1 = amanhã… */
  emDias: number;
}

export function situacaoAgora(turmas: Turma[], agora: Date, tabela: TabelaHorarios = HORARIOS_TIMOTEO): { agora: Agora | null; proxima: Proxima | null } {
  const hoje = diaSigaa(agora);
  const m = agora.getHours() * 60 + agora.getMinutes();
  let atual: Agora | null = null;

  if (hoje) {
    for (const aula of aulasDoDia(turmas, hoje)) {
      if (estadoDaAula(aula.faixa, agora) !== 'agora') continue;
      let voltaAs: string | null = null;
      const emAula = aula.faixa.codigos.some((c) => {
        const h = tabela[c];
        return h && m >= minutos(h[0]) && m < minutos(h[1]);
      });
      if (!emAula) {
        const seguinte = aula.faixa.codigos.map((c) => tabela[c]).find((h) => h && minutos(h[0]) > m);
        voltaAs = seguinte ? seguinte[0] : null;
      }
      atual = { aula, voltaAs };
      break;
    }
  }

  // Próxima: a primeira aula que ainda não começou, procurando até uma semana à frente.
  for (let emDias = 0; emDias < 8; emDias++) {
    const data = new Date(agora);
    data.setDate(agora.getDate() + emDias);
    const dia = diaSigaa(data);
    if (!dia) continue;
    for (const aula of aulasDoDia(turmas, dia)) {
      if (!aula.faixa.inicio) continue;
      if (emDias === 0 && minutos(aula.faixa.inicio) <= m) continue;
      return { agora: atual, proxima: { aula, emDias } };
    }
  }
  return { agora: atual, proxima: null };
}
