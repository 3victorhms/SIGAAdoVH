import { useEffect, useState } from 'react';

/**
 * Quanto tempo uma espera já dura, em etapas: 0 = normal, 1 = um pouco longa, 2 = longa.
 * Usado para trocar a mensagem de carregamento sem assustar ("Quase pronto…").
 */
export function useDemora(ativo: boolean, etapas: [number, number] = [3000, 10000]): 0 | 1 | 2 {
  const [etapa, setEtapa] = useState<0 | 1 | 2>(0);
  useEffect(() => {
    setEtapa(0);
    if (!ativo) return;
    const a = setTimeout(() => setEtapa(1), etapas[0]);
    const b = setTimeout(() => setEtapa(2), etapas[1]);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [ativo, etapas[0], etapas[1]]);
  return etapa;
}

/** Faz um pedido leve ao servidor só para ele ir se preparando enquanto a pessoa digita. */
export function acordarServidor() {
  void fetch('/api/saude', { cache: 'no-store' }).catch(() => undefined);
}
