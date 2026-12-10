import type { FaltasOficiais } from './notas.js';
// Formato dos dados que o servidor entrega para a interface.
// Datas vão como texto ISO 8601 (ex.: "2026-12-07T14:46:00.000Z").

export type Area = 'tecnica' | 'geral';

export interface Aluno {
  nome: string;
  /** Primeiro nome, para a saudação ("Olá, Maria"). */
  primeiroNome: string;
  matricula: string;
  curso: string;
  /**
   * false quando o vínculo de aluno não está mais ativo (curso concluído, cancelado, trancado…).
   * Nesse caso não há turmas no ano atual.
   */
  vinculoAtivo: boolean;
}

/** Dia da semana no padrão do SIGAA: 2 = segunda … 7 = sábado. */
export type DiaSigaa = 2 | 3 | 4 | 5 | 6 | 7;

/** Um bloco de aulas seguidas da mesma turma no mesmo dia (ex.: T2–T3, 13:50–15:45). */
export interface Faixa {
  dia: DiaSigaa;
  /** Códigos dos horários, na ordem (ex.: ["T2", "T3"]). */
  codigos: string[];
  /** "HH:MM", ou null se o horário desse código não estiver na tabela do campus. */
  inicio: string | null;
  fim: string | null;
  /** Sala e professor, quando o horário veio do quadro de horários do campus (PDF). */
  sala?: string | null;
  professor?: string | null;
}

export interface Turma {
  id: string;
  /** Código da disciplina (ex.: "7DSIS.008"). */
  codigo: string;
  /** Nome já formatado (ex.: "Desenvolvimento Baseado em Frameworks"). */
  nome: string;
  /** Número da turma no SIGAA (ex.: "02"), que define o grupo (G2, T2…). */
  numeroTurma: string | null;
  area: Area;
  /** Carga horária total, como o SIGAA mostra (coluna "CH Total"). */
  cargaHoraria: number | null;
  periodo: string;
  /** Texto original da coluna "Horário", para conferência. */
  horarioOriginal: string;
  faixas: Faixa[];
  /**
   * De onde veio o horário: "campus" = quadro de horários publicado pelo campus (PDF),
   * mais confiável nas turmas divididas; "sigaa" = coluna Horário do SIGAA.
   */
  fonteHorario?: 'campus' | 'sigaa' | 'manual';
  /** Turma no quadro do campus (ex.: "DSD3"), quando o horário veio de lá. */
  quadro?: string;
  /** Só na interface: o horário antes do ajuste manual e se ele mudou depois do ajuste. */
  horarioAnterior?: Faixa[];
  ajusteDesatualizado?: boolean;
}

export type TipoAtividade = 'tarefa' | 'avaliacao' | 'questionario';

export interface Atividade {
  tipo: TipoAtividade;
  titulo: string;
  turmaNome: string;
  turmaId: string | null;
  /** Data limite (ISO). */
  data: string;
  /** O SIGAA marca como concluída (enviada ou prazo encerrado). */
  concluida: boolean;
}

export interface Noticia {
  id: string;
  titulo: string;
  /** Só quando a notícia foi aberta (página "Notícias das turmas"): quando o professor publicou (ISO). */
  data?: string | null;
  /** Só quando a notícia foi aberta: o texto, sem formatação. */
  texto?: string | null;
}

export interface Anexo {
  tipo: 'arquivo' | 'tarefa' | 'questionario' | 'forum' | 'conteudo' | 'enquete' | 'link' | 'video';
  titulo: string;
  /** Só em arquivos: identificador no SIGAA, para baixar pelo app. */
  id?: string;
}

export interface Topico {
  id: string;
  titulo: string;
  texto: string;
  inicio: string;
  fim: string;
  anexos: Anexo[];
}

export interface Tarefa {
  id: string | null;
  titulo: string;
  descricao: string | null;
  inicio: string;
  fim: string;
  /** "Possui nota" no SIGAA (null se não informado). */
  valeNota: boolean | null;
  /** Se você já enviou (null se o SIGAA não mostrou). */
  enviada: boolean | null;
  /** Se o professor marcou como corrigida (null se não informado). */
  corrigida: boolean | null;
}

export interface DiaFrequencia {
  data: string;
  /** Faltas no dia (0 = presente) ou null quando a frequência não foi registrada. */
  faltas: number | null;
}

export interface Frequencia {
  totalFaltas: number;
  dias: DiaFrequencia[];
  /** Estatísticas mostradas pelo SIGAA abaixo do quadro ("Total de Faltas: 14"…). */
  estatisticas: { rotulo: string; valor: string }[];
}

export interface Docente {
  nome: string;
  email: string | null;
  formacao: string | null;
  departamento: string | null;
}

export interface Discente {
  nome: string;
  matricula: string | null;
}

export interface Participantes {
  docentes: Docente[];
  discentes: Discente[];
}

export interface PlanoDeCurso {
  metodologia: string | null;
  avaliacao: string | null;
  horarioAtendimento: string | null;
  cronograma: { descricao: string; inicio: string | null; fim: string | null }[];
  avaliacoes: { descricao: string; data: string | null }[];
  referencias: string[];
  complementares: string[];
}

export interface DisciplinaCurricular {
  codigo: string;
  nome: string;
  cargaHoraria: number | null;
}

export interface EstruturaCurricular {
  codigo: string;
  curso: string;
  turno: string | null;
  anos: { ano: number; disciplinas: DisciplinaCurricular[] }[];
}

/** Uma versão da estrutura de um curso (o SIGAA lista várias: antigas, a atual e as próximas). */
export interface VersaoEstrutura {
  codigo: string;
  /** Ano em que entrou em vigor. */
  ano: number | null;
  ativa: boolean;
}

export interface CursoComEstrutura {
  /** Valor da opção no SIGAA, para pedir as estruturas deste curso. */
  valor: string;
  nome: string;
}

export interface RespostaEstrutura {
  estrutura: EstruturaCurricular;
  /** Versões do curso mostrado; a mostrada tem o código de `estrutura.codigo`. */
  versoes: VersaoEstrutura[];
  /** Todos os cursos que o SIGAA deixa consultar (vazio se não houver a busca). */
  cursos: CursoComEstrutura[];
  /** Curso mostrado (valor de `cursos`), se o SIGAA informar. */
  curso: string | null;
  /** Curso e versão do aluno, para marcar "sua" e "cursando". */
  cursoDoAluno: string | null;
  codigoDoAluno: string | null;
}

export interface PeriodoCalendario {
  nome: string;
  /** AAAA-MM-DD */
  inicio: string;
  fim: string;
}

export interface EventoCalendario {
  nome: string;
  /** AAAA-MM-DD */
  data: string;
}

/** Uma etapa do ano (ex.: "1º bimestre") com início, fim e prazos. */
export interface EtapaCalendario {
  nome: string;
  inicio: string | null;
  fim: string | null;
  eventos: EventoCalendario[];
}

export interface CalendarioAcademico {
  ano: string;
  nivel: string | null;
  unidade: string | null;
  /** Período letivo, matrícula, confirmação de vínculo… */
  periodos: PeriodoCalendario[];
  etapas: EtapaCalendario[];
  /** Anos com calendário no SIGAA, do mais recente ao mais antigo. */
  anos: string[];
}

export interface NotaParcial {
  nome: string;
  valor: number | null;
  /** Valor máximo, quando o SIGAA informa (soma de notas). */
  maximo: number | null;
}

export interface GrupoNotas {
  nome: string;
  valor: number | null;
  notas: NotaParcial[];
}

export interface NotasTurma {
  turmaId: string;
  grupos: GrupoNotas[];
}

export interface FaltasTurma {
  turmaId: string;
  total: number;
}

/**
 * Cada parte de uma tela vem separada: se uma falhar (ex.: notícias),
 * o resto continua aparecendo.
 */
export type Secao<T> = { ok: true; dados: T } | { ok: false; erro: string };

// ---------- respostas da API

export interface RespostaSessao {
  aluno: Aluno;
  /** Quando a sessão expira por inatividade (ISO). */
  expiraEm: string;
}

export interface RespostaInicio {
  aluno: Aluno;
  turmas: Turma[];
  atividades: Secao<Atividade[]>;
  /** Horário de cada código (M1, T3, N2…) para este aluno: do quadro do campus, ou o padrão. */
  horarios: Record<string, [string, string]>;
  /** Linhas da grade do Horário como no quadro do campus (ex.: M1…M6, T2…T5); null = calcular. */
  grade: string[] | null;
}

export interface RespostaTurma {
  turma: Turma;
  noticias: Secao<Noticia[]>;
  topicos: Secao<Topico[]>;
  tarefas: Secao<Tarefa[]>;
}

export interface NotasEFaltas {
  turmaId: string;
  notas: Secao<GrupoNotas[]>;
  faltas: Secao<number>;
  /** Situação final escrita pelo SIGAA (coluna "Sit.", ex.: "APR", "REP"); null durante o ano. */
  situacao: string | null;
}

export interface RespostaNotas {
  /** Ano deste boletim. */
  periodo: string;
  /** Ano letivo atual (o boletim que dá para simular). */
  periodoAtual: string;
  /** Anos com turmas no SIGAA, do mais recente ao mais antigo. */
  anos: string[];
  /** Turmas do ano deste boletim. */
  turmasDoAno: Turma[];
  turmas: NotasEFaltas[];
  /**
   * Como ler a carga horária para calcular o total de aulas do ano:
   * "aulas" (já está em aulas de 50 min), "horas" (horas-relógio) ou null (não configurado:
   * a interface mostra só o total de faltas, sem estimar o limite).
   */
  cargaHorariaEm: 'aulas' | 'horas' | null;
  /** Total e percentual de faltas do boletim do SIGAA (só no ano atual), se deu para ler. */
  faltasOficiais?: FaltasOficiais | null;
}

export interface RespostaAgenda {
  /** Link de uso rápido (5 minutos) para o arquivo .ics. */
  url: string;
  eventos: number;
  /** O calendário acadêmico não abriu: as aulas vão até o fim do período, sem pular feriados. */
  semCalendario: boolean;
}

export interface RespostaDownload {
  /** Link de uso único (5 minutos) para o arquivo ou o .zip. */
  url: string;
}

export interface RespostaRelato {
  enviado: boolean;
  /** Sem envio automático: link para abrir o relato no GitHub. */
  link: string | null;
}

export interface RespostaErro {
  codigo: 'credenciais' | 'sessao_expirada' | 'nao_autenticado' | 'sigaa_indisponivel' | 'muitas_tentativas' | 'invalido' | 'nao_encontrado' | 'interno';
  mensagem: string;
}

/** Fórum do curso (o do portal do aluno, que todos os alunos do curso e a coordenação veem). */
export interface TopicoDoForum {
  /** Número do tópico no SIGAA (idForumMensagem). */
  id: string;
  titulo: string;
  /** Nome de quem abriu o tópico, como o SIGAA mostra. */
  autor: string;
  respostas: number;
  /** Última postagem (na lista completa) ou criação (nos recentes do portal): "2026-11-18T11:09:00", hora local. */
  data: string | null;
}

export interface ForumDoCurso {
  /** Ex.: "Fórum do curso de técnico de nível médio em desenvolvimento de sistemas". */
  titulo: string | null;
  topicos: TopicoDoForum[];
  /** Página da lista completa (1…paginas). */
  pagina: number;
  paginas: number;
  /** Busca aplicada (título), ou null. */
  busca: string | null;
}

export interface MensagemDoForum {
  autor: string;
  data: string | null;
  /** Texto da mensagem, com as quebras de linha. */
  texto: string;
}

export interface TopicoAberto {
  id: string;
  titulo: string | null;
  mensagens: MensagemDoForum[];
  pagina: number;
  paginas: number;
}

/** Resposta ao criar tópico: `conferido` = o tópico apareceu na lista do fórum depois de enviar. */
export interface TopicoCriado {
  conferido: boolean;
  id: string | null;
}

/** Resposta ao responder: a última página do tópico e se a mensagem enviada apareceu no fim dela. */
export interface RespostaPublicada {
  conferido: boolean;
  topico: TopicoAberto;
}
