import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { api, apiComData } from './api';

/**
 * Cache simples dos dados da API, compartilhado entre as telas:
 * ao voltar para uma tela, mostra o que já tinha e atualiza por trás.
 */
type Entrada = { dados?: unknown; erro?: Error; carregando: boolean; quando: number; dadosDe?: number | null };
const cache = new Map<string, Entrada>();
const ouvintes = new Set<() => void>();
const emAndamento = new Map<string, Promise<void>>();

function avisar() {
  for (const o of ouvintes) o();
}

function buscar(caminho: string): Promise<void> {
  const existente = emAndamento.get(caminho);
  if (existente) return existente;
  const anterior = cache.get(caminho);
  cache.set(caminho, { ...anterior, carregando: true, quando: anterior?.quando ?? 0 });
  avisar();
  const p = apiComData<unknown>(caminho)
    .then(({ corpo, dadosDe }) => cache.set(caminho, { dados: corpo, carregando: false, quando: Date.now(), dadosDe }))
    .catch((erro: Error) => cache.set(caminho, { dados: anterior?.dados, erro, carregando: false, quando: Date.now() }))
    .then(() => {
      emAndamento.delete(caminho);
      avisar();
    });
  emAndamento.set(caminho, p);
  return p;
}

/** Busca (ou atualiza) um endereço no cache, sem precisar de uma tela aberta nele. */
export function carregar(caminho: string): Promise<void> {
  return buscar(caminho);
}

/** O que já está no cache para este endereço (sem buscar). */
export function lerDoCache<T>(caminho: string): T | undefined {
  return cache.get(caminho)?.dados as T | undefined;
}

let versaoCache = 0;
ouvintes.add(() => versaoCache++);

/** Re-renderiza quando qualquer coisa no cache muda (para a busca). */
export function useVersaoDoCache(): number {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => versaoCache
  );
}

/** Apaga tudo (ao sair da conta). */
export function limparDados() {
  cache.clear();
  avisar();
}

const VALIDADE_MS = 60_000;

export function useDados<T>(caminho: string | null) {
  const entrada = useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => (caminho ? cache.get(caminho) : undefined)
  );

  useEffect(() => {
    if (!caminho) return;
    const atual = cache.get(caminho);
    if (!atual || (!atual.carregando && Date.now() - atual.quando > VALIDADE_MS)) void buscar(caminho);
  }, [caminho]);

  const recarregar = useCallback(async () => {
    if (!caminho) return;
    await api('/atualizar', { metodo: 'POST' }).catch(() => undefined);
    await buscar(caminho);
  }, [caminho]);

  return {
    dados: entrada?.dados as T | undefined,
    erro: entrada?.erro,
    carregando: entrada?.carregando ?? !!caminho,
    /** De quando são os dados: do SIGAA (cache do servidor) ou, sem essa informação, da hora em que chegaram. */
    atualizadoEm: entrada?.dados ? new Date(entrada.dadosDe ?? entrada.quando) : null,
    recarregar
  };
}

/** Atualiza a hora a cada minuto (para "Agora" e "Próxima aula"). */
export function useAgora(intervaloMs = 30_000): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), intervaloMs);
    return () => clearInterval(id);
  }, [intervaloMs]);
  return agora;
}
