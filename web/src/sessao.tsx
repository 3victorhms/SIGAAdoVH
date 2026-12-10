import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Aluno, RespostaSessao } from 'compartilhado';
import { api, ErroDaApi, quandoPerderSessao } from './api';
import { recarregarTarefas } from './tarefas';
import { recarregarLidas } from './noticiasLidas';
import { appInstalado, definirDono, estaEmCopia, lerCopia, limparDados, preencherComCopia, usarSoACopia } from './dados';

interface EstadoSessao {
  /** undefined = ainda verificando; null = não logado. */
  aluno: Aluno | null | undefined;
  expiraEm: Date | null;
  /** Mensagem mostrada no login quando a sessão caiu sozinha. */
  aviso: string | null;
  entrar(usuario: string, senha: string): Promise<void>;
  sair(): Promise<void>;
  /** De quando é a cópia guardada neste aparelho (só no app instalado), para abrir sem o SIGAA. */
  copiaDe: Date | null;
  /** Mostrando só a cópia guardada, sem ligação com o SIGAA. */
  emCopia: boolean;
  abrirCopia(): void;
  /** Sai do modo cópia e volta para o login, sem apagar a cópia. */
  sairDaCopia(): void;
}

function copiaDisponivel(): Date | null {
  const c = appInstalado() ? lerCopia() : null;
  return c ? new Date(c.quando) : null;
}

/** Começa a sessão de quem entrou: a cópia guardada (se for da mesma pessoa) aparece enquanto o resto carrega. */
function comecar(aluno: Aluno) {
  definirDono(aluno);
  const c = lerCopia();
  if (c && c.aluno.matricula === aluno.matricula) preencherComCopia(c);
}

const Contexto = createContext<EstadoSessao | null>(null);

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [aluno, setAluno] = useState<Aluno | null | undefined>(undefined);
  const [expiraEm, setExpiraEm] = useState<Date | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [copiaDe, setCopiaDe] = useState<Date | null>(null);
  const [emCopia, setEmCopia] = useState(false);

  useEffect(() => {
    api<RespostaSessao>('/sessao')
      .then((r) => {
        comecar(r.aluno);
        setAluno(r.aluno);
        setExpiraEm(new Date(r.expiraEm));
      })
      .catch((e: unknown) => {
        // O navegador ainda tinha a sessão, mas ela acabou (tempo sem uso, atualização do app…).
        if (e instanceof ErroDaApi && e.codigo === 'sessao_expirada') setAviso(e.message);
        setCopiaDe(copiaDisponivel());
        setAluno(null);
      });
    quandoPerderSessao(() => {
      // No modo cópia não há sessão mesmo: um pedido que escapou não tira a pessoa da cópia.
      if (estaEmCopia()) return;
      limparDados();
      definirDono(null);
      setCopiaDe(copiaDisponivel());
      setAluno(null);
      setAviso('Você ficou um tempo sem usar e, por segurança, saiu da conta. Entre de novo para continuar de onde parou.');
    });
  }, []);

  const entrar = useCallback(async (usuario: string, senha: string) => {
    const r = await api<RespostaSessao>('/sessao', { metodo: 'POST', corpo: { usuario, senha } });
    usarSoACopia(false);
    limparDados();
    comecar(r.aluno);
    setAviso(null);
    setEmCopia(false);
    setAluno(r.aluno);
    setExpiraEm(new Date(r.expiraEm));
  }, []);

  const sair = useCallback(async () => {
    usarSoACopia(false);
    setEmCopia(false);
    await api('/sessao', { metodo: 'DELETE' }).catch((e: unknown) => {
      if (!(e instanceof ErroDaApi)) throw e;
    });
    limparDados();
    definirDono(null);
    apagarDoAparelho();
    recarregarTarefas();
    recarregarLidas();
    setCopiaDe(null);
    setAluno(null);
  }, []);

  const abrirCopia = useCallback(() => {
    const c = lerCopia();
    if (!c) return;
    usarSoACopia(true);
    limparDados();
    preencherComCopia(c);
    setEmCopia(true);
    setAluno(c.aluno);
  }, []);

  const sairDaCopia = useCallback(() => {
    usarSoACopia(false);
    limparDados();
    setEmCopia(false);
    setCopiaDe(copiaDisponivel());
    setAluno(null);
  }, []);

  const valor = useMemo(
    () => ({ aluno, expiraEm, aviso, entrar, sair, copiaDe, emCopia, abrirCopia, sairDaCopia }),
    [aluno, expiraEm, aviso, entrar, sair, copiaDe, emCopia, abrirCopia, sairDaCopia]
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao(): EstadoSessao {
  const c = useContext(Contexto);
  if (!c) throw new Error('useSessao fora do ProvedorSessao');
  return c;
}

/** Preferências do aparelho que não dizem nada sobre a pessoa: ficam depois de sair. */
const FICAM = new Set(['sigaadovh:boas-vindas', 'sigaadovh:uso', 'sigaadovh:aparencia']);

/**
 * Ao sair de propósito, apaga deste aparelho tudo o que o app guardou (novidades, ajustes de horário),
 * para o próximo a usar o computador (ex.: laboratório) não ver nada.
 */
function apagarDoAparelho() {
  try {
    for (const chave of Object.keys(localStorage)) if (chave.startsWith('sigaadovh:') && !FICAM.has(chave)) localStorage.removeItem(chave);
    sessionStorage.clear();
  } catch {
    // Sem acesso ao armazenamento: não havia nada guardado.
  }
}
