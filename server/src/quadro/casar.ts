import { HORARIOS_TIMOTEO, type Faixa, type Turma } from 'compartilhado';
import type { AulaQuadro, PaginaQuadro, Quadro } from './ler-pdf.js';

/**
 * Junta o quadro de horários do campus às turmas do SIGAA:
 * 1. acha a página do aluno (DSD3, QuiD2…): a que tem mais siglas das disciplinas dele;
 * 2. liga cada sigla à disciplina ("DBF" → Desenvolvimento Baseado em Frameworks, "Socio" → Sociologia);
 * 3. nas aulas divididas (G1/G2, T1/T2/T3), fica só com o grupo do aluno, que é o número da
 *    turma no SIGAA (turma 02 = G2 ou T2).
 * Turmas que não casarem continuam com o horário do SIGAA.
 */
export function aplicarQuadro(turmas: Turma[], quadro: Quadro | null, hoje: Date = new Date()): Turma[] {
  if (!quadro || turmas.length === 0 || !valeAgora(quadro, turmas, hoje)) return turmas;

  const escolhida = escolherPagina(turmas, quadro.paginas);
  if (!escolhida) return turmas;
  const { pagina, ligacoes } = escolhida;

  const grupoGeral = grupoDoAluno(turmas, ligacoes);
  return turmas.map((turma) => {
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
    return { ...turma, faixas: minhas.map(paraFaixa), fonteHorario: 'campus' as const, quadro: pagina.turma };
  });
}

/** O quadro vale para o ano das turmas e a partir da data de vigência. */
function valeAgora(quadro: Quadro, turmas: Turma[], hoje: Date): boolean {
  if (!quadro.vigencia) return true;
  const ano = quadro.vigencia.slice(0, 4);
  if (!turmas.some((t) => t.periodo.startsWith(ano))) return false;
  const [a, m, d] = quadro.vigencia.split('-').map(Number);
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

function paraFaixa(a: AulaQuadro): Faixa {
  return {
    dia: a.dia,
    codigos: a.codigos,
    inicio: HORARIOS_TIMOTEO[a.codigos[0]!]?.[0] ?? null,
    fim: HORARIOS_TIMOTEO[a.codigos[a.codigos.length - 1]!]?.[1] ?? null,
    sala: a.sala,
    professor: a.professor
  };
}
