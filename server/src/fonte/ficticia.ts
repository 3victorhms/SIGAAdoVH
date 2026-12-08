import { formatarNome, lerHorario, type Aluno, type Atividade, type GrupoNotas, type Turma } from 'compartilhado';
import { erros } from '../erros.js';
import type { ContaSigaa, FonteSigaa } from './tipos.js';

/**
 * Dados de exemplo (turma DSD3, 2026) para desenvolver e testar a interface sem entrar no SIGAA.
 * Qualquer usuário funciona; a senha "errada" simula credenciais inválidas.
 * Nada aqui é de um aluno real.
 */

type Bruta = [id: string, codigo: string, nome: string, turma: string, horario: string, ch: number];

const TURMAS: Bruta[] = [
  ['301', '7FG.031', 'REDAÇÃO', '01', '2M34', 40],
  ['302', '7FG.032', 'SOCIOLOGIA', '01', '25M56', 80],
  ['303', '7DSIS.011', 'EMPREENDEDORISMO', '01', '2T23', 40],
  ['304', '7DSIS.008', 'DESENVOLVIMENTO BASEADO EM FRAMEWORKS', '02', '2T45', 80],
  ['305', '7DSIS.009', 'INFRAESTRUTURA DE HARDWARE E SOFTWARE II', '02', '3M12', 80],
  ['306', '7DSIS.010', 'SISTEMAS INTEGRADOS DE HARDWARE E SOFTWARE', '02', '3M34', 80],
  ['307', '7FG.033', 'HISTÓRIA', '01', '3M56', 40],
  ['308', '7FG.034', 'LÍNGUA ESTRANGEIRA: INGLÊS - 3ª SÉRIE', '01', '4M12', 80],
  ['309', '7FG.035', 'QUÍMICA - 3ª SÉRIE', '01', '4M34', 80],
  ['310', '7FG.036', 'MATEMÁTICA - 3ª SÉRIE', '01', '4M56', 120],
  ['311', '7FG.037', 'FÍSICA - 3ª SÉRIE', '01', '5M34', 80],
  ['312', '7FG.038', 'LÍNGUA PORTUGUESA - 3ª SÉRIE', '01', '6M12', 80],
  ['313', '7DSIS.012', 'PROJETO PRÁTICO', '03', '6M34', 80]
];

const FALTAS: Record<string, number> = {
  '301': 4,
  '302': 6,
  '303': 2,
  '304': 14,
  '305': 8,
  '306': 10,
  '307': 3,
  '308': 5,
  '309': 7,
  '310': 9,
  '311': 6,
  '312': 4,
  '313': 2
};

function turmas(): Turma[] {
  return TURMAS.map(([id, codigo, nome, numeroTurma, horario, ch]) => ({
    id,
    codigo,
    nome: formatarNome(nome),
    numeroTurma,
    area: codigo.includes('DSIS') ? 'tecnica' : 'geral',
    cargaHoraria: ch,
    periodo: '2026',
    horarioOriginal: horario,
    faixas: lerHorario(horario)
  }));
}

function notas(id: string): GrupoNotas[] {
  // Notas diferentes por turma, mas sempre as mesmas para a mesma turma.
  const n = Number(id) % 7;
  const bimestre = (nome: string, valor: number | null, maximo: number): GrupoNotas => ({
    nome,
    valor,
    notas: [{ nome: 'Nota', valor, maximo }]
  });
  return [
    bimestre('1º Bimestre', 12 + n, 20),
    bimestre('2º Bimestre', 18 + n, 30),
    bimestre('3º Bimestre', 11 + (n % 5), 20),
    // Em metade das turmas o 4º bimestre ainda não saiu, para testar o "quanto falta".
    bimestre('4º Bimestre', n % 2 === 0 ? 17 + n : null, 30)
  ];
}

function data(dia: number, mes: number, hora = 23, min = 59): string {
  return new Date(2026, mes - 1, dia, hora, min).toISOString();
}

const ATIVIDADES: Atividade[] = [
  {
    tipo: 'tarefa',
    titulo: 'Atividade 10 — Envio dos projetos',
    turmaNome: 'Sistemas Integrados de Hardware e Software',
    turmaId: '306',
    data: data(1, 12),
    concluida: true
  },
  {
    tipo: 'tarefa',
    titulo: 'Prova Prática III — Envio do projeto',
    turmaNome: 'Desenvolvimento Baseado em Frameworks',
    turmaId: '304',
    data: data(23, 11),
    concluida: true
  },
  {
    tipo: 'avaliacao',
    titulo: 'Seminário — Unit 4',
    turmaNome: 'Língua Estrangeira: Inglês — 3ª série',
    turmaId: '308',
    data: data(10, 12, 7, 0),
    concluida: false
  },
  { tipo: 'questionario', titulo: 'Questionário de revisão', turmaNome: 'Química — 3ª série', turmaId: '309', data: data(14, 12), concluida: false }
];

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class FonteFicticia implements FonteSigaa {
  constructor(private readonly atraso = 120) {}

  async entrar(usuario: string, senha: string): Promise<ContaSigaa> {
    await espera(this.atraso);
    if (senha === 'errada') throw erros.credenciais();
    return new ContaFicticia(this.atraso);
  }
}

class ContaFicticia implements ContaSigaa {
  constructor(private readonly atraso: number) {}

  private async ok<T>(valor: T): Promise<T> {
    await espera(this.atraso);
    return valor;
  }

  private existe(turmaId: string): void {
    if (!TURMAS.some((t) => t[0] === turmaId)) throw erros.naoEncontrado('Turma não encontrada.');
  }

  aluno(): Promise<Aluno> {
    return this.ok({
      nome: 'Aluno Exemplo da Silva',
      primeiroNome: 'Aluno',
      matricula: '20230000001',
      curso: 'Técnico de Nível Médio em Desenvolvimento de Sistemas'
    });
  }

  turmas() {
    return this.ok(turmas());
  }

  atividades() {
    return this.ok(ATIVIDADES);
  }

  async noticias(turmaId: string) {
    this.existe(turmaId);
    return this.ok(
      turmaId === '304'
        ? [
            { id: 'n1', titulo: 'Atividade 05 — Apresentação' },
            { id: 'n2', titulo: 'Planejamento — Próximas aulas' }
          ]
        : []
    );
  }

  async topicos(turmaId: string) {
    this.existe(turmaId);
    return this.ok([
      {
        id: 't3',
        titulo: 'Prova Prática III',
        texto: 'Entrega do projeto final pelo SIGAA até as 23h59.',
        inicio: data(16, 11, 0, 0),
        fim: data(23, 11),
        anexos: [{ tipo: 'tarefa' as const, titulo: 'Prova Prática III — Envio do projeto' }]
      },
      {
        id: 't2',
        titulo: 'Spring Data JPA: relacionamentos',
        texto: 'Mapeamento @OneToMany e @ManyToOne, consultas derivadas.',
        inicio: data(9, 11, 0, 0),
        fim: data(9, 11),
        anexos: [{ tipo: 'arquivo' as const, titulo: 'Slides — Relacionamentos.pdf' }]
      },
      {
        id: 't1',
        titulo: 'Spring Web e suas anotações',
        texto: 'Controladores REST, @GetMapping, @PostMapping e validação.',
        inicio: data(25, 3, 0, 0),
        fim: data(25, 3),
        anexos: []
      }
    ]);
  }

  async tarefas(turmaId: string) {
    this.existe(turmaId);
    return this.ok(
      ATIVIDADES.filter((a) => a.turmaId === turmaId && a.tipo === 'tarefa').map((a, i) => ({
        id: `${turmaId}-${i}`,
        titulo: a.titulo,
        inicio: data(1, 11, 0, 0),
        fim: a.data
      }))
    );
  }

  async notas(turmaId: string) {
    this.existe(turmaId);
    return this.ok(notas(turmaId));
  }

  async faltas(turmaId: string) {
    this.existe(turmaId);
    return this.ok(FALTAS[turmaId] ?? 0);
  }

  async sair() {
    await espera(this.atraso);
  }
}
