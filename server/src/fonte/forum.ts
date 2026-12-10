import type { Page } from 'sigaa-api-cefet';
import type { ForumDoCurso, MensagemDoForum, TopicoAberto, TopicoDoForum } from 'compartilhado';
import { erros } from '../erros.js';
import { PORTAL, clicar, type Navegador } from './portal.js';

// Elementos do cheerio (a biblioteca não exporta o tipo).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type El = any;

/**
 * Fórum do curso, no portal do aluno (formato visto pelo diagnóstico em 10/12/2026): uma tabela
 * .listagem com Título | Autor | Respostas | Data; o título é um link JSF com idForumMensagem; o
 * autor é um <acronym> com o nome no title e a matrícula no texto. O tópico abre na própria página do
 * portal: cada mensagem é uma table.formulario com a data, "Postado por: NOME - MATRÍCULA" e o texto.
 * Só leitura: nada aqui responde, segue ou denuncia. A matrícula de quem escreveu não sai daqui.
 */
export async function lerForumDoCurso(nav: Navegador): Promise<ForumDoCurso> {
  const portal = await nav.get(PORTAL);
  const tabela = tabelaDeTopicos(portal);
  if (!tabela) return { titulo: tituloDoForum(portal), topicos: [] };
  const topicos: TopicoDoForum[] = [];
  linhasDe(tabela).each((_: number, tr: El) => {
    const celulas = portal.$(tr).children('td');
    const link = celulas.eq(0).find('a[onclick]').first();
    const id = (link.attr('onclick') ?? '').match(/'idForumMensagem'\s*:\s*'(\d+)'/)?.[1];
    if (!id) return;
    const sigla = celulas.eq(1).find('acronym, abbr').first();
    topicos.push({
      id,
      titulo: limpo(link.text()),
      autor: limpo(sigla.attr('title') ?? '') || 'Aluno(a) do curso',
      respostas: Number(limpo(celulas.eq(2).text())) || 0,
      data: dataHora(celulas.eq(3).text())
    });
  });
  return { titulo: tituloDoForum(portal), topicos };
}

/** Abre um tópico que aparece no portal (como um clique no título) e lê as mensagens da primeira página. */
export async function abrirTopicoDoForum(nav: Navegador, id: string): Promise<TopicoAberto> {
  const portal = await nav.get(PORTAL);
  const tabela = tabelaDeTopicos(portal);
  const link = tabela
    ?.find('a[onclick]')
    .filter((_: number, a: El) => new RegExp(`'idForumMensagem'\\s*:\\s*'${id}'`).test(portal.$(a).attr('onclick') ?? ''))
    .first();
  if (!link?.length) throw erros.naoEncontrado('Este tópico não está mais entre os recentes do fórum. Veja no SIGAA.');
  const titulo = limpo(link.text()) || null;
  const pagina = await clicar(nav, portal, link.attr('onclick')!);
  return { id, titulo, ...lerMensagens(pagina) };
}

export function lerMensagens(p: Page): { mensagens: MensagemDoForum[]; pagina: number; paginas: number } {
  const mensagens: MensagemDoForum[] = [];
  p.$('table.formulario').each((_: number, tab: El) => {
    const rotulo = p
      .$(tab)
      .find('strong, b')
      .filter((_: number, e: El) => /^\s*Postado por:?\s*$/i.test(p.$(e).text()))
      .first();
    if (!rotulo.length) return;
    const cabecalho = rotulo.closest('tr');
    const postado = limpo(rotulo.parent().text()).replace(/^Postado por:?\s*/i, '');
    const corpo = cabecalho.nextAll('tr').first().children('td').last();
    mensagens.push({
      // "NOME - 20250000000": a matrícula fica de fora.
      autor: postado.replace(/\s*-\s*\d{6,}\s*$/, '').trim() || 'Aluno(a) do curso',
      data: dataHora(cabecalho.children('td').first().text()),
      texto: textoComQuebras(p, corpo)
    });
  });
  const pag = p
    .$('*')
    .filter((_: number, e: El) => /^\s*P[aá]gina\s+\d+\s*\/\s*\d+\s*$/i.test(textoProprio(p, e)))
    .first();
  const m = pag.length ? textoProprio(p, pag[0]).match(/(\d+)\s*\/\s*(\d+)/) : null;
  return { mensagens, pagina: m ? Number(m[1]) : 1, paginas: m ? Number(m[2]) : 1 };
}

function linhasDe(tabela: El): El {
  const corpo = tabela.find('tbody tr');
  return corpo.length ? corpo : tabela.find('tr').slice(1);
}

/** Título da caixa do fórum no portal ("FÓRUM DO CURSO DE …"), se houver. */
function tituloDoForum(p: Page): string | null {
  const el = p
    .$('*')
    .filter((_: number, e: El) => /^\s*F[ÓO]RUM DO CURSO\b/i.test(textoProprio(p, e)))
    .first();
  return el.length ? limpo(textoProprio(p, el[0])) : null;
}

/** Texto de uma célula com as quebras de linha do HTML (<br>, parágrafos). */
function textoComQuebras(p: Page, el: El): string {
  const html = String(p.$(el).html() ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n');
  return p
    .$('<div></div>')
    .html(html)
    .text()
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** "18/11/2026 11:09:13" → "2026-11-18T11:09:13". */
export function dataHora(s: string): string | null {
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}T${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'}`;
}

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
  const corpo = linhasDe(tabela);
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

  // "Visualizar todos os tópicos": a lista completa, a busca e a paginação dela.
  const todosOnclick = todos.attr('onclick');
  if (todosOnclick) {
    const lista = await clicar(nav, await nav.get(PORTAL), todosOnclick);
    linhas.push('');
    linhas.push(`página "todos os tópicos": ${caminho(lista)}`);
    const tab = tabelaDeTopicos(lista);
    if (tab) {
      const linhasLista = linhasDe(tab);
      linhas.push(`tabela: ${descrever(lista, tab[0])}`);
      linhas.push(
        `colunas: ${tab
          .find('th')
          .map((_: number, th: El) => limpo(lista.$(th).text()))
          .get()
          .join(' | ')}`
      );
      linhas.push(`linhas: ${linhasLista.length}`);
      if (linhasLista.length) {
        linhas.push('primeira linha:');
        linhas.push(...esqueleto(lista, linhasLista[0], 1, 5));
      }
      const busca = lista.$('input[type="text"]').first();
      if (busca.length) {
        linhas.push(`busca: ${descrever(lista, busca.closest('form')[0])}`);
        busca
          .closest('form')
          .find('input, button, select')
          .each((_: number, c: El) => {
            linhas.push(`  ${descrever(lista, c)}`);
          });
      }
      linhas.push(...paginacaoDe(lista, 'paginação da lista'));

      // O tópico com mais respostas, para ver a paginação das mensagens.
      let maior: El | null = null;
      let maiorN = -1;
      linhasLista.each((_: number, tr: El) => {
        const n = Number(limpo(lista.$(tr).children('td').eq(2).text())) || 0;
        if (n > maiorN && lista.$(tr).find('a[onclick]').length) {
          maior = tr;
          maiorN = n;
        }
      });
      if (maior) {
        const grande = await clicar(nav, lista, lista.$(maior).find('a[onclick]').first().attr('onclick')!);
        linhas.push('');
        linhas.push(`tópico com mais respostas (${String(maiorN).replace(/\d/g, '9')}): mensagens nesta página ${grande.$('table.formulario').length}`);
        linhas.push(...paginacaoDe(grande, 'paginação das mensagens'));
      }
    } else {
      linhas.push('tabela de tópicos: não encontrada');
    }
  }

  // "Cadastrar novo tópico": só abre o formulário para ver os campos. Nada é enviado.
  const novoOnclick = novo.attr('onclick');
  if (novoOnclick) {
    const form = await clicar(nav, await nav.get(PORTAL), novoOnclick);
    linhas.push('');
    linhas.push(`página "novo tópico": ${caminho(form)} (só aberta, nada enviado)`);
    const campo = form.$('textarea').first();
    const f = campo.length ? campo.closest('form') : null;
    if (f?.length) {
      linhas.push(`formulário: ${descrever(form, f[0])}`);
      f.find('input, textarea, select, button').each((_: number, c: El) => {
        linhas.push(`  ${descrever(form, c)}`);
      });
    } else {
      linhas.push('formulário: não encontrado');
    }
  }
  return linhas;
}

/** O que há em volta do "Página x / y": os links de outras páginas (setas, números) e como mudam de página. */
function paginacaoDe(p: Page, nome: string): string[] {
  const alvo = p
    .$('*')
    .filter((_: number, e: El) => /^\s*P[aá]gina\s+\d+\s*\/\s*\d+\s*$/i.test(textoProprio(p, e)))
    .first();
  if (!alvo.length) return [`${nome}: nenhuma`];
  const linhas = [`${nome}: ${descrever(p, alvo[0])} texto "${limpo(textoProprio(p, alvo[0])).replace(/\d+/g, '9')}"`];
  const caixa = alvo.parent();
  linhas.push(...esqueleto(p, caixa[0], 1, 3));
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
