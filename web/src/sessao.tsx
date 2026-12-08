import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Aluno, RespostaSessao } from 'compartilhado';
import { api, ErroDaApi, quandoPerderSessao } from './api';
import { limparDados } from './dados';

interface EstadoSessao {
  /** undefined = ainda verificando; null = não logado. */
  aluno: Aluno | null | undefined;
  expiraEm: Date | null;
  /** Mensagem mostrada no login quando a sessão caiu sozinha. */
  aviso: string | null;
  entrar(usuario: string, senha: string): Promise<void>;
  sair(): Promise<void>;
}

const Contexto = createContext<EstadoSessao | null>(null);

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [aluno, setAluno] = useState<Aluno | null | undefined>(undefined);
  const [expiraEm, setExpiraEm] = useState<Date | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    api<RespostaSessao>('/sessao')
      .then((r) => {
        setAluno(r.aluno);
        setExpiraEm(new Date(r.expiraEm));
      })
      .catch(() => setAluno(null));
    quandoPerderSessao((motivo) => {
      limparDados();
      setAluno(null);
      setAviso(
        motivo === 'sessao_expirada' ? 'Sua sessão no SIGAA expirou. Entre de novo para continuar.' : 'Sua sessão terminou. Entre de novo para continuar.'
      );
    });
  }, []);

  const entrar = useCallback(async (usuario: string, senha: string) => {
    const r = await api<RespostaSessao>('/sessao', { metodo: 'POST', corpo: { usuario, senha } });
    limparDados();
    setAviso(null);
    setAluno(r.aluno);
    setExpiraEm(new Date(r.expiraEm));
  }, []);

  const sair = useCallback(async () => {
    await api('/sessao', { metodo: 'DELETE' }).catch((e: unknown) => {
      if (!(e instanceof ErroDaApi)) throw e;
    });
    limparDados();
    setAluno(null);
  }, []);

  const valor = useMemo(() => ({ aluno, expiraEm, aviso, entrar, sair }), [aluno, expiraEm, aviso, entrar, sair]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao(): EstadoSessao {
  const c = useContext(Contexto);
  if (!c) throw new Error('useSessao fora do ProvedorSessao');
  return c;
}
