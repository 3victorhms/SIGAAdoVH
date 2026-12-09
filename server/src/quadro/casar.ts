import { HORARIOS_TIMOTEO, type Faixa, type TabelaHorarios, type Turma } from 'compartilhado';
import type { AulaQuadro, PaginaQuadro } from './ler-pdf.js';

export interface ResultadoQuadro {
  turmas: Turma[];
  /** Horário de cada código para este aluno (do PDF, com os ajustes abaixo; ou o padrão). */
  horarios: TabelaHorarios;
  /** Linhas da grade como na página do aluno no PDF; null se o quadro não foi usado. */
  grade: string[] | null;
}

/**
 * O PDF imprime a mesma hora para cada código em todos os cursos, mas no técnico integrado
 * diurno (páginas DSD1, EdiD2, QuiD3…) a T3 é seguida da T2 e o intervalo da tarde vem depois dela.
 */
const AJUSTES: { pagina: RegExp; codigo: string; horario: [string, string] }[] = [{ pagina: /^[A-Za-z]+D\d+$/, codigo: 'T3', horario: ['14:40', '15:30'] }];

/**
 * Junta o quadro de horários do campus às turmas do SIGAA:
 * 1. acha a página do aluno (DSD3, QuiD2…): a que tem mais siglas das disciplinas dele;
 * 2. liga cada sigla à disciplina ("DBF" → Desenvolvimento Baseado em Frameworks, "Socio" → Sociologia);
 * 3. nas aulas divididas (G1/G2, T1/T2/T3), fica só com o grupo do aluno, que é o número da
 *    turma no SIGAA (turma 02 = G2 ou T2).
 * Turmas que não casarem continuam com o horário do SIGAA.
 */
export function aplicarQuadro(turmas: Turma[], paginas: PaginaQuadro[], hoje: Date = new Date()): ResultadoQuadro {
  const semQuadro: ResultadoQuadro = { turmas, horarios: HORARIOS_TIMOTEO, grade: null };
  const validas = paginas.filter((p) => valeAgora(p, turmas, hoje));
  if (validas.length === 0 || turmas.length === 0) return semQuadro;

  const escolhida = escolherPagina(turmas, validas);
  if (!escolhida) return semQuadro;
  const { pagina, ligacoes } = escolhida;
  const horarios = tabelaDaPagina(pagina);

  const grupoGeral = grupoDoAluno(turmas, ligacoes);
  const resultado = turmas.map((turma): Turma => {
    const aulas = ligacoes.get(turma.id);
    if (!aulas?.length) return { ...turma, fonteHorario: 'sigaa' };
    const numero = Number(turma.numeroTurma ?? '1') || 1;
    const minhas = aulas.filter((a) => {
      if (!a.grupo) return true;
      const digito = Number(a.grupo.slice(1));
      // Disciplinas gerais divididas (ex.: Inglês/Redação) costumam ser a turma 01 no SIGAA: usa o grupo do aluno.
      if (turma.area === 'geral' && numero === 1 && a.grupo.startsWith('G') && grupoGeral) return digito === grupoGeral;
      return digito === numero;
    });
    if (minhas.length === 0) return { ...turma, fonteHorario: 'sigaa' };
    return { ...turma, faixas: minhas.map((a) => paraFaixa(a, horarios)), fonteHorario: 'campus', quadro: pagina.turma };
  });

  // Linhas da grade: as da página do PDF, mais algum código que uma turma do SIGAA use fora dela.
  const grade = pagina.horarios.map(([codigo]) => codigo);
  for (const t of resultado) for (const f of t.faixas) for (const c of f.codigos) if (!grade.includes(c)) grade.push(c);
  const ordem = ['M', 'T', 'N'];
  grade.sort((a, b) => ordem.indexOf(a[0]!) - ordem.indexOf(b[0]!) || Number(a.slice(1)) - Number(b.slice(1)));
  return { turmas: resultado, horarios, grade };
}

/** Horas da página (o PDF traz a hora de cada código), com os ajustes do técnico diurno. */
function tabelaDaPagina(pagina: PaginaQuadro): TabelaHorarios {
  const tabela: TabelaHorarios = { ...HORARIOS_TIMOTEO };
  for (const [codigo, inicio, fim] of pagina.horarios) tabela[codigo] = [inicio, fim];
  for (const ajuste of AJUSTES) if (ajuste.pagina.test(pagina.turma)) tabela[ajuste.codigo] = ajuste.horario;
  return tabela;
}

/** A página vale para o ano das turmas e a partir da data de vigência do PDF. */
function valeAgora(pagina: PaginaQuadro, turmas: Turma[], hoje: Date): boolean {
  if (!pagina.vigencia) return true;
  const ano = pagina.vigencia.slice(0, 4);
  if (!turmas.some((t) => t.periodo.startsWith(ano))) return false;
  const [a, m, d] = pagina.vigencia.split('-').map(Number);
  return hoje >= new Date(a!, m! - 1, d!);
}

function escolherPagina(turmas: Turma[], paginas: PaginaQuadro[]): { pagina: PaginaQuadro; ligacoes: Map<string, AulaQuadro[]> } | null {
  let melhor: { pagina: PaginaQuadro; ligacoes: Map<string, AulaQuadro[]>; pontos: number } | null = null;
  for (const pagina of paginas) {
    const ligacoes = ligar(turmas, pagina);
    // Disciplinas técnicas são as que mais distinguem uma página da outra.
    const pontos = turmas.reduce((soma, t) => soma + (ligacoes.has(t.id) ? (t.area === 'tecnica' ? 3 : 1) : 0), 0);
    if (!melhor || pontos > melhor.pontos) melhor = { pagina, ligacoes, pontos };
  }
  // Pelo menos metade das turmas tem de aparecer na página, senão é melhor não arriscar.
  if (!melhor || melhor.ligacoes.size < Math.max(2, Math.ceil(turmas.length / 2))) return null;
  return melhor;
}

/** Liga cada sigla da página à disciplina que melhor combina com ela. */
function ligar(turmas: Turma[], pagina: PaginaQuadro): Map<string, AulaQuadro[]> {
  const siglas = [...new Set(pagina.aulas.map((a) => a.sigla))];
  const ligacoes = new Map<string, AulaQuadro[]>();
  for (const sigla of siglas) {
    let melhor: { turma: Turma; nota: number } | null = null;
    for (const turma of turmas) {
      const nota = combina(sigla, turma.nome);
      if (nota > 0 && (!melhor || nota > melhor.nota)) melhor = { turma, nota };
    }
    if (!melhor) continue;
    const lista = ligacoes.get(melhor.turma.id) ?? [];
    lista.push(...pagina.aulas.filter((a) => a.sigla === sigla));
    ligacoes.set(melhor.turma.id, lista);
  }
  return ligacoes;
}

const PALAVRAS_VAZIAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'EM', 'A', 'O', 'PARA', 'COM', 'NA', 'NO']);
const ROMANOS = new Set(['I', 'II', 'III', 'IV', 'V', 'VI']);

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Quanto uma sigla do quadro combina com o nome da disciplina (0 = não combina):
 * 3 = iniciais ("DBF", "SIdHeS", "IHS II", "L-FQ"); 2 = começo da primeira palavra ("Socio");
 * 1,5 = começo de outra palavra ("Ing" em "Língua Estrangeira: Inglês").
 */
export function combina(sigla: string, nome: string): number {
  const base = semAcento(nome.split(/\s+[—–]\s+|\s+-\s+\d/)[0]!).toUpperCase();
  const palavras = base
    .split(/[\s\-:/,.()]+/)
    .filter(Boolean)
    .filter((p) => !PALAVRAS_VAZIAS.has(p));
  const romanos = palavras.filter((p) => ROMANOS.has(p));
  const significativas = palavras.filter((p) => !ROMANOS.has(p));
  if (significativas.length === 0) return 0;

  const partes = semAcento(sigla).split(/\s+/).filter(Boolean);
  const romanosSigla = partes.filter((p) => ROMANOS.has(p.toUpperCase())).map((p) => p.toUpperCase());
  const corpo = partes.filter((p) => !ROMANOS.has(p.toUpperCase())).join('');
  if (!corpo) return 0;
  const mesmosRomanos = romanosSigla.join() === romanos.join();

  const iniciais = significativas.map((p) => p[0]).join('');
  const maiusculas = corpo.replace(/[^A-Z]/g, '');
  if (maiusculas.length >= 2 && maiusculas === iniciais && mesmosRomanos) return 3;
  const tudo = corpo.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (tudo.length >= 2 && tudo === iniciais && mesmosRomanos) return 3;

  if (tudo.length >= 3 && romanosSigla.length === 0) {
    // Disciplina de uma palavra só ganha de outra que só começa igual ("Qui" = Química, não Química Orgânica).
    if (significativas[0]!.startsWith(tudo)) return significativas.length === 1 ? 2.5 : 2;
    if (significativas.some((p) => p.startsWith(tudo))) return 1.5;
  }
  return 0;
}

/** Grupo (1, 2…) do aluno nas divisões em G, tirado das disciplinas técnicas divididas em G1/G2. */
function grupoDoAluno(turmas: Turma[], ligacoes: Map<string, AulaQuadro[]>): number | null {
  const votos = new Map<number, number>();
  for (const turma of turmas) {
    if (turma.area !== 'tecnica') continue;
    const numero = Number(turma.numeroTurma ?? '');
    const aulas = ligacoes.get(turma.id) ?? [];
    if (numero && aulas.some((a) => a.grupo?.startsWith('G'))) votos.set(numero, (votos.get(numero) ?? 0) + 1);
  }
  return [...votos].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function paraFaixa(a: AulaQuadro, horarios: TabelaHorarios): Faixa {
  return {
    dia: a.dia,
    codigos: a.codigos,
    inicio: horarios[a.codigos[0]!]?.[0] ?? null,
    fim: horarios[a.codigos[a.codigos.length - 1]!]?.[1] ?? null,
    sala: a.sala,
    professor: a.professor
  };
}
