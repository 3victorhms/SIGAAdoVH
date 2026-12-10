import type { Page } from 'sigaa-api-cefet';
import type { ForumDoCurso, MensagemDoForum, TopicoAberto, TopicoDoForum } from 'compartilhado';
import { erros } from '../erros.js';
import { PORTAL, clicar, type Navegador } from './portal.js';

// Elementos do cheerio (a biblioteca não exporta o tipo).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type El = any;

/**
 * Fórum do curso, no portal do aluno (formato visto pelo diagnóstico em 10/12/2026).
 * - Portal (discente.jsf): os ~6 tópicos recentes e o link "Visualizar todos os tópicos"
 *   (…:listarTopicosForum).
 * - Lista completa: table.listagem com Título | Autor (td.nomeUsuario, só o nome) | Respostas |
 *   Última postagem; título = link JSF "listagem:mostrar" com idForumMensagem. O form "listagem" tem a
 *   busca (listagem:filtro + listagem:buscar) e, quando há mais de uma página, um select com as
 *   páginas e um botão de imagem para ir.
 * - Tópico: uma table.formulario com pares de linhas (tr.bg-claro com a data e "Postado por: NOME -
 *   MATRÍCULA"; depois foto e texto), 20 mensagens por página, setas …:pageNext/…:pageLast e
 *   "Página x / y".
 * Ler não muda nada; criar tópico e responder ficam em funções próprias (mais abaixo), chamadas só
 * depois de a pessoa confirmar. Nada aqui segue ou denuncia. A matrícula de quem escreveu não sai daqui.
 */
export interface PedidoLista {
  pagina?: number;
  busca?: string;
}

export async function lerForumDoCurso(nav: Navegador, pedido: PedidoLista = {}): Promise<ForumDoCurso> {
  const portal = await nav.get(PORTAL);
  const titulo = tituloDoForum(portal);
  const lista = await abrirLista(nav, portal, pedido);
  if (!lista) {
    // Sem o link da lista completa: fica com os recentes do portal.
    return { titulo, topicos: topicosDaTabela(portal), pagina: 1, paginas: 1, busca: null };
  }
  return { titulo, topicos: topicosDaTabela(lista.pagina), pagina: lista.numero, paginas: lista.total, busca: pedido.busca?.trim() || null };
}

/** Abre um tópico (a partir da página da lista em que ele apareceu) e lê a página `pagina` das mensagens. */
export async function abrirTopicoDoForum(nav: Navegador, id: string, pagina = 1, lista: PedidoLista = {}): Promise<TopicoAberto> {
  const aberto = await irAoTopico(nav, id, lista);
  let atual = aberto.pagina;
  // Avança página por página (o SIGAA só tem "próxima" e "última").
  for (let i = 1; i < Math.min(pagina, 50); i++) {
    const proxima = atual.$('a[id$=":pageNext"]').first().attr('onclick');
    if (!proxima) break;
    atual = await clicar(nav, atual, proxima);
  }
  return { id, titulo: aberto.titulo, ...lerMensagens(atual) };
}

// ------------------------------------------------------------------ publicar (fase 2)
/*
 * Criar tópico e responder: o app só chama isto depois de a pessoa revisar o texto e confirmar.
 * Depois de enviar, lê de novo o fórum para conferir se a mensagem apareceu (e com os acentos certos).
 */

/** Cria um tópico no fórum do curso. `conferido`: o tópico apareceu na lista com o mesmo título. */
export async function criarTopicoNoForum(nav: Navegador, titulo: string, texto: string): Promise<{ conferido: boolean; id: string | null }> {
  const portal = await nav.get(PORTAL);
  const link = portal.$('a[id$=":novoTopicoForum"]').first();
  const onclick =
    link.attr('onclick') ??
    portal
      .$('a')
      .filter((_: number, a: El) => /novo t[oó]pico/i.test(portal.$(a).text()))
      .first()
      .attr('onclick');
  if (!onclick) throw erros.naoEncontrado('O SIGAA não mostrou a opção de cadastrar tópico neste fórum.');
  const pagina = await clicar(nav, portal, onclick);
  const caixa = pagina.$('textarea[name$=":descricao"]').first();
  const form = caixa.closest('form');
  const campoTitulo = form.find('input[name$=":titulo"]').first();
  const botao = form.find('input[type="submit"][name$=":cadTopicos"]').first();
  if (!caixa.length || !campoTitulo.length || !botao.length) throw erros.naoEncontrado('O formulário de novo tópico do SIGAA mudou. Use o SIGAA por enquanto.');
  const resposta = await enviar(nav, pagina, form, {
    [campoTitulo.attr('name')!]: titulo,
    [caixa.attr('name')!]: texto,
    [botao.attr('name')!]: botao.attr('value') ?? 'Cadastrar Tópico'
  });
  recusaDoSigaa(resposta);
  const lista = await lerForumDoCurso(nav);
  const achado = lista.topicos.find((t) => normalizar(t.titulo) === normalizar(titulo));
  return { conferido: !!achado, id: achado?.id ?? null };
}

/** Responde um tópico. Devolve a última página de mensagens; `conferido`: a última mensagem é a enviada. */
export async function responderTopicoDoForum(
  nav: Navegador,
  id: string,
  texto: string,
  lista: PedidoLista = {}
): Promise<{ conferido: boolean; topico: TopicoAberto }> {
  const { pagina } = await irAoTopico(nav, id, lista);
  const caixa = pagina.$('textarea[name$=":mensagem"]').first();
  const form = caixa.closest('form');
  const botao = form.find('input[type="submit"][name$=":postarmensagens"]').first();
  if (!caixa.length || !botao.length) throw erros.naoEncontrado('O SIGAA não mostrou a caixa de resposta deste tópico.');
  const resposta = await enviar(nav, pagina, form, { [caixa.attr('name')!]: texto, [botao.attr('name')!]: botao.attr('value') ?? 'Postar Mensagem' });
  recusaDoSigaa(resposta);
  // Lê o tópico de novo, na última página, onde a resposta deve ter entrado.
  const aberto = await irAoTopico(nav, id, lista);
  let atual = aberto.pagina;
  const ultima = atual.$('a[id$=":pageLast"]').first().attr('onclick');
  if (ultima) atual = await clicar(nav, atual, ultima);
  const topico = { id, titulo: aberto.titulo, ...lerMensagens(atual) };
  const fim = topico.mensagens.at(-1);
  return { conferido: !!fim && normalizar(fim.texto) === normalizar(texto), topico };
}

/** Mensagem de erro do SIGAA depois de um envio (lista de erros do JSF), se houver. */
function recusaDoSigaa(p: Page) {
  const erro = limpo(p.$('#painel-erros .erros li, ul.erros li, .erros li').first().text());
  if (erro) throw erros.invalido(`O SIGAA não aceitou: ${erro}`);
}

const normalizar = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Chega na primeira página de um tópico, a partir da lista em que ele aparece (ou dos recentes). */
async function irAoTopico(nav: Navegador, id: string, lista: PedidoLista): Promise<{ pagina: Page; titulo: string | null }> {
  const portal = await nav.get(PORTAL);
  const aberta = await abrirLista(nav, portal, lista);
  let origem = aberta?.pagina ?? portal;
  let link = linkDoTopico(origem, id);
  if (!link && aberta) {
    origem = portal;
    link = linkDoTopico(portal, id);
  }
  if (!link) throw erros.naoEncontrado('Não achei este tópico na lista do fórum. Volte à lista e abra de novo.');
  return { pagina: await clicar(nav, origem, link.attr('onclick')!), titulo: limpo(link.text()) || null };
}

/** Página "todos os tópicos", já com a busca e na página pedida. null se o portal não tem o link. */
async function abrirLista(nav: Navegador, portal: Page, pedido: PedidoLista): Promise<{ pagina: Page; numero: number; total: number } | null> {
  const link = portal.$('a[id$=":listarTopicosForum"]').first();
  const onclick =
    link.attr('onclick') ??
    portal
      .$('a')
      .filter((_: number, a: El) => /todos os t[oó]picos/i.test(portal.$(a).text()))
      .first()
      .attr('onclick');
  if (!onclick) return null;
  let pagina = await clicar(nav, portal, onclick);
  const busca = pedido.busca?.trim();
  if (busca) {
    const form = pagina
      .$('form')
      .filter((_: number, f: El) => pagina.$(f).find('input[name$=":filtro"]').length > 0)
      .first();
    const campo = form.find('input[name$=":filtro"]').first();
    const botao = form.find('input[type="submit"][name$=":buscar"]').first();
    if (form.length && campo.length) {
      pagina = await enviar(nav, pagina, form, {
        [campo.attr('name')!]: busca,
        ...(botao.length ? { [botao.attr('name')!]: botao.attr('value') ?? 'Buscar' } : {})
      });
    }
  }
  const total = () => paginasDaLista(pagina);
  const quer = Math.max(1, Math.min(pedido.pagina ?? 1, 200));
  if (quer > 1 && total().opcoes.length) {
    const { select, opcoes, ir } = total();
    const opcao = opcoes.find((o) => o.texto === String(quer));
    if (opcao && select && ir) {
      const form = pagina.$(select).closest('form');
      const nomeIr = pagina.$(ir).attr('name')!;
      pagina = await enviar(nav, pagina, form, { [pagina.$(select).attr('name')!]: opcao.valor, [`${nomeIr}.x`]: '1', [`${nomeIr}.y`]: '1' });
    }
  }
  const p = paginasDaLista(pagina);
  return { pagina, numero: p.atual ?? (quer > 1 && p.opcoes.length ? quer : 1), total: Math.max(1, p.opcoes.length) };
}

/** O select de páginas da lista (perto do botão de imagem de avançar), com a página marcada. */
function paginasDaLista(p: Page): { select: El | null; ir: El | null; opcoes: { valor: string; texto: string }[]; atual: number | null } {
  const ir = p.$('input[type="image"]').first();
  const select = ir.length ? ir.closest('form').find('select').first() : p.$('select').first();
  if (!select.length) return { select: null, ir: null, opcoes: [], atual: null };
  const opcoes = select
    .find('option')
    .map((_: number, o: El) => ({ valor: String(p.$(o).attr('value') ?? p.$(o).text()), texto: limpo(p.$(o).text()) }))
    .get() as { valor: string; texto: string }[];
  const marcada = select.find('option[selected]').first();
  const atual = marcada.length ? Number(limpo(marcada.text())) || null : null;
  return { select: select[0], ir: ir.length ? ir[0] : null, opcoes: opcoes.filter((o) => /^\d+$/.test(o.texto)), atual };
}

/** Envia um formulário como um navegador: campos escondidos, de texto, caixas e selects, mais `extras`. */
async function enviar(nav: Navegador, p: Page, form: El, extras: Record<string, string>): Promise<Page> {
  const valores: Record<string, string> = {};
  form.find('input[name]').each((_: number, i: El) => {
    const tipo = String(p.$(i).attr('type') ?? 'text').toLowerCase();
    if (tipo === 'hidden' || tipo === 'text') valores[p.$(i).attr('name')!] = String(p.$(i).attr('value') ?? '');
  });
  form.find('select[name]').each((_: number, s: El) => {
    const marcada = p.$(s).find('option[selected]').first();
    const o = marcada.length ? marcada : p.$(s).find('option').first();
    valores[p.$(s).attr('name')!] = String(o.attr('value') ?? o.text() ?? '');
  });
  const acao = form.attr('action') || PORTAL;
  return nav.post(acao, { ...valores, ...extras });
}

function linkDoTopico(p: Page, id: string): El | null {
  const link = p
    .$('a[onclick]')
    .filter((_: number, a: El) => new RegExp(`'idForumMensagem'\\s*:\\s*'${id}'`).test(p.$(a).attr('onclick') ?? ''))
    .filter((_: number, a: El) => !/den|seguir|remov/i.test(p.$(a).attr('id') ?? ''))
    .first();
  return link.length ? link : null;
}

/** Linhas da tabela de tópicos (portal ou lista completa). */
function topicosDaTabela(p: Page): TopicoDoForum[] {
  const tabela = tabelaDeTopicos(p);
  if (!tabela) return [];
  const topicos: TopicoDoForum[] = [];
  linhasDe(tabela).each((_: number, tr: El) => {
    const celulas = p.$(tr).children('td');
    const link = celulas.eq(0).find('a[onclick]').first();
    const id = (link.attr('onclick') ?? '').match(/'idForumMensagem'\s*:\s*'(\d+)'/)?.[1];
    if (!id) return;
    // Portal: <acronym title="NOME">matrícula</acronym>; lista completa: o nome direto na célula.
    const sigla = celulas.eq(1).find('acronym, abbr').first();
    const autor = sigla.length ? limpo(sigla.attr('title') ?? '') : limpo(celulas.eq(1).text()).replace(/\s*-?\s*\d{6,}$/, '');
    topicos.push({
      id,
      titulo: limpo(link.text()),
      autor: autor || 'Aluno(a) do curso',
      respostas: Number(limpo(celulas.eq(2).text())) || 0,
      data: dataHora(celulas.eq(3).text())
    });
  });
  return topicos;
}

export function lerMensagens(p: Page): { mensagens: MensagemDoForum[]; pagina: number; paginas: number } {
  const mensagens: MensagemDoForum[] = [];
  // Cada "Postado por:" abre uma mensagem: a linha dele tem a data; a linha seguinte, a foto e o texto.
  p.$('table.formulario strong, table.formulario b')
    .filter((_: number, e: El) => /^\s*Postado por:?\s*$/i.test(p.$(e).text()))
    .each((_: number, rotulo: El) => {
      const cabecalho = p.$(rotulo).closest('tr');
      const postado = limpo(p.$(rotulo).parent().text()).replace(/^Postado por:?\s*/i, '');
      const corpo = cabecalho.next('tr').children('td').last();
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
