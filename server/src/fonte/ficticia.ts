import {
  formatarNome,
  lerHorario,
  type Aluno,
  type Atividade,
  type EstruturaCurricular,
  type ForumDoCurso,
  type RespostaPublicada,
  type TopicoCriado,
  type Frequencia,
  type GrupoNotas,
  type Participantes,
  type PlanoDeCurso,
  type Tarefa,
  type Turma,
  type TopicoAberto,
  type RespostaEstrutura
} from 'compartilhado';
import { ErroApi, erros } from '../erros.js';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ArquivoBaixado, ContaSigaa, FonteSigaa } from './tipos.js';
import type { PedidoEstrutura } from './telas.js';

/**
 * Dados de exemplo (turma DSD3, 2026) para desenvolver e testar a interface sem entrar no SIGAA.
 * Qualquer usuário funciona; a senha "errada" simula credenciais inválidas e o usuário "formado"
 * simula quem já concluiu o curso (vínculo inativo, sem turmas).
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

/** Disciplinas da 2ª série no exemplo (a 1ª está na estrutura curricular). Química é a 9ª: em 2025 precisou da R2. */
const SEGUNDO_ANO: [codigo: string, nome: string, ch: number][] = [
  ['7FG.155', 'Matemática — 2ª série', 160],
  ['7FG.156', 'Língua Portuguesa — 2ª série', 80],
  ['7FG.157', 'Física — 2ª série', 120],
  ['7FG.158', 'Biologia — 2ª série', 80],
  ['7FG.159', 'Geografia — 2ª série', 80],
  ['7DSIS.016', 'Programação Orientada a Objetos', 160],
  ['7DSIS.017', 'Banco de Dados', 120],
  ['7DSIS.018', 'Programação para Web II', 80],
  ['7FG.160', 'Química — 2ª série', 80],
  ['7FG.161', 'Língua Estrangeira: Inglês — 2ª série', 80],
  ['7FG.162', 'Educação Física — 2ª série', 80]
];

/** Anos anteriores: as disciplinas da 1ª série (2024, ids 1xx) e da 2ª (2025, ids 2xx), já encerradas. */
function turmasDeTodosOsAnos(): Turma[] {
  const anteriores: [ano: string, prefixo: string, lista: [string, string, number][]][] = [
    ['2025', '2', SEGUNDO_ANO],
    ['2024', '1', ESTRUTURA.anos[0]!.disciplinas.map((d) => [d.codigo, d.nome, d.cargaHoraria ?? 80] as [string, string, number])]
  ];
  const antigas = anteriores.flatMap(([ano, prefixo, lista]) =>
    lista.map(([codigo, nome, ch], i): Turma => ({
      id: prefixo + String(i + 1).padStart(2, '0'),
      codigo,
      nome,
      numeroTurma: '01',
      area: codigo.includes('DSIS') ? 'tecnica' : 'geral',
      cargaHoraria: ch,
      periodo: ano,
      horarioOriginal: '',
      faixas: []
    }))
  );
  return [...turmas(), ...antigas];
}

/** Notas fechadas de um ano anterior; em 2025, Química precisou da R2. */
function notasAntigas(id: string): GrupoNotas[] {
  const base = Number(id.slice(1)) % 7;
  const valores = [14 + (base % 5), 20 + base, 13 + (base % 6), 21 + (base % 8)];
  const recuperou = id === '209';
  if (recuperou) valores.splice(0, 4, 10, 15, 11, 16);
  return [
    ...valores.map((v, i) => ({ nome: `${i + 1}o. Bimestre`, valor: v, notas: [] })),
    { nome: 'R1', valor: null, notas: [] },
    { nome: 'R2', valor: recuperou ? 36 : null, notas: [] },
    { nome: 'Resultado', valor: null, notas: [] }
  ];
}

function notas(id: string): GrupoNotas[] {
  const sub = (nome: string, valor: number | null, maximo: number | null = null) => ({
    nome,
    valor: valor === null ? null : Math.round(valor * 10) / 10,
    maximo
  });
  const recuperacoes: GrupoNotas[] = [
    { nome: 'R1', valor: null, notas: [] },
    { nome: 'R2', valor: null, notas: [] }
  ];
  if (id === '304') {
    // Mesma estrutura do "Ver Notas" de DBF: trabalhos B11–B15 no 1º bimestre, PP e TP nos outros.
    return [
      {
        nome: '1o. Bimestre',
        valor: 17,
        notas: [sub('B11', 1.3, 1.5), sub('B12', 1.3, 1.5), sub('B13', 2.7, 3), sub('B14', 2.7, 3), sub('B15', 2.7, 3), sub('B16', 6.4, 8)]
      },
      { nome: '2o. Bimestre', valor: 25, notas: [sub('PP01', 10, 15), sub('TP01', 15, 15)] },
      { nome: '3o. Bimestre', valor: 19, notas: [sub('PP02', 9, 10), sub('TP02', 10, 10)] },
      { nome: '4o. Bimestre', valor: null, notas: [sub('TP03', null, 15), sub('PP03', 0, 15)] },
      ...recuperacoes
    ];
  }
  // [1º, 2º, 3º, 4º] e, no 4º em andamento, [tirou, valia] da avaliação já lançada.
  const tabela: Record<string, [number, number, number, [number, number] | null]> = {
    '301': [17, 25, 20, null],
    '302': [13, 19, 16, [0, 10]],
    '303': [16, 26, 18, null],
    '305': [18, 27, 19, null],
    '306': [14, 22, 15, [5, 10]],
    '307': [15, 21, 15, [0, 10]],
    '308': [18, 29, 19, null],
    '309': [18, 24, 15, [2, 5]],
    '310': [15, 28, 19, null],
    '311': [13, 22, 12, null],
    '312': [17, 20, 14, [3, 10]],
    '313': [16, 24, 17, null]
  };
  const [b1, b2, b3, parcial] = tabela[id] ?? [12, 18, 11, null];
  const fechado = (i: number, valor: number, max: number): GrupoNotas => ({
    nome: `${i}o. Bimestre`,
    valor,
    notas: [sub('Prova', valor * 0.6, max * 0.6), sub('Trabalho', valor * 0.4, max * 0.4)]
  });
  return [
    fechado(1, b1, 20),
    fechado(2, b2, 30),
    fechado(3, b3, 20),
    {
      nome: '4o. Bimestre',
      valor: null,
      notas: parcial ? [sub('Prova', parcial[0], parcial[1]), sub('Trabalho', null, 30 - parcial[1])] : [sub('Prova', null, 18), sub('Trabalho', null, 12)]
    },
    ...recuperacoes
  ];
}

const TAREFAS_DBF: Tarefa[] = [
  ['Trabalho B11 (08/04)', 'Trabalho teórico (escrito) sobre o uso do Spring Initializr.', '2026-04-08', '2026-05-18', true, true],
  ['Trabalho B12 (08/04)', 'Trabalho teórico (escrito) sobre as anotações do Spring Web.', '2026-04-08', '2026-05-18', true, true],
  ['Trabalho B13', 'Trabalho prático, construção e teste de um controller com o método GET.', '2026-04-08', '2026-04-15', false, false],
  ['Trabalho B14', 'Trabalho prático, construção e teste de um controller com os métodos POST, PUT e DELETE.', '2026-04-08', '2026-04-15', false, false],
  [
    'Prova Prática III — Envio do projeto',
    'Enviar até o final da aula um arquivo compactado com todos os arquivos do projeto.',
    '2026-11-16',
    '2026-11-23',
    true,
    false
  ]
].map(([titulo, descricao, inicio, fim, enviada, corrigida], i) => ({
  id: `304-${i}`,
  titulo: titulo as string,
  descricao: descricao as string,
  inicio: new Date(`${inicio}T00:00:00-03:00`).toISOString(),
  fim: new Date(`${fim}T23:59:00-03:00`).toISOString(),
  valeNota: true,
  enviada: enviada as boolean,
  corrigida: corrigida as boolean
}));

function frequencia(id: string): Frequencia {
  // Uma aula por semana (2 aulas de 50 min), de fevereiro a dezembro.
  const total = FALTAS[id] ?? 0;
  const dias: Frequencia['dias'] = [];
  const inicio = new Date('2026-02-25T12:00:00-03:00');
  let restantes = total;
  for (let i = 0; i < 40; i++) {
    const d = new Date(inicio.getTime() + i * 7 * 86_400_000);
    if (d > new Date('2026-12-04T12:00:00-03:00')) break;
    const naoRegistrada = i % 9 === 8;
    const falta = !naoRegistrada && restantes > 0 && i % 5 === 3 ? 2 : 0;
    restantes -= falta;
    dias.push({ data: d.toISOString(), faltas: naoRegistrada ? null : falta });
  }
  return { totalFaltas: total, dias, estatisticas: [{ rotulo: 'Total de Faltas', valor: String(total) }] };
}

const NOMES = [
  'Ana Beatriz Costa',
  'Bruno Henrique Lima',
  'Carla Mendes Rocha',
  'Davi Souza Martins',
  'Eduarda Pires Nogueira',
  'Felipe Andrade Silva',
  'Gabriela Teixeira',
  'Heitor Campos Duarte',
  'Isabela Freitas Moura',
  'João Pedro Ribeiro',
  'Larissa Gomes Pacheco',
  'Mateus Oliveira Prado',
  'Natália Barros Cunha',
  'Otávio Reis Fonseca'
];

function participantes(id: string): Participantes {
  const tecnica = TURMAS.find((t) => t[0] === id)?.[1].includes('DSIS');
  return {
    docentes: [
      {
        nome: '',
        email: 'professor.exemplo@cefetmg.br',
        formacao: 'Mestrado',
        departamento: tecnica ? 'Departamento de Computação - TM' : 'Departamento de Formação Geral - TM'
      }
    ],
    discentes: NOMES.map((nome, i) => ({ nome, matricula: `2024200${String(1000 + i * 37)}` }))
  };
}

const ESTRUTURA: EstruturaCurricular = {
  codigo: '11309',
  curso: 'Técnico de Nível Médio em Desenvolvimento de Sistemas',
  turno: 'Matutino',
  anos: [
    {
      ano: 1,
      disciplinas: [
        ['7FG.143', 'Artes', 80],
        ['7FG.150', 'Química — 1ª série', 80],
        ['7FG.149', 'Física — 1ª série', 160],
        ['7DSIS.013', 'Fundamentos da Programação', 160],
        ['7DSIS.014', 'Infraestrutura de Hardware e Software I', 80],
        ['7FG.144', 'Educação Física — 1ª série', 80],
        ['7FG.147', 'Matemática — 1ª série', 160],
        ['7FG.153', 'Filosofia — 1ª série', 80],
        ['7DSIS.015', 'Programação para Web I', 80],
        ['7FG.154', 'Língua Estrangeira: Inglês — 1ª série', 80],
        ['7FG.146', 'Redação — 1ª série', 80],
        ['7FG.151', 'Geografia — 1ª série', 80],
        ['7FG.145', 'Língua Portuguesa — 1ª série', 80],
        ['7FG.152', 'História — 1ª série', 80],
        ['7FG.148', 'Biologia — 1ª série', 120]
      ].map(([codigo, nome, ch]) => ({ codigo: codigo as string, nome: nome as string, cargaHoraria: ch as number }))
    },
    { ano: 2, disciplinas: SEGUNDO_ANO.map(([codigo, nome, ch]) => ({ codigo, nome, cargaHoraria: ch })) },
    { ano: 3, disciplinas: TURMAS.map(([, codigo, nome, , , ch]) => ({ codigo, nome: formatarNome(nome), cargaHoraria: ch })) }
  ]
};

function data(dia: number, mes: number, hora = 23, min = 59): string {
  return new Date(2026, mes - 1, dia, hora, min).toISOString();
}

/** Data de alguns dias atrás, às tantas horas (para as notícias do exemplo parecerem recentes). */
function haDias(dias: number, hora: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  d.setHours(hora, 12, 0, 0);
  return d.toISOString();
}

/** Notícias inventadas, das mais recentes para as mais antigas (como o SIGAA lista). */
const NOTICIAS: Record<string, { id: string; titulo: string; dias: number; hora: number; texto: string }[]> = {
  '304': [
    {
      id: 'n1',
      titulo: 'Atividade 05 — Apresentação',
      dias: 0,
      hora: 10,
      texto: 'As apresentações da Atividade 05 serão na próxima aula, em ordem de chamada. Cada grupo tem 10 minutos.'
    },
    {
      id: 'n2',
      titulo: 'Planejamento — Próximas aulas',
      dias: 6,
      hora: 14,
      texto: 'Nas próximas duas semanas vamos ver segurança com Spring Security e testes. O roteiro está na aba Arquivos.'
    }
  ],
  '309': [
    {
      id: 'n3',
      titulo: 'Seminário de polímeros: ordem dos grupos',
      dias: 1,
      hora: 19,
      texto: 'A ordem das apresentações do seminário foi sorteada em sala. Quem faltou confira a lista no mural do laboratório.'
    },
    {
      id: 'n4',
      titulo: 'Uso obrigatório de jaleco no laboratório',
      dias: 9,
      hora: 8,
      texto: 'A partir da próxima prática, só entra no laboratório quem estiver de jaleco e sapato fechado.'
    }
  ],
  '307': [{ id: 'n5', titulo: 'Leitura para a próxima aula', dias: 3, hora: 16, texto: 'Leiam o capítulo 4 do livro (Era Vargas) antes da aula de quarta.' }]
};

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
    return new ContaFicticia(this.atraso, usuario.trim().toLowerCase() !== 'formado');
  }
}

class ContaFicticia implements ContaSigaa {
  constructor(
    private readonly atraso: number,
    private readonly ativo = true
  ) {}

  private async ok<T>(valor: T): Promise<T> {
    await espera(this.atraso);
    return valor;
  }

  private existe(turmaId: string): void {
    if (!turmasDeTodosOsAnos().some((t) => t.id === turmaId)) throw erros.naoEncontrado('Turma não encontrada.');
  }

  turmasDeTodosOsAnos() {
    return this.ok(this.ativo ? turmasDeTodosOsAnos() : turmasDeTodosOsAnos().filter((t) => t.periodo !== '2026'));
  }

  async situacaoFinal(turmaId: string) {
    return turmaId.startsWith('3') ? null : 'APR';
  }

  aluno(): Promise<Aluno> {
    return this.ok({
      nome: 'Aluno Exemplo da Silva',
      primeiroNome: 'Aluno',
      matricula: '20230000001',
      curso: 'Técnico de Nível Médio em Desenvolvimento de Sistemas',
      vinculoAtivo: this.ativo
    });
  }

  turmas() {
    return this.ok(this.ativo ? turmas() : []);
  }

  atividades() {
    return this.ok(this.ativo ? ATIVIDADES : []);
  }

  async noticias(turmaId: string, completas = false) {
    this.existe(turmaId);
    const lista = NOTICIAS[turmaId] ?? [];
    return this.ok(
      lista.map((n) => (completas ? { id: n.id, titulo: n.titulo, data: haDias(n.dias, n.hora), texto: n.texto } : { id: n.id, titulo: n.titulo }))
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
        anexos: [
          { tipo: 'tarefa' as const, titulo: 'Prova Prática III — Envio do projeto' },
          { tipo: 'arquivo' as const, titulo: 'Prova Prática III — enunciado.pdf', id: 'f3' },
          { tipo: 'arquivo' as const, titulo: 'Projeto base.zip', id: 'f4' }
        ]
      },
      {
        id: 't2',
        titulo: 'Spring Data JPA: relacionamentos',
        texto: 'Mapeamento @OneToMany e @ManyToOne, consultas derivadas.',
        inicio: data(9, 11, 0, 0),
        fim: data(9, 11),
        anexos: [{ tipo: 'arquivo' as const, titulo: 'Slides — Relacionamentos.pdf', id: 'f2' }]
      },
      {
        id: 't1',
        titulo: 'Spring Web e suas anotações',
        texto: 'Controladores REST, @GetMapping, @PostMapping e validação.',
        inicio: data(25, 3, 0, 0),
        fim: data(25, 3),
        anexos: [{ tipo: 'arquivo' as const, titulo: 'Introdução ao Spring Boot.pdf', id: 'f1' }]
      }
    ]);
  }

  async boletimOficial(ano: string) {
    // Como no SIGAA de verdade: o percentual é sobre as aulas já dadas (aqui, 9% de 80 faltas).
    return ano === String(new Date().getFullYear()) ? { total: 80, percentual: 9 } : null;
  }

  async baixarArquivos(turmaId: string, ids: string[], pasta: string, aoBaixar: (a: ArquivoBaixado) => Promise<void>) {
    this.existe(turmaId);
    const nomes: Record<string, string> = {
      f1: 'Introdução ao Spring Boot.pdf',
      f2: 'Slides — Relacionamentos.pdf',
      f3: 'Prova Prática III — enunciado.pdf',
      f4: 'Projeto base.zip'
    };
    for (const id of ids) {
      const nome = nomes[id];
      if (!nome) {
        await aoBaixar({ id, titulo: id, caminho: null, erro: 'não está mais na turma' });
        continue;
      }
      const caminho = path.join(pasta, nome);
      await writeFile(caminho, `Arquivo de exemplo: ${nome}\n`);
      await aoBaixar({ id, titulo: nome, caminho, erro: null });
    }
  }

  async tarefas(turmaId: string): Promise<Tarefa[]> {
    this.existe(turmaId);
    if (turmaId === '304') return this.ok(TAREFAS_DBF);
    return this.ok(
      ATIVIDADES.filter((a) => a.turmaId === turmaId && a.tipo === 'tarefa').map((a, i) => ({
        id: `${turmaId}-${i}`,
        titulo: a.titulo,
        descricao: null,
        inicio: data(1, 11, 0, 0),
        fim: a.data,
        valeNota: true,
        enviada: a.concluida,
        corrigida: false
      }))
    );
  }

  async frequencia(turmaId: string) {
    this.existe(turmaId);
    return this.ok(frequencia(turmaId));
  }

  async participantes(turmaId: string) {
    this.existe(turmaId);
    return this.ok(participantes(turmaId));
  }

  async plano(turmaId: string): Promise<PlanoDeCurso> {
    this.existe(turmaId);
    return this.ok({
      metodologia: 'Aulas expositivas e práticas em laboratório, com desenvolvimento de projetos.',
      avaliacao: 'Trabalhos práticos e teóricos em cada bimestre (20, 30, 20 e 30 pontos) e provas práticas.',
      horarioAtendimento: 'Quarta-feira, 13h30 às 15h00, sala dos professores.',
      cronograma: [
        { descricao: 'Arquitetura de aplicações web e Spring Initializr', inicio: data(25, 2, 0, 0), fim: data(11, 3, 0, 0) },
        { descricao: 'Spring Web: controladores REST', inicio: data(18, 3, 0, 0), fim: data(15, 4, 0, 0) },
        { descricao: 'Persistência com Spring Data JPA', inicio: data(22, 4, 0, 0), fim: data(30, 6, 0, 0) }
      ],
      avaliacoes: [],
      referencias: ['WALLS, Craig. Spring in Action. 6. ed. Manning, 2022.'],
      complementares: []
    });
  }

  calendario(ano: string | null) {
    const a = ano ?? '2026';
    if (a !== '2026' && a !== '2025') throw erros.naoEncontrado(`Não há calendário de ${a} no SIGAA.`);
    const d = (dia: string) => `${a}-${dia}`;
    const etapa = (n: number, inicio: string, fim: string) => ({
      nome: `${n}º bimestre`,
      inicio: d(inicio),
      fim: d(fim),
      eventos: [
        { nome: `Início do ${n}o. Bimestre`, data: d(inicio) },
        { nome: `Fim do ${n}o. Bimestre`, data: d(fim) },
        { nome: 'Fim do Período de Lançamento de Notas', data: d('12-09') }
      ]
    });
    return this.ok({
      ano: a,
      nivel: 'TÉCNICO INTEGRADO',
      unidade: 'COORDENAÇÃO DE REGISTRO ACADÊMICO - TM',
      periodos: [
        { nome: 'Período Letivo', inicio: d('02-23'), fim: d('12-09') },
        { nome: 'Período de Matrícula pelos Coordenadores', inicio: d('02-23'), fim: d('02-23') },
        { nome: 'Período de Confirmação de Vínculo dos Discentes', inicio: d('02-02'), fim: d('02-22') }
      ],
      etapas: [etapa(1, '02-23', '05-08'), etapa(2, '05-11', '07-17'), etapa(3, '08-03', '10-03'), etapa(4, '10-05', '12-04')],
      anos: ['2027', '2026', '2025', '2024', '2023', '2022']
    });
  }

  forumDoCurso(pedido: { pagina?: number; busca?: string } = {}): Promise<ForumDoCurso> {
    // Demonstração: 2 tópicos por página, para dar para ver a troca de página.
    const busca = pedido.busca?.trim().toLowerCase() || '';
    const todos = FORUM.topicos.filter((t) => !busca || t.titulo.toLowerCase().includes(busca));
    const paginas = Math.max(1, Math.ceil(todos.length / 2));
    const pagina = Math.min(Math.max(1, pedido.pagina ?? 1), paginas);
    const topicos = todos.slice((pagina - 1) * 2, pagina * 2).map(({ mensagens: m, ...t }) => ({ ...t, respostas: m.length - 1 }));
    return this.ok({ titulo: FORUM.titulo, topicos, pagina, paginas, busca: busca || null });
  }

  topicoDoForum(id: string, pagina = 1): Promise<TopicoAberto> {
    const t = FORUM.topicos.find((x) => x.id === id);
    if (!t) throw erros.naoEncontrado('Não achei este tópico na lista do fórum. Volte à lista e abra de novo.');
    // Demonstração: 2 mensagens por página.
    const paginas = Math.max(1, Math.ceil(t.mensagens.length / 2));
    const p = Math.min(Math.max(1, pagina), paginas);
    return this.ok({ id, titulo: t.titulo, mensagens: t.mensagens.slice((p - 1) * 2, p * 2), pagina: p, paginas });
  }

  // Demonstração: publica só na memória deste servidor (nada vai para o SIGAA).
  criarTopico(titulo: string, texto: string): Promise<TopicoCriado> {
    const id = String(9100 + FORUM.topicos.length);
    const agora = new Date().toISOString().slice(0, 19);
    FORUM.topicos.unshift({ id, titulo, autor: 'ALUNO DE EXEMPLO', data: agora, mensagens: [{ autor: 'ALUNO DE EXEMPLO', data: agora, texto }] });
    return this.ok({ conferido: true, id });
  }

  async responderTopico(id: string, texto: string): Promise<RespostaPublicada> {
    const t = FORUM.topicos.find((x) => x.id === id);
    if (!t) throw erros.naoEncontrado('Não achei este tópico na lista do fórum. Volte à lista e abra de novo.');
    t.mensagens.push({ autor: 'ALUNO DE EXEMPLO', data: new Date().toISOString().slice(0, 19), texto });
    const paginas = Math.ceil(t.mensagens.length / 2);
    return this.ok({ conferido: true, topico: await this.topicoDoForum(id, paginas) });
  }

  async declaracao() {
    if (!this.ativo) throw new ErroApi(409, 'invalido', 'A declaração de vínculo só pode ser emitida com o vínculo ativo.');
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Declaração de vínculo</title>
<style>body{font-family:serif;max-width:760px;margin:40px auto;padding:0 24px;line-height:1.6}h1{text-align:center;font-size:20px}.exemplo{font-family:system-ui;background:#fff4d6;border:1px solid #e3c36b;padding:8px 12px;border-radius:8px}</style></head>
<body><p class="exemplo">Exemplo do modo de demonstração — não é um documento.</p><h1>DECLARAÇÃO DE VÍNCULO</h1>
<p>Declaramos, para os devidos fins, que <b>ALUNO DE EXEMPLO</b>, matrícula 20240000000, é aluno(a) regularmente matriculado(a) no curso
Técnico de Nível Médio em Desenvolvimento de Sistemas do CEFET-MG, campus Timóteo, no ano letivo de 2026.</p>
<p>Código de verificação: EXEMPLO-0000</p></body></html>`;
    return this.ok({ tipo: 'html' as const, conteudo: Buffer.from(html, 'utf8') });
  }

  estrutura(pedido: PedidoEstrutura = {}) {
    // Demonstração: dois cursos e três versões do de Desenvolvimento de Sistemas.
    const cursos = [
      { valor: '22', nome: 'Desenvolvimento de Sistemas (Integrado) - Timóteo' },
      { valor: '11', nome: 'Edificações (Integrado) - Timóteo' }
    ];
    const curso = pedido.curso ?? '22';
    if (!cursos.some((c) => c.valor === curso)) throw erros.naoEncontrado('Curso não encontrado no SIGAA.');
    const versoes =
      curso === '22'
        ? [
            { codigo: '11309', ano: 2024, ativa: true },
            { codigo: '10870', ano: 2019, ativa: false },
            { codigo: '11720', ano: 2027, ativa: true }
          ]
        : [{ codigo: '9001', ano: 2022, ativa: true }];
    const codigo = pedido.codigo ?? versoes[0]!.codigo;
    if (!versoes.some((v) => v.codigo === codigo)) throw erros.naoEncontrado('Essa versão da estrutura não está na lista do SIGAA.');
    const estrutura: EstruturaCurricular =
      codigo === '11309'
        ? ESTRUTURA
        : {
            ...ESTRUTURA,
            codigo,
            curso: cursos.find((c) => c.valor === curso)!.nome,
            anos: ESTRUTURA.anos.map((a) => ({ ...a, disciplinas: a.disciplinas.slice(0, Math.max(3, a.disciplinas.length - (codigo === '10870' ? 2 : 4))) }))
          };
    const resposta: RespostaEstrutura = { estrutura, versoes, cursos, curso, cursoDoAluno: '22', codigoDoAluno: '11309' };
    return this.ok(resposta);
  }

  async notas(turmaId: string) {
    this.existe(turmaId);
    return this.ok(turmaId.startsWith('3') ? notas(turmaId) : notasAntigas(turmaId));
  }

  async faltas(turmaId: string) {
    this.existe(turmaId);
    return this.ok(FALTAS['3' + turmaId.slice(1)] ?? 0);
  }

  async sair() {
    await espera(this.atraso);
  }
}

/** Fórum do curso da demonstração (tópicos e pessoas inventados). */
const FORUM = {
  titulo: 'FÓRUM DO CURSO DE TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS',
  topicos: [
    {
      id: '9001',
      titulo: 'Alguém tem o material de revisão de Banco de Dados?',
      autor: 'ALUNA DE EXEMPLO UM',
      data: '2026-11-28T19:42:10',
      mensagens: [
        { autor: 'ALUNA DE EXEMPLO UM', data: '2026-11-28T19:42:10', texto: 'Perdi a aula de quinta.\nAlguém tem os slides da revisão para a prova?' },
        { autor: 'ALUNO DE EXEMPLO DOIS', data: '2026-11-28T20:05:31', texto: 'Estão na aba Arquivos da turma, aula 31.' },
        { autor: 'ALUNA DE EXEMPLO UM', data: '2026-11-28T20:11:02', texto: 'Achei, valeu!' },
        { autor: 'ALUNO DE EXEMPLO DOIS', data: '2026-11-28T20:15:40', texto: 'De nada! Boa prova.' }
      ]
    },
    {
      id: '9002',
      titulo: 'Grupo de estudos para o ENEM',
      autor: 'ALUNO DE EXEMPLO TRÊS',
      data: '2026-11-20T12:30:00',
      mensagens: [
        {
          autor: 'ALUNO DE EXEMPLO TRÊS',
          data: '2026-11-20T12:30:00',
          texto: 'Vamos montar um grupo para estudar na biblioteca às terças, depois do almoço. Quem topa?'
        },
        { autor: 'ALUNA DE EXEMPLO QUATRO', data: '2026-11-20T13:02:45', texto: 'Eu! Posso levar as listas de matemática.' }
      ]
    },
    {
      id: '9003',
      titulo: 'Horário da semana de provas',
      autor: 'COORDENAÇÃO DE EXEMPLO',
      data: '2026-11-09T08:15:00',
      mensagens: [{ autor: 'COORDENAÇÃO DE EXEMPLO', data: '2026-11-09T08:15:00', texto: 'O horário da semana de provas já está no mural do Bloco B.' }]
    }
  ]
};
