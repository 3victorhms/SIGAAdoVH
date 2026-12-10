import type { Novidade } from './novidades';

/**
 * Aviso de nota nova no aparelho (notificação do sistema e número no ícone do app).
 *
 * O app nunca guarda a senha, então não há como olhar o SIGAA com ele fechado: o aviso sai quando o app
 * abre (ou atualiza as notas) e encontra notas que a pessoa ainda não viu. A lista do que já foi avisado
 * fica só neste aparelho e é apagada ao sair da conta, como o resto.
 */

const AVISADAS = 'sigaadovh:avisadas';

export function podeAvisar(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;
}

export function permissaoDeAviso(): NotificationPermission | 'sem-suporte' {
  return podeAvisar() ? Notification.permission : 'sem-suporte';
}

/** Pede para mostrar avisos. Precisa vir de um toque da pessoa (o navegador exige). */
export async function pedirPermissaoDeAviso(): Promise<NotificationPermission | 'sem-suporte'> {
  if (!podeAvisar()) return 'sem-suporte';
  return Notification.requestPermission();
}

function lerAvisadas(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(AVISADAS) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function salvarAvisadas(chaves: Set<string>) {
  try {
    // Só as últimas 300: a lista não cresce para sempre.
    localStorage.setItem(AVISADAS, JSON.stringify([...chaves].slice(-300)));
  } catch {
    // Sem armazenamento: no pior caso, o mesmo aviso aparece de novo.
  }
}

/** Número no ícone do app instalado (onde o sistema permite). Zero apaga. */
export function atualizarSelo(quantidade: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (quantidade > 0) void nav.setAppBadge?.(quantidade).catch(() => undefined);
  else void nav.clearAppBadge?.().catch(() => undefined);
}

/** Texto do aviso para as notas novas (uma só ou várias). */
export function textoDoAviso(notas: Novidade[]): { titulo: string; corpo: string } {
  if (notas.length === 1) return { titulo: `Nota nova em ${notas[0]!.titulo}`, corpo: notas[0]!.detalhe };
  const materias = [...new Set(notas.map((n) => n.titulo))];
  return {
    titulo: `${notas.length} notas novas`,
    corpo: materias.length <= 3 ? materias.join(', ') : `${materias.slice(0, 2).join(', ')} e mais ${materias.length - 2}`
  };
}

/**
 * Mostra o aviso das notas que ainda não foram avisadas e põe no ícone quantas notas novas há.
 * Cada nota (com o seu valor) é avisada uma vez só.
 */
export async function avisarNotasNovas(novidades: Novidade[]): Promise<void> {
  const notas = novidades.filter((n) => n.tipo === 'nota');
  atualizarSelo(notas.length);
  if (notas.length === 0 || permissaoDeAviso() !== 'granted') return;

  const avisadas = lerAvisadas();
  const chave = (n: Novidade) => `${n.chave}=${n.detalhe}`;
  const novas = notas.filter((n) => !avisadas.has(chave(n)));
  if (novas.length === 0) return;

  const { titulo, corpo } = textoDoAviso(novas);
  try {
    const registro = await navigator.serviceWorker.ready;
    await registro.showNotification(titulo, {
      body: corpo,
      icon: '/pwa-192.png',
      // Um aviso de notas por vez: um novo substitui o anterior em vez de empilhar.
      tag: 'notas-novas',
      data: { url: '/hoje#novidades' }
    });
  } catch {
    return; // Sem service worker (ex.: modo de desenvolvimento): fica só a lista em Hoje.
  }
  for (const n of novas) avisadas.add(chave(n));
  salvarAvisadas(avisadas);
}
