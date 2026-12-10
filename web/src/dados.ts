import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Aluno } from 'compartilhado';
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

// ------------------------------------------------------------------ cópia guardada no aparelho
/**
 * Cópia do horário, das notas e do calendário para abrir o app quando o SIGAA (ou o servidor) estiver
 * fora do ar. Só no app instalado na tela inicial (aparelho pessoal); no navegador, como num computador
 * de laboratório, nada é guardado. Sair da conta apaga a cópia (sessao.tsx apaga tudo o que começa com
 * "sigaadovh:"); a sessão cair sozinha não apaga.
 */
const COPIA = 'sigaadovh:copia';
const GUARDAR = new Set(['/inicio', '/notas', '/calendario']);

export interface Copia {
  aluno: Aluno;
  /** Quando a cópia foi atualizada pela última vez. */
  quando: number;
  dados: Record<string, { dados: unknown; dadosDe: number | null; quando: number }>;
}

export function appInstalado(): boolean {
  if (typeof window === 'undefined') return false;
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

let dono: Aluno | null = null;
/** Modo cópia: mostra só o que está guardado, sem chamar o servidor. */
let emCopia = false;

/** De quem são os dados que chegam agora (a cópia guardada é só dessa pessoa). */
export function definirDono(aluno: Aluno | null) {
  dono = aluno;
  const c = lerCopia();
  if (aluno && c && c.aluno.matricula !== aluno.matricula) apagarCopia();
}

export function lerCopia(): Copia | null {
  try {
    const bruto = localStorage.getItem(COPIA);
    return bruto ? (JSON.parse(bruto) as Copia) : null;
  } catch {
    return null;
  }
}

export function apagarCopia() {
  try {
    localStorage.removeItem(COPIA);
  } catch {
    // Sem armazenamento: não havia cópia.
  }
}

function guardarNaCopia(caminho: string, dados: unknown, dadosDe: number | null) {
  if (!dono || !GUARDAR.has(caminho) || !appInstalado()) return;
  const anterior = lerCopia();
  const copia: Copia = {
    aluno: dono,
    quando: Date.now(),
    dados: { ...(anterior?.aluno.matricula === dono.matricula ? anterior.dados : {}), [caminho]: { dados, dadosDe, quando: Date.now() } }
  };
  try {
    localStorage.setItem(COPIA, JSON.stringify(copia));
  } catch {
    // Aparelho sem espaço: segue sem cópia.
  }
}

/** Põe a cópia no cache das telas (o que já veio do servidor nesta sessão não é trocado). */
export function preencherComCopia(c: Copia) {
  for (const [caminho, e] of Object.entries(c.dados)) {
    if (!cache.get(caminho)?.dados) cache.set(caminho, { dados: e.dados, carregando: false, quando: 0, dadosDe: e.dadosDe ?? e.quando });
  }
  avisar();
}

/** Liga ou desliga o modo cópia (ligado, nada é buscado no servidor). */
export function usarSoACopia(ligado: boolean) {
  emCopia = ligado;
}

export function estaEmCopia(): boolean {
  return emCopia;
}

function buscar(caminho: string): Promise<void> {
  if (emCopia) {
    if (!cache.get(caminho)?.dados) {
      cache.set(caminho, { erro: new Error('Isto não está na cópia guardada. Entre de novo para ver.'), carregando: false, quando: Date.now() });
      avisar();
    }
    return Promise.resolve();
  }
  const existente = emAndamento.get(caminho);
  if (existente) return existente;
  const anterior = cache.get(caminho);
  cache.set(caminho, { ...anterior, carregando: true, quando: anterior?.quando ?? 0 });
  avisar();
  const p = apiComData<unknown>(caminho)
    .then(({ corpo, dadosDe }) => {
      cache.set(caminho, { dados: corpo, carregando: false, quando: Date.now(), dadosDe });
      guardarNaCopia(caminho, corpo, dadosDe);
    })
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
