import { ViewTransition, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useNavigationType } from 'react-router';
import { iniciais } from 'compartilhado';
import { useSessao } from '../sessao';
import { BoasVindas, jaViuBoasVindas } from './BoasVindas';
import { AvisoDeNotas } from './AvisoDeNotas';
import { lerCopia } from '../dados';
import { Icone, type NomeIcone } from './Icone';

/** Endereço do SIGAA original, para o que esta interface ainda não faz. */
// Tela de login do próprio SIGAA (o endereço raiz cai no portal de todos os sistemas do CEFET-MG).
export const SIGAA_ORIGINAL = 'https://sig.cefetmg.br/sigaa/verTelaLogin.do';

/** Sempre à vista (no topo no computador, embaixo no celular), por isso não se repetem no menu. */
const ABAS: [string, string, NomeIcone][] = [
  ['/', 'Início', 'inicio'],
  ['/hoje', 'Hoje', 'hoje'],
  ['/horario', 'Horário', 'horario'],
  ['/boletim', 'Boletim', 'boletim']
];

/** Moldura das telas de quem entrou. Sem `children`, mostra a rota filha. */
export function Layout({ children }: { children?: ReactNode } = {}) {
  const { aluno, sair, emCopia, sairDaCopia } = useSessao();
  // Vínculo encerrado (ex.: já se formou): sem Hoje nem Horário, só o que ainda vale (boletim).
  const ativo = aluno?.vinculoAtivo !== false;
  const abas = ativo ? ABAS : ABAS.filter(([href]) => href !== '/hoje' && href !== '/horario');
  const [menuAberto, setMenuAberto] = useState(false);
  const [boasVindas, setBoasVindas] = useState(() => !jaViuBoasVindas());
  const navegar = useNavigate();
  const local = useLocation();

  useEffect(() => setMenuAberto(false), [local.pathname]);
  useDirecaoDaNavegacao(local.pathname);
  useEffect(() => {
    if (!menuAberto) return;
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && setMenuAberto(false);
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [menuAberto]);

  async function fazerSair() {
    await sair();
    navegar('/entrar');
  }

  return (
    <>
      <header className="topo">
        <button type="button" className="botao secundario so-largo" onClick={() => setMenuAberto(true)} aria-label="Abrir menu" style={{ padding: '0 12px' }}>
          <Icone nome="menu" />
        </button>
        <NavLink to="/" className="logo">
          <span className="logo-marca" aria-hidden="true">
            VH
          </span>
          SIGAA do VH
        </NavLink>
        <nav className="topo-nav" aria-label="Principal">
          {abas.map(([href, rotulo]) => (
            <NavLink key={href} to={href} end={href === '/'} className={({ isActive }) => (isActive ? 'ativo' : '')}>
              {rotulo}
            </NavLink>
          ))}
        </nav>
        <div className="topo-direita">
          <NavLink to="/busca" className="botao secundario so-largo" aria-label="Buscar" style={{ padding: '0 12px' }}>
            <Icone nome="busca" tamanho={18} />
          </NavLink>
          <a className="sessao" href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer">
            SIGAA original
          </a>
          <span className="avatar" title={aluno?.nome}>
            {aluno ? iniciais(aluno.nome) : ''}
          </span>
          <button type="button" className="botao perigo so-largo" onClick={fazerSair}>
            <Icone nome="sair" tamanho={18} />
            Sair
          </button>
        </div>
      </header>

      <div className="so-impressao cabecalho-impressao">
        <span className="logo-marca">VH</span>
        <span className="quem">
          <strong>CEFET-MG Timóteo · impresso pelo SIGAA do VH</strong>
          {aluno && (
            <span>
              {aluno.nome} · Matrícula {aluno.matricula}
            </span>
          )}
        </span>
        <span className="quando">Impresso em {new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>
      </div>

      {/* Troca de tela: a antiga sai rápido e a nova entra deslizando pouco, no sentido da navegação
          (CSS em estilos.css, "Transição entre telas"). As navegações do React Router já são transições. */}
      {emCopia && (
        <div className="aviso faixa-copia" role="status">
          <span>
            Cópia guardada em {new Date(lerCopia()?.quando ?? Date.now()).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}, sem consultar o
            SIGAA. Notas e faltas podem ter mudado.
          </span>
          <button type="button" className="botao secundario" onClick={sairDaCopia} style={{ minHeight: 36, fontSize: 13 }}>
            Entrar de novo
          </button>
        </div>
      )}
      <AvisoDeNotas desligado={emCopia} />
      <ViewTransition key={local.pathname} enter="tela-entra" exit="tela-sai" default="none">
        <div className="tela">{children ?? <Outlet />}</div>
      </ViewTransition>
      {boasVindas && ativo && <BoasVindas aoFechar={() => setBoasVindas(false)} />}

      <nav className="abas" aria-label="Principal">
        {abas.map(([href, rotulo, icone]) => (
          <NavLink key={href} to={href} end={href === '/'} className={({ isActive }) => (isActive ? 'ativo' : '')}>
            <span className="pilula">
              <Icone nome={icone} tamanho={22} />
            </span>
            {rotulo}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMenuAberto(true)} aria-expanded={menuAberto}>
          <span className="pilula">
            <Icone nome="menu" tamanho={22} />
          </span>
          Menu
        </button>
      </nav>

      {menuAberto && (
        <>
          <div className="veu" onClick={() => setMenuAberto(false)} />
          <div className="gaveta" role="dialog" aria-modal="true" aria-label="Menu">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px' }}>
              <strong style={{ fontSize: 20 }}>Menu</strong>
              <button
                type="button"
                className="botao secundario"
                onClick={() => setMenuAberto(false)}
                aria-label="Fechar menu"
                style={{ padding: '0 12px' }}
                autoFocus
              >
                <Icone nome="fechar" tamanho={18} />
              </button>
            </div>
            {aluno && (
              <div className="item" style={{ background: 'var(--superficie-2)', marginTop: 8 }}>
                <span className="avatar">{iniciais(aluno.nome)}</span>
                <div className="item-corpo">
                  <div className="item-titulo">{aluno.nome}</div>
                  <div className="item-sub">Matrícula {aluno.matricula}</div>
                </div>
              </div>
            )}
            <h3>Ensino</h3>
            <ItemMenu href="/tarefas" icone="tarefa" rotulo="A fazer" />
            <ItemMenu href="/busca" icone="busca" rotulo="Buscar" />
            <ItemMenu href="/calendario" icone="calendario" rotulo="Calendário acadêmico" />
            <ItemMenu href="/progresso" icone="grafico" rotulo="Progresso no curso" />
            <ItemMenu href="/estrutura" icone="arquivo" rotulo="Estrutura curricular" />
            <ItemMenu href="/noticias" icone="sino" rotulo="Notícias das turmas" />
            <ItemMenu href="/forum" icone="forum" rotulo="Fórum do curso" />
            {ativo && <ItemDocumento />}
            {ativo && <ItemMenu href="/mapa" icone="mapa" rotulo="Mapa do campus" />}
            <ItemMenu href="/campus" icone="externo" rotulo="Atalhos do campus" />
            <h3>Este app</h3>
            <ItemMenu href="/aparencia" icone="aparencia" rotulo="Aparência" />
            <ItemMenu href="/sobre" icone="aviso" rotulo="Sobre e privacidade" />
            <NavLink to="/relatar" state={{ de: local.pathname + local.search }} className="item clicavel">
              <Icone nome="relatar" />
              <span className="item-corpo item-titulo">Relatar problema</span>
            </NavLink>
            <h3>No SIGAA original</h3>
            <a className="item clicavel" href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer">
              <Icone nome="externo" />
              <span className="item-corpo item-titulo">Abrir o SIGAA</span>
            </a>
            <div style={{ marginTop: 'auto', paddingTop: 16 }}>
              <button type="button" className="botao perigo" style={{ width: '100%' }} onClick={fazerSair}>
                <Icone nome="sair" tamanho={18} />
                Sair
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function ItemMenu({ href, icone, rotulo }: { href: string; icone: NomeIcone; rotulo: string }) {
  return (
    <NavLink to={href} end={href === '/'} className="item clicavel">
      <Icone nome={icone} />
      <span className="item-corpo item-titulo">{rotulo}</span>
    </NavLink>
  );
}

/** Abre a declaração de vínculo oficial (emitida pelo SIGAA) numa aba nova, para imprimir ou salvar em PDF. */
function ItemDocumento() {
  return (
    <a className="item clicavel" href="/api/declaracao" target="_blank" rel="noopener">
      <Icone nome="declaracao" />
      <span className="item-corpo item-titulo">Declaração de vínculo</span>
    </a>
  );
}

/** Telas do mesmo nível (as abas) trocam só com esmaecer; entrar numa tela de dentro desliza da direita, voltar, da esquerda. */
const nivel = (caminho: string) => (['/', '/hoje', '/horario', '/boletim'].includes(caminho) ? 0 : caminho.split('/').filter(Boolean).length);

function useDirecaoDaNavegacao(caminho: string) {
  const anterior = useRef(caminho);
  const tipo = useNavigationType();
  // Antes da pintura: o navegador lê a direção e tira a "foto" da tela nova logo depois desta atualização.
  useLayoutEffect(() => {
    if (anterior.current === caminho) return;
    const de = nivel(anterior.current);
    const para = nivel(caminho);
    document.documentElement.dataset.direcao = para > de ? 'avancar' : para < de ? 'voltar' : 'lado';
    // Tela nova começa do topo (voltar com o botão do navegador mantém onde estava).
    if (tipo !== 'POP') window.scrollTo(0, 0);
    anterior.current = caminho;
  }, [caminho, tipo]);
}
