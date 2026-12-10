import { useSyncExternalStore } from 'react';

/**
 * Tarefas anotadas pela pessoa (Minhas tarefas) e o "feito" marcado à mão nas atividades do SIGAA.
 * Ficam só neste aparelho e saem ao tocar em Sair, como os ajustes de horário.
 */
export interface MinhaTarefa {
  id: string;
  titulo: string;
  /** Matéria (nome da turma), opcional. */
  materia: string | null;
  /** "AAAA-MM-DD", ou null (sem data). */
  data: string | null;
  feita: boolean;
}

interface Guardado {
  minhas: MinhaTarefa[];
  /** Chaves das atividades do SIGAA marcadas como feitas aqui. */
  feitasDoSigaa: string[];
}

const CHAVE = 'sigaadovh:tarefas';
const VAZIO: Guardado = { minhas: [], feitasDoSigaa: [] };
const ouvintes = new Set<() => void>();
let atual: Guardado | null = null;

function ler(): Guardado {
  if (atual) return atual;
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Guardado | null;
    atual = g && Array.isArray(g.minhas) && Array.isArray(g.feitasDoSigaa) ? g : VAZIO;
  } catch {
    atual = VAZIO;
  }
  return atual;
}

function gravar(g: Guardado) {
  atual = g;
  try {
    localStorage.setItem(CHAVE, JSON.stringify(g));
  } catch {
    // Sem armazenamento: vale até fechar o app.
  }
  for (const o of ouvintes) o();
}

// Outra aba (ou o Sair) mudou o armazenamento: relê.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE || e.key === null) {
      atual = null;
      for (const o of ouvintes) o();
    }
  });
}

export function useTarefas(): Guardado {
  return useSyncExternalStore(
    (o) => {
      ouvintes.add(o);
      return () => ouvintes.delete(o);
    },
    ler,
    () => VAZIO
  );
}

export function lerTarefas(): Guardado {
  return ler();
}

/** Esquece a cópia em memória (ex.: depois de Sair apagar o armazenamento). */
export function recarregarTarefas() {
  atual = null;
  for (const o of ouvintes) o();
}

export function adicionarTarefa(t: Omit<MinhaTarefa, 'id' | 'feita'>) {
  const g = ler();
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  gravar({ ...g, minhas: [{ ...t, id, feita: false }, ...g.minhas].slice(0, 200) });
}

export function alternarMinha(id: string) {
  const g = ler();
  gravar({ ...g, minhas: g.minhas.map((t) => (t.id === id ? { ...t, feita: !t.feita } : t)) });
}

export function apagarMinha(id: string) {
  const g = ler();
  gravar({ ...g, minhas: g.minhas.filter((t) => t.id !== id) });
}

export function alternarDoSigaa(chave: string) {
  const g = ler();
  const feitas = new Set(g.feitasDoSigaa);
  if (feitas.has(chave)) feitas.delete(chave);
  else feitas.add(chave);
  gravar({ ...g, feitasDoSigaa: [...feitas].slice(-300) });
}

/** Chave estável de uma atividade do SIGAA (o SIGAA não dá um número para ela). */
export const chaveDaAtividade = (a: { tipo: string; turmaNome: string; titulo: string; data: string }) =>
  `${a.tipo}|${a.turmaNome}|${a.titulo}|${a.data.slice(0, 10)}`;
