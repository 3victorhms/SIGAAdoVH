import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Turma } from 'compartilhado';
import { aplicarQuadro, combina } from './casar.js';
import { escolherPdf } from './baixar.js';
import { lerQuadroPdf, limparSala, type Quadro } from './ler-pdf.js';

// PDF público do campus Timóteo (técnico diurno, em vigor a partir de 03/08/2026).
const PDF = new URL('../../testes/horarios-diurno-2026-08.pdf', import.meta.url);
let quadro: Quadro;
beforeAll(async () => {
  quadro = await lerQuadroPdf(new Uint8Array(readFileSync(PDF)));
});

const pagina = (nome: string) => quadro.paginas.find((p) => p.turma === nome)!;
const resumo = (nome: string) => pagina(nome).aulas.map((a) => `${a.dia}${a.codigos.join('')} ${a.sigla}${a.grupo ? `[${a.grupo}]` : ''}`);

describe('leitura do PDF de horários', () => {
  it('acha as 9 turmas e a data de vigência', () => {
    expect(quadro.vigencia).toBe('2026-08-03');
    expect(quadro.paginas.map((p) => p.turma)).toEqual(['DSD1', 'DSD2', 'DSD3', 'EdiD1', 'EdiD2', 'EdiD3', 'QuiD1', 'QuiD2', 'QuiD3']);
  });

  it('DSD3: turma dividida em G1/G2 e em T1/T2/T3, com sala e professor', () => {
    expect(resumo('DSD3')).toEqual([
      '2M1M2 DBF[G1]',
      '2M3M4 Red',
      '2M5M6 Socio',
      '2T2T3 Emp',
      '2T4T5 DBF[G2]',
      '3M1M2 SIdHeS[G1]',
      '3M1M2 IHS II[G2]',
      '3M3M4 IHS II[G1]',
      '3M3M4 SIdHeS[G2]',
      '3M5M6 Hist',
      '4M1M2 Ing',
      '4M3M4 Qui',
      '4M5M6 Mat',
      '5M3M4 Fis',
      '5M5M6 Socio',
      '6M1M2 LP',
      '6M3M4 PP[T1]',
      '6M3M4 PP[T2]',
      '6M3M4 PP[T3]'
    ]);
    const dbf = pagina('DSD3').aulas.find((a) => a.sigla === 'DBF' && a.grupo === 'G2')!;
    expect(dbf).toMatchObject({ professor: 'Odilon', sala: 'Sala 23 · ENGSOFT' });
    expect(pagina('DSD3').aulas.find((a) => a.grupo === 'T3')).toMatchObject({ professor: 'Marcelo Balbino', sala: 'Sala 47 · INF I' });
  });

  it('aulas de um horário só e cartões de três horários', () => {
    expect(resumo('QuiD2')).toContain('6M3 Geo');
    expect(resumo('QuiD2')).toContain('6M4 Mat');
    expect(resumo('QuiD2')).toContain('3T3 Fis');
    expect(resumo('QuiD3')).toContain('4M1M2M3 LQAI[G2]');
    expect(resumo('QuiD3')).toContain('4M2M3 LQAQ[G1]');
  });

  it('não confunde a sigla "Qui" (Química) com a quinta-feira', () => {
    expect(resumo('DSD3').filter((a) => a.startsWith('5'))).toEqual(['5M3M4 Fis', '5M5M6 Socio']);
  });

  it('arruma o texto da sala', () => {
    expect(limparSala('B - SALA 28 - LAB QA')).toBe('Sala 28 · Lab QA');
    expect(limparSala('QUADRA,B - SALA 33')).toBe('Quadra · Sala 33');
    expect(limparSala('B - SALA 40 - INF III B - SALA 17')).toBe('Sala 40 · INF III · Sala 17');
  });
});

describe('siglas do quadro × nomes do SIGAA', () => {
  it.each([
    ['DBF', 'Desenvolvimento Baseado em Frameworks', 3],
    ['SIdHeS', 'Sistemas Integrados de Hardware e Software', 3],
    ['IHS II', 'Infraestrutura de Hardware e Software II', 3],
    ['L-FQ', 'Laboratório de Físico-Química', 3],
    ['PP', 'Projeto Prático', 3],
    ['LP', 'Língua Portuguesa — 3ª série', 3],
    ['Socio', 'Sociologia', 2.5],
    ['Qui', 'Química — 3ª série', 2.5],
    ['Ing', 'Língua Estrangeira: Inglês — 3ª série', 1.5],
    ['IHS II', 'Infraestrutura de Hardware e Software I', 0],
    ['DBF', 'Sociologia', 0]
  ])('%s × %s', (sigla, nome, nota) => {
    expect(combina(sigla, nome)).toBe(nota);
  });

  it('"Qui" prefere Química a Química Orgânica', () => {
    expect(combina('Qui', 'Química')).toBeGreaterThan(combina('Qui', 'Química Orgânica'));
  });
});

const t = (id: string, codigo: string, nome: string, numeroTurma: string, horario: string, area: 'tecnica' | 'geral'): Turma => ({
  id,
  codigo,
  nome,
  numeroTurma,
  area,
  cargaHoraria: 80,
  periodo: '2026',
  horarioOriginal: horario,
  faixas: [{ dia: 2, codigos: ['M1', 'M2'], inicio: '07:00', fim: '08:40' }]
});

// As 13 turmas do 3º ano de DS, como vêm do SIGAA (com o horário errado de DBF e Empreendedorismo).
const ds3 = (): Turma[] => [
  t('1', '7DSIS.008', 'Desenvolvimento Baseado em Frameworks', '02', '2M12', 'tecnica'),
  t('2', '7DSIS.011', 'Empreendedorismo', '01', '2T12', 'tecnica'),
  t('3', '7FG.124', 'Física — 3ª série', '01', '5M34', 'geral'),
  t('4', '7FG.132', 'História', '01', '3M56', 'geral'),
  t('5', '7DSIS.009', 'Infraestrutura de Hardware e Software II', '02', '3M12', 'tecnica'),
  t('6', '7FG.138', 'Língua Estrangeira: Inglês — 3ª série', '01', '4M12', 'geral'),
  t('7', '7FG.113', 'Língua Portuguesa — 3ª série', '01', '6M12', 'geral'),
  t('8', '7FG.119', 'Matemática — 3ª série', '01', '4M56', 'geral'),
  t('9', '7DSIS.012', 'Projeto Prático', '01', '6M34', 'tecnica'),
  t('10', '7FG.127', 'Química — 3ª série', '01', '4M34', 'geral'),
  t('11', '7FG.116', 'Redação', '01', '2M34', 'geral'),
  t('12', '7DSIS.010', 'Sistemas Integrados de Hardware e Software', '02', '3M34', 'tecnica'),
  t('13', '7FG.135', 'Sociologia', '01', '25M56', 'geral')
];

describe('aplicar o quadro às turmas do aluno', () => {
  const hoje = new Date(2026, 8, 10);
  const horario = (turmas: Turma[], id: string) =>
    turmas.find((x) => x.id === id)!.faixas.map((f) => `${f.dia}${f.codigos.join('')} ${f.inicio}–${f.fim}${f.sala ? ` ${f.sala}` : ''}`);

  it('acha a página DSD3 e corrige DBF (G2) e Empreendedorismo', () => {
    const r = aplicarQuadro(ds3(), quadro, hoje);
    expect(r.every((x) => x.fonteHorario === 'campus' && x.quadro === 'DSD3')).toBe(true);
    expect(horario(r, '1')).toEqual(['2T4T5 15:45–17:25 Sala 23 · ENGSOFT']);
    expect(horario(r, '2')).toEqual(['2T2T3 13:50–15:30 Sala 34']);
    expect(horario(r, '5')).toEqual(['3M1M2 07:00–08:40 Sala 20 · INF IV']);
    expect(horario(r, '12')).toEqual(['3M3M4 08:55–10:35 Sala 47 · INF I']);
    expect(horario(r, '9')).toEqual(['6M3M4 08:55–10:35 Sala 40 · INF III']);
    expect(horario(r, '13')).toEqual(['2M5M6 10:50–12:30 Sala 34', '5M5M6 10:50–12:30 Sala 34']);
    expect(horario(r, '6')).toEqual(['4M1M2 07:00–08:40 Sala 34']);
  });

  it('um aluno do G1 fica com as aulas do G1', () => {
    const turmas = ds3().map((x) => (x.area === 'tecnica' && x.numeroTurma === '02' ? { ...x, numeroTurma: '01' } : x));
    const r = aplicarQuadro(turmas, quadro, hoje);
    expect(horario(r, '1')).toEqual(['2M1M2 07:00–08:40 Sala 23 · ENGSOFT']);
  });

  it('não usa o quadro antes da vigência, em outro ano ou sem turmas que casem', () => {
    expect(aplicarQuadro(ds3(), quadro, new Date(2026, 6, 20))[0]!.fonteHorario).toBeUndefined();
    expect(
      aplicarQuadro(
        ds3().map((x) => ({ ...x, periodo: '2027' })),
        quadro,
        new Date(2027, 2, 1)
      )[0]!.fonteHorario
    ).toBeUndefined();
    const outras = [t('1', 'X', 'Alquimia', '01', '2M12', 'geral'), t('2', 'Y', 'Astrologia', '01', '3M12', 'geral')];
    expect(aplicarQuadro(outras, quadro, hoje)).toEqual(outras);
  });
});

describe('achar o PDF na página de horários', () => {
  it('pega o diurno mais recente', () => {
    const html = `
      <a href="/wp-content/uploads/sites/10/2026/02/diurno.pdf">Técnico diurno (1º sem.)</a>
      <a href="https://www.timoteo.cefetmg.br/wp-content/uploads/sites/10/2026/08/diurno-1.pdf">Técnico diurno</a>
      <a href="/wp-content/uploads/sites/10/2026/08/noturno.pdf">Noturno</a>
      <a href="/wp-content/uploads/sites/10/2026/09/graduacao-diurno.pdf">Graduação</a>`;
    expect(escolherPdf(html, 'https://www.timoteo.cefetmg.br/horarios/')).toBe(
      'https://www.timoteo.cefetmg.br/wp-content/uploads/sites/10/2026/08/diurno-1.pdf'
    );
    expect(escolherPdf('<p>nada</p>', 'https://x/')).toBeNull();
  });
});
