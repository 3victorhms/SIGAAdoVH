import { tmpdir } from 'node:os';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SigaaPageIFSC, type Page } from 'sigaa-api-cefet';
import { formatarNome, type CalendarioAcademico, type EstruturaCurricular, type EtapaCalendario, type RespostaEstrutura } from 'compartilhado';
import { ErroApi, erros } from '../erros.js';
import { log } from '../log.js';
import { abrirDoMenu, avisoDaPagina, clicar, dataIso, formularioDoClique, prepararDoMenu, texto, valorDoSelect, type Navegador } from './portal.js';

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

export interface PedidoEstrutura {
  /** Valor do curso no select do SIGAA. */
  curso?: string | null;
  /** Código da versão da estrutura. */
  codigo?: string | null;
}

/**
 * Estrutura curricular: a do aluno, ou outra versão/curso pedida. Abre a lista pelo menu, busca o
 * curso (se for outro ou se a lista vier vazia), aperta "Visualizar" na versão e lê o resumo.
 */
export async function lerEstrutura(nav: Navegador, curso: string, anoEntrada: number | null, pedido: PedidoEstrutura = {}): Promise<RespostaEstrutura> {
  let lista = await abrirDoMenu(nav, /estruturas? curricular/i);
  if (!lista) throw erros.naoEncontrado('Não achei a estrutura curricular no menu do SIGAA.');
  const resumo = (p: Page) => (/Resumo da Estrutura/i.test(p.body) ? tentar(() => lerResumoEstrutura(p)) : null);
  const sozinha = (e: EstruturaCurricular): RespostaEstrutura => ({
    estrutura: e,
    versoes: [{ codigo: e.codigo, ano: null, ativa: true }],
    cursos: [],
    curso: null,
    cursoDoAluno: null,
    codigoDoAluno: e.codigo
  });
  const direto = resumo(lista);
  if (direto) return sozinha(direto);

  const select = selectDeCurso(lista);
  const cursos = select ? opcoesDeCurso(lista, select).map((o) => ({ valor: o.valor, nome: formatarNome(o.texto) })) : [];
  const cursoDoAluno =
    melhorOpcao(
      cursos.map((c) => ({ ...c, texto: c.nome })),
      curso
    )?.valor ?? null;
  if (pedido.curso && !cursos.some((c) => c.valor === pedido.curso)) throw erros.naoEncontrado('Curso não encontrado no SIGAA.');

  const selecionado = select ? valorDoSelect(lista, select) : null;
  if (pedido.curso && pedido.curso !== selecionado) {
    const buscada = await buscarEstruturaPorValor(nav, lista, pedido.curso);
    if (!buscada) throw erros.naoEncontrado('O SIGAA não deixou buscar esse curso.');
    lista = buscada;
  } else if (listarEstruturas(lista).length === 0) {
    // Tela de busca: escolhe o curso do aluno e busca, como uma pessoa faria.
    log('info', 'estrutura_busca', formatoDoFormulario(lista));
    const buscada = await buscarEstruturaDoCurso(nav, lista, curso);
    if (buscada) {
      lista = buscada;
      const achado = resumo(lista);
      if (achado) return sozinha(achado);
    }
  }
  const todas = listarEstruturas(lista);
  if (todas.length === 0) {
    log('aviso', 'estrutura_nao_listada', formatoDoFormulario(lista));
    throw erros.naoEncontrado(avisoDaPagina(lista) ?? 'O SIGAA não mostrou nenhuma estrutura curricular.');
  }
  // A lista do SIGAA pode misturar cursos (ex.: uma de Edificações no meio das de DS): fica só com as
  // do curso pedido, ou do aluno, pelo nome do curso de cada linha.
  const alvo = (pedido.curso && cursos.find((c) => c.valor === pedido.curso)?.nome) || curso;
  const nomes = [...new Set(todas.map((l) => l.curso))];
  const doCurso =
    nomes.length > 1
      ? melhorOpcao(
          nomes.map((texto) => ({ texto })),
          alvo
        )?.texto
      : null;
  const linhas = doCurso ? todas.filter((l) => l.curso === doCurso) : todas;
  const cursoMostrado = pedido.curso ?? (select && cursos.some((c) => c.valor === selecionado) ? selecionado : cursoDoAluno);
  const ehDoAluno = !pedido.curso || pedido.curso === cursoDoAluno;
  const doAluno = ehDoAluno ? escolherEstrutura(linhas, curso, anoEntrada) : null;
  const maisNova = [...linhas].sort((a, b) => Number(b.ativo) - Number(a.ativo) || (b.ano ?? 0) - (a.ano ?? 0))[0]!;
  const escolhida = pedido.codigo ? linhas.find((l) => l.codigo === pedido.codigo) : (doAluno ?? (ehDoAluno ? null : maisNova));
  if (!escolhida)
    throw erros.naoEncontrado(pedido.codigo ? 'Essa versão da estrutura não está na lista do SIGAA.' : 'Não achei a estrutura curricular do seu curso.');

  // O link "Visualizar" manda junto o filtro de curso da busca: sem um curso válido nele, o SIGAA
  // responde "form:curso: Campo obrigatório". Vai o curso pedido, ou o do aluno se o filtro está vazio.
  const ajuste = pedido.curso && select ? { [select.attr('name')!]: pedido.curso } : cursoDoFiltro(lista, escolhida.onclick, [curso, escolhida.curso]);
  const pagina = await clicar(nav, lista, escolhida.onclick, ajuste);
  const lida = tentar(() => lerResumoEstrutura(pagina));
  if (lida) {
    return {
      estrutura: { ...lida, codigo: lida.codigo || escolhida.codigo },
      versoes: linhas.map((l) => ({ codigo: l.codigo, ano: l.ano, ativa: l.ativo })),
      cursos,
      curso: cursoMostrado,
      cursoDoAluno,
      codigoDoAluno: doAluno?.codigo ?? null
    };
  }
  log('aviso', 'estrutura_resumo_falhou', {
    linhas: linhas.length,
    filtroDeCurso: Object.keys(ajuste).length ? 'preenchido_pelo_app' : 'ja_escolhido_ou_ausente',
    ...formatoDoFormulario(pagina)
  });
  throw erros.naoEncontrado(avisoDaPagina(pagina) ?? 'Não consegui ler a estrutura curricular.');
}

function tentar<T>(ler: () => T): T | null {
  try {
    return ler();
  } catch {
    return null;
  }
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

/**
 * Total e percentual de faltas do "Boletim Escolar" do SIGAA (Ensino › Emitir boletim). É o número
 * oficial: o SIGAA divide pelas aulas já dadas, e não pelas previstas na carga horária.
 */
export async function lerBoletimOficial(nav: Navegador, ano: string): Promise<{ total: number; percentual: number } | null> {
  let pagina = (await abrirDoMenu(nav, /emitir boletim/i)) ?? (await abrirDoMenu(nav, /boletim/i));
  if (!pagina) return null;
  let lido = totaisDoBoletim(pagina);
  if (lido) return lido;

  // CEFET-MG: tabela "Anos Escolares" (Ano | Situação) com um link por ano.
  const linhaDoAno = pagina
    .$('tr')
    .filter((_: number, tr: El) => pagina!.$(tr).children('td').length > 0 && pagina!.$(tr).find('a[onclick], a[href]').length > 0)
    .filter((_: number, tr: El) => texto(pagina!, pagina!.$(tr).children('td').first()).startsWith(ano) || new RegExp(`\\b${ano}\\b`).test(texto(pagina!, tr)))
    .first();
  if (linhaDoAno.length) {
    const link = linhaDoAno.find('a[onclick*="jsfcljs"]').first();
    const href = linhaDoAno
      .find('a[href]')
      .filter((_: number, a: El) => /\.jsf|\.do/.test(pagina!.$(a).attr('href') ?? ''))
      .first();
    if (link.length) pagina = await clicar(nav, pagina, link.attr('onclick')!);
    else if (href.length) pagina = await nav.get(new URL(href.attr('href')!, pagina.url).toString());
    lido = totaisDoBoletim(pagina);
    // Os cabeçalhos (nomes das colunas) mostram o formato do boletim para ler as notas dele depois.
    if (lido) {
      log('info', 'boletim_oficial_lido', { cabecalhos: String(formatoDoFormulario(pagina).cabecalhos ?? '') });
      return lido;
    }
    log('aviso', 'boletim_oficial_nao_lido', { passo: 'depois_do_ano', ...formatoDoFormulario(pagina) });
    return null;
  }

  // Tela que pede o ano antes de emitir.
  const select = pagina
    .$('select[name]')
    .filter((_: number, el: El) =>
      pagina!
        .$(el)
        .find('option')
        .toArray()
        .some((o: El) => texto(pagina!, o).includes(ano))
    )
    .first();
  const form = select.closest('form');
  if (select.length && form.length) {
    const opcao = select
      .find('option')
      .toArray()
      .find((o: El) => texto(pagina!, o).includes(ano));
    const valores: Record<string, string> = {};
    form.find('input[name], select[name]').each((_: number, el: El) => {
      const e = pagina!.$(el);
      const tipo = (e.attr('type') ?? '').toLowerCase();
      if (['submit', 'button', 'image', 'checkbox', 'radio'].includes(tipo)) return;
      valores[e.attr('name')!] = String(e.val() ?? '');
    });
    valores[select.attr('name')!] = String(pagina.$(opcao).attr('value') ?? '');
    const botao = form
      .find('input[type="submit"], button[name]')
      .filter((_: number, b: El) => /emitir|gerar|visualizar|consultar|buscar/i.test(`${pagina!.$(b).val() ?? ''} ${pagina!.$(b).text()}`))
      .first();
    if (botao.attr('name')) valores[botao.attr('name')!] = String(botao.val() ?? '');
    const nomeForm = form.attr('name') ?? form.attr('id');
    if (nomeForm && !(nomeForm in valores)) valores[nomeForm] = nomeForm;
    pagina = await nav.post(new URL(form.attr('action') ?? pagina.url.toString(), pagina.url).toString(), valores);
    lido = totaisDoBoletim(pagina);
    if (lido) return lido;
  }
  log('aviso', 'boletim_oficial_nao_lido', formatoDoFormulario(pagina));
  return null;
}

/** "Total de Faltas: 156 … Percentual de Faltas: 16%". */
export function totaisDoBoletim(pagina: Page): { total: number; percentual: number } | null {
  const t = texto(pagina, pagina.$('body'));
  const total = t.match(/Total de Faltas:?\s*(\d+)/i)?.[1];
  const percentual = t.match(/Percentual de Faltas:?\s*(\d+(?:[.,]\d+)?)\s*%/i)?.[1];
  if (total === undefined || percentual === undefined) return null;
  return { total: Number(total), percentual: Number(percentual.replace(',', '.')) };
}

/** Opções de um select de curso que são cursos de verdade (sem "-- SELECIONE --", 0, -1). */
function opcoesDeCurso(pagina: Page, select: El): { valor: string; texto: string }[] {
  return select
    .find('option')
    .toArray()
    .map((o: El) => ({ valor: String(pagina.$(o).attr('value') ?? ''), texto: texto(pagina, o) }))
    .filter((o: { valor: string; texto: string }) => o.valor && !/^(0|-1)$/.test(o.valor) && !/selecione/i.test(o.texto));
}

/**
 * Se o formulário do clique tem um select de curso sem curso válido escolhido, devolve o ajuste
 * com a opção que mais combina com os nomes dados (curso do aluno, curso da linha clicada).
 */
export function cursoDoFiltro(pagina: Page, onclick: string, nomes: string[]): Record<string, string> {
  const form = formularioDoClique(pagina, onclick);
  const select = (form ?? pagina.$('body'))
    .find('select[name]')
    .filter((_: number, el: El) => /curso/i.test(pagina.$(el).attr('name') ?? ''))
    .first();
  if (!select.length) return {};
  const opcoes = opcoesDeCurso(pagina, select);
  const atual = valorDoSelect(pagina, select);
  if (opcoes.some((o) => o.valor === atual)) return {};
  for (const nome of nomes.filter(Boolean)) {
    const opcao = melhorOpcao(opcoes, nome);
    if (opcao) return { [select.attr('name')!]: opcao.valor };
  }
  return opcoes.length === 1 ? { [select.attr('name')!]: opcoes[0]!.valor } : {};
}

/**
 * Preenche a busca de estruturas curriculares: marca o filtro de curso, escolhe a opção mais
 * parecida com o curso do aluno e aperta "Buscar".
 */
export async function buscarEstruturaDoCurso(nav: Navegador, pagina: Page, curso: string): Promise<Page | null> {
  const select = selectDeCurso(pagina);
  if (!select) return null;
  const opcao = melhorOpcao(opcoesDeCurso(pagina, select), curso);
  return opcao ? buscarEstruturaPorValor(nav, pagina, opcao.valor) : null;
}

/** O select de curso da busca de estruturas (nome com "curso"). */
function selectDeCurso(pagina: Page): El | null {
  const select = pagina
    .$('select[name]')
    .filter((_: number, el: El) => /curso/i.test(pagina.$(el).attr('name') ?? ''))
    .first();
  return select.length ? select : null;
}

/** Escolhe o curso (pelo valor da opção) e aperta "Buscar". */
export async function buscarEstruturaPorValor(nav: Navegador, pagina: Page, valor: string): Promise<Page | null> {
  const select = selectDeCurso(pagina);
  const form = select?.closest('form');
  if (!select || !form?.length) return null;
  const valores: Record<string, string> = {};
  form.find('input[name], select[name], textarea[name]').each((_: number, el: El) => {
    const e = pagina.$(el);
    const tipo = (e.attr('type') ?? '').toLowerCase();
    if (tipo === 'submit' || tipo === 'button' || tipo === 'image') return;
    if ((tipo === 'checkbox' || tipo === 'radio') && e.attr('checked') === undefined) return;
    valores[e.attr('name')!] = e.is('select') ? valorDoSelect(pagina, el) : String(e.val() ?? '');
  });
  valores[select.attr('name')!] = valor;
  // O filtro de curso costuma ter uma caixa para marcar ao lado.
  form.find('input[type="checkbox"][name]').each((_: number, el: El) => {
    const nome = pagina.$(el).attr('name') ?? '';
    if (/curso/i.test(nome)) valores[nome] = String(pagina.$(el).attr('value') ?? 'on');
  });
  const botao = form
    .find('input[type="submit"], button[name]')
    .filter((_: number, b: El) => /buscar|pesquisar|consultar/i.test(`${pagina.$(b).val() ?? ''} ${pagina.$(b).text()}`))
    .first();
  if (botao.attr('name')) valores[botao.attr('name')!] = String(botao.val() ?? 'Buscar');
  const nomeForm = form.attr('name') ?? form.attr('id');
  if (nomeForm && !(nomeForm in valores)) valores[nomeForm] = nomeForm;
  return nav.post(new URL(form.attr('action') ?? pagina.url.toString(), pagina.url).toString(), valores);
}

/** Opção do curso: a que contém o nome do curso (ou é contida nele), senão a com mais palavras em comum. */
export function melhorOpcao<T extends { texto: string }>(opcoes: T[], curso: string): T | null {
  const norm = (s: string) =>
    semAcento(s)
      .toUpperCase()
      .replace(/[^A-Z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const alvo = norm(curso);
  const exata =
    opcoes.find((o) => norm(o.texto) === alvo) ??
    opcoes.find((o) => norm(o.texto).includes(alvo) || (norm(o.texto).length > 10 && alvo.includes(norm(o.texto))));
  if (exata) return exata;
  const palavras = new Set(alvo.split(' ').filter((p) => p.length > 3));
  let melhor: T | null = null;
  let pontos = 0;
  for (const o of opcoes) {
    const p = norm(o.texto)
      .split(' ')
      .filter((w) => palavras.has(w)).length;
    if (p > pontos) [melhor, pontos] = [o, p];
  }
  return pontos >= 2 ? melhor : null;
}

/** Nomes dos campos e botões de uma página com formulário (sem valores), para o log. */
function formatoDoFormulario(pagina: Page): Record<string, string | number | boolean | null> {
  const campos = pagina
    .$('input[name], select[name], button[name]')
    .toArray()
    .map(
      (el: El) =>
        `${el.tagName}${pagina.$(el).attr('type') ? `:${pagina.$(el).attr('type')}` : ''} ${pagina.$(el).attr('name')}${el.tagName === 'select' ? ` (${pagina.$(el).find('option').length} opções)` : ''}`
    )
    .filter((c: string) => !/ViewState/i.test(c));
  return {
    pagina: new URL(pagina.url).pathname,
    titulo: texto(pagina, pagina.$('h2, .titulo, legend').first()).slice(0, 60),
    campos: campos.slice(0, 40).join(' | '),
    // Cabeçalhos de tabela e títulos de seção (nomes de colunas, iguais para todos).
    cabecalhos: pagina
      .$('th, caption, legend, h2, h3')
      .toArray()
      .map((el: El) =>
        texto(pagina, el)
          .replace(/\d{5,}/g, '#')
          .slice(0, 40)
      )
      .filter(Boolean)
      .slice(0, 25)
      .join(' | '),
    linksComAcao: pagina.$('a[onclick]').length,
    aviso: (avisoDaPagina(pagina) ?? '').slice(0, 120)
  };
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
  let doCurso = linhas.filter((l) => norm(l.curso) === alvo || norm(l.curso).includes(alvo) || alvo.includes(norm(l.curso)));
  if (doCurso.length === 0) {
    // Nomes escritos diferente ("Técnico em Desenvolvimento de Sistemas" × "DESENVOLVIMENTO DE SISTEMAS (INTEGRADO)"):
    // fica com o curso que tem mais palavras em comum.
    const parecido = melhorOpcao(
      linhas.map((l) => ({ texto: l.curso })),
      curso
    );
    if (parecido) doCurso = linhas.filter((l) => l.curso === parecido.texto);
  }
  const candidatas = doCurso;
  const ate = anoEntrada ? candidatas.filter((l) => l.ano !== null && l.ano <= anoEntrada) : candidatas;
  const ordem = (a: LinhaEstrutura, b: LinhaEstrutura) => (b.ano ?? 0) - (a.ano ?? 0);
  return [...ate].sort(ordem)[0] ?? [...candidatas].sort(ordem)[0] ?? null;
}

/** "Resumo da Estrutura Curricular": cabeçalho com Código/Curso/Turno e disciplinas por ano. */
export function lerResumoEstrutura(pagina: Page): EstruturaCurricular {
  const campos = new Map<string, string>();
  const estrutura: EstruturaCurricular = { codigo: '', curso: '', turno: null, anos: [] };
  let atual: EstruturaCurricular['anos'][number] | null = null;
  const SECAO = /^(\d+)\s*[ºo°]\.?\s*(ano|s[eé]rie|per[ií]odo|semestre)\b/i;
  const CODIGO = /^(\d*[A-Z]+[A-Z0-9]*\.[A-Z0-9.]*\d)\b/i;
  const comecar = (n: number) => {
    if (atual?.ano === n) return;
    atual = estrutura.anos.find((a) => a.ano === n) ?? { ano: n, disciplinas: [] };
    if (!estrutura.anos.includes(atual)) estrutura.anos.push(atual);
  };
  pagina.$('tr').each((_: number, tr: El) => {
    if (pagina.$(tr).find('table').length) return;
    // O ano pode estar numa linha própria ou na legenda (caption) da tabela de cada ano.
    const legenda = texto(pagina, pagina.$(tr).closest('table').children('caption').first()).match(SECAO);
    if (legenda) comecar(Number(legenda[1]));
    const celulas = pagina.$(tr).children('th, td');
    const t = texto(pagina, tr);
    const secao = t.match(SECAO);
    if (secao && t.length < 30) {
      comecar(Number(secao[1]));
      return;
    }
    if (celulas.length < 2) return;
    const rotulo = texto(pagina, celulas.eq(0));
    const valor = texto(pagina, celulas.eq(celulas.length - 1));
    if (rotulo.endsWith(':')) {
      campos.set(rotulo.slice(0, -1).trim(), valor);
      return;
    }
    if (!atual) return;
    const textos: string[] = celulas.toArray().map((c: El) => texto(pagina, c));
    const i = textos.findIndex((c) => CODIGO.test(c));
    if (i < 0) return;
    const codigo = textos[i]!.match(CODIGO)![1]!;
    // "7FG.143 - ARTES" numa célula só, ou o código numa célula e o nome na seguinte.
    const junto = textos[i]!.slice(codigo.length)
      .replace(/^\s*-\s*/, '')
      .trim();
    const nome = (junto || textos[i + 1] || '').replace(/\s*-\s*\d+\s*h(oras)?$/i, '').trim();
    if (!nome) return;
    const ch = textos
      .slice(i + 1)
      .map((c) => c.match(/^(\d+)\s*(h|horas)?$/i) ?? c.match(/(\d+)\s*h(oras)?\b/i))
      .find(Boolean);
    const disciplinas = (atual as EstruturaCurricular['anos'][number]).disciplinas;
    if (disciplinas.some((d) => d.codigo === codigo)) return;
    disciplinas.push({ codigo, nome: formatarNome(nome), cargaHoraria: ch ? Number(ch[1]) : null });
  });
  estrutura.codigo = campos.get('Código') ?? '';
  estrutura.curso = formatarNome(campos.get('Curso') ?? '');
  estrutura.turno = campos.get('Turno') ?? null;
  estrutura.anos = estrutura.anos.filter((a) => a.disciplinas.length > 0);
  if (estrutura.anos.length === 0) {
    // Exemplo de linha (só a forma: dados do currículo, não do aluno) para ajustar a leitura.
    const exemplo = pagina
      .$('tr')
      .toArray()
      .map((tr: El) =>
        pagina
          .$(tr)
          .children('th, td')
          .toArray()
          .map((c: El) => texto(pagina, c).slice(0, 25))
      )
      .find((cs: string[]) => cs.some((c) => /\d*[A-Z]+\.\d/.test(c)));
    log('aviso', 'estrutura_formato', {
      exemplo: exemplo ? exemplo.join(' ¦ ') : 'nenhuma linha com código',
      anos: SECAO.test(texto(pagina, pagina.$('body')))
    });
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
  const MENU = /declaracao de vinculo|atestado de matricula/i;
  const passo = await prepararDoMenu(nav, MENU);
  if (!passo) throw erros.naoEncontrado('Não achei a declaração de vínculo no menu do SIGAA.');
  // No CEFET-MG o item do menu já devolve o PDF: baixa direto, como arquivo (o texto de uma página estraga o PDF).
  let jaAberta: Page | null = null;
  if (passo.tipo === 'post') {
    const r = await tentarPdf(nav, passo.url, passo.valores);
    if (ehDocumento(r)) return r;
    jaAberta = r;
  }
  let pagina = jaAberta ?? (passo.tipo === 'link' ? await nav.get(passo.url) : await abrirDoMenu(nav, MENU));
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
      const r = await tentarPdf(nav, acao, valores);
      if (ehDocumento(r)) return r;
      pagina = r ?? (await nav.post(acao, valores));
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

/**
 * Envia o formulário e guarda a resposta num arquivo. Se for um PDF, devolve; senão, null (era
 * uma página, que o chamador abre do jeito normal).
 */
async function tentarPdf(nav: NavegadorComArquivo, acao: string, valores: Record<string, string>): Promise<Documento | Page | null> {
  const pasta = await mkdtemp(join(tmpdir(), 'declaracao-'));
  try {
    // Um caminho de arquivo (e não uma pasta): assim não depende do SIGAA mandar o nome do arquivo.
    const arquivo = join(pasta, 'declaracao.pdf');
    await writeFile(arquivo, '');
    await nav.baixarPorPost(acao, valores, arquivo);
    const conteudo = await readFile(arquivo);
    if (conteudo.subarray(0, 5).toString('latin1') === '%PDF-') return { tipo: 'pdf', conteudo };
    // Veio uma página: aproveita a resposta em vez de mandar o mesmo formulário de novo ao SIGAA.
    // (A biblioteca já converte para texto o que tem charset, então o arquivo está em UTF-8.)
    const html = conteudo.toString('utf8');
    if (/<body[\s>]/i.test(html)) {
      const url = new URL(acao);
      return new SigaaPageIFSC({ url, body: html, headers: {}, statusCode: 200, requestOptions: { hostname: url.hostname, method: 'POST', headers: {} } });
    }
    return null;
  } catch {
    return null;
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

const ehDocumento = (r: Documento | Page | null): r is Documento => r !== null && 'tipo' in r && 'conteudo' in r && Buffer.isBuffer((r as Documento).conteudo);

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
