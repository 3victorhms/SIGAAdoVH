import { Link, useParams, useSearchParams } from 'react-router';
import { NOME_DIA, rotuloHorario, type Frequencia, type Participantes, type RespostaNotas, type RespostaTurma, type Tarefa } from 'compartilhado';
import { useDados } from '../dados';
import { Icone } from '../componentes/Icone';
import { ErroCarregar, Esqueleto, EtiquetaArea, Migalhas, MostrarSecao, dataCurta, dataHora } from '../componentes/Partes';
import { Simulacao } from '../componentes/Simulacao';

const ABAS = [
  ['aulas', 'Aulas'],
  ['notas', 'Notas'],
  ['frequencia', 'Frequência'],
  ['tarefas', 'Tarefas'],
  ['participantes', 'Participantes']
] as const;
type Aba = (typeof ABAS)[number][0];

export function TurmaPagina() {
  const { id = '' } = useParams();
  const [busca, setBusca] = useSearchParams();
  const aba: Aba = ABAS.find(([a]) => a === busca.get('aba'))?.[0] ?? 'aulas';
  const { dados, erro, recarregar } = useDados<RespostaTurma>(`/turmas/${encodeURIComponent(id)}`);

  if (erro && !dados) {
    return (
      <main className="pagina">
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
        <Link to="/">Voltar para o início</Link>
      </main>
    );
  }

  const turma = dados?.turma;

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          [turma?.nome ?? 'Turma', null]
        ]}
      />
      <Link to="/" className="so-celular" style={{ display: 'inline-flex', alignItems: 'center', gap: 2, minHeight: 44 }}>
        <Icone nome="esquerda" /> Início
      </Link>

      <section className="cartao">
        {!turma ? (
          <Esqueleto linhas={2} altura={24} />
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <EtiquetaArea area={turma.area} />
              <span className="etiqueta">
                {turma.codigo}
                {turma.numeroTurma ? ` · Turma ${turma.numeroTurma}` : ''} · {turma.periodo}
              </span>
            </div>
            <h1 className="titulo" style={{ fontSize: 28 }}>
              {turma.nome}
            </h1>
            <p className="subtitulo">
              {turma.faixas.length
                ? turma.faixas.map((f) => `${NOME_DIA[f.dia]}, ${rotuloHorario(f)}`).join(' · ')
                : turma.horarioOriginal || 'Sem horário no SIGAA'}
            </p>
          </>
        )}
      </section>

      <nav className="abas-turma" aria-label="Seções da turma">
        {ABAS.map(([chave, rotulo]) => (
          <button
            key={chave}
            type="button"
            className="chip"
            aria-pressed={aba === chave}
            onClick={() => setBusca(chave === 'aulas' ? {} : { aba: chave }, { replace: true })}
          >
            {rotulo}
          </button>
        ))}
      </nav>

      {aba === 'aulas' && <AbaAulas dados={dados} />}
      {aba === 'notas' && <AbaNotas id={id} />}
      {aba === 'frequencia' && <AbaFrequencia id={id} />}
      {aba === 'tarefas' && <MostrarSecao secao={dados?.tarefas}>{(lista) => <ListaTarefas lista={lista} />}</MostrarSecao>}
      {aba === 'participantes' && <AbaParticipantes id={id} />}
    </main>
  );
}

function AbaAulas({ dados }: { dados?: RespostaTurma }) {
  return (
    <div className="colunas">
      <section className="principal" aria-label="Aulas">
        <div className="cartao compacto">
          <MostrarSecao secao={dados?.topicos}>
            {(lista) =>
              lista.length === 0 ? (
                <p className="vazio">Nenhuma aula cadastrada.</p>
              ) : (
                <ol className="lista">
                  {lista.map((t) => (
                    <li key={t.id} className="item" style={{ borderBottom: '1px solid var(--borda)', borderRadius: 0 }}>
                      <span className="apagado pequeno numeros" style={{ width: 48, flex: 'none', fontWeight: 600 }}>
                        {dataCurta(t.inicio)}
                      </span>
                      <span className="item-corpo">
                        <span className="item-titulo" style={{ display: 'block' }}>
                          {t.titulo}
                        </span>
                        {t.texto && (
                          <span className="item-sub" style={{ display: 'block', whiteSpace: 'pre-line' }}>
                            {t.texto.length > 280 ? t.texto.slice(0, 280) + '…' : t.texto}
                          </span>
                        )}
                        {t.anexos.length > 0 && (
                          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                            {t.anexos.map((a, i) => (
                              <span key={i} className="etiqueta" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Icone nome={a.tipo === 'tarefa' ? 'tarefa' : 'arquivo'} tamanho={12} />
                                {a.titulo || a.tipo}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              )
            }
          </MostrarSecao>
        </div>
      </section>
      <aside className="lateral">
        <section className="cartao compacto" aria-labelledby="titulo-noticias">
          <h2 id="titulo-noticias" style={{ fontSize: 15, padding: '10px 12px 4px' }}>
            Notícias
          </h2>
          <MostrarSecao secao={dados?.noticias}>
            {(lista) =>
              lista.length === 0 ? (
                <p className="vazio">Nenhuma notícia.</p>
              ) : (
                <ul className="lista">
                  {lista.map((n) => (
                    <li key={n.id} className="item">
                      <Icone nome="aviso" tamanho={18} />
                      <span className="item-corpo item-titulo">{n.titulo}</span>
                    </li>
                  ))}
                </ul>
              )
            }
          </MostrarSecao>
        </section>
      </aside>
    </div>
  );
}

function AbaNotas({ id }: { id: string }) {
  const notas = useDados<RespostaNotas>('/notas');
  const daTurma = notas.dados?.turmas.find((t) => t.turmaId === id);
  return (
    <section className="cartao" aria-label="Notas">
      {notas.erro && !notas.dados ? (
        <ErroCarregar erro={notas.erro} tentarDeNovo={notas.recarregar} />
      ) : !daTurma ? (
        <Esqueleto linhas={3} altura={28} />
      ) : !daTurma.notas.ok ? (
        <p className="aviso">{daTurma.notas.erro}</p>
      ) : (
        <Simulacao grupos={daTurma.notas.dados} detalhes />
      )}
    </section>
  );
}

function AbaFrequencia({ id }: { id: string }) {
  const { dados, erro, recarregar } = useDados<Frequencia>(`/turmas/${encodeURIComponent(id)}/frequencia`);
  if (erro && !dados) return <ErroCarregar erro={erro} tentarDeNovo={recarregar} />;
  if (!dados) return <Esqueleto linhas={6} altura={28} />;

  const registradas = dados.dias.filter((d) => d.faltas !== null);
  const presencas = registradas.filter((d) => d.faltas === 0).length;
  const resumo: [string, number][] = [
    ['Faltas', dados.totalFaltas],
    ['Dias com presença', presencas],
    ['Dias com falta', registradas.length - presencas],
    ['Não registrados', dados.dias.length - registradas.length]
  ];
  const extras = dados.estatisticas.filter((e) => !/total de faltas/i.test(e.rotulo));

  return (
    <div className="colunas">
      <section className="principal cartao compacto" aria-label="Mapa de frequências">
        <table className="tabela">
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col" style={{ textAlign: 'left' }}>
                Situação
              </th>
            </tr>
          </thead>
          <tbody>
            {[...dados.dias].reverse().map((d) => (
              <tr key={d.data}>
                <td className="numeros">{new Date(d.data).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</td>
                <td style={{ textAlign: 'left' }}>
                  {d.faltas === null ? (
                    <span className="etiqueta">Não registrada</span>
                  ) : d.faltas === 0 ? (
                    <span className="etiqueta verde">Presente</span>
                  ) : (
                    <span className="etiqueta vermelho">
                      {d.faltas} {d.faltas === 1 ? 'falta' : 'faltas'}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <aside className="lateral">
        <section className="cartao" aria-label="Resumo da frequência">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            {resumo.map(([rotulo, valor]) => (
              <div key={rotulo} className="bimestre" style={{ textAlign: 'left' }}>
                <div className="apagado pequeno">{rotulo}</div>
                <div className="numeros" style={{ fontSize: 22, fontWeight: 700 }}>
                  {valor}
                </div>
              </div>
            ))}
          </div>
          {extras.length > 0 && (
            <dl className="estatisticas">
              {extras.map((e) => (
                <div key={e.rotulo}>
                  <dt>{e.rotulo}</dt>
                  <dd>{e.valor}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="apagado pequeno" style={{ marginTop: 12 }}>
            O limite de 25% vale para o total de aulas do ano, somando todas as disciplinas. Veja em <Link to="/hoje">Hoje</Link>.
          </p>
        </section>
      </aside>
    </div>
  );
}

function ListaTarefas({ lista }: { lista: Tarefa[] }) {
  if (lista.length === 0) return <p className="cartao vazio">Nenhuma tarefa.</p>;
  const agora = Date.now();
  const ordenadas = [...lista].sort((a, b) => b.fim.localeCompare(a.fim));
  return (
    <ul className="lista" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {ordenadas.map((t) => {
        const aberta = new Date(t.fim).getTime() > agora && new Date(t.inicio).getTime() <= agora;
        return (
          <li key={t.id ?? t.titulo} className="cartao" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 16 }}>{t.titulo}</strong>
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {t.corrigida && <span className="etiqueta verde">Corrigida</span>}
                {t.enviada === true && !t.corrigida && <span className="etiqueta azul">Enviada</span>}
                {t.enviada === false && (
                  <span className={`etiqueta ${aberta ? '' : 'vermelho'}`}>{aberta ? 'Não enviada' : 'Não enviada · prazo encerrado'}</span>
                )}
                {t.valeNota && <span className="etiqueta">Vale nota</span>}
              </span>
            </div>
            {t.descricao && <p style={{ marginTop: 6, color: 'var(--texto-suave)' }}>{t.descricao}</p>}
            <p className="apagado pequeno" style={{ marginTop: 6 }}>
              {aberta ? `Aberta até ${dataHora(t.fim)}` : `De ${dataHora(t.inicio)} até ${dataHora(t.fim)}`}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function AbaParticipantes({ id }: { id: string }) {
  const { dados, erro, recarregar } = useDados<Participantes>(`/turmas/${encodeURIComponent(id)}/participantes`);
  if (erro && !dados) return <ErroCarregar erro={erro} tentarDeNovo={recarregar} />;
  if (!dados) return <Esqueleto linhas={6} altura={28} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section aria-labelledby="titulo-docentes">
        <div className="secao-titulo">
          <h2 id="titulo-docentes">Docentes</h2>
          <span className="apagado pequeno">{dados.docentes.length}</span>
        </div>
        <div className="grade-pessoas">
          {dados.docentes.map((d, i) => (
            <div key={d.email ?? i} className="cartao" style={{ padding: 16 }}>
              <strong style={{ display: 'block' }}>{d.nome || 'Docente'}</strong>
              {d.email && (
                <a href={`mailto:${d.email}`} style={{ display: 'inline-block', marginTop: 4, overflowWrap: 'anywhere' }}>
                  {d.email}
                </a>
              )}
              <p className="apagado pequeno" style={{ marginTop: 6 }}>
                {[d.formacao, d.departamento].filter(Boolean).join(' · ')}
              </p>
            </div>
          ))}
        </div>
      </section>
      <section aria-labelledby="titulo-discentes">
        <div className="secao-titulo">
          <h2 id="titulo-discentes">Discentes</h2>
          <span className="apagado pequeno">{dados.discentes.length}</span>
        </div>
        <div className="cartao compacto">
          <ul className="lista grade-pessoas" style={{ gap: 0 }}>
            {[...dados.discentes]
              .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
              .map((a) => (
                <li key={a.matricula ?? a.nome} className="item">
                  <span className="avatar" style={{ width: 36, height: 36, fontSize: 13 }}>
                    {a.nome
                      .split(' ')
                      .slice(0, 2)
                      .map((p) => p[0])
                      .join('')}
                  </span>
                  <span className="item-corpo">
                    <span className="item-titulo" style={{ display: 'block' }}>
                      {a.nome}
                    </span>
                    {a.matricula && <span className="item-sub">Matrícula {a.matricula}</span>}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
