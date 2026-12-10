import { useState } from 'react';
import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { Link } from 'react-router';
import { reverBoasVindas } from '../componentes/BoasVindas';
import { useSessao } from '../sessao';
import { Voltar } from '../componentes/Partes';
import { definirUso, usoLigado } from '../uso';

const REPOSITORIO = 'https://github.com/3victorhms/sigaadovh';

export function Sobre() {
  const { aluno } = useSessao();
  const [contagem, setContagem] = useState(usoLigado);
  return (
    <main className="pagina" style={{ maxWidth: 760 }}>
      {aluno ? <Voltar /> : <Voltar para="/entrar" rotulo="Entrar" />}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <span className="logo-marca" aria-hidden="true" style={{ width: 52, height: 52, borderRadius: 26, fontSize: 18, fontWeight: 700 }}>
          VH
        </span>
        <div>
          <h1 className="titulo">SIGAA do VH</h1>
          <p className="subtitulo">Sobre este app</p>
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
          <li>
            Se o app estiver instalado na tela inicial, ele guarda uma cópia do horário, das notas e do calendário, para abrir quando o SIGAA estiver fora do
            ar. No navegador (como num computador do laboratório), essa cópia não é feita.
          </li>
          <li>Avisos de nota nova só aparecem se você ligar em Hoje, e saem quando o app abre: sem a sua senha, ele não consegue olhar o SIGAA fechado.</li>
          <li>
            Ao sair da conta, o app apaga deste aparelho as notas vistas, a cópia guardada e os ajustes de horário. Ficam só esta escolha abaixo e a marca de
            que a apresentação já foi vista.
          </li>
        </ul>
      </section>

      <section className="cartao">
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>Ajudar a melhorar</h2>
        <label className="item clicavel interruptor">
          <span className="item-corpo">
            <span className="item-titulo" style={{ display: 'block' }}>
              Contagem anônima de uso
            </span>
            <span className="item-sub">{contagem ? 'Ligada. Pode desligar quando quiser.' : 'Desligada neste aparelho.'}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={contagem}
            onChange={(e) => {
              definirUso(e.target.checked);
              setContagem(e.target.checked);
            }}
          />
        </label>
        <div className="grade-dupla" style={{ marginTop: 10 }}>
          <div>
            <p className="rotulo-secao" style={{ color: 'var(--verde)' }}>
              É contado
            </p>
            <p style={{ color: 'var(--texto-suave)' }}>Quantas vezes cada tela abre por dia, telas que não carregaram e se foi no celular ou no computador.</p>
          </div>
          <div>
            <p className="rotulo-secao" style={{ color: 'var(--vermelho-texto)' }}>
              Nunca é contado
            </p>
            <p style={{ color: 'var(--texto-suave)' }}>Nome, matrícula, notas, faltas, curso, turma e endereço de IP.</p>
          </div>
        </div>
        <p className="apagado pequeno" style={{ marginTop: 10 }}>
          Os números servem para saber o que mais se usa e o que quebra. Não dá para saber quem fez o quê.
        </p>
      </section>

      <section className="cartao lista-mapa">
        <Link to="/relatar" state={{ de: '/sobre' }} className="item clicavel">
          <span className="item-corpo item-titulo">Relatar problema</span>
        </Link>
        {aluno && (
          <button
            type="button"
            className="item clicavel"
            onClick={() => {
              reverBoasVindas();
              window.location.assign('/');
            }}
          >
            <span className="item-corpo item-titulo">Ver a apresentação de novo</span>
          </button>
        )}
        <p className="apagado pequeno" style={{ margin: '8px 10px 0' }}>
          Versão de {__VERSAO__.split('-').reverse().join('/')}
        </p>
      </section>
    </main>
  );
}
