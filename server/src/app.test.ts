import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { Noticia, RespostaInicio, RespostaNotas, RespostaTurma } from 'compartilhado';
import { criarApp } from './app.js';
import { lerConfig } from './config.js';
import { erros } from './erros.js';
import { FonteFicticia } from './fonte/ficticia.js';
import type { ContaSigaa, FonteSigaa } from './fonte/tipos.js';
import { Sessoes } from './sessoes.js';

const config = { ...lerConfig({}), ficticio: true };
const CABECALHO = { 'X-Requested-With': 'sigaadovh' };

function montar(fonte: FonteSigaa = new FonteFicticia(0), sessoes = new Sessoes(30)) {
  return { app: criarApp({ config, fonte, sessoes }), sessoes };
}

async function entrar(app: ReturnType<typeof montar>['app'], usuario = 'aluno') {
  const r = await request(app).post('/api/sessao').set(CABECALHO).send({ usuario, senha: 'certa' });
  expect(r.status).toBe(201);
  return r.headers['set-cookie']![0]!.split(';')[0]!;
}

describe('sessão', () => {
  it('entra, consulta e sai', async () => {
    const { app, sessoes } = montar();
    const r = await request(app).post('/api/sessao').set(CABECALHO).send({ usuario: 'aluno', senha: 'certa' });
    expect(r.status).toBe(201);
    expect(r.body.aluno.primeiroNome).toBe('Aluno');
    const cookie = r.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api/);
    expect(JSON.stringify(r.body)).not.toContain('certa');

    const c = cookie.split(';')[0]!;
    expect((await request(app).get('/api/sessao').set('Cookie', c)).status).toBe(200);
    expect(sessoes.total).toBe(1);
    expect((await request(app).delete('/api/sessao').set(CABECALHO).set('Cookie', c)).status).toBe(204);
    expect(sessoes.total).toBe(0);
    expect((await request(app).get('/api/sessao').set('Cookie', c)).status).toBe(401);
  });

  it('quem já se formou entra, sem turmas e com o vínculo marcado como inativo', async () => {
    const { app } = montar();
    const c = await entrar(app, 'formado');
    const r = await request(app).get('/api/inicio').set('Cookie', c);
    expect(r.status).toBe(200);
    expect(r.body.aluno.vinculoAtivo).toBe(false);
    expect(r.body.turmas).toEqual([]);
  });

  it('boletim de um ano anterior, com a lista de anos e a situação final', async () => {
    const { app } = montar();
    const c = await entrar(app);
    const atual = await request(app).get('/api/notas').set('Cookie', c);
    expect(atual.body.anos).toEqual(['2026', '2025', '2024']);
    expect(atual.body.periodo).toBe('2026');
    const antigo = await request(app).get('/api/notas?ano=2025').set('Cookie', c);
    expect(antigo.status).toBe(200);
    expect(antigo.body.periodo).toBe('2025');
    expect(antigo.body.turmasDoAno.every((t: { periodo: string }) => t.periodo === '2025')).toBe(true);
    expect(antigo.body.turmas[0].situacao).toBe('APR');
    expect((await request(app).get('/api/notas?ano=abc').set('Cookie', c)).status).toBe(400);
    expect((await request(app).get('/api/notas?ano=1999').set('Cookie', c)).status).toBe(404);
  });

  it('senha errada dá 401 com mensagem em português', async () => {
    const { app } = montar();
    const r = await request(app).post('/api/sessao').set(CABECALHO).send({ usuario: 'aluno', senha: 'errada' });
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ codigo: 'credenciais', mensagem: 'Usuário ou senha incorretos.' });
  });

  it('recusa pedido sem o cabeçalho de proteção', async () => {
    const { app } = montar();
    const r = await request(app).post('/api/sessao').send({ usuario: 'aluno', senha: 'certa' });
    expect(r.status).toBe(400);
  });

  it('valida o corpo', async () => {
    const { app } = montar();
    expect((await request(app).post('/api/sessao').set(CABECALHO).send({ usuario: '', senha: 'x' })).status).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/sessao')
          .set(CABECALHO)
          .send({ usuario: 'a'.repeat(101), senha: 'x' })
      ).status
    ).toBe(400);
    expect((await request(app).post('/api/sessao').set(CABECALHO).set('Content-Type', 'application/json').send('{')).status).toBe(400);
  });

  it('limita tentativas erradas para o mesmo usuário', async () => {
    const { app } = montar();
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/sessao').set(CABECALHO).send({ usuario: 'alvo', senha: 'errada' });
    }
    const r = await request(app).post('/api/sessao').set(CABECALHO).send({ usuario: 'alvo', senha: 'errada' });
    expect(r.status).toBe(429);
    expect(r.body.codigo).toBe('muitas_tentativas');
    // Outro usuário continua podendo entrar
    expect((await request(app).post('/api/sessao').set(CABECALHO).send({ usuario: 'outro', senha: 'certa' })).status).toBe(201);
  });

  it('sem cookie dá 401', async () => {
    const { app } = montar();
    expect((await request(app).get('/api/inicio')).body.codigo).toBe('nao_autenticado');
  });

  it('expira por inatividade', async () => {
    let agora = 0;
    const sessoes = new Sessoes(30, 500, () => agora);
    const { app } = montar(new FonteFicticia(0), sessoes);
    const c = await entrar(app);
    agora += 31 * 60_000;
    const r = await request(app).get('/api/inicio').set('Cookie', c);
    expect(r.status).toBe(401);
    expect(r.body.mensagem).toMatch(/tempo sem usar/);
  });

  it('cookie sem sessão logo depois de ligar: explica que o app foi atualizado', async () => {
    const { app } = montar();
    const r = await request(app).get('/api/inicio').set('Cookie', 'sigaadovh_sessao=sessao-que-nao-existe');
    expect(r.status).toBe(401);
    expect(r.body.mensagem).toMatch(/reiniciou/);
  });
});

describe('dados', () => {
  it('início traz turmas com horário lido e atividades', async () => {
    const { app } = montar();
    const c = await entrar(app);
    const r = await request(app).get('/api/inicio').set('Cookie', c);
    const corpo = r.body as RespostaInicio;
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(corpo.turmas).toHaveLength(13);
    const dbf = corpo.turmas.find((t) => t.codigo === '7DSIS.008')!;
    expect(dbf.nome).toBe('Desenvolvimento Baseado em Frameworks');
    expect(dbf.numeroTurma).toBe('02');
    expect(dbf.faixas).toEqual([{ dia: 2, codigos: ['T4', 'T5'], inicio: '15:45', fim: '17:25' }]);
    expect(corpo.atividades.ok).toBe(true);
  });

  it('turma traz cada seção separada e 404 para turma desconhecida', async () => {
    const { app } = montar();
    const c = await entrar(app);
    const r = await request(app).get('/api/turmas/304').set('Cookie', c);
    const corpo = r.body as RespostaTurma;
    expect(corpo.noticias).toMatchObject({ ok: true });
    expect(corpo.topicos.ok && corpo.topicos.dados.length).toBe(3);
    expect((await request(app).get('/api/turmas/999').set('Cookie', c)).status).toBe(404);
  });

  it('notícias abertas da turma trazem data e texto; a lista da turma, só títulos', async () => {
    const { app } = montar();
    const c = await entrar(app);
    const abertas = (await request(app).get('/api/turmas/304/noticias').set('Cookie', c)).body as Noticia[];
    expect(abertas[0]).toMatchObject({ id: 'n1', titulo: expect.any(String), texto: expect.any(String) });
    expect(Number.isNaN(Date.parse(abertas[0]!.data!))).toBe(false);
    const turma = (await request(app).get('/api/turmas/304').set('Cookie', c)).body as RespostaTurma;
    expect(turma.noticias.ok && turma.noticias.dados[0]).toEqual({ id: 'n1', titulo: abertas[0]!.titulo });
    expect((await request(app).get('/api/turmas/999/noticias').set('Cookie', c)).status).toBe(404);
  });

  it('notas e faltas de todas as turmas', async () => {
    const { app } = montar();
    const c = await entrar(app);
    const corpo = (await request(app).get('/api/notas').set('Cookie', c)).body as RespostaNotas;
    expect(corpo.turmas).toHaveLength(13);
    expect(corpo.turmas[0]!.notas.ok && corpo.turmas[0]!.notas.dados).toHaveLength(6);
    expect(corpo.cargaHorariaEm).toBe('aulas');
  });

  it('frequência, participantes e estrutura curricular', async () => {
    const { app } = montar();
    const c = await entrar(app);
    const f = (await request(app).get('/api/turmas/304/frequencia').set('Cookie', c)).body;
    expect(f.totalFaltas).toBe(14);
    expect(f.dias.some((d: { faltas: number | null }) => d.faltas === null)).toBe(true);
    const p = (await request(app).get('/api/turmas/304/participantes').set('Cookie', c)).body;
    expect(p.discentes.length).toBeGreaterThan(0);
    const e = (await request(app).get('/api/estrutura').set('Cookie', c)).body;
    expect(e.estrutura.anos.length).toBe(3);
    const todas = (await request(app).get('/api/turmas-de-todos-os-anos').set('Cookie', c)).body as { codigo: string; periodo: string }[];
    // As turmas dos anos anteriores do exemplo seguem a estrutura: a 1ª série dela está toda em 2024.
    const de2024 = new Set(todas.filter((t) => t.periodo === '2024').map((t) => t.codigo));
    expect(e.estrutura.anos[0].disciplinas.every((d: { codigo: string }) => de2024.has(d.codigo))).toBe(true);
    expect(e.codigoDoAluno).toBe(e.estrutura.codigo);
    const outra = (await request(app).get('/api/estrutura?curso=11').set('Cookie', c)).body;
    expect(outra.curso).toBe('11');
    expect(outra.estrutura.codigo).not.toBe(e.estrutura.codigo);
    expect((await request(app).get('/api/estrutura?curso=%3Cx%3E').set('Cookie', c)).status).toBe(400);
  });

  it('uma seção com erro não derruba a tela', async () => {
    const base = new FonteFicticia(0);
    const fonte: FonteSigaa = {
      async entrar(u, s) {
        const conta = await base.entrar(u, s);
        return {
          ...bind(conta),
          noticias: async () => {
            throw new Error('SIGAA: Invalid news page.');
          }
        };
      }
    };
    const { app } = montar(fonte);
    const c = await entrar(app);
    const corpo = (await request(app).get('/api/turmas/304').set('Cookie', c)).body as RespostaTurma;
    expect(corpo.noticias).toEqual({ ok: false, erro: 'Não foi possível carregar esta parte agora.' });
    expect(corpo.topicos.ok).toBe(true);
  });

  it('sessão expirada no SIGAA encerra a sessão local', async () => {
    const base = new FonteFicticia(0);
    const fonte: FonteSigaa = {
      async entrar(u, s) {
        const conta = await base.entrar(u, s);
        return {
          ...bind(conta),
          turmas: async () => {
            throw new Error('SIGAA: Session expired.');
          }
        };
      }
    };
    const { app, sessoes } = montar(fonte);
    const c = await entrar(app);
    const r = await request(app).get('/api/inicio').set('Cookie', c);
    expect(r.status).toBe(401);
    expect(r.body.codigo).toBe('sessao_expirada');
    expect(sessoes.total).toBe(0);
  });

  it('erro inesperado vira 500 sem detalhes internos', async () => {
    const base = new FonteFicticia(0);
    const fonte: FonteSigaa = {
      async entrar(u, s) {
        const conta = await base.entrar(u, s);
        return {
          ...bind(conta),
          turmas: async () => {
            throw new Error('SIGAA: Invalid courses table.');
          }
        };
      }
    };
    const { app } = montar(fonte);
    const c = await entrar(app);
    const r = await request(app).get('/api/inicio').set('Cookie', c);
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('Invalid courses table');
  });

  it('a declaração que falha vira uma página legível (abre numa aba nova)', async () => {
    const base = new FonteFicticia(0);
    const fonte: FonteSigaa = {
      async entrar(u, s) {
        const conta = await base.entrar(u, s);
        return {
          ...bind(conta),
          declaracao: async () => {
            throw new Error('SIGAA: Invalid page <script>');
          }
        };
      }
    };
    const { app } = montar(fonte);
    const c = await entrar(app);
    const r = await request(app).get('/api/declaracao').set('Cookie', c);
    expect(r.status).toBe(500);
    expect(r.headers['content-type']).toMatch(/text\/html/);
    expect(r.text).toContain('Não deu para emitir a declaração');
    expect(r.text).toContain('Tentar de novo');
    expect(r.text).not.toContain('<script>');
  });
});

describe('Sessao', () => {
  it('roda uma operação por vez na mesma conta', async () => {
    const sessoes = new Sessoes(30);
    let emAndamento = 0;
    let maximo = 0;
    const conta = {
      turmas: async () => {
        emAndamento++;
        maximo = Math.max(maximo, emAndamento);
        await new Promise((r) => setTimeout(r, 5));
        emAndamento--;
        return [];
      }
    } as unknown as ContaSigaa;
    const s = sessoes.criar(conta, { nome: 'A', primeiroNome: 'A', matricula: '1', curso: 'C' });
    await Promise.all([1, 2, 3, 4].map(() => s.executar((c) => c.turmas())));
    expect(maximo).toBe(1);
  });

  it('pedidos iguais ao mesmo tempo viram uma consulta só, e erro não fica guardado', async () => {
    const sessoes = new Sessoes(30);
    const turmas = vi.fn().mockRejectedValueOnce(new Error('falhou')).mockResolvedValue(['ok']);
    const s = sessoes.criar({ turmas } as unknown as ContaSigaa, { nome: 'A', primeiroNome: 'A', matricula: '1', curso: 'C' });
    await expect(s.emCache('t', 1000, (c) => c.turmas())).rejects.toThrow('falhou');
    const [a, b] = await Promise.all([s.emCache('t', 1000, (c) => c.turmas()), s.emCache('t', 1000, (c) => c.turmas())]);
    expect(a).toEqual(['ok']);
    expect(b).toBe(a);
    expect(turmas).toHaveBeenCalledTimes(2);
  });

  it('o erro de credenciais vem da fonte como ErroApi', () => {
    expect(erros.credenciais().status).toBe(401);
  });
});

/** Copia os métodos de uma conta para um objeto comum (para trocar só um deles no teste). */
function bind(conta: ContaSigaa): ContaSigaa {
  const nomes = [
    'aluno',
    'turmas',
    'atividades',
    'noticias',
    'topicos',
    'tarefas',
    'notas',
    'faltas',
    'frequencia',
    'participantes',
    'estrutura',
    'sair'
  ] as const;
  return Object.fromEntries(nomes.map((n) => [n, (conta[n] as (...a: unknown[]) => unknown).bind(conta)])) as unknown as ContaSigaa;
}
