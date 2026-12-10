import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import {
  aplicarAjustes,
  fracaoDoAnoLetivo,
  gerarAgenda,
  LEMBRETES_PRAZO,
  type LembretePrazo,
  validarAjustes,
  type NotasEFaltas,
  type RespostaAgenda,
  type RespostaDownload,
  type RespostaErro,
  type RespostaInicio,
  type RespostaNotas,
  type RespostaRelato,
  type RespostaSessao,
  type RespostaTurma,
  type Secao
} from 'compartilhado';
import type { Config } from './config.js';
import { ErroApi, erros, mensagemDeSecao, traduzirErro } from './erros.js';
import type { FonteSigaa } from './fonte/tipos.js';
import { log } from './log.js';
import { aplicarQuadro } from './quadro/casar.js';
import type { PaginaQuadro } from './quadro/ler-pdf.js';
import { Entregas } from './entregas.js';
import { Sessoes, type Sessao } from './sessoes.js';
import { ContagemUso, type Dispositivo } from './uso.js';
import { EscritorZip } from './zip.js';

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
  uso?: ContagemUso;
  /** Envia um relato de problema (issue no GitHub); devolve false se não deu. */
  enviarRelato?: (titulo: string, corpo: string) => Promise<boolean>;
}

/** Limites do "baixar materiais": o plano grátis do Render tem pouca memória e o SIGAA é lento. */
const MAX_ARQUIVOS = 60;
const MAX_BYTES_ZIP = 150 * 1024 * 1024;
const TIPOS_RELATO = ['horario', 'nota', 'abre', 'lento', 'outro'] as const;
const NOMES_RELATO: Record<(typeof TIPOS_RELATO)[number], string> = {
  horario: 'Horário errado',
  nota: 'Nota ou falta diferente do SIGAA',
  abre: 'Tela não abre',
  lento: 'Muito lento',
  outro: 'Outra coisa'
};

export function criarApp({ config, fonte, sessoes, quadro, uso = new ContagemUso(null), enviarRelato }: Dependencias) {
  const entregas = new Entregas();
  const relatar = enviarRelato ?? ((titulo: string, corpo: string) => criarIssue(config, titulo, corpo));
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
    // Sessões ficam só na memória: cookie sem sessão logo depois de ligar é efeito de reinício, não de tempo sem uso.
    if (!sessao) return next(cookie ? erros.sessaoEncerrada(sessoes.ligadoHaMs < 30 * MINUTO) : erros.naoAutenticado());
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

  /** Notícias da turma já abertas (data e texto), para a página que junta as notícias de todas as turmas. */
  api.get('/turmas/:id/noticias', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const id = String(req.params.id);
    if (!(await turmasAtuais(sessao)).some((t) => t.id === id)) throw erros.naoEncontrado('Turma não encontrada.');
    // Abrir cada notícia custa uma página do SIGAA: guarda por mais tempo que a lista de títulos.
    res.json(await sessao.emCache(`noticias-completas:${id}`, 15 * MINUTO, (c) => c.noticias(id, true)));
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

  /** Fórum do curso (só leitura): os tópicos do portal e as mensagens de um tópico. */
  // ?pagina=2&busca=texto na lista; ?pagina= (das mensagens) e ?lista=/?busca= (onde o tópico estava) no tópico.
  const numero = (v: unknown, max: number) => {
    const n = typeof v === 'string' && /^\d{1,3}$/.test(v) ? Number(v) : 1;
    return Math.min(Math.max(n, 1), max);
  };
  const textoDaBusca = (v: unknown) => {
    const t = typeof v === 'string' ? v.trim() : '';
    if (t.length > 80) throw erros.invalido('Busca muito longa.');
    return t;
  };

  api.get('/forum', exigirSessao, async (req, res) => {
    const pagina = numero(req.query.pagina, 200);
    const busca = textoDaBusca(req.query.busca);
    res.json(await req.sessao!.emCache(`forum:${pagina}:${busca}`, 5 * MINUTO, (c) => c.forumDoCurso({ pagina, busca })));
  });

  // Publicar no fórum: o app mostra o texto e pede confirmação antes de chamar. Limite de envios por
  // sessão e bloqueio de envio repetido (toque duplo) por 2 minutos.
  const limiteForum = rateLimit({
    windowMs: 15 * MINUTO,
    limit: 10,
    standardHeaders: false,
    legacyHeaders: false,
    keyGenerator: (req) => 's:' + (req.sessao?.id ?? ipKeyGenerator(req.ip ?? '')),
    handler: (_req, res) => enviarErro(res, 429, { codigo: 'muitas_tentativas', mensagem: 'Muitas publicações em pouco tempo. Espere alguns minutos.' })
  });
  const textoDoForum = (v: unknown, nome: string, min: number, max: number) => {
    const t = typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
    if (t.length < min) throw erros.invalido(`Escreva ${nome}.`);
    if (t.length > max) throw erros.invalido(`${nome.charAt(0).toUpperCase() + nome.slice(1)} pode ter até ${max} caracteres.`);
    return t;
  };
  const resumo = (...partes: string[]) => createHash('sha256').update(partes.join('\u0000')).digest('hex');

  api.post('/forum', exigirSessao, limiteForum, async (req, res) => {
    const sessao = req.sessao!;
    const titulo = textoDoForum(req.body?.titulo, 'o título', 3, 150);
    const texto = textoDoForum(req.body?.texto, 'o conteúdo', 1, 5000);
    const chave = resumo('topico', titulo, texto);
    if (sessao.repetido(chave, 2 * MINUTO)) throw new ErroApi(409, 'invalido', 'Este tópico acabou de ser enviado. Veja a lista do fórum.');
    try {
      const r = await sessao.executar((c) => c.criarTopico(titulo, texto));
      sessao.esquecer('forum');
      res.status(201).json(r);
    } catch (e) {
      sessao.liberar(chave);
      throw e;
    }
  });

  api.post('/forum/:id/respostas', exigirSessao, limiteForum, async (req, res) => {
    const sessao = req.sessao!;
    const id = String(req.params.id);
    if (!/^\d{1,12}$/.test(id)) throw erros.invalido('Tópico inválido.');
    const texto = textoDoForum(req.body?.texto, 'a resposta', 1, 5000);
    const lista = { pagina: numero(req.query.lista, 200), busca: textoDaBusca(req.query.busca) };
    const chave = resumo('resposta', id, texto);
    if (sessao.repetido(chave, 2 * MINUTO)) throw new ErroApi(409, 'invalido', 'Esta resposta acabou de ser enviada. Veja o fim do tópico.');
    try {
      const r = await sessao.executar((c) => c.responderTopico(id, texto, lista));
      sessao.esquecer('forum');
      res.status(201).json(r);
    } catch (e) {
      sessao.liberar(chave);
      throw e;
    }
  });

  api.get('/forum/:id', exigirSessao, async (req, res) => {
    const id = String(req.params.id);
    if (!/^\d{1,12}$/.test(id)) throw erros.invalido('Tópico inválido.');
    const pagina = numero(req.query.pagina, 50);
    const lista = { pagina: numero(req.query.lista, 200), busca: textoDaBusca(req.query.busca) };
    res.json(await req.sessao!.emCache(`forum:${id}:${pagina}:${lista.pagina}:${lista.busca}`, 5 * MINUTO, (c) => c.topicoDoForum(id, pagina, lista)));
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
    const curso = typeof req.query.curso === 'string' ? req.query.curso : '';
    const codigo = typeof req.query.codigo === 'string' ? req.query.codigo : '';
    if (curso && !/^[\w.-]{1,20}$/.test(curso)) throw erros.invalido('Curso inválido.');
    if (codigo && !/^[\w.-]{1,30}$/.test(codigo)) throw erros.invalido('Código inválido.');
    const pedido = { curso: curso || null, codigo: codigo || null };
    res.json(await req.sessao!.emCache(`estrutura:${curso}:${codigo}`, VALIDADE.turmas, (c) => c.estrutura(pedido)));
  });

  /** Turmas de todos os anos (só a lista, sem notas), para o progresso no curso. */
  api.get('/turmas-de-todos-os-anos', exigirSessao, async (req, res) => {
    res.json(await req.sessao!.emCache('turmas-todas', VALIDADE.turmas, (c) => c.turmasDeTodosOsAnos()));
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
    // O percentual oficial de faltas sai do boletim do SIGAA (só do ano atual). É um extra: sem ele, vale a conta do app.
    let faltasOficiais: RespostaNotas['faltasOficiais'] = null;
    if (periodo === periodoAtual) {
      const ano = periodo.slice(0, 4);
      const oficial = await sessao.emCache(`boletim-oficial:${ano}`, VALIDADE.notas, (c) => c.boletimOficial(ano)).catch(() => null);
      if (oficial) {
        const calendario = await sessao.emCache('calendario:atual', 6 * 60 * MINUTO, (c) => c.calendario(null)).catch(() => null);
        const hoje = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
        faltasOficiais = { ...oficial, fracaoDoAno: calendario ? fracaoDoAnoLetivo(calendario.etapas, hoje) : null };
      }
    }
    const corpo: RespostaNotas = { periodo, periodoAtual, anos, turmasDoAno: turmas, turmas: lista, cargaHorariaEm: config.cargaHorariaEm, faltasOficiais };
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

  // ---------- agenda do celular (.ics)

  /**
   * Monta o arquivo da agenda e devolve um link de uso rápido. A interface manda os ajustes de
   * horário feitos à mão (eles ficam só no aparelho) e as opções escolhidas.
   */
  api.post('/agenda', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const corpo = req.body ?? {};
    const ajustes = validarAjustes(corpo.ajustes);
    if (!ajustes) throw erros.invalido('Ajustes de horário inválidos.');
    const lembrete = Number(corpo.lembrete);
    const opcoes = {
      aulas: corpo.aulas === true,
      datas: corpo.datas === true,
      atividades: corpo.atividades === true,
      lembreteMin: [5, 10, 15, 30, 60].includes(lembrete) ? lembrete : null,
      lembretePrazo: LEMBRETES_PRAZO.includes(corpo.lembretePrazo) ? (corpo.lembretePrazo as LembretePrazo) : null,
      // Tarefas anotadas no app (ficam no aparelho): só título e data, com limite de tamanho.
      minhasTarefas: Array.isArray(corpo.minhasTarefas)
        ? (corpo.minhasTarefas as unknown[])
            .slice(0, 100)
            .filter(
              (t): t is { titulo: string; data: string } =>
                !!t && typeof (t as { titulo?: unknown }).titulo === 'string' && typeof (t as { data?: unknown }).data === 'string'
            )
            .map((t) => ({ titulo: t.titulo.trim().slice(0, 120), data: t.data }))
            .filter((t) => t.titulo && /^\d{4}-\d{2}-\d{2}$/.test(t.data))
        : []
    };
    if (!opcoes.aulas && !opcoes.datas && !opcoes.atividades && opcoes.minhasTarefas.length === 0) throw erros.invalido('Escolha o que vai para a agenda.');

    const { turmas, horarios } = await comQuadro(sessao);
    const atividades = opcoes.atividades ? await sessao.emCache('atividades', VALIDADE.atividades, (c) => c.atividades()) : [];
    // O calendário diz quando há aula (bimestres, feriados); se não abrir, as aulas vão até o fim do período.
    const calendario =
      opcoes.aulas || opcoes.datas ? await sessao.emCache('calendario:atual', 6 * 60 * MINUTO, (c) => c.calendario(null)).catch(() => null) : null;
    const { ics, eventos } = gerarAgenda({ turmas: aplicarAjustes(turmas, ajustes, horarios), atividades, calendario, agora: new Date() }, opcoes);
    const token = entregas.criar({
      tipo: 'pronto',
      nome: 'horario-sigaadovh.ics',
      mime: 'text/calendar; charset=utf-8',
      // No iPhone, o calendário abre direto quando o arquivo é mostrado (e não baixado).
      abrirNoNavegador: corpo.abrir === 'ios',
      corpo: Buffer.from(ics, 'utf8')
    });
    const resposta: RespostaAgenda = { url: `/api/baixar/${token}`, eventos, semCalendario: (opcoes.aulas || opcoes.datas) && !calendario };
    res.status(201).json(resposta);
  });

  // ---------- materiais das aulas

  /** Prepara o download de arquivos da turma: um arquivo vai como está; vários, num .zip. */
  api.post('/turmas/:id/arquivos', exigirSessao, async (req, res) => {
    const sessao = req.sessao!;
    const id = String(req.params.id);
    const ids = req.body?.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_ARQUIVOS || !ids.every((x) => typeof x === 'string' && /^[\w.-]{1,40}$/.test(x))) {
      throw erros.invalido(`Escolha de 1 a ${MAX_ARQUIVOS} arquivos.`);
    }
    const turmas = await turmasAtuais(sessao);
    const turma = turmas.find((t) => t.id === id);
    if (!turma) throw erros.naoEncontrado('Turma não encontrada.');
    const token = entregas.criar({ tipo: 'arquivos', sessaoId: sessao.id, turmaId: id, turmaNome: turma.nome, ids: [...new Set(ids as string[])] });
    const resposta: RespostaDownload = { url: `/api/baixar/${token}` };
    res.status(201).json(resposta);
  });

  /** Entrega um arquivo preparado (agenda ou materiais). O link vale por 5 minutos. */
  api.get('/baixar/:token', async (req, res) => {
    const entrega = entregas.usar(String(req.params.token));
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    if (!entrega) return textoSimples(res, 410, 'Este link expirou. Volte ao app e peça o arquivo de novo.');

    if (entrega.tipo === 'pronto') {
      res.setHeader('Content-Type', entrega.mime);
      res.setHeader('Content-Disposition', disposicao(entrega.abrirNoNavegador ? 'inline' : 'attachment', entrega.nome));
      return res.send(entrega.corpo);
    }

    const sessao = sessoes.obter(entrega.sessaoId);
    if (!sessao) return textoSimples(res, 410, 'Sua sessão acabou. Volte ao app, entre de novo e peça os arquivos outra vez.');
    const pasta = await mkdtemp(path.join(os.tmpdir(), 'sigaadovh-'));
    try {
      if (entrega.ids.length === 1) {
        let enviado = false;
        await sessao.executar((c) =>
          c.baixarArquivos(entrega.turmaId, entrega.ids, pasta, async (a) => {
            if (!a.caminho) return;
            const nome = path.basename(a.caminho);
            res.setHeader('Content-Type', /\.pdf$/i.test(nome) ? 'application/pdf' : 'application/octet-stream');
            res.setHeader('Content-Disposition', disposicao('attachment', nome));
            await new Promise<void>((ok, falha) => createReadStream(a.caminho!).on('error', falha).pipe(res).on('finish', ok).on('close', ok));
            enviado = true;
          })
        );
        if (!enviado) textoSimples(res, 502, 'O SIGAA não entregou este arquivo agora. Tente de novo daqui a pouco.');
        return;
      }

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', disposicao('attachment', `${entrega.turmaNome} - materiais.zip`));
      const zip = new EscritorZip(res);
      const faltaram: string[] = [];
      await sessao.executar((c) =>
        c.baixarArquivos(entrega.turmaId, entrega.ids, pasta, async (a) => {
          if (!a.caminho) return void faltaram.push(`${a.titulo}: ${a.erro ?? 'não baixou'}`);
          if (zip.bytes > MAX_BYTES_ZIP) return void faltaram.push(`${a.titulo}: passou do limite de 150 MB por download`);
          await zip.adicionarArquivo(path.basename(a.caminho), a.caminho);
        })
      );
      if (faltaram.length) {
        await zip.adicionarTexto(
          'LEIA-ME - arquivos que faltaram.txt',
          `Estes arquivos não vieram:\r\n\r\n${faltaram.join('\r\n')}\r\n\r\nBaixe-os pelo SIGAA ou tente de novo pelo app.\r\n`
        );
      }
      await zip.finalizar();
      log('info', 'zip', { arquivos: entrega.ids.length, faltaram: faltaram.length, mb: Math.round(zip.bytes / 1e5) / 10 });
    } catch (erro) {
      if (erro instanceof Error && erro.message === 'download cancelado') return;
      log('aviso', 'download_falhou', { mensagem: erro instanceof Error ? erro.message.slice(0, 200) : 'desconhecido' });
      if (!res.headersSent) textoSimples(res, 502, 'Não deu para baixar agora. Tente de novo daqui a pouco.');
      else res.destroy();
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  // ---------- relatar problema

  const limiteRelatos = rateLimit({
    windowMs: 60 * MINUTO,
    limit: 5,
    standardHeaders: false,
    legacyHeaders: false,
    handler: (_req, res) => enviarErro(res, 429, { codigo: 'muitas_tentativas', mensagem: 'Você já mandou vários relatos agora. Tente de novo mais tarde.' })
  });

  /** Não exige estar logado: "a tela de entrar não abre" também é um problema. */
  api.post('/relato', limiteRelatos, async (req, res) => {
    const { tipo, texto, tela, versao, plataforma } = req.body ?? {};
    if (!TIPOS_RELATO.includes(tipo)) throw erros.invalido('Escolha o tipo de problema.');
    if (typeof texto !== 'string' || texto.trim().length < 5) throw erros.invalido('Conte um pouco mais sobre o problema.');
    const limpar = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[^\w\s/:?=&.,()·-]/g, '').slice(0, max) : '');
    const descricao = semDadosPessoais(texto.trim().slice(0, 2000));
    const titulo = `[${NOMES_RELATO[tipo as (typeof TIPOS_RELATO)[number]]}] ${descricao.split('\n')[0]!.slice(0, 70)}`;
    const corpo = [
      descricao,
      '',
      '---',
      `Tela: \`${limpar(tela, 80) || '?'}\``,
      `Versão do app: ${limpar(versao, 40) || '?'}`,
      `Aparelho: ${limpar(plataforma, 80) || '?'}`,
      '',
      '_Enviado pelo botão "Relatar problema" do app. Sem nome, matrícula, notas ou senha._'
    ].join('\n');
    const resposta: RespostaRelato = (await relatar(titulo, corpo).catch(() => false))
      ? { enviado: true, link: null }
      : {
          enviado: false,
          link: `https://github.com/${config.relatos.repo}/issues/new?${new URLSearchParams({ title: titulo, body: corpo }).toString()}`
        };
    res.status(resposta.enviado ? 201 : 200).json(resposta);
  });

  // ---------- contagem anônima de uso

  const limiteUso = rateLimit({
    windowMs: 10 * MINUTO,
    limit: 300,
    standardHeaders: false,
    legacyHeaders: false,
    handler: (_req, res) => res.status(204).end()
  });

  api.post('/uso', limiteUso, (req, res) => {
    const { tela, dispositivo, erro } = req.body ?? {};
    if (config.uso.ligado && typeof tela === 'string' && /^\/[\w/:-]{0,60}$/.test(tela) && (dispositivo === 'celular' || dispositivo === 'computador')) {
      uso.registrar(tela, dispositivo as Dispositivo, erro === true);
    }
    res.status(204).end();
  });

  /** Os números, para quem tem a chave (USO_CHAVE). Sem chave configurada, não existe. */
  api.get('/uso', async (req, res) => {
    const chave = typeof req.query.chave === 'string' ? req.query.chave : '';
    const certa = config.uso.chave;
    if (!certa || chave.length !== certa.length || !timingSafeEqual(Buffer.from(chave), Buffer.from(certa)))
      throw erros.naoEncontrado('Endereço não encontrado.');
    const linhas = await uso.resumo(30);
    const porTela = new Map<string, { tela: string; visitas: number; erros: number }>();
    for (const l of linhas) {
      const t = porTela.get(l.tela) ?? { tela: l.tela, visitas: 0, erros: 0 };
      t.visitas += l.visitas;
      t.erros += l.erros;
      porTela.set(l.tela, t);
    }
    res.json({ dias: 30, porTela: [...porTela.values()].sort((a, b) => b.visitas - a.visitas), porDia: linhas });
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
      // A declaração abre numa aba nova: lá um JSON cru não diz nada, então vira uma página legível.
      if (req.method === 'GET' && req.path === '/declaracao') {
        return enviarPaginaDeErro(res, traduzido.status, traduzido.message, traduzido.codigo !== 'nao_encontrado' && traduzido.status !== 401, config.urlSigaa);
      }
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
    if (req.method === 'GET' && req.path === '/declaracao') {
      return enviarPaginaDeErro(res, 500, 'Algo deu errado ao emitir a declaração.', true, config.urlSigaa);
    }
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

function textoSimples(res: Response, status: number, mensagem: string) {
  res.status(status).type('text/plain; charset=utf-8').send(mensagem);
}

/** Content-Disposition com o nome em UTF-8 (acentos) e uma versão sem acentos para navegadores antigos. */
function disposicao(tipo: 'inline' | 'attachment', nome: string): string {
  const seguro = nome.replace(/[\r\n"\\]/g, '').slice(0, 150);
  const ascii = seguro.normalize('NFD').replace(/[^\x20-\x7e]/g, '');
  return `${tipo}; filename="${ascii || 'arquivo'}"; filename*=UTF-8''${encodeURIComponent(seguro)}`;
}

/** Tira do relato o que parece matrícula, CPF, telefone ou e-mail (o relato vira uma issue pública). */
export function semDadosPessoais(texto: string): string {
  return texto
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-mail removido]')
    .replace(/\d[\d.\-\s]{6,}\d/g, (m) => (m.replace(/\D/g, '').length >= 8 ? '[número removido]' : m));
}

async function criarIssue(config: Config, titulo: string, corpo: string): Promise<boolean> {
  if (!config.relatos.token) return false;
  const resposta = await fetch(`https://api.github.com/repos/${config.relatos.repo}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.relatos.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'sigaadovh',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ title: titulo, body: corpo }),
    signal: AbortSignal.timeout(10_000)
  });
  if (!resposta.ok) log('aviso', 'relato_github', { status: resposta.status });
  return resposta.ok;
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

const escaparHtml = (texto: string) => texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Página simples (sem script) para erros em endereços que o navegador abre direto, como a declaração. */
function enviarPaginaDeErro(res: Response, status: number, mensagem: string, podeTentarDeNovo: boolean, urlSigaa: string) {
  const sair = status === 401;
  const acoes = [
    podeTentarDeNovo ? '<a class="primario" href="/api/declaracao">Tentar de novo</a>' : '',
    `<a href="/${sair ? 'entrar' : ''}">${sair ? 'Entrar de novo' : 'Voltar para o app'}</a>`,
    `<a href="${escaparHtml(urlSigaa)}/sigaa/verTelaLogin.do" target="_blank" rel="noreferrer">Emitir no SIGAA original</a>`
  ].join('');
  res.status(status);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  res.type('html').send(`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Declaração de vínculo · SIGAA do VH</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font:16px/1.5 system-ui,sans-serif;background:#0f1726;color:#e8edf5;padding:24px;box-sizing:border-box}
main{max-width:440px}h1{font-size:22px;margin:0 0 8px}p{color:#aeb9cc;margin:0 0 20px}
nav{display:flex;flex-wrap:wrap;gap:10px}a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #33415c;color:#e8edf5;text-decoration:none}
a.primario{background:#2f6fe4;border-color:#2f6fe4}
@media (prefers-color-scheme: light){body{background:#f5f7fb;color:#152036}p{color:#4a5670}a{color:#152036;border-color:#c9d2e3}a.primario{color:#fff}}
</style></head>
<body><main><h1>Não deu para emitir a declaração</h1><p>${escaparHtml(mensagem)}</p><nav>${acoes}</nav></main></body></html>`);
}
