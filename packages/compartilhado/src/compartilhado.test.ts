import { describe, expect, it } from 'vitest';
import { diaLetivo, momentoDoCalendario, proximasDatas } from './calendario.js';
import { lerHorario, rotuloHorario, situacaoAgora, aulasDoDia, estadoDaAula } from './horario.js';
import { simular, resumirFaltas, separarNotas, entradaDoBimestre, fracaoDoAnoLetivo } from './notas.js';
import { formatarNome, iniciais, rotuloGrupo, primeiroNome } from './nomes.js';
import type { CalendarioAcademico, Turma } from './tipos.js';

function turma(nome: string, horario: string): Turma {
  return {
    id: nome,
    codigo: 'X',
    nome,
    numeroTurma: null,
    area: 'geral',
    cargaHoraria: 80,
    periodo: '2026',
    horarioOriginal: horario,
    faixas: lerHorario(horario)
  };
}

describe('lerHorario', () => {
  it('junta aulas seguidas e calcula a faixa', () => {
    const f = lerHorario('2T23');
    expect(f).toEqual([{ dia: 2, codigos: ['T2', 'T3'], inicio: '13:50', fim: '15:30' }]);
    expect(rotuloHorario(f[0]!)).toBe('13:50–15:30');
  });
  it('aceita vários dias, vários blocos e período entre parênteses', () => {
    const f = lerHorario('35M12 6T45 (03/08/2026 - 18/12/2026)');
    expect(f.map((x) => [x.dia, x.codigos.join('')])).toEqual([
      [3, 'M1M2'],
      [5, 'M1M2'],
      [6, 'T4T5']
    ]);
  });
  it('separa aulas que não são seguidas', () => {
    expect(lerHorario('2M13').map((x) => x.codigos)).toEqual([['M1'], ['M3']]);
  });
  it('não quebra com texto vazio ou formato desconhecido', () => {
    expect(lerHorario('')).toEqual([]);
    expect(lerHorario('A definir')).toEqual([]);
  });
  it('códigos sem horário conhecido ficam sem hora', () => {
    expect(lerHorario('2N89')[0]).toMatchObject({ inicio: null, fim: null });
    expect(lerHorario('3N34')[0]).toMatchObject({ inicio: '20:05', fim: '21:45' });
  });
});

describe('situacaoAgora', () => {
  const turmas = [turma('Empreendedorismo', '2T23'), turma('DBF', '2T45'), turma('Redação', '2M34'), turma('IHS', '3M12')];
  // 7/12/2026 é uma segunda-feira
  it('detecta o intervalo no meio de uma aula que atravessa o recreio', () => {
    const s = situacaoAgora([turma('Química', '3M23')], new Date(2026, 11, 8, 8, 46));
    expect(s.agora?.aula.turma.nome).toBe('Química');
    expect(s.agora?.voltaAs).toBe('08:55');
  });
  it('entre duas aulas (no intervalo de 15 min), mostra a próxima do dia', () => {
    const s = situacaoAgora(turmas, new Date(2026, 11, 7, 15, 35));
    expect(s.agora).toBeNull();
    expect(s.proxima).toMatchObject({ emDias: 0 });
    expect(s.proxima?.aula.turma.nome).toBe('DBF');
  });
  it('durante a aula não há intervalo', () => {
    expect(situacaoAgora(turmas, new Date(2026, 11, 7, 14, 46)).agora?.voltaAs).toBeNull();
  });
  it('depois da última aula, a próxima é no dia seguinte', () => {
    const s = situacaoAgora(turmas, new Date(2026, 11, 7, 18, 0));
    expect(s.agora).toBeNull();
    expect(s.proxima?.aula.turma.nome).toBe('IHS');
    expect(s.proxima?.emDias).toBe(1);
  });
  it('ordena as aulas do dia e marca o estado', () => {
    const dia = aulasDoDia(turmas, 2);
    expect(dia.map((a) => a.turma.nome)).toEqual(['Redação', 'Empreendedorismo', 'DBF']);
    expect(estadoDaAula(dia[0]!.faixa, new Date(2026, 11, 7, 14, 46))).toBe('concluida');
    expect(estadoDaAula(dia[1]!.faixa, new Date(2026, 11, 7, 15, 31))).toBe('concluida');
  });
});

describe('simular', () => {
  it('calcula quanto falta com 20/30/20/30 e média 60', () => {
    const s = simular([15, 20, null, null]);
    expect(s.garantidos).toBe(35);
    expect(s.falta).toBe(25);
    expect(s.emAberto).toBe(50);
    expect(s.aproveitamentoNecessario).toBe(0.5);
    expect(s.situacao).toBe('possivel');
  });
  it('aprovado quando já passou de 60', () => {
    expect(simular([20, 30, 12, null]).situacao).toBe('aprovado');
  });
  it('impossível quando o que falta é maior que o que resta', () => {
    expect(simular([2, 3, 2, null]).situacao).toBe('impossivel');
  });
  it('reprovado quando não há mais bimestres e não chegou a 60', () => {
    expect(simular([10, 15, 10, 15]).situacao).toBe('reprovado');
  });
  it('conta o que já foi lançado no bimestre em andamento', () => {
    // precisa de 12, mas 10 dos 30 pontos do 4º já foram lançados (tirou 0): restam 20
    const a = simular([13, 19, 16, { obtido: 0, lancado: 10 }]);
    expect(a).toMatchObject({ garantidos: 48, falta: 12, emAberto: 20 });
    // precisa de 13 sem nada lançado: restam 30
    const b = simular([13, 22, 12, null]);
    expect(b).toMatchObject({ falta: 13, emAberto: 30 });
    expect(a.aproveitamentoNecessario!).toBeGreaterThan(b.aproveitamentoNecessario!);
  });
  it('lê o bimestre em andamento a partir das avaliações', () => {
    const g = {
      valor: null,
      notas: [
        { valor: 4, maximo: 10 },
        { valor: null, maximo: 20 }
      ]
    };
    expect(entradaDoBimestre(g)).toEqual({ obtido: 4, lancado: 10 });
    expect(entradaDoBimestre({ valor: 17, notas: [] })).toBe(17);
    expect(entradaDoBimestre({ valor: null, notas: [{ valor: null, maximo: 10 }] })).toBeNull();
  });
  it('não deixa nota passar do valor do bimestre', () => {
    expect(simular([25, null, null, null]).garantidos).toBe(20);
  });
});

describe('resumirFaltas', () => {
  it('soma as faltas de todas as disciplinas e calcula 25% do ano', () => {
    const r = resumirFaltas([10, 5], [80, 40], 'aulas');
    expect(r).toMatchObject({ total: 15, aulasNoAno: 120, limite: 30, restantes: 15 });
  });
  it('converte horas-relógio em aulas de 50 minutos', () => {
    expect(resumirFaltas([0], [50], 'horas').aulasNoAno).toBe(60);
  });
  it('sem configuração ou sem carga horária, mostra só o total', () => {
    expect(resumirFaltas([3, 4], [80, 80], null)).toMatchObject({ total: 7, limite: null });
    expect(resumirFaltas([3, 4], [80, null], 'aulas')).toMatchObject({ total: 7, limite: null });
  });
});

describe('nomes', () => {
  it('formata nomes de disciplinas', () => {
    expect(formatarNome('DESENVOLVIMENTO BASEADO EM FRAMEWORKS')).toBe('Desenvolvimento Baseado em Frameworks');
    expect(formatarNome('INFRAESTRUTURA DE HARDWARE E SOFTWARE II')).toBe('Infraestrutura de Hardware e Software II');
    expect(formatarNome('LÍNGUA PORTUGUESA - 3ª SÉRIE')).toBe('Língua Portuguesa — 3ª série');
  });
  it('iniciais, primeiro nome e grupo', () => {
    expect(iniciais('Maria Clara de Souza')).toBe('MC');
    expect(primeiroNome('MARIA CLARA')).toBe('Maria');
    expect(rotuloGrupo('02')).toBe('G2');
    expect(rotuloGrupo('03', 'T')).toBe('T3');
    expect(rotuloGrupo(null)).toBeNull();
  });
});

describe('separarNotas', () => {
  it('separa bimestres (pelo número) e recuperações', () => {
    const g = (nome: string) => ({ nome });
    const r = separarNotas([g('1o. Bimestre'), g('2o. Bimestre'), g('3o. Bimestre'), g('4o. Bimestre'), g('R1'), g('R2'), g('Resultado')]);
    expect(r.bimestres.map((b) => b?.nome)).toEqual(['1o. Bimestre', '2o. Bimestre', '3o. Bimestre', '4o. Bimestre']);
    expect(r.recuperacoes.map((x) => x.nome)).toEqual(['R1', 'R2']);
  });
  it('sem "bimestre" no nome, usa a ordem', () => {
    const r = separarNotas([{ nome: 'Unidade 1' }, { nome: 'Unidade 2' }]);
    expect(r.bimestres.map((b) => b?.nome ?? null)).toEqual(['Unidade 1', 'Unidade 2', null, null]);
  });

  describe('horário que muda no meio do ano', () => {
    const dbf = '4M56 (23/02/2026 - 13/06/2026), 4M56 (14/06/2026 - 19/07/2026), 4M56 (03/08/2026 - 15/08/2026), 2M12 (16/08/2026 - 04/12/2026)';
    const resumo = (texto: string, data: Date) => lerHorario(texto, data).map((f) => `${f.dia}${f.codigos.join('')}`);

    it('usa o período de hoje', () => {
      expect(resumo(dbf, new Date(2026, 3, 10))).toEqual(['4M5M6']);
      expect(resumo(dbf, new Date(2026, 9, 5))).toEqual(['2M1M2']);
    });
    it('nas férias usa o próximo período, depois do fim usa o último', () => {
      expect(resumo(dbf, new Date(2026, 6, 25))).toEqual(['4M5M6']);
      expect(resumo(dbf, new Date(2026, 11, 8))).toEqual(['2M1M2']);
      expect(resumo(dbf, new Date(2026, 0, 10))).toEqual(['4M5M6']);
    });
    it('vários dias e vários blocos no mesmo período', () => {
      const t = '2M12 5M56 (23/02/2026 - 07/03/2026), 2M34 5M56 (08/03/2026 - 19/07/2026), 25M56 (16/08/2026 - 04/12/2026)';
      expect(resumo(t, new Date(2026, 1, 25))).toEqual(['2M1M2', '5M5M6']);
      expect(resumo(t, new Date(2026, 9, 1))).toEqual(['2M5M6', '5M5M6']);
    });
  });
});

describe('calendário acadêmico', () => {
  const etapa = (n: number, inicio: string, fim: string) => ({
    nome: `${n}º bimestre`,
    inicio,
    fim,
    eventos: [
      { nome: `Início do ${n}o. Bimestre`, data: inicio },
      { nome: `Fim do ${n}o. Bimestre`, data: fim }
    ]
  });
  const cal: CalendarioAcademico = {
    ano: '2026',
    nivel: null,
    unidade: null,
    periodos: [{ nome: 'Período Letivo', inicio: '2026-02-23', fim: '2026-12-09' }],
    etapas: [
      etapa(1, '2026-02-23', '2026-05-08'),
      etapa(2, '2026-05-11', '2026-07-17'),
      etapa(3, '2026-08-03', '2026-10-03'),
      etapa(4, '2026-10-05', '2026-12-04')
    ],
    anos: ['2026']
  };
  it('dentro de um bimestre: quantos dias faltam', () => {
    const m = momentoDoCalendario(cal, new Date(2026, 10, 30, 15));
    expect(m).toMatchObject({ tipo: 'etapa', diasParaFim: 4 });
    expect(m.tipo === 'etapa' && m.etapa.nome).toBe('4º bimestre');
  });
  it('nas férias de julho: quando volta', () => {
    expect(momentoDoCalendario(cal, new Date(2026, 6, 25))).toMatchObject({ tipo: 'pausa', diasParaInicio: 9 });
  });
  it('bimestres acabados, mas ainda no ano letivo', () => {
    expect(momentoDoCalendario(cal, new Date(2026, 11, 7))).toEqual({ tipo: 'fechamento', fim: '2026-12-09', diasParaFim: 2 });
  });
  it('depois do fim do ano', () => {
    expect(momentoDoCalendario(cal, new Date(2026, 11, 20))).toEqual({ tipo: 'encerrado', fim: '2026-12-09' });
  });
  it('próximas datas', () => {
    expect(proximasDatas(cal, new Date(2026, 11, 1)).map((d) => d.data)).toEqual(['2026-12-04', '2026-12-09']);
  });
  it('dia letivo: dentro do bimestre, recesso entre bimestres, feriado e fim do ano', () => {
    const comFeriado: CalendarioAcademico = {
      ...cal,
      etapas: cal.etapas.map((e, i) => (i === 3 ? { ...e, eventos: [...e.eventos, { nome: 'Feriado: Proclamação da República', data: '2026-11-20' }] } : e))
    };
    expect(diaLetivo(comFeriado, new Date(2026, 10, 19))).toEqual({ aula: true });
    expect(diaLetivo(comFeriado, new Date(2026, 10, 20))).toMatchObject({ aula: false, tipo: 'feriado' });
    const recesso = diaLetivo(cal, new Date(2026, 6, 25));
    expect(recesso).toMatchObject({ aula: false, tipo: 'pausa', volta: '2026-08-03' });
    const fim = diaLetivo(cal, new Date(2026, 11, 10));
    expect(fim).toMatchObject({ aula: false, tipo: 'fim', volta: null });
    expect(fim.aula ? '' : fim.motivo).toContain('04/12');
    expect(diaLetivo(cal, new Date(2026, 0, 10))).toMatchObject({ aula: false, tipo: 'antes', volta: '2026-02-23' });
    expect(diaLetivo({ ...cal, etapas: [] }, new Date(2026, 11, 10))).toEqual({ aula: true });
  });

  it('o mesmo prazo vindo de um bimestre e de um período aparece uma vez', () => {
    const comPrazo: CalendarioAcademico = {
      ...cal,
      etapas: cal.etapas.map((e, i) => (i === 3 ? { ...e, eventos: [{ nome: 'Fim do Período de Lançamento de Notas', data: '2026-12-15' }] } : e)),
      periodos: [{ nome: 'Período de Lançamento de Notas', inicio: '2026-12-01', fim: '2026-12-15' }]
    };
    const datas = proximasDatas(comPrazo, new Date(2026, 11, 10), 10).filter((d) => d.data === '2026-12-15');
    expect(datas).toHaveLength(1);
  });
});

// ---------------------------------------------------------------- agenda, salas e ajustes

import { gerarAgenda } from './agenda.js';
import { lugarDaSala } from './sala.js';
import { aplicarAjustes, validarAjustes } from './ajustes.js';
import { periodoDoHorario } from './horario.js';

describe('periodoDoHorario', () => {
  it('devolve as datas do período que vale hoje', () => {
    const t = '4M56 (23/02/2026 - 15/08/2026), 2M12 (16/08/2026 - 04/12/2026)';
    expect(periodoDoHorario(t, new Date(2026, 8, 1))).toEqual({ inicio: '2026-08-16', fim: '2026-12-04' });
    expect(periodoDoHorario('2T23', new Date(2026, 8, 1))).toBeNull();
  });
});

describe('lugarDaSala', () => {
  it('acha o bloco pelo texto da sala', () => {
    expect(lugarDaSala('Sala 23 · ENGSOFT')).toBe('B');
    expect(lugarDaSala('Bloco A · Sala 13')).toBe('A');
    expect(lugarDaSala('Quadra · Sala 33')).toBe('B');
    expect(lugarDaSala('Quadra')).toBe('quadra');
    expect(lugarDaSala('Lab min / metro')).toBeNull();
    expect(lugarDaSala(null)).toBeNull();
  });
});

describe('validarAjustes e aplicarAjustes', () => {
  it('aceita só dias e códigos válidos', () => {
    expect(validarAjustes({ 'X|2026': { faixas: [{ dia: 2, codigos: ['T4', 'T5'] }] } })).toEqual({
      'X|2026': { faixas: [{ dia: 2, codigos: ['T4', 'T5'] }] }
    });
    expect(validarAjustes({ 'X|2026': { faixas: [{ dia: 9, codigos: ['T4'] }] } })).toBeNull();
    expect(validarAjustes({ 'X|2026': { faixas: [{ dia: 2, codigos: ['<b>'] }] } })).toBeNull();
    expect(validarAjustes(undefined)).toEqual({});
  });
  it('troca o horário e mantém a sala quando o horário bate', () => {
    const t = { ...turma('DBF', '2T45'), codigo: 'X' };
    t.faixas[0]!.sala = 'Sala 47 · INF I';
    const [a] = aplicarAjustes([t], { 'X|2026': { faixas: [{ dia: 2, codigos: ['T4'] }] } });
    expect(a!.fonteHorario).toBe('manual');
    expect(a!.faixas).toEqual([{ dia: 2, codigos: ['T4'], inicio: '15:45', fim: '16:35', sala: 'Sala 47 · INF I', professor: null }]);
  });
});

describe('gerarAgenda', () => {
  const calendario: CalendarioAcademico = {
    ano: '2026',
    nivel: null,
    unidade: null,
    periodos: [{ nome: 'Recesso escolar', inicio: '2026-10-12', fim: '2026-10-16' }],
    etapas: [
      { nome: '3º bimestre', inicio: '2026-08-03', fim: '2026-10-03', eventos: [{ nome: 'Feriado — Independência', data: '2026-09-07' }] },
      { nome: '4º bimestre', inicio: '2026-10-05', fim: '2026-12-04', eventos: [] }
    ],
    anos: ['2026']
  };
  const dbf = { ...turma('Desenvolvimento Baseado em Frameworks', '2T45'), area: 'tecnica' as const, numeroTurma: '02' };
  dbf.faixas[0]!.sala = 'Sala 47 · INF I';
  const agora = new Date('2026-09-01T12:00:00Z');

  it('repete as aulas dentro de cada bimestre e pula feriados e recessos', () => {
    const { ics, eventos } = gerarAgenda(
      { turmas: [dbf], atividades: [], calendario, agora },
      { aulas: true, datas: false, atividades: false, lembreteMin: 10 }
    );
    expect(eventos).toBe(2);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART;TZID=America/Sao_Paulo:20260907T154500');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=20261004T025959Z');
    expect(ics).toContain('EXDATE;TZID=America/Sao_Paulo:20260907T154500');
    expect(ics).toContain('EXDATE;TZID=America/Sao_Paulo:20261012T154500');
    expect(ics).toContain('LOCATION:Sala 47 · INF I · CEFET-MG Timóteo');
    expect(ics).toContain('TRIGGER:-PT10M');
    expect(ics).toContain('DESCRIPTION:Turma 02\\nAulas T4\\, T5');
    // Nenhuma linha passa de 75 bytes.
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it('com o ano letivo encerrado, não põe aulas', () => {
    const { eventos } = gerarAgenda(
      { turmas: [dbf], atividades: [], calendario, agora: new Date('2026-12-09T12:00:00Z') },
      { aulas: true, datas: false, atividades: false, lembreteMin: null }
    );
    expect(eventos).toBe(0);
  });

  it('inclui prazos futuros e datas do calendário como dia inteiro', () => {
    const { ics, eventos } = gerarAgenda(
      {
        turmas: [],
        atividades: [
          { tipo: 'avaliacao', titulo: 'Prova; parte 1', turmaNome: 'Química', turmaId: '1', data: '2026-09-10T14:00:00Z', concluida: false },
          { tipo: 'tarefa', titulo: 'Antiga', turmaNome: 'Química', turmaId: '1', data: '2026-08-10T14:00:00Z', concluida: false }
        ],
        calendario,
        agora
      },
      { aulas: false, datas: true, atividades: true, lembreteMin: null }
    );
    expect(ics).toContain('SUMMARY:Avaliação: Prova\\; parte 1');
    expect(ics).toContain('DTSTART;VALUE=DATE:20260910');
    expect(ics).not.toContain('Antiga');
    expect(ics).toContain('SUMMARY:Recesso escolar');
    expect(ics).toContain('DTEND;VALUE=DATE:20261017');
    expect(ics).not.toContain('Início do 3º bimestre'); // já passou
    expect(eventos).toBeGreaterThan(3);
  });

  it('prazos com lembrete (véspera, manhã, 2 h antes) e as tarefas anotadas', () => {
    const agora = new Date('2026-09-01T12:00:00Z');
    const atividades = [{ tipo: 'tarefa' as const, titulo: 'Lista 3', turmaNome: 'Química', turmaId: '1', data: '2026-09-10T17:00:00Z', concluida: false }];
    const gerar = (lembretePrazo: 'vespera' | 'manha' | 'duas' | null) =>
      gerarAgenda(
        { turmas: [], atividades, calendario: null, agora },
        {
          aulas: false,
          datas: false,
          atividades: true,
          lembreteMin: null,
          lembretePrazo,
          minhasTarefas: [
            { titulo: 'Estudar cap. 3', data: '2026-09-05' },
            { titulo: 'Velha', data: '2026-08-01' }
          ]
        }
      ).ics;
    expect(gerar('vespera')).toContain('TRIGGER;RELATED=START:-PT5H');
    expect(gerar('manha')).toContain('TRIGGER;RELATED=START:PT7H');
    // Prazo às 14:00 em Timóteo (17:00 UTC): lembrete às 12:00 = 720 min depois da meia-noite.
    expect(gerar('duas')).toContain('TRIGGER;RELATED=START:PT720M');
    expect(gerar(null)).not.toContain('VALARM');
    expect(gerar(null)).toContain('SUMMARY:Estudar cap. 3');
    expect(gerar(null)).toContain('DTSTART;VALUE=DATE:20260905');
    expect(gerar(null)).not.toContain('Velha');
  });
});

describe('faltas pelo boletim do SIGAA', () => {
  // Caso real: 156 faltas, 16% no SIGAA, 1.122 aulas previstas na carga horária.
  const cargas = [1122];
  it('no fim do ano, o limite sai das aulas dadas (menos que as previstas)', () => {
    const r = resumirFaltas([156], cargas, 'aulas', { total: 156, percentual: 16, fracaoDoAno: 1 });
    expect(r.oficial).toBe(true);
    expect(r.percentual).toBeCloseTo(0.16);
    expect(r.aulasNoAno).toBe(945);
    expect(r.limite).toBe(236);
    expect(r.restantes).toBe(80);
  });
  it('no meio do ano, projeta as aulas dadas até o fim, sem passar das previstas', () => {
    const r = resumirFaltas([40], cargas, 'aulas', { total: 40, percentual: 8, fracaoDoAno: 0.5 });
    // 40 / 0,085 ≈ 470 dadas; ÷ 0,5 = 941 no ano
    expect(r.aulasNoAno).toBe(941);
    const cedo = resumirFaltas([10], cargas, 'aulas', { total: 10, percentual: 2, fracaoDoAno: 0.3 });
    expect(cedo.aulasNoAno).toBe(1122);
  });
  it('sem nenhuma falta, usa as previstas', () => {
    expect(resumirFaltas([0], cargas, 'aulas', { total: 0, percentual: 0, fracaoDoAno: 0.4 })).toMatchObject({ limite: 280, restantes: 280, percentual: 0 });
  });
  it('fração do ano conta só os dias dos bimestres', () => {
    const etapas = [
      { inicio: '2026-02-23', fim: '2026-05-08' },
      { inicio: '2026-05-11', fim: '2026-07-17' },
      { inicio: '2026-08-03', fim: '2026-10-03' },
      { inicio: '2026-10-05', fim: '2026-12-04' }
    ];
    expect(fracaoDoAnoLetivo(etapas, '2026-12-09')).toBe(1);
    expect(fracaoDoAnoLetivo(etapas, '2026-01-10')).toBe(0);
    expect(fracaoDoAnoLetivo(etapas, '2026-07-25')).toBeCloseTo(143 / 266, 3);
    expect(fracaoDoAnoLetivo([], '2026-07-25')).toBeNull();
  });
});
