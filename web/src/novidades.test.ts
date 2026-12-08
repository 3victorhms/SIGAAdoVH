import { describe, expect, it } from 'vitest';
import type { Atividade, RespostaNotas, Turma } from 'compartilhado';
import { calcularNovidades, tirarFoto } from './novidades';

const turmas = [{ id: '1', nome: 'Química' }] as Turma[];
const notas = (valor: number | null): RespostaNotas => ({
  periodo: '2026',
  periodoAtual: '2026',
  anos: ['2026'],
  turmasDoAno: turmas,
  cargaHorariaEm: null,
  turmas: [{ turmaId: '1', situacao: null, faltas: { ok: true, dados: 0 }, notas: { ok: true, dados: [{ nome: '4º Bimestre', valor, notas: [] }] } }]
});
const atividade: Atividade = { tipo: 'tarefa', titulo: 'Lista 3', turmaNome: 'Química', turmaId: '1', data: '2026-12-10T00:00:00Z', concluida: false };

describe('novidades', () => {
  it('no primeiro acesso não mostra nada (ainda não há o que comparar)', () => {
    expect(calcularNovidades(null, notas(18), [atividade], turmas)).toEqual([]);
  });

  it('mostra nota que saiu depois do último acesso', () => {
    const foto = tirarFoto(notas(null), [atividade], null);
    const lista = calcularNovidades(foto, notas(18), [atividade], turmas);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ tipo: 'nota', titulo: 'Química', detalhe: '4º Bimestre: 18' });
  });

  it('mostra nota alterada e atividade nova; depois de marcar como visto, some', () => {
    const foto = tirarFoto(notas(15), [], null);
    const lista = calcularNovidades(foto, notas(18), [atividade], turmas);
    expect(lista.map((n) => n.tipo).sort()).toEqual(['atividade', 'nota']);
    const vista = tirarFoto(notas(18), [atividade], foto);
    expect(calcularNovidades(vista, notas(18), [atividade], turmas)).toEqual([]);
  });
});
