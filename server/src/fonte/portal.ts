import type { Page, SigaaForm } from 'sigaa-api-cefet';
import { log } from '../log.js';

// Elementos do cheerio (a biblioteca não exporta o tipo).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type El = any;

/**
 * Navegação no portal do aluno pelo menu ("Ensino > Calendário Acadêmico"…), para as telas que a
 * biblioteca não cobre. O SIGAA monta o menu em JavaScript (JSCookMenu): cada item é um texto e uma
 * ação JSF ("menu_form_menu_discente_..._menu:A]#{calendario.iniciarBusca}") que o formulário
 * do menu envia no campo jscook_action. Aqui se procura o item pelo texto, como uma pessoa faria.
 */

export interface Navegador {
  get(caminho: string): Promise<Page>;
  post(caminho: string, valores: Record<string, string>): Promise<Page>;
}

export const PORTAL = '/sigaa/portais/discente/discente.jsf';

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const ACAO = /menu_form_menu_discente[^'"\s]*?:A\]#\{[^}]+\}/;

export interface ItemMenu {
  rotulo: string;
  /** Ação JSF do menu (campo jscook_action) ou link direto. */
  acao: string | null;
  link: string | null;
}

/** Um item do JSCookMenu: [ícone, 'Texto', 'ação ou link', alvo, 'descrição', ...subitens]. */
export interface NoMenu {
  rotulo: string;
  url: string | null;
  filhos: NoMenu[];
}

/**
 * Lê as árvores do JSCookMenu que estão nos <script> do portal. Todos os itens (inclusive os de
 * "Ensino") já vêm na página: clicar em "Ensino" só mostra o submenu. A ação de cada item tem "]"
 * dentro ("...:A]#{calendario.iniciarBusca}"), por isso a leitura é feita por um analisador de
 * listas do JavaScript, e não por expressão regular.
 */
export function lerMenus(html: string): NoMenu[] {
  const menus: NoMenu[] = [];
  for (const script of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) {
    const codigo = script[1]!;
    if (!/cmDraw|jscook|_menu\s*=/i.test(codigo)) continue;
    for (const m of codigo.matchAll(/=\s*\[/g)) {
      const valor = lerLiteral(codigo, m.index! + m[0].length - 1);
      if (Array.isArray(valor?.valor)) menus.push(...paraNos(valor.valor));
    }
  }
  return menus;
}

function paraNos(lista: unknown[]): NoMenu[] {
  const nos: NoMenu[] = [];
  for (const item of lista) {
    if (!Array.isArray(item) || typeof item[1] !== 'string') continue;
    // A ação JSF pode vir no lugar do link (3º campo) ou da descrição (5º); o link vazio é "javascript:void(0)".
    const campos = [item[2], item[4]].filter((c): c is string => typeof c === 'string' && c.length > 0);
    const url = campos.find((c) => /:A\]#\{/.test(c)) ?? campos.find((c) => /\/sigaa\//.test(c)) ?? null;
    nos.push({ rotulo: limparRotulo(item[1]), url, filhos: paraNos(item.slice(5)) });
  }
  return nos;
}

/** Analisador mínimo de literais do JavaScript: listas, textos, null, números e nomes soltos. */
function lerLiteral(t: string, i: number): { valor: unknown; fim: number } | null {
  const pular = (j: number) => {
    while (j < t.length) {
      if (/\s/.test(t[j]!)) j++;
      else if (t.startsWith('//', j)) j = t.indexOf('\n', j) === -1 ? t.length : t.indexOf('\n', j);
      else if (t.startsWith('/*', j)) j = t.indexOf('*/', j) === -1 ? t.length : t.indexOf('*/', j) + 2;
      else break;
    }
    return j;
  };
  i = pular(i);
  const c = t[i];
  if (c === '[') {
    const lista: unknown[] = [];
    let j = pular(i + 1);
    if (t[j] === ']') return { valor: lista, fim: j + 1 };
    for (let guarda = 0; guarda < 5000; guarda++) {
      const item = lerLiteral(t, j);
      if (!item) return null;
      lista.push(item.valor);
      j = pular(item.fim);
      if (t[j] === ',') {
        j = pular(j + 1);
        if (t[j] === ']') return { valor: lista, fim: j + 1 };
        continue;
      }
      if (t[j] === ']') return { valor: lista, fim: j + 1 };
      return null;
    }
    return null;
  }
  if (c === "'" || c === '"') {
    let s = '';
    for (let j = i + 1; j < t.length; j++) {
      const ch = t[j]!;
      if (ch === '\\') {
        const prox = t[j + 1]!;
        if (prox === 'u') {
          s += String.fromCharCode(parseInt(t.slice(j + 2, j + 6), 16));
          j += 5;
        } else {
          s += prox === 'n' ? '\n' : prox;
          j++;
        }
      } else if (ch === c) return { valor: s, fim: j + 1 };
      else s += ch;
    }
    return null;
  }
  const palavra = t.slice(i).match(/^[\w.$-]+/)?.[0];
  if (!palavra) return null;
  return { valor: palavra === 'null' ? null : /^-?\d/.test(palavra) ? Number(palavra) : palavra, fim: i + palavra.length };
}

/** Itens do menu do portal cujo texto combina com o padrão (o padrão é testado sem acentos). */
export function itensDoMenu(portal: Page, padrao: RegExp): ItemMenu[] {
  const html = portal.body;
  const itens: ItemMenu[] = [];
  // 1. Árvores do JSCookMenu.
  const visitar = (nos: NoMenu[]) => {
    for (const no of nos) {
      if (padrao.test(semAcento(no.rotulo)) && no.url) {
        const acao = no.url.match(ACAO)?.[0] ?? (/:A\]#\{/.test(no.url) ? no.url : null);
        const link = no.url.startsWith('/sigaa/') ? no.url : (no.url.match(/['"](\/sigaa\/[^'"]+)['"]/)?.[1] ?? null);
        itens.push({ rotulo: no.rotulo, acao, link });
      }
      visitar(no.filhos);
    }
  };
  visitar(lerMenus(html));
  // 2. Menu desenhado a partir de HTML escondido (cmDrawFromText): <a href="…:A]#{…}">Texto</a>.
  //    O cheerio já decodifica as entidades ("Calend&#225;rio" → "Calendário").
  if (itens.length === 0) {
    for (const item of acoesEmHtml(portal)) if (padrao.test(semAcento(item.rotulo))) itens.push(item);
  }
  // 3. Ação logo depois do texto, se o formato for outro.
  if (itens.length === 0) {
    const texto = semAcento(decodificar(html));
    for (const m of texto.matchAll(new RegExp(padrao.source, padrao.flags.includes('g') ? padrao.flags : padrao.flags + 'g'))) {
      const depois = decodificar(html).slice(m.index!, m.index! + 800);
      const acao = depois.match(ACAO)?.[0] ?? null;
      if (acao) itens.push({ rotulo: m[0], acao, link: null });
    }
  }
  // 4. Links comuns (<a href>) com o texto.
  portal.$('a[href]').each((_: number, el: El) => {
    const rotulo = limparRotulo(portal.$(el).text());
    const href = portal.$(el).attr('href') ?? '';
    if (rotulo && padrao.test(semAcento(rotulo)) && href.startsWith('/sigaa/')) itens.push({ rotulo, acao: null, link: href });
  });
  return itens;
}

/** Elementos com uma ação do menu no href ou no onclick, com o texto de cada um. */
function acoesEmHtml(portal: Page): ItemMenu[] {
  const itens: ItemMenu[] = [];
  portal.$('a, span, td, li, div').each((_: number, el: El) => {
    const e = portal.$(el);
    const attrs = `${e.attr('href') ?? ''} ${e.attr('onclick') ?? ''}`;
    if (!/:A\]#\{/.test(attrs)) return;
    const acao = attrs.match(ACAO)?.[0] ?? attrs.match(/[\w:-]+:A\]#\{[^}]+\}/)?.[0] ?? null;
    // O texto do próprio elemento, sem o dos submenus que ele tiver dentro.
    const rotulo = limparRotulo(e.clone().children('ul, div, table').remove().end().text());
    if (acao && rotulo) itens.push({ rotulo, acao, link: null });
  });
  return itens;
}

function decodificar(html: string): string {
  return html
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, nome: string) => ENTIDADES[nome] ?? m);
}

/**
 * Como está o menu do portal, sem dados pessoais (só os nomes dos itens, que são iguais para
 * todos os alunos). Vai para o log quando um item não é achado, para corrigir a leitura.
 */
export function resumoDoMenu(portal: Page): Record<string, string | number | boolean | null> {
  const menus = lerMenus(portal.body);
  const nomes = (nos: NoMenu[], prof: number): string[] =>
    nos.flatMap((n) => [
      `${'  '.repeat(prof)}${n.rotulo.replace(/\d{4,}/g, '#').slice(0, 50)}${n.url ? (/:A\]#\{/.test(n.url) ? ' [ação]' : ' [link]') : ''}`,
      ...(prof < 2 ? nomes(n.filhos, prof + 1) : [])
    ]);
  const scripts = [...portal.body.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]!).filter((c) => /cmDraw|jscook/i.test(c));
  const ensino = scripts.join('\n').search(/Ensino/);
  return {
    pagina: new URL(portal.url).pathname,
    titulo: (portal.body.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '').trim().slice(0, 60),
    formMenu: /form_menu_discente/.test(portal.body),
    scriptsDoMenu: scripts.length,
    itens: nomes(menus, 0).slice(0, 120).join(' | '),
    itensHtml: acoesEmHtml(portal)
      .map((i) => `${i.rotulo.replace(/\d{4,}/g, '#').slice(0, 50)} → ${i.acao?.replace(/^.*?:A\]/, '') ?? ''}`)
      .slice(0, 120)
      .join(' | '),
    trechoAcao: (() => {
      const i = portal.body.search(/:A\]#\{/);
      return i >= 0 && menus.length === 0 ? portal.body.slice(Math.max(0, i - 300), i + 200).replace(/\d{5,}/g, '#') : null;
    })(),
    // Sem árvore lida: um pedaço do script do menu (só código e nomes de itens), para ver o formato.
    trecho:
      menus.length === 0 && ensino >= 0
        ? scripts
            .join('\n')
            .slice(ensino, ensino + 600)
            .replace(/\d{5,}/g, '#')
        : null
  };
}

const ENTIDADES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  atilde: 'ã',
  otilde: 'õ',
  acirc: 'â',
  ecirc: 'ê',
  ocirc: 'ô',
  agrave: 'à',
  ccedil: 'ç',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Atilde: 'Ã',
  Otilde: 'Õ',
  Ccedil: 'Ç'
};

function limparRotulo(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, nome: string) => ENTIDADES[nome] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/** O pedido que abre um item do menu: o envio do formulário do menu (com a ação) ou um link. */
export type PassoMenu = { tipo: 'post'; url: string; valores: Record<string, string> } | { tipo: 'link'; url: string };

/** Acha o primeiro item do menu cujo texto combine com o padrão e monta o pedido que o abre. */
export async function prepararDoMenu(nav: Navegador, padrao: RegExp): Promise<PassoMenu | null> {
  const portal = await nav.get(PORTAL);
  const item = itensDoMenu(portal, padrao).find((i) => i.acao || i.link);
  if (!item) {
    log('aviso', 'menu_nao_achado', { procurado: padrao.source, ...resumoDoMenu(portal) });
    return null;
  }
  if (item.link && !item.acao) return { tipo: 'link', url: item.link };

  // Envia o formulário do menu com a ação do item.
  const form = portal
    .$('form')
    .filter((_: number, el: El) => /form_menu_discente/.test(portal.$(el).attr('id') ?? portal.$(el).attr('name') ?? ''))
    .first();
  if (form.length === 0) return null;
  const valores: Record<string, string> = {};
  form.find('input[name]').each((_: number, el: El) => {
    valores[portal.$(el).attr('name')!] = String(portal.$(el).val() ?? '');
  });
  valores['jscook_action'] = item.acao!;
  const nomeForm = form.attr('name') ?? form.attr('id');
  if (nomeForm && !(nomeForm in valores)) valores[nomeForm] = nomeForm;
  return { tipo: 'post', url: new URL(form.attr('action') ?? PORTAL, portal.url).toString(), valores };
}

/** Abre o primeiro item do menu do portal cujo texto combine com o padrão. */
export async function abrirDoMenu(nav: Navegador, padrao: RegExp): Promise<Page | null> {
  const passo = await prepararDoMenu(nav, padrao);
  if (!passo) return null;
  return passo.tipo === 'link' ? nav.get(passo.url) : nav.post(passo.url, passo.valores);
}

/**
 * Aperta um link JSF (onclick com jsfcljs) mandando o formulário como um navegador mandaria.
 * A biblioteca pega só os <input> (até caixas desmarcadas) e esquece os <select>: aqui a
 * caixa desmarcada sai e cada select vai com a opção escolhida (ou a primeira, sem escolha).
 * `ajustes` troca o valor de campos antes de enviar.
 */
export async function clicar(nav: Navegador, pagina: Page, onclick: string, ajustes: Record<string, string> = {}): Promise<Page> {
  const form: SigaaForm = pagina.parseJSFCLJS(onclick);
  const el = formularioDoClique(pagina, onclick);
  const valores = { ...form.postValues };
  if (el?.length) {
    el.find('input[type="checkbox"][name], input[type="radio"][name]').each((_: number, c: El) => {
      if (pagina.$(c).attr('checked') === undefined) delete valores[pagina.$(c).attr('name')!];
    });
    el.find('input[type="checkbox"][name][checked], input[type="radio"][name][checked]').each((_: number, c: El) => {
      valores[pagina.$(c).attr('name')!] = String(pagina.$(c).attr('value') ?? 'on');
    });
    el.find('select[name]').each((_: number, sel: El) => {
      valores[pagina.$(sel).attr('name')!] = valorDoSelect(pagina, sel);
    });
  }
  return nav.post(form.action.toString(), { ...valores, ...ajustes });
}

/** O formulário que o onclick envia (document.getElementById('x') ou document.forms['x']). */
export function formularioDoClique(pagina: Page, onclick: string): El | null {
  const m = onclick.match(/document\.(?:getElementById\(\s*'([^']+)'\s*\)|forms\[\s*'([^']+)'\s*\])/);
  if (!m) return null;
  const el = m[1] ? pagina.$(`[id="${m[1]}"]`) : pagina.$(`form[name="${m[2]}"]`);
  return el.length ? el : null;
}

/** Valor que o navegador mandaria: a opção marcada como selected, senão a primeira. */
export function valorDoSelect(pagina: Page, sel: El): string {
  const opcoes = pagina.$(sel).find('option');
  const escolhida = opcoes.filter('[selected]').first();
  const o = escolhida.length ? escolhida : opcoes.first();
  return o.length ? String(pagina.$(o).attr('value') ?? pagina.$(o).text()) : '';
}

/** Texto de um elemento, sem espaços repetidos. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function texto(pagina: Page, el: any): string {
  return limparRotulo(pagina.$(el).text());
}

/** "23/02/2026" → "2026-02-23". */
export function dataIso(s: string): string | null {
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Mensagem de aviso do SIGAA na página (ex.: "Não há calendário…"), se houver. */
export function avisoDaPagina(pagina: Page): string | null {
  const aviso = limparRotulo(pagina.$('#painel-erros, .erros, .info, .alert').first().text())
    .replace(/\(x\)\s*fechar mensagens/i, '')
    .trim();
  return aviso || null;
}
