import { Link, useParams } from 'react-router';
import { NOME_DIA, rotuloHorario, type RespostaNotas, type RespostaTurma } from 'compartilhado';
import { useDados } from '../dados';
import { Icone } from '../componentes/Icone';
import { ErroCarregar, Esqueleto, EtiquetaArea, Migalhas, MostrarSecao, dataCurta, dataHora } from '../componentes/Partes';
import { Simulacao } from '../componentes/Simulacao';

export function TurmaPagina() {
  const { id = '' } = useParams();
  const { dados, erro, recarregar } = useDados<RespostaTurma>(`/turmas/${encodeURIComponent(id)}`);
  const notas = useDados<RespostaNotas>('/notas');
  const daTurma = notas.dados?.turmas.find((t) => t.turmaId === id);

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

      <div className="colunas">
        <div className="principal">
          <section aria-labelledby="titulo-topicos">
            <div className="secao-titulo">
              <h2 id="titulo-topicos">Aulas</h2>
            </div>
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
        </div>

        <aside className="lateral">
          <section className="cartao" aria-labelledby="titulo-notas">
            <div className="cartao-titulo">
              <h2 id="titulo-notas" style={{ fontSize: 15 }}>
                Notas
              </h2>
              {daTurma?.faltas.ok && <span className="apagado pequeno">{daTurma.faltas.dados} faltas</span>}
            </div>
            {!daTurma ? (
              <Esqueleto linhas={2} />
            ) : !daTurma.notas.ok ? (
              <p className="aviso">{daTurma.notas.erro}</p>
            ) : (
              <Simulacao grupos={daTurma.notas.dados} colunas={2} />
            )}
          </section>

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

          <section className="cartao compacto" aria-labelledby="titulo-tarefas">
            <h2 id="titulo-tarefas" style={{ fontSize: 15, padding: '10px 12px 4px' }}>
              Tarefas
            </h2>
            <MostrarSecao secao={dados?.tarefas}>
              {(lista) =>
                lista.length === 0 ? (
                  <p className="vazio">Nenhuma tarefa.</p>
                ) : (
                  <ul className="lista">
                    {lista.map((t) => (
                      <li key={t.id ?? t.titulo} className="item">
                        <Icone nome="tarefa" tamanho={18} />
                        <span className="item-corpo">
                          <span className="item-titulo" style={{ display: 'block' }}>
                            {t.titulo}
                          </span>
                          <span className="item-sub">até {dataHora(t.fim)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )
              }
            </MostrarSecao>
          </section>
        </aside>
      </div>
    </main>
  );
}
