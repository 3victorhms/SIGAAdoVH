import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { formatarNome, type ForumDoCurso, type RespostaPublicada, type TopicoAberto, type TopicoCriado } from 'compartilhado';
import { api, ErroDaApi } from '../api';
import { carregar, useDados } from '../dados';
import { useSessao } from '../sessao';
import { Atualizado, ErroCarregar, Esqueleto, Migalhas, Voltar, dataHora } from '../componentes/Partes';
import { Icone } from '../componentes/Icone';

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
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso;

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
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
          <Link to="/forum/novo" className="botao">
            <Icone nome="editar" tamanho={18} /> Novo tópico
          </Link>
          <Atualizado em={atualizadoEm} carregando={carregando} />
        </div>
      </div>

      {aviso && (
        <p className="aviso" role="status" style={{ marginBottom: 16 }}>
          {aviso}
        </p>
      )}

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
      {dados && <Responder id={id} lista={lista} busca={busca} />}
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

// ------------------------------------------------------------------ publicar

const RASCUNHO = 'sigaadovh:rascunho-forum:';
function lerRascunho(chave: string): string {
  try {
    return sessionStorage.getItem(RASCUNHO + chave) ?? '';
  } catch {
    return '';
  }
}
function guardarRascunho(chave: string, texto: string) {
  try {
    if (texto) sessionStorage.setItem(RASCUNHO + chave, texto);
    else sessionStorage.removeItem(RASCUNHO + chave);
  } catch {
    // Sem armazenamento: o rascunho só não sobrevive a recarregar a página.
  }
}

/**
 * Publicar em duas etapas: escrever e, antes de enviar, ver como vai aparecer para o curso todo.
 * Só o botão "Publicar no fórum" da revisão envia; ele fica desligado enquanto envia (sem envio duplo).
 */
function Revisao({
  titulo,
  texto,
  enviando,
  erro,
  aoPublicar,
  aoEditar
}: {
  titulo?: string;
  texto: string;
  enviando: boolean;
  erro: string | null;
  aoPublicar: () => void;
  aoEditar: () => void;
}) {
  const { aluno } = useSessao();
  return (
    <section className="cartao" aria-labelledby="titulo-revisao">
      <h2 id="titulo-revisao" style={{ fontSize: 16, marginBottom: 4 }}>
        Confira antes de publicar
      </h2>
      <p className="apagado pequeno" style={{ marginBottom: 12 }}>
        Vai aparecer assim no fórum do curso, com o seu nome, para todos os alunos do curso e a coordenação. Depois de publicado, só dá para remover pelo SIGAA.
      </p>
      <article className="cartao" style={{ background: 'var(--superficie-2)', marginBottom: 12 }}>
        {titulo && <p style={{ fontWeight: 700, fontSize: 17, marginBottom: 6 }}>{titulo}</p>}
        <p className="pequeno" style={{ fontWeight: 600, marginBottom: 6 }}>
          {aluno ? formatarNome(aluno.nome) : 'Você'}
        </p>
        <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.5 }}>{texto}</p>
      </article>
      {erro && (
        <p className="aviso erro" role="alert" style={{ marginBottom: 12 }}>
          {erro}
        </p>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="botao" onClick={aoPublicar} disabled={enviando}>
          {enviando ? 'Publicando…' : 'Publicar no fórum'}
        </button>
        <button type="button" className="botao secundario" onClick={aoEditar} disabled={enviando}>
          Voltar a editar
        </button>
      </div>
    </section>
  );
}

function mensagemDeErro(e: unknown): string {
  return e instanceof ErroDaApi ? e.message : 'Não deu para publicar. Nada foi enviado; tente de novo.';
}

function Contador({ atual, maximo }: { atual: number; maximo: number }) {
  return (
    <span className="apagado pequeno" aria-live="polite">
      {atual > maximo * 0.9 ? `${atual} de ${maximo} caracteres` : ''}
    </span>
  );
}

function Responder({ id, lista, busca }: { id: string; lista: number; busca: string }) {
  const navegar = useNavigate();
  const [texto, setTexto] = useState(() => lerRascunho(id));
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  function escrever(t: string) {
    setTexto(t);
    guardarRascunho(id, t);
    setAviso(null);
  }

  async function publicar() {
    setEnviando(true);
    setErro(null);
    try {
      const r = await api<RespostaPublicada>(`/forum/${id}/respostas${consulta({ lista, busca })}`, { metodo: 'POST', corpo: { texto: texto.trim() } });
      escrever('');
      setRevisando(false);
      setAviso(
        r.conferido ? 'Resposta publicada.' : 'O SIGAA aceitou a resposta, mas ela não apareceu no fim do tópico. Confira no SIGAA antes de enviar de novo.'
      );
      const destino = `/forum/${id}${consulta({ pagina: r.topico.paginas, lista, busca })}`;
      await carregar(destino);
      navegar(destino, { replace: true });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div style={{ marginTop: 20 }}>
      {aviso && (
        <p className="aviso" role="status" style={{ marginBottom: 12 }}>
          {aviso}
        </p>
      )}
      {revisando ? (
        <Revisao texto={texto.trim()} enviando={enviando} erro={erro} aoPublicar={publicar} aoEditar={() => setRevisando(false)} />
      ) : (
        <Formulario
          aoEnviar={() => {
            setErro(null);
            setRevisando(true);
          }}
          pronto={texto.trim().length > 0}
        >
          <label htmlFor="resposta-forum" style={{ display: 'block', fontWeight: 600, marginBottom: 8 }}>
            Responder
          </label>
          <textarea id="resposta-forum" className="campo-texto" rows={4} maxLength={5000} value={texto} onChange={(e) => escrever(e.target.value)} />
          <Contador atual={texto.length} maximo={5000} />
        </Formulario>
      )}
    </div>
  );
}

function Formulario({ children, aoEnviar, pronto }: { children: ReactNode; aoEnviar: () => void; pronto: boolean }) {
  return (
    <form
      className="cartao"
      onSubmit={(e) => {
        e.preventDefault();
        if (pronto) aoEnviar();
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
    >
      {children}
      <div>
        <button type="submit" className="botao" disabled={!pronto} style={{ marginTop: 6 }}>
          Revisar antes de publicar
        </button>
      </div>
    </form>
  );
}

/** Tela de novo tópico: título e conteúdo, com a mesma revisão antes de publicar. */
export function NovoTopico() {
  const navegar = useNavigate();
  const [titulo, setTitulo] = useState(() => lerRascunho('novo-titulo'));
  const [texto, setTexto] = useState(() => lerRascunho('novo'));
  const [revisando, setRevisando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function publicar() {
    setEnviando(true);
    setErro(null);
    try {
      const r = await api<TopicoCriado>('/forum', { metodo: 'POST', corpo: { titulo: titulo.trim(), texto: texto.trim() } });
      guardarRascunho('novo-titulo', '');
      guardarRascunho('novo', '');
      await carregar('/forum');
      navegar('/forum', {
        replace: true,
        state: {
          aviso: r.conferido ? 'Tópico publicado.' : 'O SIGAA aceitou o tópico, mas ele ainda não apareceu na lista. Confira no SIGAA antes de enviar de novo.'
        }
      });
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Fórum do curso', '/forum'],
          ['Novo tópico', null]
        ]}
      />
      <Voltar para="/forum" rotulo="Fórum do curso" soCelular />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Novo tópico</h1>
          <p className="subtitulo">No fórum do curso: todos os alunos do curso e a coordenação veem.</p>
        </div>
      </div>
      {revisando ? (
        <Revisao titulo={titulo.trim()} texto={texto.trim()} enviando={enviando} erro={erro} aoPublicar={publicar} aoEditar={() => setRevisando(false)} />
      ) : (
        <Formulario
          aoEnviar={() => {
            setErro(null);
            setRevisando(true);
          }}
          pronto={titulo.trim().length >= 3 && texto.trim().length > 0}
        >
          <label htmlFor="titulo-topico" style={{ fontWeight: 600 }}>
            Título
          </label>
          <input
            id="titulo-topico"
            className="campo-texto"
            maxLength={150}
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value);
              guardarRascunho('novo-titulo', e.target.value);
            }}
          />
          <label htmlFor="conteudo-topico" style={{ fontWeight: 600, marginTop: 8 }}>
            Conteúdo
          </label>
          <textarea
            id="conteudo-topico"
            className="campo-texto"
            rows={6}
            maxLength={5000}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              guardarRascunho('novo', e.target.value);
            }}
          />
          <Contador atual={texto.length} maximo={5000} />
        </Formulario>
      )}
    </main>
  );
}

/** "FÓRUM DO CURSO DE TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS" → "Técnico de nível médio em desenvolvimento de sistemas". */
function nomeDoCurso(titulo: string): string {
  const resto = titulo.replace(/^\s*F[ÓO]RUM DO CURSO( DE)?\s*/i, '').trim();
  if (!resto) return 'Todos os alunos do curso e a coordenação leem e escrevem aqui.';
  return resto.charAt(0).toUpperCase() + resto.slice(1).toLowerCase();
}
