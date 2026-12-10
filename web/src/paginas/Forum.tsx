import { Link, useParams } from 'react-router';
import { formatarNome, type ForumDoCurso, type TopicoAberto } from 'compartilhado';
import { useDados } from '../dados';
import { Atualizado, ErroCarregar, Esqueleto, Migalhas, Voltar, dataHora } from '../componentes/Partes';
import { Icone } from '../componentes/Icone';
import { SIGAA_ORIGINAL } from '../componentes/Layout';

/**
 * Fórum do curso, só para ler: os tópicos que o portal do SIGAA mostra (os mais recentes) e as
 * mensagens de cada um. Responder e abrir tópico continuam no SIGAA por enquanto.
 */
export function Forum() {
  const { dados, erro, carregando, recarregar, atualizadoEm } = useDados<ForumDoCurso>('/forum');

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Fórum do curso', null]
        ]}
      />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Fórum do curso</h1>
          <p className="subtitulo">{dados?.titulo ? nomeDoCurso(dados.titulo) : 'Todos os alunos do curso e a coordenação leem e escrevem aqui.'}</p>
        </div>
        <Atualizado em={atualizadoEm} carregando={carregando} />
      </div>

      {erro && !dados ? (
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
      ) : !dados ? (
        <Esqueleto forma="itens" linhas={6} />
      ) : dados.topicos.length === 0 ? (
        <p className="vazio">Nenhum tópico no fórum do curso por enquanto.</p>
      ) : (
        <section className="cartao compacto" aria-label="Tópicos recentes">
          <ul className="lista">
            {dados.topicos.map((t) => (
              <li key={t.id}>
                <Link to={`/forum/${t.id}`} className="item clicavel">
                  <span className="item-icone" style={{ background: 'var(--azul-fundo)', color: 'var(--azul-claro)' }}>
                    <Icone nome="forum" tamanho={18} />
                  </span>
                  <span className="item-corpo">
                    <span className="item-titulo" style={{ display: 'block' }}>
                      {t.titulo}
                    </span>
                    <span className="item-sub" style={{ display: 'block' }}>
                      {formatarNome(t.autor)}
                      {t.data ? ` · ${dataHora(t.data)}` : ''}
                    </span>
                  </span>
                  <span className="apagado pequeno" style={{ whiteSpace: 'nowrap' }}>
                    {t.respostas === 0 ? 'sem respostas' : t.respostas === 1 ? '1 resposta' : `${t.respostas} respostas`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {dados && <ParaEscrever texto="O SIGAA mostra aqui os tópicos mais recentes. Para abrir um tópico novo ou ver os antigos, use o SIGAA." />}
    </main>
  );
}

export function TopicoDoForum() {
  const { id = '' } = useParams();
  const { dados, erro, carregando, recarregar, atualizadoEm } = useDados<TopicoAberto>(/^\d+$/.test(id) ? `/forum/${id}` : null);

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Fórum do curso', '/forum'],
          [dados?.titulo ?? 'Tópico', null]
        ]}
      />
      <Voltar para="/forum" rotulo="Fórum do curso" soCelular />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">{dados?.titulo ?? 'Tópico do fórum'}</h1>
          {dados && <p className="subtitulo">{dados.mensagens.length === 1 ? '1 mensagem' : `${dados.mensagens.length} mensagens`}</p>}
        </div>
        <Atualizado em={atualizadoEm} carregando={carregando} />
      </div>

      {erro && !dados ? (
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
      ) : !dados ? (
        <Esqueleto forma="cartoes" linhas={3} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {dados.mensagens.map((m, i) => (
            <article key={i} className="cartao" aria-label={`Mensagem de ${formatarNome(m.autor)}`}>
              <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                <strong>{formatarNome(m.autor)}</strong>
                {m.data && <span className="apagado pequeno">{dataHora(m.data)}</span>}
              </header>
              <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.5 }}>{m.texto || '(mensagem sem texto)'}</p>
            </article>
          ))}
          {dados.paginas > 1 && (
            <p className="aviso">Este tópico tem {dados.paginas} páginas de mensagens. Por enquanto o app mostra só a primeira; o resto está no SIGAA.</p>
          )}
        </div>
      )}
      {dados && <ParaEscrever texto="Para responder, use o SIGAA. Responder pelo app ainda não está pronto." />}
    </main>
  );
}

function ParaEscrever({ texto }: { texto: string }) {
  return (
    <p className="apagado pequeno" style={{ marginTop: 16, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      {texto}
      <a href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        Abrir o SIGAA <Icone nome="externo" tamanho={14} />
      </a>
    </p>
  );
}

/** "FÓRUM DO CURSO DE TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS" → "Técnico de nível médio em desenvolvimento de sistemas". */
function nomeDoCurso(titulo: string): string {
  const resto = titulo.replace(/^\s*F[ÓO]RUM DO CURSO( DE)?\s*/i, '').trim();
  if (!resto) return 'Todos os alunos do curso e a coordenação leem e escrevem aqui.';
  return resto.charAt(0).toUpperCase() + resto.slice(1).toLowerCase();
}
