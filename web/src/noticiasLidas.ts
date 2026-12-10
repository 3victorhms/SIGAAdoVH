import { useSyncExternalStore } from 'react';

/** Notícias das turmas já abertas (só neste aparelho; apagado ao sair). */
const CHAVE_LIDAS = 'sigaadovh:noticias-lidas';

let lidas: string[] = lerLidas();
const ouvintes = new Set<() => void>();

function lerLidas(): string[] {
  try {
    const bruto = localStorage.getItem(CHAVE_LIDAS);
    return bruto ? (JSON.parse(bruto) as string[]) : [];
  } catch {
    return [];
  }
}

export function marcarLidas(chaves: string[]) {
  const novas = chaves.filter((c) => !lidas.includes(c));
  if (!novas.length) return;
  // Guarda só as mais recentes: o bastante para cobrir as notícias que ainda contam como novas.
  lidas = [...novas, ...lidas].slice(0, 300);
  try {
    localStorage.setItem(CHAVE_LIDAS, JSON.stringify(lidas));
  } catch {
    // Sem armazenamento: as marcas valem só até fechar o app.
  }
  for (const f of ouvintes) f();
}

export function useLidas(): string[] {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => lidas
  );
}

/** Relê do armazenamento (depois de sair da conta, que apaga as marcas). */
export function recarregarLidas() {
  lidas = lerLidas();
  for (const f of ouvintes) f();
}
