import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Aluno } from 'compartilhado';
import { textoDoAviso } from './avisos';
import { appInstalado, carregar, definirDono, lerCopia, lerDoCache, limparDados, preencherComCopia, usarSoACopia } from './dados';
import type { Novidade } from './novidades';

const nota = (titulo: string, detalhe: string): Novidade => ({ chave: `n:${titulo}|${detalhe}`, tipo: 'nota', titulo, detalhe, turmaId: '1' });

describe('texto do aviso de nota nova', () => {
  it('uma nota: diz a matéria e a nota', () => {
    expect(textoDoAviso([nota('Química', '4º Bimestre: 18')])).toEqual({ titulo: 'Nota nova em Química', corpo: '4º Bimestre: 18' });
  });
  it('várias: conta as notas e lista as matérias (até 3)', () => {
    const t = textoDoAviso([nota('Química', 'A'), nota('Química', 'B'), nota('Física', 'C'), nota('História', 'D'), nota('Artes', 'E')]);
    expect(t.titulo).toBe('5 notas novas');
    expect(t.corpo).toBe('Química, Física e mais 2');
  });
});

describe('cópia guardada no aparelho', () => {
  const aluno = { nome: 'Fulano de Tal', matricula: '1' } as Aluno;
  const instalado = (sim: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: sim }));

  beforeEach(() => {
    localStorage.clear();
    limparDados();
    usarSoACopia(false);
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
  });

  it('no navegador (app não instalado) não guarda nada', async () => {
    instalado(false);
    definirDono(aluno);
    await carregar('/notas');
    expect(appInstalado()).toBe(false);
    expect(lerCopia()).toBeNull();
  });

  it('no app instalado guarda só horário, notas e calendário', async () => {
    instalado(true);
    definirDono(aluno);
    await carregar('/notas');
    await carregar('/turmas/9/participantes');
    expect(Object.keys(lerCopia()!.dados)).toEqual(['/notas']);
  });

  it('outra pessoa entrando apaga a cópia da anterior', async () => {
    instalado(true);
    definirDono(aluno);
    await carregar('/notas');
    definirDono({ ...aluno, matricula: '2' });
    expect(lerCopia()).toBeNull();
  });

  it('no modo cópia mostra o guardado e não chama o servidor', async () => {
    instalado(true);
    definirDono(aluno);
    await carregar('/notas');
    const copia = lerCopia()!;
    limparDados();
    const chamadas = vi.fn();
    vi.stubGlobal('fetch', chamadas);
    usarSoACopia(true);
    preencherComCopia(copia);
    await carregar('/notas');
    await carregar('/inicio');
    expect(lerDoCache('/notas')).toEqual({ ok: 1 });
    expect(chamadas).not.toHaveBeenCalled();
  });
});
