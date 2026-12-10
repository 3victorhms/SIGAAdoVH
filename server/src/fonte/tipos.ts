import type { Documento, PedidoEstrutura } from './telas.js';
import type {
  Aluno,
  ForumDoCurso,
  RespostaPublicada,
  TopicoAberto,
  TopicoCriado,
  Atividade,
  CalendarioAcademico,
  RespostaEstrutura,
  Frequencia,
  GrupoNotas,
  Noticia,
  Participantes,
  PlanoDeCurso,
  Tarefa,
  Topico,
  Turma
} from 'compartilhado';

/**
 * De onde vêm os dados: o SIGAA de verdade (fonte real) ou dados de exemplo (fonte fictícia).
 * As rotas só conhecem esta interface.
 */
export interface FonteSigaa {
  /** Faz login. Lança ErroApi 'credenciais' se usuário ou senha estiverem errados. */
  entrar(usuario: string, senha: string): Promise<ContaSigaa>;
}

/**
 * Uma conta logada. As chamadas NÃO podem rodar ao mesmo tempo na mesma conta
 * (o SIGAA guarda o estado da navegação na sessão); quem garante isso é a Sessao.
 */
export interface ContaSigaa {
  aluno(): Promise<Aluno>;
  turmas(): Promise<Turma[]>;
  atividades(): Promise<Atividade[]>;
  /** Com `completas`, abre as mais recentes para trazer data e texto (uma página do SIGAA por notícia). */
  noticias(turmaId: string, completas?: boolean): Promise<Noticia[]>;
  topicos(turmaId: string): Promise<Topico[]>;
  tarefas(turmaId: string): Promise<Tarefa[]>;
  notas(turmaId: string): Promise<GrupoNotas[]>;
  faltas(turmaId: string): Promise<number>;
  frequencia(turmaId: string): Promise<Frequencia>;
  participantes(turmaId: string): Promise<Participantes>;
  plano(turmaId: string): Promise<PlanoDeCurso>;
  /** Estrutura curricular do curso do aluno. */
  /** A estrutura do aluno, ou outra versão/curso (valores vindos da própria resposta). */
  estrutura(pedido?: PedidoEstrutura): Promise<RespostaEstrutura>;
  /** Calendário acadêmico do ano (ou do ano atual). */
  calendario(ano: string | null): Promise<CalendarioAcademico>;
  /** Declaração de vínculo emitida pelo SIGAA (documento oficial). */
  declaracao(): Promise<Documento>;
  /** Fórum do curso (só leitura): a lista completa de tópicos, com busca e página. */
  forumDoCurso(pedido?: { pagina?: number; busca?: string }): Promise<ForumDoCurso>;
  /** Uma página de mensagens de um tópico; `lista` é onde ele apareceu (página e busca). */
  topicoDoForum(id: string, pagina?: number, lista?: { pagina?: number; busca?: string }): Promise<TopicoAberto>;
  /** Publica um tópico novo no fórum do curso (só depois de a pessoa confirmar no app). */
  criarTopico(titulo: string, texto: string): Promise<TopicoCriado>;
  /** Publica uma resposta num tópico (só depois de a pessoa confirmar no app). */
  responderTopico(id: string, texto: string, lista?: { pagina?: number; busca?: string }): Promise<RespostaPublicada>;
  sair(): Promise<void>;
  /**
   * Só para o diagnóstico: formato (sem dados pessoais) das páginas lidas por último,
   * por exemplo os títulos da tabela de notas. A fonte fictícia não tem.
   */
  formatos?(turmaId?: string): Promise<Record<string, string[]>>;
  /** Só para o diagnóstico: formato do fórum do curso e de um tópico (sem textos, nomes nem matrículas). */
  formatoDoForum?(): Promise<string[]>;
  /** Turmas de todos os anos (para boletins de anos anteriores). */
  turmasDeTodosOsAnos(): Promise<Turma[]>;
  /** Situação final da turma no SIGAA (coluna "Sit."), lida junto com as notas. Chamar depois de notas(). */
  situacaoFinal(turmaId: string): Promise<string | null>;
  /** Total e percentual de faltas do boletim do SIGAA no ano (null se a tela não abrir). */
  boletimOficial(ano: string): Promise<{ total: number; percentual: number } | null>;
  /**
   * Baixa arquivos das aulas da turma, um de cada vez, numa pasta temporária. Para cada um chama
   * aoBaixar (o arquivo é apagado logo depois). Se aoBaixar lançar "download cancelado", para.
   */
  baixarArquivos(turmaId: string, ids: string[], pasta: string, aoBaixar: (a: ArquivoBaixado) => Promise<void>): Promise<void>;
}

export interface ArquivoBaixado {
  id: string;
  titulo: string;
  /** Caminho do arquivo baixado, ou null se não deu para baixar. */
  caminho: string | null;
  erro: string | null;
}
