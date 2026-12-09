import { randomBytes } from 'node:crypto';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import type { NotasEFaltas, RespostaErro, RespostaInicio, RespostaNotas, RespostaSessao, RespostaTurma, Secao } from 'compartilhado';
import type { Config } from './config.js';
import { ErroApi, erros, mensagemDeSecao, traduzirErro } from './erros.js';
import type { FonteSigaa } from './fonte/tipos.js';
import { log } from './log.js';
import { aplicarQuadro } from './quadro/casar.js';
import type { PaginaQuadro } from './quadro/ler-pdf.js';
import { Sessoes, type Sessao } from './sessoes.js';

const COOKIE = 'sigaadovh_sessao';
const MINUTO = 60_000;
/** Por quanto tempo cada tipo de dado é reaproveitado antes de consultar o SIGAA de novo. */
const VALIDADE = { turmas: 10 * MINUTO, atividades: 5 * MINUTO, turma: 5 * MINUTO, notas: 10 * MINUTO };

declare module 'express-serve-static-core' {
  interface Request {
    sessao?: Sessao;
  }
}

export interface Dependencias {
  config: Config;
  fonte: FonteSigaa;
  sessoes: Sessoes;
  /** Quadro de horários do campus (PDF). Sem ele, vale o horário do SIGAA. */
  quadro?: { obter(): Promise<PaginaQuadro[]> };
}

export function criarApp({ config, fonte, sessoes, quadro }: Dependencias) {
  const app = express();
  app.disable('x-powered-by');
  if (config.proxiesConfiaveis > 0) app.set('trust proxy', config.proxiesConfiaveis);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });

  const api = express.Router();
  api.use(express.json({ limit: '10kb' }));
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Pedidos que mudam algo precisam deste cabeçalho: outro site não consegue enviá-lo
  // sem autorização (CORS), o que impede alguém de deslogar ou logar você de longe.
  api.use((req, _res, next) => {
    if (req.method !== 'GET' && req.get('X-Requested-With') !== 'sigaadovh') {
      return next(erros.invalido('Pedido sem o cabeçalho esperado.'));
    }
    next();
  });

  api.get('/saude', (_req, res) => {
    res.json({ ok: true, sessoes: sessoes.total, ficticio: config.ficticio });
  });

  // ---------- sessão

  const limitePorIp = rateLimit({
    windowMs: 15 * MINUTO,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, res) => enviarErro(res, 429, { codigo: 'muitas_tentativas', mensagem: 'Muitas tentativas de entrar. Espere alguns minutos.' })
  });
  const limitePorUsuario = rateLimit({
    windowMs: 15 * MINUTO,
    limit: 5,
    standardHeaders: false,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    // O usuário vira um resumo (hash) para não ficar guardado em texto na memória.
    keyGenerator: (req) => {
      const usuario = typeof req.body?.usuario === 'string' ? req.body.usuario.trim().toLowerCase() : '';
      return usuario ? 'u:' + createHash('sha256').update(usuario).digest('hex') : 'ip:' + ipKeyGenerator(req.ip ?? '');
    },
    handler: (_req, res) =>
      enviarErro(res, 429, {
        codigo: 'muitas_tentativas',
        mensagem: 'Muitas tentativas com este usuário. Espere alguns minutos para não bloquear sua conta no SIGAA.'
      })
  });

  api.post('/sessao', limitePorIp, limitePorUsuario, async (req, res) => {
    const { usuario, senha } = req.body ?? {};
    if (typeof usuario !== 'string' || typeof senha !== 'string' || !usuario.trim() || !senha) {
      throw erros.invalido('Informe usuário e senha.');
    }
    if (usuario.length > 100 || senha.length > 200) throw erros.invalido('Usuário ou senha longos demais.');
    if (sessoes.cheio) throw new ErroApi(503, 'sigaa_indisponivel', 'Muita gente usando agora. Tente de novo em alguns minutos.');

    const inicio = Date.now();
    const conta = await fonte.entrar(usuario.trim(), senha);
    let aluno;
    try {
      aluno = await conta.aluno();
    } catch (erro) {
      await conta.sair().catch(() => undefined);
      throw erro;
    }
    const antiga = lerCookie(req);
    if (antiga) void sessoes.encerrar(antiga);
    const sessao = sessoes.criar(conta, aluno);
    definirCookie(res, sessao.id, config);
    log('info', 'login', { ms: Date.now() - inicio, ativas: sessoes.total });
    const corpo: RespostaSessao = { aluno, expiraEm: sessoes.expiraEm(sessao).toISOString() };
    res.status(201).json(corpo);
  });

  const exigirSessao = (req: Request, _res: Response, next: NextFunction) => {
    const cookie = lerCookie(req);
    const sessao = sessoes.obter(cookie);
    if (!sessao) return next(cookie ? erros.sessaoEncerrada() : erros.naoAutenticado());
    req.sessao = sessao;
    next();
  };

  api.get('/sessao', exigirSessao, (req, res) => {
    const sessao = req.sessao!;
    const corpo: RespostaSessao = { aluno: sessao.aluno, expiraEm: sessoes.expiraEm(sessao).toISOString() };
    res.json(corpo);
  });

  api.delete('/sessao', async (req, res) => {
    const id = lerCookie(req);
    if (id) await sessoes.encerrar(id);
    res.clearCookie(COOKIE, opcoesCookie(config));
    res.status(204).end();
  });

  // ---------- dados

  /** Diz à interface de quando são os dados (o cache guarda por alguns minutos). */
  const marcarData = (res: Response, sessao: Sessao, chaves: string[]) => {
    const em = sessao.buscadoEm(chaves);
    if (em) res.setHeader('X-Dados-De', new Date(em).toISOString());
  };

  /** Turmas do ano, com o horário do quadro do campus quando ele casar (sala e grupo certos). */
  const comQuadro = async (sessao: Sessao) => {
    const turmas = await sessao.emCache('turmas', VALIDADE.turmas, (c) => c.turmas());
    const paginas = quadro ? await quadro.obter().catch(() => []) : [];
    return aplicarQuadro(turmas, paginas);
  };
  const turmasAtuais = async (sessao: Sessao) => (await comQuadro(sessao)).turmas;

  api.get('/inicio', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const { turmas, horarios, grade } = await comQuadro(sessao);
    const atividades = await secao(() => sessao.emCache('atividades', VALIDADE.atividades, (c) => c.atividades()));
    const corpo: RespostaInicio = { aluno: sessao.aluno, turmas, atividades, horarios, grade };
    marcarData(res, sessao, ['turmas', 'atividades']);
    res.json(corpo);
  });

  api.get('/turmas/:id', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const id = String(req.params.id);
    const turmas = await turmasAtuais(sessao);
    const turma = turmas.find((t) => t.id === id);
    if (!turma) throw erros.naoEncontrado('Turma não encontrada.');
    const corpo: RespostaTurma = {
      turma,
      noticias: await secao(() => sessao.emCache(`noticias:${id}`, VALIDADE.turma, (c) => c.noticias(id))),
      topicos: await secao(() => sessao.emCache(`topicos:${id}`, VALIDADE.turma, (c) => c.topicos(id))),
      tarefas: await secao(() => sessao.emCache(`tarefas:${id}`, VALIDADE.turma, (c) => c.tarefas(id)))
    };
    res.json(corpo);
  });

  api.get('/turmas/:id/frequencia', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const id = String(req.params.id);
    res.json(await sessao.emCache(`frequencia:${id}`, VALIDADE.notas, (c) => c.frequencia(id)));
  });

  api.get('/turmas/:id/participantes', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const id = String(req.params.id);
    res.json(await sessao.emCache(`participantes:${id}`, VALIDADE.turmas, (c) => c.participantes(id)));
  });

  api.get('/turmas/:id/plano', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const id = String(req.params.id);
    res.json(await sessao.emCache(`plano:${id}`, VALIDADE.turmas, (c) => c.plano(id)));
  });

  api.get('/calendario', exigirSessao, async (req, res) => {
    const ano = typeof req.query.ano === 'string' && /^\d{4}(\.\d)?$/.test(req.query.ano) ? req.query.ano : null;
    res.json(await req.sessao!.emCache(`calendario:${ano ?? 'atual'}`, 6 * 60 * MINUTO, (c) => c.calendario(ano)));
  });

  /**
   * Declaração de vínculo: o documento oficial do SIGAA, aberto numa aba nova para imprimir ou
   * salvar em PDF. Não fica guardado (cada pedido emite de novo no SIGAA).
   */
  api.get('/declaracao', exigirSessao, async (req, res) => {
    const doc = await req.sessao!.executar((c) => c.declaracao());
    res.setHeader('Cache-Control', 'no-store');
    if (doc.tipo === 'pdf') {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="declaracao-de-vinculo.pdf"');
      res.send(doc.conteudo);
      return;
    }
    const nonce = randomBytes(16).toString('base64');
    const origemSigaa = new URL(config.urlSigaa).origin;
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; img-src ${origemSigaa} data:; style-src ${origemSigaa} 'unsafe-inline'; font-src ${origemSigaa}; script-src 'nonce-${nonce}'; base-uri ${origemSigaa}/; form-action 'none'; frame-ancestors 'none'`
    );
    res.type('html').send(doc.conteudo.toString('utf8').replaceAll('__NONCE__', nonce));
  });

  api.get('/estrutura', exigirSessao, async (req, res) => {
    res.json(await req.sessao!.emCache('estrutura', VALIDADE.turmas, (c) => c.estrutura()));
  });

  /** ?ano=2025 para o boletim de um ano anterior; sem ano, o ano atual. */
  api.get('/notas', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const pedido = typeof req.query.ano === 'string' ? req.query.ano.trim() : '';
    if (pedido && !/^\d{4}(\.\d)?$/.test(pedido)) throw erros.invalido('Ano inválido.');

    const atuais = await turmasAtuais(sessao);
    // A lista de todos os anos é só um extra: se falhar, o boletim do ano atual continua funcionando.
    const todas = await sessao
      .emCache('turmas-todas', VALIDADE.turmas, (c) => c.turmasDeTodosOsAnos())
      .catch((erro: unknown) => {
        if (!pedido) return atuais;
        throw erro;
      });
    const periodoAtual = atuais[0]?.periodo ?? '';
    const anos = [...new Set([periodoAtual, ...todas.map((t) => t.periodo)].filter(Boolean))].sort((a, b) => b.localeCompare(a));
    const periodo = pedido || periodoAtual || anos[0] || '';
    const turmas = periodo === periodoAtual && atuais.length ? atuais : todas.filter((t) => t.periodo === periodo);
    if (pedido && turmas.length === 0) throw erros.naoEncontrado(`Não há turmas de ${pedido} no SIGAA.`);

    const lista: NotasEFaltas[] = [];
    for (const t of turmas) {
      // Notas e situação final saem da mesma página do SIGAA: ficam juntas no cache.
      const lidas = await secao(() =>
        sessao.emCache(`notas:${t.id}`, VALIDADE.notas, async (c) => ({ grupos: await c.notas(t.id), situacao: await c.situacaoFinal(t.id) }))
      );
      lista.push({
        turmaId: t.id,
        notas: lidas.ok ? { ok: true, dados: lidas.dados.grupos } : lidas,
        situacao: lidas.ok ? lidas.dados.situacao : null,
        faltas: await secao(() => sessao.emCache(`faltas:${t.id}`, VALIDADE.notas, (c) => c.faltas(t.id)))
      });
    }
    const corpo: RespostaNotas = { periodo, periodoAtual, anos, turmasDoAno: turmas, turmas: lista, cargaHorariaEm: config.cargaHorariaEm };
    marcarData(
      res,
      sessao,
      turmas.flatMap((t) => [`notas:${t.id}`, `faltas:${t.id}`])
    );
    res.json(corpo);
  });

  /** Pede ao servidor para buscar tudo de novo no SIGAA na próxima consulta. */
  api.post('/atualizar', exigirSessao, (req, res) => {
    req.sessao!.limparCache();
    res.status(204).end();
  });

  api.use((_req, _res, next) => next(erros.naoEncontrado('Endereço não encontrado.')));

  // Erros: mensagem em português para a interface; detalhes só no log.
  api.use((erro: unknown, req: Request, res: Response, _next: NextFunction) => {
    const traduzido = traduzirErro(erro);
    if (traduzido instanceof ErroApi) {
      if (traduzido.codigo === 'sessao_expirada') {
        const id = lerCookie(req);
        if (id) void sessoes.encerrar(id);
        res.clearCookie(COOKIE, opcoesCookie(config));
      }
      if (traduzido.status >= 500) log('aviso', 'erro_api', { rota: req.route?.path ?? req.path, codigo: traduzido.codigo });
      return enviarErro(res, traduzido.status, traduzido.corpo);
    }
    if ((erro as { type?: string }).type === 'entity.parse.failed') {
      return enviarErro(res, 400, { codigo: 'invalido', mensagem: 'Pedido inválido.' });
    }
    log('erro', 'erro_inesperado', {
      rota: req.route?.path ?? req.path,
      // Mensagens da biblioteca ("SIGAA: …") ajudam a ver quando o SIGAA mudou o HTML.
      mensagem: erro instanceof Error ? erro.message.slice(0, 200) : 'desconhecido'
    });
    enviarErro(res, 500, { codigo: 'interno', mensagem: 'Algo deu errado. Tente de novo.' });
  });

  app.use('/api', api);

  // Em produção, o mesmo servidor entrega a interface (web/dist).
  if (config.pastaWeb && existsSync(config.pastaWeb)) {
    const pasta = path.resolve(config.pastaWeb);
    app.use(
      express.static(pasta, {
        index: false,
        setHeaders: (res, arquivo) => {
          if (arquivo.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      })
    );
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'"
      );
      res.sendFile(path.join(pasta, 'index.html'));
    });
  }

  return app;
}

async function secao<T>(operacao: () => Promise<T>): Promise<Secao<T>> {
  try {
    return { ok: true, dados: await operacao() };
  } catch (erro) {
    const traduzido = traduzirErro(erro);
    // Sessão expirada derruba a tela inteira (é preciso entrar de novo).
    if (traduzido instanceof ErroApi && traduzido.codigo === 'sessao_expirada') throw traduzido;
    if (!(traduzido instanceof ErroApi)) {
      log('aviso', 'secao_falhou', { mensagem: erro instanceof Error ? erro.message.slice(0, 200) : 'desconhecido' });
    }
    return { ok: false, erro: mensagemDeSecao(erro) };
  }
}

function enviarErro(res: Response, status: number, corpo: RespostaErro) {
  res.status(status).json(corpo);
}

function lerCookie(req: Request): string | undefined {
  const cabecalho = req.headers.cookie;
  if (!cabecalho) return undefined;
  for (const parte of cabecalho.split(';')) {
    const [nome, ...valor] = parte.trim().split('=');
    if (nome === COOKIE) return decodeURIComponent(valor.join('='));
  }
  return undefined;
}

function opcoesCookie(config: Config) {
  return { httpOnly: true, sameSite: 'strict' as const, secure: config.producao, path: '/api' };
}

function definirCookie(res: Response, id: string, config: Config) {
  // Sem maxAge: o cookie some quando o navegador fecha; o servidor também expira por inatividade.
  res.cookie(COOKIE, id, opcoesCookie(config));
}
