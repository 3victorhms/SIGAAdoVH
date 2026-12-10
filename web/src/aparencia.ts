/**
 * Aparência escolhida pela pessoa, guardada só neste aparelho (não é dado pessoal, então fica mesmo
 * depois de sair da conta): tamanho do app, mais contraste e tema.
 * O tamanho usa `zoom` no documento: as telas usam medidas em px, e o zoom aumenta texto e
 * espaçamentos juntos, como o zoom do navegador.
 */
export type Tamanho = 0 | 1 | 2 | 3;
export type Tema = 'auto' | 'claro' | 'escuro';
export interface Aparencia {
  tamanho: Tamanho;
  contraste: boolean;
  tema: Tema;
}

export const CHAVE_APARENCIA = 'sigaadovh:aparencia';
export const ESCALAS = [0.9, 1, 1.15, 1.3] as const;
export const NOMES_DO_TAMANHO = ['Menor', 'Normal', 'Maior', 'Bem maior'] as const;
const PADRAO: Aparencia = { tamanho: 1, contraste: false, tema: 'auto' };

export function lerAparencia(): Aparencia {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHAVE_APARENCIA) ?? 'null') as Partial<Aparencia> | null;
    if (!salvo) return PADRAO;
    return {
      tamanho: ([0, 1, 2, 3] as const).includes(salvo.tamanho as Tamanho) ? (salvo.tamanho as Tamanho) : 1,
      contraste: salvo.contraste === true,
      tema: salvo.tema === 'claro' || salvo.tema === 'escuro' ? salvo.tema : 'auto'
    };
  } catch {
    return PADRAO;
  }
}

/** Aplica no documento (atributos que o CSS usa e o zoom). */
export function aplicarAparencia(a: Aparencia) {
  const raiz = document.documentElement;
  raiz.style.setProperty('zoom', a.tamanho === 1 ? '' : String(ESCALAS[a.tamanho]));
  if (a.contraste) raiz.setAttribute('data-contraste', 'mais');
  else raiz.removeAttribute('data-contraste');
  if (a.tema === 'auto') raiz.removeAttribute('data-tema');
  else raiz.setAttribute('data-tema', a.tema);
  // Cor da barra do navegador/celular acompanha o tema escolhido.
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const escuro = meta.media.includes('dark');
    if (!meta.dataset.original) meta.dataset.original = meta.media;
    meta.media = a.tema === 'auto' ? meta.dataset.original : (a.tema === 'escuro') === escuro ? 'all' : 'not all';
  }
}

export function salvarAparencia(a: Aparencia) {
  try {
    localStorage.setItem(CHAVE_APARENCIA, JSON.stringify(a));
  } catch {
    // Sem armazenamento: vale só até fechar o app.
  }
  aplicarAparencia(a);
}
