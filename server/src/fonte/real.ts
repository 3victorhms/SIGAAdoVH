import { abrirTopicoDoForum, criarTopicoNoForum, formatoDoForum, lerForumDoCurso, responderTopicoDoForum } from './forum.js';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { Sigaa } from 'sigaa-api-cefet';
import type { Account, Activity, CourseStudent, GradeGroup, Lesson, StudentBond } from 'sigaa-api-cefet';
import {
  formatarNome,
  lerHorario,
  primeiroNome,
  type Aluno,
  type Anexo,
  type Area,
  type Atividade,
  type CalendarioAcademico,
  type EstruturaCurricular,
  type ForumDoCurso,
  type RespostaPublicada,
  type TopicoAberto,
  type TopicoCriado,
  type Frequencia,
  type GrupoNotas,
  type Noticia,
  type Participantes,
  type PlanoDeCurso,
  type Tarefa,
  type Topico,
  type Turma,
  type RespostaEstrutura
} from 'compartilhado';
import { ErroApi, erros, traduzirErro } from '../erros.js';
import { log } from '../log.js';
import { PORTAL, itensDoMenu } from './portal.js';
import { emitirDeclaracao, lerBoletimOficial, lerCalendario, lerEstrutura, type Documento, type NavegadorComArquivo, type PedidoEstrutura } from './telas.js';
import type { ArquivoBaixado, ContaSigaa, FonteSigaa } from './tipos.js';

/** Quantas notícias de cada turma abrir (as mais recentes) na página que junta as notícias. */
const NOTICIAS_ABERTAS = 8;

/** Disciplinas da formação geral têm código "7FG.*"; as demais (7DSIS.*, 7EDF.*…) são técnicas. */
const CODIGO_GERAL = /^\d*FG\./i;

export class FonteReal implements FonteSigaa {
  constructor(private readonly url: string) {}

  async entrar(usuario: string, senha: string): Promise<ContaSigaa> {
    // Uma instância por pessoa: cada uma tem os próprios cookies.
    const sigaa = new Sigaa({ url: this.url, institution: 'IFSC' });
    try {
      const conta = await sigaa.login(usuario, senha);
      return new ContaReal(sigaa, conta);
    } catch (erro) {
      sigaa.close();
      throw traduzirErro(erro);
    }
  }
}

class ContaReal implements ContaSigaa {
  private vinculoAtual: StudentBond | null = null;
  private cursos = new Map<string, CourseStudent>();

  constructor(
    private readonly sigaa: Sigaa,
    private readonly conta: Account
  ) {}

  private vinculoAtivo = true;

  private async vinculo(): Promise<StudentBond> {
    if (this.vinculoAtual) return this.vinculoAtual;
    const ehAluno = (v: { type: string }): v is StudentBond => v.type === 'student';
    let aluno = (await this.conta.getActiveBonds()).find(ehAluno);
    if (!aluno) {
      // Quem já se formou (ou trancou, cancelou…) ainda entra, mas sem turmas no ano atual.
      aluno = [...(await this.conta.getInactiveBonds())].reverse().find(ehAluno);
      this.vinculoAtivo = false;
    }
    if (!aluno) throw erros.naoEncontrado('Esta conta não tem vínculo de aluno no SIGAA.');
    this.vinculoAtual = aluno;
    return aluno;
  }

  /** Com vínculo inativo, o portal do aluno pode não existir mais: sem turmas em vez de erro. */
  private async seAtivo<T>(vazio: T, ler: () => Promise<T>): Promise<T> {
    await this.vinculo();
    if (this.vinculoAtivo) return ler();
    return ler().catch(() => vazio);
  }

  /**
   * Usa a turma e, se o SIGAA recusar a página dela (o formulário guardado venceu, por exemplo
   * depois de navegar no menu do portal), lista as turmas de novo e tenta mais uma vez.
   */
  private async comCurso<T>(turmaId: string, usar: (c: CourseStudent) => Promise<T>): Promise<T> {
    try {
      return await usar(await this.curso(turmaId));
    } catch (erro) {
      if (!(erro instanceof Error) || !/Unexpected (course page status code|behavior on the course page)/.test(erro.message)) throw erro;
      log('info', 'turma_recarregada', {});
      // O SIGAA (JSF) guarda poucas telas por sessão: depois de abrir várias turmas ou o menu, os
      // formulários da lista de turmas vencem. A biblioteca guarda essa lista por 5 min, então é
      // preciso esquecer o cache para pegar formulários novos; senão a nova tentativa usa os vencidos.
      this.sigaa.clearPageCache();
      this.cursos.clear();
      return usar(await this.curso(turmaId));
    }
  }

  private async curso(turmaId: string): Promise<CourseStudent> {
    if (!this.cursos.has(turmaId)) await this.turmas();
    if (!this.cursos.has(turmaId)) await this.turmasDeTodosOsAnos().catch(() => undefined);
    const curso = this.cursos.get(turmaId);
    if (!curso) throw erros.naoEncontrado('Turma não encontrada.');
    return curso;
  }

  async aluno(): Promise<Aluno> {
    const [nome, vinculo] = [await this.conta.getName(), await this.vinculo()];
    return {
      nome: formatarNome(nome),
      primeiroNome: primeiroNome(nome),
      matricula: vinculo.registration,
      curso: formatarNome(vinculo.program.split(' - ')[0] ?? vinculo.program),
      vinculoAtivo: this.vinculoAtivo
    };
  }

  async turmas(): Promise<Turma[]> {
    const cursos = await this.seAtivo([], async () => (await this.vinculo()).getCourses());
    // Junta (sem apagar) para não perder as turmas de anos anteriores já listadas.
    for (const c of cursos) this.cursos.set(c.id, c);
    return cursos.map(paraTurma);
  }

  async turmasDeTodosOsAnos(): Promise<Turma[]> {
    const cursos = await (await this.vinculo()).getCourses(true);
    for (const c of cursos) if (!this.cursos.has(c.id)) this.cursos.set(c.id, c);
    return cursos.map(paraTurma);
  }

  async situacaoFinal(turmaId: string): Promise<string | null> {
    return (await this.curso(turmaId)).gradesSituation ?? null;
  }

  async formatos(turmaId?: string): Promise<Record<string, string[]>> {
    if (turmaId === 'menu') return { menu: await this.itensDoMenu() };
    if (!turmaId) return { atividades: (await this.vinculo()).activitiesSkipped ?? [] };
    const curso = await this.curso(turmaId);
    return { notas: curso.gradesTableShape ?? [], participantes: curso.membersShape ?? [], plano: curso.syllabusShape ?? [] };
  }

  async atividades(): Promise<Atividade[]> {
    const lista = await this.seAtivo([], async () => (await this.vinculo()).getActivities());
    if (this.cursos.size === 0) await this.turmas();
    return lista.map((a) => this.paraAtividade(a));
  }

  private paraAtividade(a: Activity): Atividade {
    const porNome = [...this.cursos.values()].find((c) => c.title === a.courseTitle);
    const base = {
      turmaNome: formatarNome(a.courseTitle),
      turmaId: porNome?.id ?? null,
      data: a.date.toISOString(),
      concluida: a.done
    };
    switch (a.type) {
      case 'homework':
        return { ...base, tipo: 'tarefa', titulo: a.homeworkTitle };
      case 'quiz':
        return { ...base, tipo: 'questionario', titulo: a.quizTitle };
      case 'exam':
        return { ...base, tipo: 'avaliacao', titulo: a.examDescription };
    }
  }

  async noticias(turmaId: string, completas = false): Promise<Noticia[]> {
    return this.comCurso(turmaId, async (c) => {
      const lista = await c.getNews();
      // A data e o texto exigem abrir cada notícia; sem `completas`, só os títulos.
      const saida: Noticia[] = [];
      for (const [i, n] of lista.entries()) {
        const base: Noticia = { id: n._instanceIndentifier, titulo: n.title };
        if (!completas || i >= NOTICIAS_ABERTAS) {
          saida.push(base);
          continue;
        }
        try {
          const data = await n.getDate();
          const texto = (await n.getContent()).replace(/\n{3,}/g, '\n\n').trim();
          saida.push({ ...base, data: isNaN(data.getTime()) ? null : data.toISOString(), texto: texto.slice(0, 4000) });
        } catch {
          // Uma notícia que não abre não derruba as outras: fica só com o título.
          saida.push({ ...base, data: null, texto: null });
        }
      }
      return saida;
    });
  }

  async topicos(turmaId: string): Promise<Topico[]> {
    const lista = await this.comCurso(turmaId, (c) => c.getLessons());
    return lista.map(paraTopico);
  }

  async tarefas(turmaId: string): Promise<Tarefa[]> {
    const lista = await this.comCurso(turmaId, (c) => c.getHomeworks());
    return lista.map((t) => ({
      id: t.id,
      titulo: t.title,
      descricao: t.descriptionText,
      inicio: t.startDate.toISOString(),
      fim: t.endDate.toISOString(),
      valeNota: t.hasGradeFlag,
      enviada: t.sent,
      corrigida: t.corrected
    }));
  }

  async notas(turmaId: string): Promise<GrupoNotas[]> {
    const grupos = await this.comCurso(turmaId, (c) => c.getGrades());
    return grupos.map(paraGrupoNotas);
  }

  async faltas(turmaId: string): Promise<number> {
    const f = await this.comCurso(turmaId, (c) => c.getAbsence());
    return f.totalAbsences;
  }

  async frequencia(turmaId: string): Promise<Frequencia> {
    const f = await this.comCurso(turmaId, (c) => c.getAbsence());
    const dias = [
      ...f.list.map((d) => ({ data: d.date.toISOString(), faltas: d.numOfAbsences as number | null })),
      ...(f.notRegistered ?? []).map((d) => ({ data: d.toISOString(), faltas: null }))
    ].sort((a, b) => a.data.localeCompare(b.data));
    return {
      totalFaltas: f.totalAbsences,
      dias,
      estatisticas: (f.statistics ?? []).map((e) => ({ rotulo: e.label, valor: e.value }))
    };
  }

  async participantes(turmaId: string): Promise<Participantes> {
    const m = await this.comCurso(turmaId, (c) => c.getMembers());
    return {
      docentes: m.teachers.map((t) => ({
        // No CEFET-MG o nome do docente vem escondido no HTML; sem ele, mostramos o e-mail.
        nome: t.name ? formatarNome(t.name) : '',
        email: t.email ?? null,
        formacao: t.formation ? formatarNome(t.formation) : null,
        departamento: t.department ? formatarNome(t.department) : null
      })),
      discentes: m.students.map((a) => ({ nome: formatarNome(a.name), matricula: a.registration ?? null }))
    };
  }

  async plano(turmaId: string): Promise<PlanoDeCurso> {
    const p = await this.comCurso(turmaId, (c) => c.getSyllabus());
    const texto = (t?: string) => (t && t.trim() ? t.trim() : null);
    return {
      metodologia: texto(p.methods),
      avaliacao: texto(p.assessmentProcedures),
      horarioAtendimento: texto(p.attendanceSchedule),
      cronograma: p.schedule.map((d) => ({ descricao: d.description, inicio: d.startDate?.toISOString() ?? null, fim: d.endDate?.toISOString() ?? null })),
      avaliacoes: p.evaluations.map((e) => ({ descricao: e.description, data: e.date?.toISOString() ?? null })),
      referencias: p.basicReferences.map((r) => r.description),
      complementares: p.supplementaryReferences.map((r) => r.description)
    };
  }

  async baixarArquivos(turmaId: string, ids: string[], pasta: string, aoBaixar: (a: ArquivoBaixado) => Promise<void>): Promise<void> {
    const aulas = await this.comCurso(turmaId, (c) => c.getLessons());
    const arquivos = new Map<string, { titulo: string; baixar(destino: string): Promise<string> }>();
    for (const aula of aulas)
      for (const a of aula.attachments)
        if (a.type === 'file') {
          const arquivo = a as unknown as { id: string; title?: string; download(destino: string): Promise<string> };
          arquivos.set(String(arquivo.id), { titulo: arquivo.title ?? 'arquivo', baixar: (d) => arquivo.download(d) });
        }
    for (const id of ids) {
      const arquivo = arquivos.get(id);
      if (!arquivo) {
        await aoBaixar({ id, titulo: id, caminho: null, erro: 'não está mais na turma' });
        continue;
      }
      // Uma pasta por arquivo: o nome vem do SIGAA e não pode sair dela.
      const sub = await mkdtemp(path.join(pasta, 'a-'));
      try {
        const caminho = path.resolve(await arquivo.baixar(sub));
        if (!caminho.startsWith(path.resolve(sub) + path.sep)) throw new Error('nome de arquivo inválido');
        await aoBaixar({ id, titulo: arquivo.titulo, caminho, erro: null });
      } catch (erro) {
        if (erro instanceof Error && erro.message === 'download cancelado') throw erro;
        await aoBaixar({ id, titulo: arquivo.titulo, caminho: null, erro: 'o SIGAA não entregou o arquivo' });
      } finally {
        await rm(sub, { recursive: true, force: true });
      }
    }
  }

  /** Navegação direta no portal (menu do SIGAA), para telas que a biblioteca não cobre. */
  private navegador(): NavegadorComArquivo {
    // Com mais de um vínculo, o SIGAA precisa saber qual está em uso.
    const troca = (this.vinculoAtual as unknown as { bondSwitchUrl?: URL | null } | null)?.bondSwitchUrl;
    const http = troca ? this.sigaa.httpFactory.createHttpWithBond(troca) : this.sigaa.httpFactory.createHttp();
    return {
      get: (caminho) => http.get(caminho, { noCache: true }),
      post: (caminho, valores) => http.post(caminho, valores, { noCache: true }),
      baixarPorPost: (caminho, valores, pasta) => http.downloadFileByPost(caminho, valores, pasta)
    };
  }

  async estrutura(pedido: PedidoEstrutura = {}): Promise<RespostaEstrutura> {
    const aluno = await this.aluno();
    // A matrícula começa pelo ano de entrada (ex.: 2024…).
    const ano = Number(aluno.matricula.slice(0, 4));
    return lerEstrutura(this.navegador(), aluno.curso, ano > 1990 && ano < 2100 ? ano : null, pedido);
  }

  async calendario(ano: string | null): Promise<CalendarioAcademico> {
    await this.vinculo();
    const atual = String(new Date().getFullYear());
    return lerCalendario(this.navegador(), ano, atual);
  }

  async boletimOficial(ano: string): Promise<{ total: number; percentual: number } | null> {
    await this.vinculo();
    if (!this.vinculoAtivo) return null;
    return lerBoletimOficial(this.navegador(), ano);
  }

  async declaracao(): Promise<Documento> {
    await this.vinculo();
    if (!this.vinculoAtivo) throw new ErroApi(409, 'invalido', 'A declaração de vínculo só pode ser emitida com o vínculo ativo.');
    return emitirDeclaracao(this.navegador());
  }

  /** Itens do menu do portal ligados a estas telas (só os nomes), para o diagnóstico. */
  async itensDoMenu(): Promise<string[]> {
    await this.vinculo();
    const portal = await this.navegador().get(PORTAL);
    return itensDoMenu(portal, /calendario|estrutura|declara|atestado|vinculo/i).map(
      (i) => `${i.rotulo} → ${i.acao ? 'ação do menu' : i.link ? 'link' : 'sem ação'}`
    );
  }

  async forumDoCurso(pedido: { pagina?: number; busca?: string } = {}): Promise<ForumDoCurso> {
    await this.vinculo();
    return lerForumDoCurso(this.navegador(), pedido);
  }

  async topicoDoForum(id: string, pagina = 1, lista: { pagina?: number; busca?: string } = {}): Promise<TopicoAberto> {
    await this.vinculo();
    return abrirTopicoDoForum(this.navegador(), id, pagina, lista);
  }

  async criarTopico(titulo: string, texto: string): Promise<TopicoCriado> {
    await this.vinculo();
    return criarTopicoNoForum(this.navegador(), titulo, texto);
  }

  async responderTopico(id: string, texto: string, lista: { pagina?: number; busca?: string } = {}): Promise<RespostaPublicada> {
    await this.vinculo();
    return responderTopicoDoForum(this.navegador(), id, texto, lista);
  }

  /** Formato do fórum do curso e de um tópico (sem textos nem nomes), para o diagnóstico. */
  async formatoDoForum(): Promise<string[]> {
    await this.vinculo();
    return formatoDoForum(this.navegador());
  }

  async sair(): Promise<void> {
    try {
      await this.conta.logoff();
    } finally {
      this.sigaa.close();
    }
  }
}

function paraTurma(c: CourseStudent): Turma {
  const area: Area = CODIGO_GERAL.test(c.code) ? 'geral' : 'tecnica';
  return {
    id: c.id,
    codigo: c.code,
    nome: formatarNome(c.title),
    numeroTurma: c.classNumber,
    area,
    cargaHoraria: c.workload,
    periodo: c.period,
    horarioOriginal: c.schedule,
    faixas: lerHorario(c.schedule)
  };
}

const TIPOS_ANEXO: Record<string, Anexo['tipo']> = {
  file: 'arquivo',
  homework: 'tarefa',
  quiz: 'questionario',
  forum: 'forum',
  webcontent: 'conteudo',
  survey: 'enquete',
  link: 'link',
  video: 'video'
};

function paraTopico(l: Lesson): Topico {
  return {
    id: l.id,
    titulo: l.title,
    texto: l.contentText,
    inicio: l.startDate.toISOString(),
    fim: l.endDate.toISOString(),
    anexos: l.attachments.map((a) => ({
      tipo: TIPOS_ANEXO[a.type] ?? 'conteudo',
      titulo: ('title' in a && a.title) || '',
      ...(a.type === 'file' && 'id' in a && a.id ? { id: String(a.id) } : {})
    }))
  };
}

function paraGrupoNotas(g: GradeGroup): GrupoNotas {
  const notas =
    g.type === 'only-average'
      ? []
      : g.grades.map((n) => ({
          nome: n.name,
          valor: n.value ?? null,
          maximo: 'maxValue' in n ? (n.maxValue ?? null) : null
        }));
  return { nome: g.name, valor: g.value ?? null, notas };
}
