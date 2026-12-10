import type { Page } from 'sigaa-api-cefet';
import { PORTAL, clicar, type Navegador } from './portal.js';

// Elementos do cheerio (a biblioteca não exporta o tipo).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type El = any;

/**
 * Só para o diagnóstico: o formato do fórum do curso (no portal do aluno) e de um tópico, para
 * escrever a leitura do fórum depois. Mostra tags, classes, nomes de campos e o tamanho dos textos;
 * nunca o texto das mensagens, os nomes ou as matrículas de quem escreveu. Números viram 9.
 */
export async function formatoDoForum(nav: Navegador): Promise<string[]> {
  const linhas: string[] = [];
  const portal = await nav.get(PORTAL);
  const tabela = tabelaDeTopicos(portal);
  if (!tabela) {
    linhas.push('tabela de tópicos do fórum do curso: não encontrada no portal');
    const link = portal
      .$('a')
      .filter((_: number, a: El) => /t[oó]picos/i.test(portal.$(a).text()))
      .first();
    linhas.push(`link com "tópicos": ${link.length ? descrever(portal, link[0]) : 'nenhum'}`);
    return linhas;
  }

  const titulos = tabela
    .find('th')
    .map((_: number, th: El) => limpo(portal.$(th).text()))
    .get();
  const corpo = tabela.find('tbody tr').length ? tabela.find('tbody tr') : tabela.find('tr').slice(1);
  linhas.push(`tabela de tópicos: ${descrever(portal, tabela[0])}`);
  linhas.push(`colunas: ${titulos.join(' | ')}`);
  linhas.push(`linhas de tópicos: ${corpo.length}`);
  if (corpo.length) {
    linhas.push('primeira linha:');
    linhas.push(...esqueleto(portal, corpo[0], 1, 5));
  }
  const todos = portal
    .$('a')
    .filter((_: number, a: El) => /todos os t[oó]picos/i.test(portal.$(a).text()))
    .first();
  linhas.push(`link "todos os tópicos": ${todos.length ? descrever(portal, todos[0]) : 'nenhum'}`);
  const novo = portal
    .$('a')
    .filter((_: number, a: El) => /novo t[oó]pico/i.test(portal.$(a).text()))
    .first();
  linhas.push(`link "novo tópico": ${novo.length ? descrever(portal, novo[0]) : 'nenhum'}`);

  // Abre o primeiro tópico, como um clique no título.
  const onclick = corpo.length ? portal.$(corpo[0]).find('a[onclick]').first().attr('onclick') : undefined;
  if (!onclick) {
    linhas.push('primeiro tópico: o título não tem onclick');
    return linhas;
  }
  const topico = await clicar(nav, portal, onclick);
  linhas.push('');
  linhas.push(`página do tópico: ${caminho(topico)}`);
  const postados = topico.$('*').filter((_: number, e: El) => /^\s*Postado por:?\s*$/i.test(textoProprio(topico, e)));
  linhas.push(`mensagens ("Postado por"): ${postados.length}`);
  if (postados.length) {
    const bloco = topico.$(postados[0]).closest('table');
    linhas.push('primeira mensagem:');
    linhas.push(...esqueleto(topico, bloco.length ? bloco[0] : postados[0], 1, 6));
  }
  const paginas = topico.$('*').filter((_: number, e: El) => /^\s*P[aá]gina\s+\d+\s*\/\s*\d+\s*$/i.test(textoProprio(topico, e)));
  linhas.push(
    `paginação: ${paginas.length ? descrever(topico, paginas[0]) + ` texto "${limpo(textoProprio(topico, paginas[0])).replace(/\d+/g, '9')}"` : 'nenhuma'}`
  );
  const caixa = topico.$('textarea').first();
  if (caixa.length) {
    const form = caixa.closest('form');
    linhas.push(`formulário de resposta: ${descrever(topico, form[0])}`);
    form.find('textarea, input, button').each((_: number, c: El) => {
      linhas.push(`  ${descrever(topico, c)}`);
    });
  } else {
    linhas.push('formulário de resposta: nenhum');
  }
  return linhas;
}

/** A tabela com as colunas Título e Respostas (lista de tópicos do fórum do curso). */
function tabelaDeTopicos(p: Page): El | null {
  const t = p.$('table').filter((_: number, tab: El) => {
    const cab = p.$(tab).find('th').text();
    return /T[ií]tulo/i.test(cab) && /Respostas/i.test(cab);
  });
  return t.length ? t.last() : null;
}

/** Uma linha por elemento, com recuo: tag, id, classes e atributos úteis; texto só como tamanho. */
function esqueleto(p: Page, el: El, nivel: number, maximo: number): string[] {
  const linhas: string[] = [];
  const visitar = (e: El, n: number) => {
    if (e.type !== 'tag') return;
    const filhos = p.$(e).children();
    let linha = '  '.repeat(n) + descrever(p, e);
    if (n - nivel >= maximo && filhos.length) linha += ` (+${filhos.length} dentro)`;
    linhas.push(linha);
    if (n - nivel < maximo) filhos.each((_: number, f: El) => visitar(f, n + 1));
  };
  visitar(el, nivel);
  return linhas.slice(0, 80);
}

function descrever(p: Page, e: El): string {
  const $e = p.$(e);
  const tag = String(e.tagName ?? e.name ?? '?').toLowerCase();
  let d = tag;
  const id = $e.attr('id');
  if (id) d += '#' + mascara(id);
  const classe = $e.attr('class');
  if (classe) d += '.' + classe.trim().split(/\s+/).join('.');
  const nome = $e.attr('name');
  if (nome) d += ` name=${mascara(nome)}`;
  const tipo = $e.attr('type');
  if (tipo) d += ` type=${tipo}`;
  // Valor só de botões (é o rótulo, ex.: "Postar Mensagem"); de campos, só o tamanho.
  const valor = $e.attr('value');
  if (valor !== undefined) d += /^(submit|button)$/i.test(tipo ?? '') ? ` value="${valor}"` : ` value<${valor.length}>`;
  const href = $e.attr('href');
  if (href && href !== '#') d += ` href=${mascara(href.split('?')[0]!)}`;
  const onclick = $e.attr('onclick');
  if (onclick) d += ` onclick=${resumoDoOnclick(onclick)}`;
  const titulo = $e.attr('title');
  if (titulo) d += ` title<${titulo.length}>`;
  const src = $e.attr('src');
  if (src) d += ` src=${mascara(src.split('?')[0]!.split('/').slice(-2).join('/'))}`;
  if (tag === 'th') d += ` "${limpo($e.text())}"`;
  else {
    const proprio = limpo(textoProprio(p, e));
    // Rótulos fixos da tela ("Postado por:") podem aparecer; o resto vira só o tamanho.
    if (proprio) d += /^[A-Za-zÀ-ú ]{2,20}:$/.test(proprio) ? ` "${proprio}"` : ` texto<${proprio.length}>`;
  }
  return d;
}

/** jsfcljs(document.getElementById('form'),{'campo':'valor',…},'') → form e os campos, com números trocados. */
function resumoDoOnclick(onclick: string): string {
  const form = onclick.match(/getElementById\('([^']+)'\)|forms\['([^']+)'\]/);
  const campos = [...onclick.matchAll(/'([^']+)'\s*:\s*'([^']*)'/g)].map((m) => `${mascara(m[1]!)}=${mascara(m[2]!).slice(0, 40)}`);
  if (!form && campos.length === 0) return `<js ${onclick.length} car.>`;
  return `[form ${mascara(form?.[1] ?? form?.[2] ?? '?')}; ${campos.join(', ')}]`;
}

function textoProprio(p: Page, e: El): string {
  return p
    .$(e)
    .contents()
    .filter((_: number, n: El) => n.type === 'text')
    .text();
}

function caminho(p: Page): string {
  try {
    return mascara(new URL(String(p.url)).pathname);
  } catch {
    return '?';
  }
}

const mascara = (s: string) => s.replace(/\d/g, '9');
const limpo = (s: string) => s.replace(/\s+/g, ' ').trim();
