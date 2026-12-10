import { describe, expect, it } from 'vitest';
import type { EstruturaCurricular, Turma } from 'compartilhado';
import { calcularProgresso, nomeComparavel } from './progresso';

const estrutura: EstruturaCurricular = {
  codigo: '1',
  curso: 'Técnico',
  turno: null,
  anos: [
    {
      ano: 1,
      disciplinas: [
        { codigo: 'A1', nome: 'Química — 1ª série', cargaHoraria: 80 },
        { codigo: 'A2', nome: 'Artes', cargaHoraria: 80 }
      ]
    },
    { ano: 2, disciplinas: [{ codigo: 'B1', nome: 'Física — 2ª série', cargaHoraria: 80 }] },
    { ano: 3, disciplinas: [{ codigo: 'C1', nome: 'Projeto', cargaHoraria: 80 }] }
  ]
};
const turma = (id: string, codigo: string, nome: string, periodo: string) => ({ id, codigo, nome, periodo }) as Turma;

describe('progresso no curso', () => {
  it('liga pelo código, ou pelo nome quando o código mudou, e marca o ano atual como em curso', () => {
    const turmas = [
      turma('1', 'A1', 'Química', '2024'),
      turma('2', 'X9', 'ARTES', '2024'),
      turma('3', 'B1', 'Física', '2025'),
      turma('4', 'C1', 'Projeto', '2026')
    ];
    const p = calcularProgresso(estrutura, turmas, '2026', {});
    expect(p.anos.map((a) => a.selo)).toEqual(['Cursado', 'Cursado', 'Em curso']);
    expect(p.anos[0]!.materias.map((m) => m.estado)).toEqual(['cursada', 'cursada']);
    expect(p).toMatchObject({ total: 4, feitas: 3, cursando: 1, semConferir: 3 });
  });

  it('usa a situação final conferida e a turma mais recente de quem refez a disciplina', () => {
    const turmas = [turma('1', 'A1', 'Química', '2024'), turma('2', 'A2', 'Artes', '2024'), turma('5', 'A2', 'Artes', '2025')];
    const p = calcularProgresso(estrutura, turmas, '2026', { '1': 'APR', '2': 'REP', '5': 'APR' });
    expect(p.anos[0]!.selo).toBe('Concluído');
    expect(p.anos[0]!.materias[1]).toMatchObject({ estado: 'aprovada', periodo: '2025' });
    expect(p.anos[1]!.selo).toBe('A cursar');
    expect(p.reprovadas).toBe(0);
  });

  it('reprovação deixa o ano com pendência', () => {
    const p = calcularProgresso(estrutura, [turma('1', 'A1', 'Química', '2024'), turma('2', 'A2', 'Artes', '2024')], '2026', { '1': 'REP', '2': 'APR' });
    expect(p.anos[0]!.selo).toBe('Com pendência');
    expect(p.feitas).toBe(1);
  });

  it('compara nomes sem acento, caixa ou travessão', () => {
    expect(nomeComparavel('Química — 1ª série')).toBe(nomeComparavel('QUÍMICA - 1ª SÉRIE'));
  });
});
