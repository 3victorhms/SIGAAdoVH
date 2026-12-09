import type { DiaSigaa } from 'compartilhado';

/**
 * Lê o PDF de horários do campus (gerado pelo aSc TimeTables): uma página por turma
 * (DSD3, QuiD2…), colunas Seg–Sex, linhas M1…T5. Cada aula é um cartão com o professor
 * no alto à direita, a sigla da disciplina no centro, a sala embaixo à esquerda e,
 * quando a turma se divide, o grupo (G1, G2, T1…) embaixo à direita.
 *
 * Usa só o texto e a posição de cada pedaço de texto. Se o campus mudar o modelo do PDF,
 * a leitura devolve menos aulas (ou nenhuma) e o app volta ao horário do SIGAA.
 */

export interface AulaQuadro {
  dia: DiaSigaa;
  /** Horários seguidos, ex.: ['T4', 'T5']. */
  codigos: string[];
  /** Sigla como está no PDF, ex.: "DBF", "IHS II", "L-FQ". */
  sigla: string;
  professor: string | null;
  sala: string | null;
  /** "G2", "T1"… quando a turma se divide; null quando é a turma inteira. */
  grupo: string | null;
}

export interface PaginaQuadro {
  /** Nome da turma no PDF, ex.: "DSD3", "MetN2", "EC4 - 2023". */
  turma: string;
  /** Horários na ordem em que aparecem na página, com hora de início e fim (ex.: M1 → 07:00–07:50). */
  horarios: [codigo: string, inicio: string, fim: string][];
  aulas: AulaQuadro[];
  /** Data "em vigor a partir de" do PDF desta página (AAAA-MM-DD). */
  vigencia?: string | null;
  /** Endereço do PDF de onde a página veio. */
  documento?: string;
}

export interface Quadro {
  /** Data "em vigor a partir de", no formato AAAA-MM-DD, se o PDF disser. */
  vigencia: string | null;
  paginas: PaginaQuadro[];
}

/** Pedaço de texto com posição: x à esquerda, y da linha de base contado de cima, largura e altura. */
export interface Texto {
  s: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const DIAS: Record<string, DiaSigaa> = { seg: 2, ter: 3, qua: 4, qui: 5, sex: 6, sab: 7, sáb: 7 };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export async function lerQuadroPdf(dados: Uint8Array): Promise<Quadro> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const tarefa = getDocument({ data: dados, verbosity: 0 });
  const pdf = await tarefa.promise;
  try {
    const paginas: PaginaQuadro[] = [];
    let vigencia: string | null = null;
    for (let n = 1; n <= pdf.numPages; n++) {
      const pagina = await pdf.getPage(n);
      const altura = pagina.getViewport({ scale: 1 }).height;
      const conteudo = await pagina.getTextContent();
      const textos: Texto[] = [];
      for (const item of conteudo.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        textos.push({ s: item.str.trim(), x: item.transform[4], y: altura - item.transform[5], w: item.width, h: item.height });
      }
      vigencia ??= lerVigencia(textos);
      const lida = lerPagina(textos);
      if (lida) paginas.push(lida);
    }
    for (const p of paginas) p.vigencia = vigencia;
    return { vigencia, paginas };
  } finally {
    await tarefa.destroy();
  }
}

function lerVigencia(textos: Texto[]): string | null {
  for (const t of textos) {
    const m = t.s.toLowerCase().match(/a partir de (\d{1,2}) de ([a-zç]+) de (\d{4})/);
    const mes = m ? MESES.indexOf(m[2]!) : -1;
    if (m && mes >= 0) return `${m[3]}-${String(mes + 1).padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  }
  return null;
}

interface Linha {
  codigo: string;
  topo: number;
  base: number;
}

interface Coluna {
  dia: DiaSigaa;
  esq: number;
  dir: number;
}

/** Lê uma página. Devolve null se ela não tiver a cara de um quadro de horários. */
export function lerPagina(textos: Texto[]): PaginaQuadro | null {
  // Linhas: rótulos "M1", "T2"… na coluna da esquerda. O rótulo fica ~57% abaixo do topo da linha.
  const rotulos = textos.filter((t) => /^[MTN]\d$/.test(t.s)).sort((a, b) => a.y - b.y);
  if (rotulos.length < 2) return null;
  const esquerda = Math.min(...rotulos.map((r) => r.x)) + 40;
  const daEsquerda = rotulos.filter((r) => r.x < esquerda);
  const passo = mediana(
    daEsquerda
      .slice(1)
      .map((r, i) => r.y - daEsquerda[i]!.y)
      .filter((d) => d > 5)
  );
  const linhas: Linha[] = daEsquerda.map((r) => ({ codigo: r.s, topo: r.y - passo * 0.57, base: r.y + passo * 0.43 }));
  // Abaixo de cada rótulo vem a hora ("7:00 - 7:50").
  const horarios: PaginaQuadro['horarios'] = [];
  for (const r of daEsquerda) {
    const hora = textos.find((t) => t.x < esquerda + 20 && t.y > r.y && t.y - r.y < passo * 0.5 && /^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$/.test(t.s));
    const [ini, fim] = hora ? hora.s.split(/\s*-\s*/).map((h) => h.padStart(5, '0')) : [];
    if (ini && fim) horarios.push([r.s, ini, fim]);
  }

  // Colunas: cabeçalhos "Seg", "Ter"… acima da primeira linha (a sigla "Qui", de Química, não conta).
  const cabecalhos = textos
    .filter((t) => DIAS[t.s.toLowerCase()] !== undefined && t.y < linhas[0]!.topo)
    .map((t) => ({ dia: DIAS[t.s.toLowerCase()]!, centro: t.x + t.w / 2, y: t.y }))
    .sort((a, b) => a.centro - b.centro);
  if (cabecalhos.length < 2) return null;
  const largura = mediana(cabecalhos.slice(1).map((c, i) => c.centro - cabecalhos[i]!.centro));
  const colunas: Coluna[] = cabecalhos.map((c) => ({ dia: c.dia, esq: c.centro - largura / 2, dir: c.centro + largura / 2 }));
  const inicioGrade = colunas[0]!.esq;

  // Título: o maior texto acima dos dias, fora a faixa "CAMPUS … EM VIGOR" (ex.: "DSD3", "EC1 - 2023", "EM - OPT").
  const titulo = textos.filter((t) => t.y < cabecalhos[0]!.y - 10 && !/CAMPUS|VIGOR|CEFET/i.test(t.s)).sort((a, b) => b.h - a.h)[0];
  if (!titulo) return null;

  const naGrade = textos.filter((t) => t.x >= inicioGrade - 2 && t.y > linhas[0]!.topo && t.y < linhas[linhas.length - 1]!.base + 2);
  const aulas: AulaQuadro[] = [];
  for (const coluna of colunas) {
    const daColuna = naGrade.filter((t) => t.x + t.w / 2 > coluna.esq && t.x + t.w / 2 < coluna.dir);
    aulas.push(...lerColuna(daColuna, coluna, linhas));
  }
  aulas.sort((a, b) => a.dia - b.dia || linhas.findIndex((l) => l.codigo === a.codigos[0]) - linhas.findIndex((l) => l.codigo === b.codigos[0]));
  return { turma: titulo.s.replace(/\s+/g, ' '), horarios, aulas };
}

type Tipo = 'professor' | 'sigla' | 'sala' | 'grupo';
interface Classificado extends Texto {
  tipo: Tipo;
  linha: number;
}

const SALA = /\bSALA\b|QUADRA|AUDIT|GIN[AÁ]SIO|^[A-Z]\s*-\s/i;

function lerColuna(textos: Texto[], coluna: Coluna, linhas: Linha[]): AulaQuadro[] {
  const linhaDe = (y: number) => {
    const i = linhas.findIndex((l) => y >= l.topo && y < l.base);
    return i >= 0 ? i : y < linhas[0]!.topo ? 0 : linhas.length - 1;
  };
  const altura = linhas[0]!.base - linhas[0]!.topo;

  // 1. Classifica cada texto. Sala e grupo pelo conteúdo; professor e sigla pela altura dentro
  //    da linha: o professor fica no alto do cartão (~25% da linha); a sigla, no meio do cartão.
  const itens: Classificado[] = [];
  const ordenados = [...textos].sort((a, b) => a.y - b.y || a.x - b.x);
  for (const t of ordenados) {
    const linha = linhaDe(t.y);
    const deslocamento = (t.y - linhas[linha]!.topo) / altura;
    let tipo: Tipo;
    if (/^[GT]\d$|^Grupo\s*\d$/i.test(t.s)) tipo = 'grupo';
    else if (SALA.test(t.s)) tipo = 'sala';
    else if (continuacao(t, itens, 'sala')) tipo = 'sala';
    // "LAB DESENHO" na mesma linha de "B - SALA 08 -" é sala; "Lab. PAI" sozinho no meio do cartão é disciplina.
    else if (/^LAB\b/i.test(t.s) && itens.some((i) => i.tipo === 'sala' && Math.abs(i.y - t.y) < 1.5)) tipo = 'sala';
    else if (continuacao(t, itens, 'professor')) tipo = 'professor';
    else tipo = deslocamento >= 0.12 && deslocamento < 0.4 ? 'professor' : 'sigla';
    itens.push({ ...t, tipo, linha });
  }

  // 2. Cada sigla é um cartão. A largura do cartão (coluna inteira, metade, terço…) sai da
  //    posição da sigla, que fica centralizada nele.
  const larguraColuna = coluna.dir - coluna.esq;
  const aulas: AulaQuadro[] = [];
  for (const sigla of itens.filter((i) => i.tipo === 'sigla')) {
    // Candidatos: a sigla centralizada na coluna inteira, numa metade, num terço… O do meio de
    // três tem o mesmo centro da coluna inteira; desempata pelo professor alinhado à direita do
    // cartão e pela sala alinhada à esquerda.
    const centro = sigla.x + sigla.w / 2;
    let melhor = { esq: coluna.esq, dir: coluna.dir, nota: -Infinity };
    for (const partes of [1, 2, 3, 4]) {
      for (let k = 0; k < partes; k++) {
        const esq = coluna.esq + (k * larguraColuna) / partes;
        const dir = esq + larguraColuna / partes;
        const erro = Math.abs(centro - (esq + dir) / 2);
        if (erro > 3) continue;
        // Não pode haver outra sigla na mesma altura dentro do cartão.
        const vizinha = itens.some(
          (i) => i !== sigla && i.tipo === 'sigla' && Math.abs(i.y - sigla.y) < altura * 0.5 && i.x + i.w / 2 > esq && i.x + i.w / 2 < dir
        );
        if (vizinha) continue;
        const perto = (i: Classificado) => Math.abs(i.y - sigla.y) < altura * 2.2;
        const prof = itens.some((i) => i.tipo === 'professor' && perto(i) && i.y < sigla.y && dir - (i.x + i.w) > 0 && dir - (i.x + i.w) < 8);
        const sala = itens.some((i) => i.tipo === 'sala' && perto(i) && i.y > sigla.y && i.x - esq > 0 && i.x - esq < 9);
        const nota = (prof ? 2 : 0) + (sala ? 2 : 0) - erro * 0.3 - partes * 0.1;
        if (nota > melhor.nota) melhor = { esq, dir, nota };
      }
    }
    const dentro = (i: Texto) => i.x >= melhor.esq - 2 && i.x + i.w <= melhor.dir + 2;
    const doCartao = itens.filter((i) => i !== sigla && dentro(i) && Math.abs(i.y - sigla.y) < altura * 3);

    // Professor: o mais próximo acima da sigla, sem rodapé de outro cartão no meio (+ a 2ª linha do nome).
    // Professor: a linha mais próxima acima da sigla e, se o nome quebrou, a linha logo acima dela.
    const acima = doCartao.filter((i) => i.y < sigla.y).sort((a, b) => b.y - a.y);
    const professores: Classificado[] = [];
    if (acima[0]?.tipo === 'professor') {
      professores.push(acima[0]);
      for (const i of acima.slice(1)) {
        const ultimo = professores[professores.length - 1]!;
        if (i.tipo !== 'professor' || ultimo.y - i.y > 10 || Math.abs(i.x + i.w - (ultimo.x + ultimo.w)) > 1.5) break;
        professores.push(i);
      }
    }
    // Rodapé (sala e grupo): as linhas logo abaixo da sigla, seguidas (sem salto maior que uma linha).
    const abaixo = doCartao.filter((i) => i.y > sigla.y && (i.tipo === 'sala' || i.tipo === 'grupo')).sort((a, b) => a.y - b.y);
    const rodape: Classificado[] = [];
    for (const i of abaixo) {
      const anterior = rodape[rodape.length - 1];
      if (anterior && i.y - anterior.y > 10) break;
      if (!anterior && doCartao.some((o) => o.tipo === 'professor' && o.y > sigla.y && o.y < i.y)) break;
      rodape.push(i);
    }
    const salas = rodape.filter((r) => r.tipo === 'sala');
    // "Grupo 1" (graduação) vira "G1", como no técnico.
    const grupo = rodape.find((r) => r.tipo === 'grupo')?.s.replace(/^grupo\s*/i, 'G') ?? null;

    const primeiro = professores.length ? Math.min(...professores.map((p) => p.linha)) : sigla.linha;
    const ultimo = Math.max(...rodape.map((r) => r.linha), sigla.linha);
    aulas.push({
      dia: coluna.dia,
      codigos: linhas.slice(primeiro, ultimo + 1).map((l) => l.codigo),
      sigla: sigla.s,
      professor: professores.length ? juntar(professores) : null,
      sala: salas.length ? limparSala(juntar(salas)) : null,
      grupo
    });
  }
  return aulas;
}

/** Linha de baixo de um texto em duas linhas (ex.: "B - SALA 28 -" / "LAB QA"; "Marcelo" / "Balbino"). */
function continuacao(t: Texto, anteriores: Classificado[], tipo: Tipo): boolean {
  return anteriores.some((a) => {
    if (a.tipo !== tipo) return false;
    const dy = t.y - a.y;
    if (dy <= 0 || dy > Math.max(a.h, t.h) * 1.6) return false;
    // Sala é alinhada à esquerda; professor, à direita.
    return tipo === 'sala' ? Math.abs(t.x - a.x) < 1.5 : Math.abs(t.x + t.w - (a.x + a.w)) < 1.5;
  });
}

function juntar(partes: Texto[]): string {
  return [...partes]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((p) => p.s)
    .join(' ')
    .replace(/\s+-\s+(?=\S)/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * "B - SALA 28 - LAB QA" → "Sala 28 · Lab QA"; "QUADRA,B - SALA 33" → "Quadra · Sala 33";
 * "A - SALA 13" → "Bloco A · Sala 13" (o bloco B, onde fica quase tudo, fica implícito).
 */
export function limparSala(texto: string): string {
  return texto
    .replace(/\s+(?=[A-Z]\s*-?\s*SALA\b)/g, ',')
    .split(',')
    .map((parte) => {
      const bloco = parte.match(/^\s*([A-Z])\s*-?\s*(?=SALA\b)/i)?.[1]?.toUpperCase();
      const resto = parte
        .replace(/^\s*[A-Z]\s*-?\s*(?=SALA\b)/i, '')
        .replace(/\s*-\s*$/, '')
        .split(/\s+-\s+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) =>
          /^(SALA|LAB|QUADRA)\b/i.test(p)
            ? p[0]!.toUpperCase() +
              p
                .slice(1)
                .toLowerCase()
                .replace(/\b(qa|qi|fq|em|inf|iv|iii|ii|i)\b/g, (s) => s.toUpperCase())
            : p
        )
        .join(' · ');
      return bloco && bloco !== 'B' && resto ? `Bloco ${bloco} · ${resto}` : resto;
    })
    .filter(Boolean)
    .join(' · ');
}

function mediana(valores: number[]): number {
  const v = [...valores].sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)]! : 0;
}
