import type { Page, SigaaForm } from 'sigaa-api-cefet';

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

/** Itens do menu do portal cujo texto combina com o padrão (o padrão é testado sem acentos). */
export function itensDoMenu(portal: Page, padrao: RegExp): ItemMenu[] {
  const html = portal.body;
  const itens: ItemMenu[] = [];
  // 1. Itens do JSCookMenu: [ícone, 'Texto', 'link', alvo, 'ação'] dentro de <script>.
  for (const m of html.matchAll(/\[\s*(?:null|'[^']*'|"[^"]*")\s*,\s*(['"])((?:(?!\1).)*?)\1\s*,([^[\]]*?(?:\][^,[\]]*)?)\]/g)) {
    const rotulo = limparRotulo(m[2]!);
    if (!padrao.test(semAcento(rotulo))) continue;
    const resto = m[3] ?? '';
    const acao = resto.match(ACAO)?.[0] ?? null;
    const link = resto.match(/['"](\/sigaa\/[^'"]+)['"]/)?.[1] ?? null;
    itens.push({ rotulo, acao, link });
  }
  // 2. Ação logo depois do texto, se o formato do script for outro.
  if (itens.length === 0) {
    const texto = semAcento(html);
    for (const m of texto.matchAll(new RegExp(padrao.source, padrao.flags.includes('g') ? padrao.flags : padrao.flags + 'g'))) {
      const depois = html.slice(m.index!, m.index! + 800);
      const acao = depois.match(ACAO)?.[0] ?? null;
      if (acao) itens.push({ rotulo: m[0], acao, link: null });
    }
  }
  // 3. Links comuns (<a href>) com o texto.
  portal.$('a[href]').each((_: number, el: El) => {
    const rotulo = limparRotulo(portal.$(el).text());
    const href = portal.$(el).attr('href') ?? '';
    if (rotulo && padrao.test(semAcento(rotulo)) && href.startsWith('/sigaa/')) itens.push({ rotulo, acao: null, link: href });
  });
  return itens;
}

function limparRotulo(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Abre o primeiro item do menu do portal cujo texto combine com o padrão. */
export async function abrirDoMenu(nav: Navegador, padrao: RegExp): Promise<Page | null> {
  const portal = await nav.get(PORTAL);
  const item = itensDoMenu(portal, padrao).find((i) => i.acao || i.link);
  if (!item) return null;
  if (item.link && !item.acao) return nav.get(item.link);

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
  return nav.post(new URL(form.attr('action') ?? PORTAL, portal.url).toString(), valores);
}

/** Segue um link JSF (onclick com jsfcljs) de uma página. */
export async function clicar(nav: Navegador, pagina: Page, onclick: string): Promise<Page> {
  const form: SigaaForm = pagina.parseJSFCLJS(onclick);
  return nav.post(form.action.toString(), form.postValues);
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
