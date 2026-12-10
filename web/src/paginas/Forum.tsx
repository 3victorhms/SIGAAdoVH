import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { formatarNome, type ForumDoCurso, type TopicoAberto } from 'compartilhado';
import { useDados } from '../dados';
import { Atualizado, ErroCarregar, Esqueleto, Migalhas, Voltar, dataHora } from '../componentes/Partes';
import { Icone } from '../componentes/Icone';
import { SIGAA_ORIGINAL } from '../componentes/Layout';

/** Monta "?pagina=2&busca=x" sem os valores padrão. */
function consulta(valores: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(valores)) if (v !== null && v !== undefined && v !== '' && v !== 1) q.set(k, String(v));
  const t = q.toString();
  return t ? `?${t}` : '';
}

/**
 * Fórum do curso, só para ler: a lista completa de tópicos (com busca pelo título e páginas) e as
 * mensagens de cada um. Responder e abrir tópico continuam no SIGAA por enquanto.
 */
export function Forum() {
  const [parametros, setParametros] = useSearchParams();
  const pagina = Math.max(1, Number(parametros.get('pagina')) || 1);
  const busca = parametros.get('busca') ?? '';
  const [texto, setTexto] = useState(busca);
  const { dados, erro, carregando, recarregar, atualizadoEm } = useDados<ForumDoCurso>(`/forum${consulta({ pagina, busca })}`);

  function buscar(e: FormEvent) {
    e.preventDefault();
    setParametros(texto.trim() ? { busca: texto.trim() } : {});
  }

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

      <form role="search" onSubmit={buscar} style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <label htmlFor="busca-forum" className="so-leitor">
          Buscar pelo título
        </label>
        <input
          id="busca-forum"
          className="campo-texto"
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar pelo título"
          maxLength={80}
          style={{ flex: 1, minWidth: 0 }}
        />
        <button type="submit" className="botao secundario">
          <Icone nome="busca" tamanho={18} /> Buscar
        </button>
      </form>

      {erro && !dados ? (
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
      ) : !dados ? (
        <Esqueleto forma="itens" linhas={6} />
      ) : dados.topicos.length === 0 ? (
        <p className="vazio">{dados.busca ? `Nenhum tópico com "${dados.busca}" no título.` : 'Nenhum tópico no fórum do curso por enquanto.'}</p>
      ) : (
        <section className="cartao compacto" aria-label="Tópicos recentes">
          <ul className="lista">
            {dados.topicos.map((t) => (
              <li key={t.id}>
                <Link to={`/forum/${t.id}${consulta({ lista: dados.pagina, busca: dados.busca })}`} className="item clicavel">
                  <span className="item-icone" style={{ background: 'var(--azul-fundo)', color: 'var(--azul-claro)' }}>
                    <Icone nome="forum" tamanho={18} />
                  </span>
                  <span className="item-corpo">
                    <span className="item-titulo" style={{ display: 'block' }}>
                      {t.titulo}
                    </span>
                    <span className="item-sub" style={{ display: 'block' }}>
                      {formatarNome(t.autor)}
                      {t.data ? ` · última mensagem ${dataHora(t.data)}` : ''}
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
      {dados && (
        <Paginas
          atual={dados.pagina}
          total={dados.paginas}
          rotulo="Páginas da lista de tópicos"
          endereco={(n) => `/forum${consulta({ pagina: n, busca: dados.busca })}`}
        />
      )}
      {dados && <ParaEscrever texto="Para abrir um tópico novo, use o SIGAA." />}
    </main>
  );
}

export function TopicoDoForum() {
  const { id = '' } = useParams();
  const [parametros] = useSearchParams();
  const pagina = Math.max(1, Number(parametros.get('pagina')) || 1);
  const lista = Math.max(1, Number(parametros.get('lista')) || 1);
  const busca = parametros.get('busca') ?? '';
  const { dados, erro, carregando, recarregar, atualizadoEm } = useDados<TopicoAberto>(
    /^\d+$/.test(id) ? `/forum/${id}${consulta({ pagina, lista, busca })}` : null
  );
  const voltarPara = `/forum${consulta({ pagina: lista, busca })}`;

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Fórum do curso', voltarPara],
          [dados?.titulo ?? 'Tópico', null]
        ]}
      />
      <Voltar para={voltarPara} rotulo="Fórum do curso" soCelular />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">{dados?.titulo ?? 'Tópico do fórum'}</h1>
          {dados && dados.paginas > 1 && (
            <p className="subtitulo">
              Página {dados.pagina} de {dados.paginas}
            </p>
          )}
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
          <Paginas
            atual={dados.pagina}
            total={dados.paginas}
            rotulo="Páginas das mensagens"
            endereco={(n) => `/forum/${id}${consulta({ pagina: n, lista, busca })}`}
          />
        </div>
      )}
      {dados && <ParaEscrever texto="Para responder, use o SIGAA. Responder pelo app ainda não está pronto." />}
    </main>
  );
}

/** Anterior / "Página x de y" / Próxima. Some com uma página só. */
function Paginas({ atual, total, rotulo, endereco }: { atual: number; total: number; rotulo: string; endereco: (n: number) => string }) {
  if (total <= 1) return null;
  return (
    <nav aria-label={rotulo} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 16 }}>
      {atual > 1 ? (
        <Link to={endereco(atual - 1)} className="botao secundario">
          <Icone nome="esquerda" tamanho={18} /> Anterior
        </Link>
      ) : (
        <span />
      )}
      <span className="apagado pequeno">
        Página {atual} de {total}
      </span>
      {atual < total ? (
        <Link to={endereco(atual + 1)} className="botao secundario">
          Próxima <Icone nome="direita" tamanho={18} />
        </Link>
      ) : (
        <span />
      )}
    </nav>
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
