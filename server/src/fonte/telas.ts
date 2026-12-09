import { tmpdir } from 'node:os';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from 'sigaa-api-cefet';
import { formatarNome, type CalendarioAcademico, type EstruturaCurricular, type EtapaCalendario } from 'compartilhado';
import { ErroApi, erros } from '../erros.js';
import { abrirDoMenu, avisoDaPagina, clicar, dataIso, texto, type Navegador } from './portal.js';

// Elementos do cheerio (a biblioteca não exporta o tipo).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type El = any;

/**
 * Telas do portal do aluno lidas pelo menu: calendário acadêmico, estrutura curricular e
 * declaração de vínculo. Cada leitura devolve um erro claro ("não achei no menu") em vez de
 * dados errados, porque o menu e as páginas variam de uma instituição para outra.
 */

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

// ------------------------------------------------------------------ calendário

export async function lerCalendario(nav: Navegador, anoPedido: string | null, anoAtual: string): Promise<CalendarioAcademico> {
  const lista = await abrirDoMenu(nav, /calendario academico/i);
  if (!lista) throw erros.naoEncontrado('Não achei o calendário acadêmico no menu do SIGAA.');
  // Algumas instalações abrem direto o calendário do ano.
  if (/Per[ií]odo Letivo/i.test(lista.body) && !/Lista de Calend/i.test(lista.body)) return lerVisualizacao(lista, [anoAtual]);

  const linhas = listarCalendarios(lista);
  if (linhas.length === 0) throw erros.naoEncontrado(avisoDaPagina(lista) ?? 'O SIGAA não mostrou nenhum calendário.');
  const anos = [...new Set(linhas.map((l: El) => l.ano))].sort((a, b) => b.localeCompare(a));
  const ano = anoPedido ?? (anos.includes(anoAtual) ? anoAtual : (anos.find((a) => a <= anoAtual) ?? anos[0]!));
  const escolhida = linhas.filter((l) => l.ano === ano).sort((a, b) => Number(/PRESENCIAL/i.test(b.nome)) - Number(/PRESENCIAL/i.test(a.nome)))[0];
  if (!escolhida) throw erros.naoEncontrado(`Não há calendário de ${ano} no SIGAA.`);
  return lerVisualizacao(await clicar(nav, lista, escolhida.onclick), anos);
}

/** Linhas da "Lista de Calendários": o ano vem da linha de título ("Calendário 2026") acima. */
export function listarCalendarios(pagina: Page): { ano: string; nome: string; onclick: string }[] {
  const linhas: { ano: string; nome: string; onclick: string }[] = [];
  let ano: string | null = null;
  pagina.$('table tr').each((_: number, tr: El) => {
    const t = texto(pagina, tr);
    const titulo = t.match(/^Calend[aá]rio\s+(\d{4}(?:\.\d)?)$/i);
    if (titulo) {
      ano = titulo[1]!;
      return;
    }
    const onclick = pagina.$(tr).find('a[onclick]').last().attr('onclick');
    if (ano && onclick && /jsfcljs/.test(onclick)) linhas.push({ ano, nome: t, onclick });
  });
  return linhas;
}

/** "Visualização do Calendário Acadêmico". */
export function lerVisualizacao(pagina: Page, anos: string[]): CalendarioAcademico {
  const calendario: CalendarioAcademico = { ano: '', nivel: null, unidade: null, periodos: [], etapas: [], anos };
  const campos = new Map<string, string>();
  pagina.$('tr').each((_: number, tr: El) => {
    const celulas = pagina.$(tr).children('th, td');
    if (celulas.length !== 2) return;
    const rotulo = texto(pagina, celulas.eq(0));
    const valor = texto(pagina, celulas.eq(1));
    if (rotulo.endsWith(':')) campos.set(rotulo.slice(0, -1).trim(), valor);
  });
  calendario.ano = campos.get('Ano') ?? anos[0] ?? '';
  calendario.nivel = campos.get('Nível de Ensino') ?? null;
  calendario.unidade = campos.get('Unidade Responsável') ?? null;
  for (const [nome, valor] of campos) {
    const m = valor.match(/De\s+(\d{2}\/\d{2}\/\d{4})\s+at[eé]\s+(\d{2}\/\d{2}\/\d{4})/i);
    if (m) calendario.periodos.push({ nome, inicio: dataIso(m[1]!)!, fim: dataIso(m[2]!)! });
  }

  // "Calendário das unidades": linha com uma célula = título da etapa; com duas = evento e data.
  let etapa: EtapaCalendario | null = null;
  pagina.$('table table tr, table tr').each((_: number, tr: El) => {
    const celulas = pagina.$(tr).children('td');
    if (pagina.$(tr).find('table').length) return;
    if (celulas.length === 1) {
      const nome = texto(pagina, celulas.eq(0));
      if (/bimestre|semestre|trimestre|etapa|unidade/i.test(nome) && nome.length < 40 && !/:$/.test(nome)) {
        etapa = { nome: arrumarEtapa(nome), inicio: null, fim: null, eventos: [] };
        calendario.etapas.push(etapa);
      }
      return;
    }
    if (celulas.length === 2 && etapa) {
      const nome = texto(pagina, celulas.eq(0));
      const data = dataIso(texto(pagina, celulas.eq(1)));
      if (!data || nome.endsWith(':')) return;
      etapa.eventos.push({ nome, data });
      if (/^in[ií]cio d/i.test(nome)) etapa.inicio ??= data;
      else if (/^fim d/i.test(nome) && !/lan[çc]amento|per[ií]odo/i.test(nome)) etapa.fim ??= data;
    }
  });
  if (!calendario.periodos.length && !calendario.etapas.length) {
    throw erros.naoEncontrado(avisoDaPagina(pagina) ?? 'Não consegui ler o calendário acadêmico.');
  }
  return calendario;
}

/** "1o. Bimestre" → "1º bimestre". */
function arrumarEtapa(nome: string): string {
  return nome
    .replace(/(\d)o\.?\s*/i, '$1º ')
    .replace(/\s+/g, ' ')
    .replace(/Bimestre|Semestre|Trimestre/, (s) => s.toLowerCase());
}

// ------------------------------------------------------------------ estrutura curricular

export async function lerEstrutura(nav: Navegador, curso: string, anoEntrada: number | null): Promise<EstruturaCurricular> {
  const lista = await abrirDoMenu(nav, /estruturas? curricular/i);
  if (!lista) throw erros.naoEncontrado('Não achei a estrutura curricular no menu do SIGAA.');
  if (/Resumo da Estrutura/i.test(lista.body)) return lerResumoEstrutura(lista);

  const linhas = listarEstruturas(lista);
  if (linhas.length === 0) throw erros.naoEncontrado(avisoDaPagina(lista) ?? 'O SIGAA não mostrou nenhuma estrutura curricular.');
  const escolhida = escolherEstrutura(linhas, curso, anoEntrada);
  if (!escolhida) throw erros.naoEncontrado('Não achei a estrutura curricular do seu curso.');
  return lerResumoEstrutura(await clicar(nav, lista, escolhida.onclick));
}

export interface LinhaEstrutura {
  curso: string;
  codigo: string;
  ano: number | null;
  ativo: boolean;
  onclick: string;
}

export function listarEstruturas(pagina: Page): LinhaEstrutura[] {
  const linhas: LinhaEstrutura[] = [];
  pagina.$('table.listagem tbody tr, table tbody tr').each((_: number, tr: El) => {
    const celulas = pagina.$(tr).children('td');
    if (celulas.length < 5) return;
    // O primeiro link da linha é "Visualizar"; o segundo, o relatório.
    const links = pagina.$(tr).find('a[onclick]');
    const ver =
      links
        .filter((_: number, a: El) =>
          /visualizar|view|lupa/i.test(
            `${pagina.$(a).attr('title') ?? ''} ${pagina.$(a).find('img').attr('src') ?? ''} ${pagina.$(a).find('img').attr('title') ?? ''}`
          )
        )
        .first()
        .attr('onclick') ?? links.first().attr('onclick');
    if (!ver) return;
    const ano = Number(texto(pagina, celulas.eq(2)));
    linhas.push({
      curso: texto(pagina, celulas.eq(0)),
      codigo: texto(pagina, celulas.eq(1)),
      ano: Number.isFinite(ano) && ano > 1900 ? ano : null,
      ativo: /sim/i.test(texto(pagina, celulas.eq(4))),
      onclick: ver
    });
  });
  // Sem duplicatas (a busca pega a mesma linha por dois seletores).
  return linhas.filter((l, i) => linhas.findIndex((o) => o.codigo === l.codigo && o.curso === l.curso) === i);
}

/** A do curso do aluno, em vigor no ano em que ele entrou (a mais nova que não é posterior). */
export function escolherEstrutura(linhas: LinhaEstrutura[], curso: string, anoEntrada: number | null): LinhaEstrutura | null {
  const norm = (s: string) =>
    semAcento(s)
      .toUpperCase()
      .replace(/[^A-Z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const alvo = norm(curso);
  const doCurso = linhas.filter((l) => norm(l.curso) === alvo || norm(l.curso).includes(alvo) || alvo.includes(norm(l.curso)));
  const candidatas = doCurso.length ? doCurso : [];
  const ate = anoEntrada ? candidatas.filter((l) => l.ano !== null && l.ano <= anoEntrada) : candidatas;
  const ordem = (a: LinhaEstrutura, b: LinhaEstrutura) => (b.ano ?? 0) - (a.ano ?? 0);
  return [...ate].sort(ordem)[0] ?? [...candidatas].sort(ordem)[0] ?? null;
}

/** "Resumo da Estrutura Curricular": cabeçalho com Código/Curso/Turno e disciplinas por ano. */
export function lerResumoEstrutura(pagina: Page): EstruturaCurricular {
  const campos = new Map<string, string>();
  const estrutura: EstruturaCurricular = { codigo: '', curso: '', turno: null, anos: [] };
  let atual: EstruturaCurricular['anos'][number] | null = null;
  pagina.$('tr').each((_: number, tr: El) => {
    if (pagina.$(tr).find('table').length) return;
    const celulas = pagina.$(tr).children('th, td');
    const t = texto(pagina, tr);
    const secao = t.match(/^(\d+)\s*[ºo°]\.?\s*(ano|s[eé]rie|per[ií]odo|semestre)$/i);
    if (secao) {
      atual = { ano: Number(secao[1]), disciplinas: [] };
      estrutura.anos.push(atual);
      return;
    }
    if (celulas.length >= 2) {
      const rotulo = texto(pagina, celulas.eq(0));
      const valor = texto(pagina, celulas.eq(celulas.length - 1));
      if (rotulo.endsWith(':')) {
        campos.set(rotulo.slice(0, -1).trim(), valor);
        return;
      }
      const disciplina = rotulo.match(/^([A-Z0-9][A-Z0-9.]*\d)\s*-\s*(.+)$/i);
      if (disciplina && atual) {
        const ch = valor.match(/(\d+)\s*h/i);
        atual.disciplinas.push({ codigo: disciplina[1]!, nome: formatarNome(disciplina[2]!), cargaHoraria: ch ? Number(ch[1]) : null });
      }
    }
  });
  estrutura.codigo = campos.get('Código') ?? '';
  estrutura.curso = formatarNome(campos.get('Curso') ?? '');
  estrutura.turno = campos.get('Turno') ?? null;
  if (estrutura.anos.every((a) => a.disciplinas.length === 0)) {
    throw erros.naoEncontrado(avisoDaPagina(pagina) ?? 'Não consegui ler a estrutura curricular.');
  }
  return estrutura;
}

// ------------------------------------------------------------------ declaração de vínculo

export interface Documento {
  tipo: 'pdf' | 'html';
  conteudo: Buffer;
}

export interface NavegadorComArquivo extends Navegador {
  baixarPorPost(caminho: string, valores: Record<string, string>, pasta: string): Promise<string>;
}

/**
 * Emite a declaração de vínculo pelo menu do SIGAA e devolve o documento oficial, como o SIGAA
 * o gera (com o código de autenticação). Se vier uma página de confirmação com um botão
 * "Emitir"/"Gerar", aperta o botão uma vez.
 */
export async function emitirDeclaracao(nav: NavegadorComArquivo): Promise<Documento> {
  let pagina = await abrirDoMenu(nav, /declaracao de vinculo|atestado de matricula/i);
  if (!pagina) throw erros.naoEncontrado('Não achei a declaração de vínculo no menu do SIGAA.');
  if (!ehPdf(pagina) && !pareceDeclaracao(pagina)) {
    const botao = pagina
      .$('input[type="submit"], button')
      .filter((_: number, b: El) => /emitir|gerar|imprimir|confirmar/i.test(pagina!.$(b).val()?.toString() ?? pagina!.$(b).text()))
      .first();
    const form = botao.closest('form');
    if (botao.length && form.length) {
      const valores: Record<string, string> = {};
      form.find('input[name]:not([type="submit"]), select[name]').each((_: number, el: El) => {
        valores[pagina!.$(el).attr('name')!] = String(pagina!.$(el).val() ?? '');
      });
      const nome = botao.attr('name');
      if (nome) valores[nome] = String(botao.val() ?? '');
      const acao = new URL(form.attr('action') ?? pagina.url.toString(), pagina.url).toString();
      const seguinte = await nav.post(acao, valores);
      if (ehPdf(seguinte)) return baixarPdf(nav, acao, valores);
      pagina = seguinte;
    }
  }
  if (ehPdf(pagina)) throw new ErroApi(502, 'sigaa_indisponivel', 'O SIGAA mandou a declaração em PDF por um caminho que o app ainda não sabe baixar.');
  const aviso = avisoDaPagina(pagina);
  if (!pareceDeclaracao(pagina)) throw erros.naoEncontrado(aviso ?? 'O SIGAA não emitiu a declaração.');
  return { tipo: 'html', conteudo: Buffer.from(limparDeclaracao(pagina, '__NONCE__'), 'utf8') };
}

function ehPdf(pagina: Page): boolean {
  return /application\/pdf/i.test(String(pagina.headers['content-type'] ?? ''));
}

function pareceDeclaracao(pagina: Page): boolean {
  return /declara|atesta/i.test(pagina.body) && /c[oó]digo de (verifica|autentica)|autenticidade|v[ií]nculo/i.test(pagina.body);
}

async function baixarPdf(nav: NavegadorComArquivo, acao: string, valores: Record<string, string>): Promise<Documento> {
  const pasta = await mkdtemp(join(tmpdir(), 'declaracao-'));
  try {
    const arquivo = await nav.baixarPorPost(acao, valores, pasta);
    return { tipo: 'pdf', conteudo: await readFile(arquivo) };
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

/**
 * Deixa só o documento: tira scripts, formulários, menus e botões, e aponta imagens e estilos
 * para o SIGAA (o brasão e a folha de estilo do documento vêm de lá).
 */
export function limparDeclaracao(pagina: Page, nonce = ''): string {
  const $ = pagina.$;
  $('script, noscript, form input, form button, input[type="button"], input[type="submit"], #menu-dropdown, .menu, #cabecalho, #rodape, .botoes').remove();
  $('a').each((_: number, a: El) => {
    $(a).replaceWith($(a).html() ?? '');
  });
  $('[onclick],[onload],[onmouseover]').each((_: number, el: El) => {
    $(el).removeAttr('onclick').removeAttr('onload').removeAttr('onmouseover');
  });
  const base = `${pagina.url.protocol}//${pagina.url.host}/`;
  const corpo = $('#conteudo').html() ?? $('body').html() ?? '';
  const estilos = $('link[rel="stylesheet"]')
    .toArray()
    .map((l: El) => `<link rel="stylesheet" href="${new URL($(l).attr('href') ?? '', pagina.url).toString()}">`)
    .join('\n');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><base href="${base}"><title>Declaração de vínculo</title>${estilos}
<style>body{background:#fff;margin:0 auto;max-width:900px;padding:24px}@media print{body{padding:0}.sigaadovh-aviso{display:none}}
.sigaadovh-aviso{font:14px system-ui,sans-serif;background:#eef4fb;border:1px solid #c5d6ea;border-radius:10px;padding:10px 14px;margin-bottom:18px;display:flex;gap:12px;align-items:center;justify-content:space-between}
.sigaadovh-aviso button{font:inherit;padding:6px 14px;border-radius:8px;border:1px solid #3f75ab;background:#3f75ab;color:#fff;cursor:pointer}</style></head>
<body><div class="sigaadovh-aviso">Documento emitido pelo SIGAA do CEFET-MG. Para salvar em PDF, use Imprimir → Salvar como PDF.<button id="sigaadovh-imprimir">Imprimir</button></div>${corpo}
<script nonce="${nonce}">document.getElementById('sigaadovh-imprimir').addEventListener('click',function(){print()})</script></body></html>`;
}
