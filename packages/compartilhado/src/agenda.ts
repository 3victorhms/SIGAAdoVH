import { periodoDoHorario } from './horario.js';
import type { Atividade, CalendarioAcademico, Turma } from './tipos.js';

/**
 * Arquivo de agenda (.ics, iCalendar) com as aulas, as datas do calendário acadêmico e os prazos.
 * O mesmo arquivo abre no Calendário do iPhone, no Google Agenda (Android e computador) e no Outlook.
 */

export interface OpcoesAgenda {
  aulas: boolean;
  datas: boolean;
  atividades: boolean;
  /** Minutos de antecedência do lembrete de cada aula; null = sem lembrete. */
  lembreteMin: number | null;
  /** Lembrete dos prazos (tarefas, provas e as tarefas anotadas pela pessoa); ausente/null = sem. */
  lembretePrazo?: LembretePrazo | null;
  /** Tarefas anotadas pela pessoa no app (ficam no aparelho e vêm junto no pedido). */
  minhasTarefas?: { titulo: string; data: string }[];
}

/** Na véspera às 19h, no dia às 7h ou 2 horas antes do prazo. */
export type LembretePrazo = 'vespera' | 'manha' | 'duas';
export const LEMBRETES_PRAZO: LembretePrazo[] = ['vespera', 'manha', 'duas'];

/**
 * Alarme de um prazo de dia inteiro: o TRIGGER conta a partir da meia-noite do dia do prazo.
 * `horaPrazo` "HH:MM" (ou "00:00" = fim do dia, conta como 23:59).
 */
function alarmeDoPrazo(l: LembretePrazo | null | undefined, horaPrazo: string, descricao: string): string[] {
  if (!l) return [];
  let gatilho: string;
  if (l === 'vespera') gatilho = '-PT5H';
  else if (l === 'manha') gatilho = 'PT7H';
  else {
    const [h, m] = (horaPrazo === '00:00' ? '23:59' : horaPrazo).split(':').map(Number);
    gatilho = `PT${Math.max(0, h! * 60 + m! - 120)}M`;
  }
  return ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${texto(descricao)}`, `TRIGGER;RELATED=START:${gatilho}`, 'END:VALARM'];
}

export interface DadosAgenda {
  turmas: Turma[];
  atividades: Atividade[];
  calendario: CalendarioAcademico | null;
  agora: Date;
}

const FUSO = 'America/Sao_Paulo';
/** O Brasil não tem horário de verão desde 2019: Timóteo é sempre UTC−3. */
const DESLOCAMENTO_H = 3;
const DIA_MS = 86_400_000;
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** Nomes do calendário acadêmico que indicam dia sem aula. */
const SEM_AULA = /feriado|recesso|f[ée]rias|ponto facultativo|sem aula|n[ãa]o haver[áa] aula|suspens[ãa]o das aulas/i;

export function gerarAgenda(d: DadosAgenda, o: OpcoesAgenda): { ics: string; eventos: number } {
  const hoje = diaEmTimoteo(d.agora);
  const carimbo = utcCompacto(d.agora);
  const eventos: string[][] = [];

  if (o.aulas) {
    const semAula = diasSemAula(d.calendario);
    const comDatas = (d.calendario?.etapas ?? []).filter((e) => e.inicio && e.fim);
    // Com o calendário, aulas só nos bimestres que ainda não acabaram (ano encerrado = nenhuma aula).
    const etapas = comDatas
      .filter((e) => e.fim! >= hoje)
      .map((e) => ({ inicio: e.inicio!, fim: e.fim! }))
      .sort((a, b) => a.inicio.localeCompare(b.inicio));

    for (const turma of d.turmas) {
      const periodo = periodoDoHorario(turma.horarioOriginal, d.agora);
      // Aulas só acontecem dentro dos bimestres; sem calendário, vale o período do horário (ou até o fim do ano).
      const base = comDatas.length ? etapas : [{ inicio: hoje, fim: periodo?.fim ?? `${hoje.slice(0, 4)}-12-31` }];
      const trechos = base
        .map((t) => ({
          inicio: maior(maior(t.inicio, hoje), periodo?.inicio ?? t.inicio),
          fim: menor(t.fim, periodo?.fim ?? t.fim)
        }))
        .filter((t) => t.inicio <= t.fim);

      for (const faixa of turma.faixas) {
        const { inicio, fim } = faixa;
        if (!inicio || !fim) continue;
        const diaSemana = faixa.dia - 1; // SIGAA: 2 = segunda; JavaScript: 1 = segunda.
        trechos.forEach((trecho, n) => {
          const primeiro = proximoDiaDaSemana(trecho.inicio, diaSemana);
          if (primeiro > trecho.fim) return;
          const pulos = datasEntre(primeiro, trecho.fim, 7).filter((data) => semAula.has(data));
          const descricao = [
            faixa.professor ? `Professor(a): ${faixa.professor}` : null,
            turma.area === 'tecnica' && turma.numeroTurma ? `Turma ${turma.numeroTurma}` : null,
            `Aulas ${faixa.codigos.join(', ')}`
          ].filter(Boolean);
          const linhas = [
            `UID:${uid('aula', `${turma.codigo}|${turma.periodo}|${faixa.dia}|${faixa.codigos.join('')}|${n}`)}`,
            `DTSTAMP:${carimbo}`,
            `DTSTART;TZID=${FUSO}:${local(primeiro, inicio)}`,
            `DTEND;TZID=${FUSO}:${local(primeiro, fim)}`,
            `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[diaSemana]};UNTIL=${fimDoDiaEmUtc(trecho.fim)}`,
            ...pulos.map((data) => `EXDATE;TZID=${FUSO}:${local(data, inicio)}`),
            `SUMMARY:${texto(turma.nome)}`,
            ...(faixa.sala ? [`LOCATION:${texto(`${faixa.sala} · CEFET-MG Timóteo`)}`] : []),
            `DESCRIPTION:${texto(descricao.join('\n'))}`,
            'CATEGORIES:Aula',
            ...(o.lembreteMin ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${texto(turma.nome)}`, `TRIGGER:-PT${o.lembreteMin}M`, 'END:VALARM'] : [])
          ];
          eventos.push(linhas);
        });
      }
    }
  }

  if (o.atividades) {
    for (const a of d.atividades) {
      if (a.concluida) continue;
      const quando = new Date(a.data);
      if (Number.isNaN(quando.getTime()) || quando < d.agora) continue;
      const dia = diaEmTimoteo(quando);
      const hora = new Date(quando.getTime() - DESLOCAMENTO_H * 3_600_000).toISOString().slice(11, 16);
      const tipo = a.tipo === 'avaliacao' ? 'Avaliação' : a.tipo === 'questionario' ? 'Questionário' : 'Tarefa';
      eventos.push([
        `UID:${uid('atividade', `${a.turmaId ?? a.turmaNome}|${a.titulo}|${a.tipo}`)}`,
        `DTSTAMP:${carimbo}`,
        ...diaInteiro(dia, dia),
        `SUMMARY:${texto(`${tipo}: ${a.titulo}`)}`,
        `DESCRIPTION:${texto(`${a.turmaNome}\nPrazo: ${hora === '00:00' ? 'fim do dia' : `até ${hora}`}`)}`,
        'CATEGORIES:Prazo',
        ...alarmeDoPrazo(o.lembretePrazo, hora, `${tipo}: ${a.titulo}`)
      ]);
    }
  }

  // Tarefas anotadas pela pessoa (data "AAAA-MM-DD"), como prazos de dia inteiro.
  for (const t of o.minhasTarefas ?? []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.data) || t.data < hoje) continue;
    eventos.push([
      `UID:${uid('minha', `${t.titulo}|${t.data}`)}`,
      `DTSTAMP:${carimbo}`,
      ...diaInteiro(t.data, t.data),
      `SUMMARY:${texto(t.titulo)}`,
      `DESCRIPTION:${texto('Tarefa anotada no SIGAA do VH')}`,
      'CATEGORIES:Prazo',
      ...alarmeDoPrazo(o.lembretePrazo, '00:00', t.titulo)
    ]);
  }

  if (o.datas && d.calendario) {
    const c = d.calendario;
    const datas: [string, string, string][] = []; // nome, início, fim
    for (const e of c.etapas) {
      if (e.inicio) datas.push([`Início do ${e.nome}`, e.inicio, e.inicio]);
      if (e.fim) datas.push([`Fim do ${e.nome}`, e.fim, e.fim]);
      for (const ev of e.eventos) datas.push([ev.nome, ev.data, ev.data]);
    }
    for (const p of c.periodos) {
      const dias = (Date.parse(p.fim) - Date.parse(p.inicio)) / DIA_MS;
      // Períodos curtos (recesso, matrícula) viram um evento de vários dias; os longos, só início e fim.
      if (dias >= 0 && dias <= 31) datas.push([p.nome, p.inicio, p.fim]);
      else {
        datas.push([`${p.nome} (início)`, p.inicio, p.inicio]);
        datas.push([`${p.nome} (fim)`, p.fim, p.fim]);
      }
    }
    const vistos = new Set<string>();
    for (const [nome, inicio, fim] of datas) {
      if (fim < hoje || !/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fim)) continue;
      const chave = `${nome}|${inicio}|${fim}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      eventos.push([
        `UID:${uid('calendario', chave)}`,
        `DTSTAMP:${carimbo}`,
        ...diaInteiro(inicio, fim),
        `SUMMARY:${texto(nome)}`,
        `DESCRIPTION:${texto(`Calendário acadêmico ${c.ano}`)}`,
        'CATEGORIES:Calendário acadêmico',
        'TRANSP:TRANSPARENT'
      ]);
    }
  }

  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SIGAA do VH//Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:SIGAA do VH',
    `X-WR-TIMEZONE:${FUSO}`,
    'BEGIN:VTIMEZONE',
    `TZID:${FUSO}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:-0300',
    'TZOFFSETTO:-0300',
    'TZNAME:-03',
    'END:STANDARD',
    'END:VTIMEZONE',
    ...eventos.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']),
    'END:VCALENDAR'
  ];
  return { ics: linhas.map(dobrar).join('\r\n') + '\r\n', eventos: eventos.length };
}

/** Datas (AAAA-MM-DD) sem aula pelo calendário acadêmico (feriados, recessos, férias). */
function diasSemAula(c: CalendarioAcademico | null): Set<string> {
  const dias = new Set<string>();
  if (!c) return dias;
  for (const e of c.etapas) for (const ev of e.eventos) if (SEM_AULA.test(ev.nome)) dias.add(ev.data);
  for (const p of c.periodos) if (SEM_AULA.test(p.nome)) for (const d of datasEntre(p.inicio, p.fim, 1)) dias.add(d);
  return dias;
}

// ---------------------------------------------------------------- datas

/** Dia (AAAA-MM-DD) em Timóteo neste instante. */
function diaEmTimoteo(instante: Date): string {
  return new Date(instante.getTime() - DESLOCAMENTO_H * 3_600_000).toISOString().slice(0, 10);
}

function somarDias(iso: string, dias: number): string {
  return new Date(Date.parse(iso) + dias * DIA_MS).toISOString().slice(0, 10);
}

function proximoDiaDaSemana(iso: string, diaSemana: number): string {
  const atual = new Date(Date.parse(iso)).getUTCDay();
  return somarDias(iso, (diaSemana - atual + 7) % 7);
}

function datasEntre(inicio: string, fim: string, passo: number): string[] {
  const lista: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !/^\d{4}-\d{2}-\d{2}$/.test(fim)) return lista;
  for (let d = inicio; d <= fim && lista.length < 400; d = somarDias(d, passo)) lista.push(d);
  return lista;
}

const maior = (a: string, b: string) => (a > b ? a : b);
const menor = (a: string, b: string) => (a < b ? a : b);

/** "2026-08-03" + "13:50" → "20260803T135000" (hora local de Timóteo). */
function local(dia: string, hora: string): string {
  return `${dia.replaceAll('-', '')}T${hora.replace(':', '')}00`;
}

/** Último instante do dia em Timóteo, em UTC (o UNTIL de uma regra com fuso precisa ser UTC). */
function fimDoDiaEmUtc(dia: string): string {
  return utcCompacto(new Date(Date.parse(dia) + DIA_MS - 1000 + DESLOCAMENTO_H * 3_600_000));
}

function utcCompacto(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function diaInteiro(inicio: string, fim: string): string[] {
  return [`DTSTART;VALUE=DATE:${inicio.replaceAll('-', '')}`, `DTEND;VALUE=DATE:${somarDias(fim, 1).replaceAll('-', '')}`];
}

// ---------------------------------------------------------------- texto

/** Escapa o texto de uma propriedade (RFC 5545, 3.3.11). */
function texto(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Quebra linhas com mais de 75 bytes (continuação começa com espaço), sem cortar um caractere ao meio. */
function dobrar(linha: string): string {
  const cod = new TextEncoder();
  if (cod.encode(linha).length <= 75) return linha;
  const partes: string[] = [];
  let atual = '';
  let bytes = 0;
  for (const ch of linha) {
    const n = cod.encode(ch).length;
    const limite = partes.length === 0 ? 75 : 74;
    if (bytes + n > limite) {
      partes.push(atual);
      atual = '';
      bytes = 0;
    }
    atual += ch;
    bytes += n;
  }
  partes.push(atual);
  return partes.join('\r\n ');
}

/** Identificador estável: importar de novo atualiza o evento em vez de duplicar (no Google Agenda). */
function uid(tipo: string, chave: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < chave.length; i++) {
    h ^= chave.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${tipo}-${h.toString(16).padStart(8, '0')}@sigaadovh`;
}
