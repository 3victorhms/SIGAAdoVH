import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { Link } from 'react-router';
import { useSessao } from '../sessao';

const REPOSITORIO = 'https://github.com/3victorhms/sigaadovh';

export function Sobre() {
  const { aluno } = useSessao();
  return (
    <main className="pagina" style={{ maxWidth: 760 }}>
      <Link to={aluno ? '/' : '/entrar'} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
        ← {aluno ? 'Início' : 'Entrar'}
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span className="logo-marca" style={{ width: 52, height: 52, borderRadius: 26, fontSize: 22, fontWeight: 700 }}>
          S
        </span>
        <div>
          <h1 className="titulo">Sobre</h1>
          <p className="subtitulo">SIGAA do VH</p>
        </div>
      </div>

      <section className="cartao aviso-oficial">
        <strong>Este não é o sistema oficial do CEFET-MG.</strong>
        <p style={{ marginTop: 6 }}>
          É uma interface alternativa para o SIGAA, feita por um aluno. Os dados vêm do SIGAA de verdade, mas qualquer coisa importante (matrícula, declarações,
          recursos, prazos oficiais) deve ser conferida no{' '}
          <a href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer">
            SIGAA original
          </a>
          .
        </p>
      </section>

      <section className="cartao">
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>Quem fez</h2>
        <p style={{ color: 'var(--texto-suave)' }}>
          Criado por <strong style={{ color: 'var(--texto)' }}>Victor Hugo Mendes Soares</strong>, aluno da turma DS 2024–2026 do Técnico em Desenvolvimento de
          Sistemas do CEFET-MG, campus Timóteo, a partir da biblioteca{' '}
          <a href="https://github.com/GeovaneSchmitz/sigaa-api" target="_blank" rel="noreferrer">
            sigaa-api
          </a>{' '}
          (Geovane Schmitz, licença MIT) e com auxílio do Claude Code.
        </p>
        <p style={{ marginTop: 10 }}>
          <a href={REPOSITORIO} target="_blank" rel="noreferrer">
            Código no GitHub
          </a>
        </p>
      </section>

      <section className="cartao">
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>Sua senha e seus dados</h2>
        <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--texto-suave)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <li>A senha vai direto para o SIGAA na hora de entrar e não fica guardada em lugar nenhum.</li>
          <li>
            Enquanto você usa, o servidor mantém aberta a sua sessão no SIGAA, só na memória. Ela acaba quando você sai, depois de 30 minutos sem uso ou se o
            servidor reiniciar.
          </li>
          <li>Notas, faltas e o resto não são salvos no servidor: são buscados no SIGAA e mostrados para você.</li>
          <li>Para mostrar as novidades desde o último acesso, o seu navegador guarda as notas que você já viu. Isso fica só no seu aparelho.</li>
        </ul>
      </section>
    </main>
  );
}
