import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { Icone } from '../componentes/Icone';
import { useEffect, useState, type FormEvent } from 'react';
import { acordarServidor, useDemora } from '../demora';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { ErroDaApi } from '../api';
import { useSessao } from '../sessao';

export function Entrar() {
  const { aluno, aviso, entrar, copiaDe, abrirCopia } = useSessao();
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const navegar = useNavigate();
  const local = useLocation();
  const demora = useDemora(enviando, [5000, 14000]);
  // Enquanto a pessoa digita, o servidor já vai se preparando (o primeiro acesso do dia é mais lento).
  useEffect(acordarServidor, []);
  const destino = (local.state as { de?: string } | null)?.de ?? '/';

  if (aluno) return <Navigate to={destino} replace />;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await entrar(usuario, senha);
      navegar(destino, { replace: true });
    } catch (falha) {
      setErro(falha instanceof ErroDaApi ? falha.message : 'Não foi possível entrar. Tente de novo.');
      setSenha('');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div className="cartao" style={{ width: 'min(420px, 100%)', padding: '36px 32px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <span className="logo-marca" aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 24, fontSize: 17, fontWeight: 700 }}>
            VH
          </span>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 700 }}>SIGAA do VH</h1>
            <p className="apagado pequeno">Outra cara para o SIGAA do CEFET-MG · Campus Timóteo</p>
          </div>
        </div>

        {aviso && !erro && (
          <p className="aviso" role="status" style={{ marginBottom: 16 }}>
            {aviso}
          </p>
        )}

        <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="campo">
            <label htmlFor="usuario">Usuário</label>
            <input
              id="usuario"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
            />
          </div>
          <div className="campo">
            <label htmlFor="senha">Senha</label>
            <div className="campo-senha">
              <input
                id="senha"
                name="password"
                type={verSenha ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
              <button type="button" onClick={() => setVerSenha((v) => !v)} aria-label={verSenha ? 'Esconder senha' : 'Mostrar senha'} aria-pressed={verSenha}>
                <Icone nome={verSenha ? 'olho-fechado' : 'olho'} tamanho={20} />
              </button>
            </div>
          </div>
          {erro && (
            <p className="aviso erro" role="alert">
              {erro}
            </p>
          )}
          <button className="botao" type="submit" disabled={enviando} style={{ height: 48 }}>
            {enviando ? (demora === 0 ? 'Entrando…' : 'Conectando ao SIGAA…') : 'Entrar'}
          </button>
          {enviando && demora === 2 && (
            <p className="pequeno apagado" role="status" style={{ margin: '4px 0 0', textAlign: 'center' }}>
              Quase lá. No primeiro acesso do dia pode levar até um minuto.
            </p>
          )}
        </form>

        {copiaDe && (
          <div className="aviso" style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span>
              O SIGAA está fora do ar? Dá para ver o horário, as notas e o calendário guardados neste aparelho em{' '}
              {copiaDe.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.
            </span>
            <button type="button" className="botao secundario" onClick={abrirCopia} style={{ minHeight: 40 }}>
              Ver a cópia guardada
            </button>
          </div>
        )}

        <p className="pequeno apagado" style={{ marginTop: 20, lineHeight: 1.5 }}>
          Use o mesmo usuário e senha do SIGAA. A senha vai direto para o SIGAA e não fica guardada aqui.
        </p>
        <p className="pequeno apagado" style={{ marginTop: 8 }}>
          Esqueceu a senha? Use a opção na{' '}
          <a href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer">
            tela de login do SIGAA
          </a>
          .
        </p>
        <p className="pequeno apagado" style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--borda)' }}>
          Projeto não oficial, feito por um aluno do CEFET-MG. <Link to="/sobre">Sobre</Link>
        </p>
      </div>
    </main>
  );
}
