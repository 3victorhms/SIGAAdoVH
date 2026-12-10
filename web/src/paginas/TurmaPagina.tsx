import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  NOME_DIA,
  entradaDoBimestre,
  formatarNota,
  rotuloHorario,
  separarNotas,
  simular,
  situacaoAgora,
  tirarZero,
  type Frequencia,
  type Participantes,
  type PlanoDeCurso,
  type RespostaInicio,
  type RespostaNotas,
  type RespostaTurma,
  type Tarefa
} from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { aplicarAjustes, useAjustes } from '../ajustes';
import { AjustarHorario } from '../componentes/AjustarHorario';
import { Icone } from '../componentes/Icone';
import { ErroCarregar, Esqueleto, EtiquetaArea, Migalhas, MostrarSecao, dataCurta, dataHora, grupoDaTurma, Voltar } from '../componentes/Partes';
import { Simulacao } from '../componentes/Simulacao';
import { baixarArquivos } from '../baixar';
import { GraficoNotas } from '../componentes/GraficoNotas';
import { LinkSala } from './Mapa';

type Aba = 'geral' | 'aulas' | 'desempenho' | 'atividades' | 'turma' | 'sobre';

export function TurmaPagina() {
  const { id = '' } = useParams();
  const [busca, setBusca] = useSearchParams();
  const { dados, erro, recarregar } = useDados<RespostaTurma>(`/turmas/${encodeURIComponent(id)}`);

  if (erro && !dados) {
    return (
      <main className="pagina">
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
        <Link to="/">Voltar para o início</Link>
      </main>
    );
  }

  const inicio = useDados<RespostaInicio>('/inicio');
  const ajustes = useAjustes();
  const [ajustando, setAjustando] = useState(false);
  const turmaOficial = dados?.turma;
  const turma = turmaOficial ? aplicarAjustes([turmaOficial], ajustes, inicio.dados?.horarios)[0] : undefined;
  const topicos = dados?.topicos.ok ? dados.topicos.dados : null;
  const tarefas = dados?.tarefas.ok ? dados.tarefas.dados : null;

  // Abas sem conteúdo não aparecem (o SIGAA mostra páginas vazias como "Nenhuma enquete encontrada").
  const abas: [Aba, string, number | null][] = [
    ['geral', 'Visão geral', null],
    ...(topicos && topicos.length === 0 ? [] : ([['aulas', 'Aulas e materiais', topicos?.length ?? null]] as [Aba, string, number | null][])),
    ['desempenho', 'Desempenho', null],
    ...(tarefas && tarefas.length === 0
      ? []
      : ([['atividades', 'Atividades', tarefas ? pendentes(tarefas).length || null : null]] as [Aba, string, number | null][])),
    ['turma', 'Turma', null],
    ['sobre', 'Sobre a disciplina', null]
  ];
  const pedida = busca.get('aba') as Aba | null;
  const aba: Aba = abas.some(([a]) => a === pedida) ? pedida! : 'geral';
  const abrir = (a: Aba) => setBusca(a === 'geral' ? {} : { aba: a }, { replace: true });

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          [turma?.nome ?? 'Turma', null]
        ]}
      />
      <Voltar soCelular />

      <section className={`cartao cabecalho-turma${aba === 'geral' ? '' : ' compacto'}`}>
        {!turma ? (
          <Esqueleto linhas={2} altura={24} />
        ) : (
          <>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <EtiquetaArea area={turma.area} />
              <span className="etiqueta">
                {turma.codigo}
                {grupoDaTurma(turma) ? ` · ${grupoDaTurma(turma)}` : ''} · {turma.periodo}
              </span>
            </div>
            <h1 className="titulo" style={{ fontSize: 28 }}>
              {turma.nome}
            </h1>
            <p className="subtitulo">
              {turma.faixas.length
                ? turma.faixas.map((f, i) => (
                    <span key={i}>
                      {i > 0 && ' · '}
                      {NOME_DIA[f.dia]}, {rotuloHorario(f)}
                      {f.sala && (
                        <>
                          {' · '}
                          <LinkSala sala={f.sala} aula={turma.nome} />
                        </>
                      )}
                    </span>
                  ))
                : turma.horarioOriginal || 'Sem horário no SIGAA'}
              {turma.fonteHorario === 'manual' && (
                <span className="etiqueta azul" style={{ marginLeft: 8 }}>
                  ajustado por você
                </span>
              )}
              {inicio.dados?.aluno.vinculoAtivo !== false && (
                <button type="button" className="link-botao nao-imprimir" onClick={() => setAjustando(true)} style={{ marginLeft: 10 }}>
                  <Icone nome="editar" tamanho={14} /> {turma.fonteHorario === 'manual' ? 'Alterar' : 'Ajustar horário'}
                </button>
              )}
            </p>
            {turma.ajusteDesatualizado && (
              <p className="aviso" style={{ marginTop: 8 }}>
                O horário oficial desta turma mudou depois do seu ajuste. Confira e, se for o caso, volte ao oficial.
              </p>
            )}
            {ajustando && turmaOficial && (
              <AjustarHorario
                turma={turma}
                original={turmaOficial.faixas}
                horarios={inicio.dados?.horarios ?? {}}
                grade={inicio.dados?.grade ?? null}
                aoFechar={() => setAjustando(false)}
              />
            )}
          </>
        )}
      </section>

      <nav className="abas-turma" aria-label="Seções da turma">
        {abas.map(([chave, rotulo, numero]) => (
          <button key={chave} type="button" className="chip" aria-pressed={aba === chave} onClick={() => abrir(chave)}>
            {rotulo}
            {numero ? <span className="contador">{numero}</span> : null}
          </button>
        ))}
      </nav>

      {aba === 'geral' && <AbaGeral id={id} dados={dados} abrir={abrir} />}
      {aba === 'aulas' && <AbaAulas id={id} dados={dados} />}
      {aba === 'desempenho' && <AbaDesempenho id={id} />}
      {aba === 'atividades' && <MostrarSecao secao={dados?.tarefas}>{(lista) => <AbaAtividades lista={lista} />}</MostrarSecao>}
      {aba === 'turma' && <AbaParticipantes id={id} />}
      {aba === 'sobre' && <AbaSobre id={id} cargaHoraria={turma?.cargaHoraria ?? null} codigo={turma?.codigo ?? ''} />}
    </main>
  );
}

function pendentes(lista: Tarefa[], agora = Date.now()): Tarefa[] {
  return lista.filter((t) => t.enviada !== true && !t.corrigida && new Date(t.fim).getTime() > agora && new Date(t.inicio).getTime() <= agora);
}

function Titulo({ texto, acao }: { texto: string; acao?: React.ReactNode }) {
  return (
    <div className="cartao-titulo">
      <h2>{texto}</h2>
      {acao}
    </div>
  );
}

function LinkAba({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <button type="button" className="link-botao" onClick={onClick}>
      {texto} <Icone nome="direita" tamanho={15} espessura={2} />
    </button>
  );
}

// ---------------------------------------------------------------- Visão geral

function AbaGeral({ id, dados, abrir }: { id: string; dados?: RespostaTurma; abrir: (a: Aba) => void }) {
  const agora = useAgora();
  const notas = useDados<RespostaNotas>('/notas');
  const turma = dados?.turma;
  const proxima = turma ? situacaoAgora([turma], agora) : null;
  const tarefas = dados?.tarefas.ok ? dados.tarefas.dados : [];
  const abertas = pendentes(tarefas, agora.getTime());
  const ultimaEnviada = [...tarefas].filter((t) => t.enviada || t.corrigida).sort((a, b) => b.fim.localeCompare(a.fim))[0];
  const topicos = dados?.topicos.ok ? [...dados.topicos.dados].sort((a, b) => b.inicio.localeCompare(a.inicio)) : [];
  const ultimaAula = topicos.find((t) => new Date(t.inicio) <= agora) ?? topicos[0];

  const daTurma = notas.dados?.turmas.find((t) => t.turmaId === id);
  const grupos = daTurma?.notas.ok ? daTurma.notas.dados : null;
  const entradas = grupos ? separarNotas(grupos).bimestres.map(entradaDoBimestre) : null;
  const s = entradas ? simular(entradas) : null;

  return (
    <div className="colunas">
      <div className="principal">
        {proxima && (proxima.agora || proxima.proxima) && (
          <section className="agora" aria-label="Próxima aula">
            <div className="bloco">
              <p className="rotulo">{proxima.agora ? 'Agora' : 'Próxima aula'}</p>
              <p style={{ marginTop: 6, fontSize: 24, fontWeight: 700 }}>
                {proxima.agora
                  ? `Até ${tirarZero(proxima.agora.aula.faixa.fim ?? '')}`
                  : `${proxima.proxima!.emDias === 0 ? 'Hoje' : proxima.proxima!.emDias === 1 ? 'Amanhã' : NOME_DIA[proxima.proxima!.aula.faixa.dia]}, ${tirarZero(proxima.proxima!.aula.faixa.inicio ?? '')}`}
              </p>
              {ultimaAula && <p style={{ marginTop: 4, color: 'var(--texto-suave)' }}>Último tópico publicado: {ultimaAula.titulo}</p>}
            </div>
          </section>
        )}

        <section className="cartao">
          <Titulo texto="Prazos desta turma" acao={tarefas.length > 0 && <LinkAba texto="Ver atividades" onClick={() => abrir('atividades')} />} />
          {!dados ? (
            <Esqueleto linhas={2} />
          ) : abertas.length === 0 ? (
            <div className="item" style={{ background: 'var(--superficie-2)' }}>
              <span className="item-icone" style={{ background: 'var(--verde-fundo)', color: 'var(--verde)' }}>
                <Icone nome="tarefa" tamanho={18} />
              </span>
              <span className="item-corpo">
                <span className="item-titulo" style={{ display: 'block' }}>
                  Nada pendente
                </span>
                {ultimaEnviada && <span className="item-sub">Última entrega: {ultimaEnviada.titulo}</span>}
              </span>
            </div>
          ) : (
            <ul className="lista">
              {abertas.map((t) => (
                <li key={t.id ?? t.titulo} className="item" style={{ background: 'var(--superficie-2)', marginBottom: 6 }}>
                  <span className="item-icone" style={{ background: 'var(--laranja-fundo)', color: 'var(--laranja-texto)' }}>
                    <Icone nome="tarefa" tamanho={18} />
                  </span>
                  <span className="item-corpo">
                    <span className="item-titulo" style={{ display: 'block' }}>
                      {t.titulo}
                    </span>
                    <span className="item-sub">Até {dataHora(t.fim)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cartao">
          <Titulo texto="Notícias" />
          <MostrarSecao secao={dados?.noticias}>
            {(lista) =>
              lista.length === 0 ? (
                <p className="apagado">Nenhuma notícia.</p>
              ) : (
                <ul className="lista">
                  {lista.map((n, i) => (
                    <li key={n.id} className="item" style={i === 0 ? { background: 'var(--superficie-2)' } : undefined}>
                      <Icone nome="aviso" tamanho={18} />
                      <span className="item-corpo">
                        {i === 0 && (
                          <span className="pequeno" style={{ display: 'block', fontWeight: 700, color: 'var(--azul-claro)' }}>
                            Mais recente
                          </span>
                        )}
                        <span className="item-titulo">{n.titulo}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )
            }
          </MostrarSecao>
        </section>
      </div>

      <aside className="lateral">
        <section className="cartao">
          <Titulo texto="Desempenho" acao={<LinkAba texto="Detalhes" onClick={() => abrir('desempenho')} />} />
          {!s || !entradas ? (
            daTurma && !daTurma.notas.ok ? (
              <p className="aviso">{daTurma.notas.erro}</p>
            ) : (
              <Esqueleto linhas={2} />
            )
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 34, fontWeight: 700 }}>{formatarNota(s.garantidos)}</span>
                <span className="apagado">de 100 pontos</span>
                <span className={`etiqueta ${s.situacao === 'aprovado' ? 'verde' : 'laranja'}`} style={{ marginLeft: 'auto' }}>
                  {s.situacao === 'aprovado' ? 'Aprovado' : 'Ainda não passou'}
                </span>
              </div>
              <div className="mini-bimestres">
                {entradas.map((e, i) => (
                  <div key={i}>
                    <div className="apagado" style={{ fontSize: 11 }}>
                      {i + 1}º
                    </div>
                    <strong>
                      {typeof e === 'number' ? (
                        formatarNota(e)
                      ) : e ? (
                        <>
                          {formatarNota(e.obtido)}
                          <span
                            className="apagado"
                            style={{ fontSize: 11, fontWeight: 400 }}
                            title="Pontos tirados de quantos já foram lançados (bimestre em andamento)"
                          >
                            /{formatarNota(e.lancado)}
                          </span>
                        </>
                      ) : (
                        <span className="apagado" title="Ainda sem nota">
                          —
                        </span>
                      )}
                    </strong>
                  </div>
                ))}
              </div>
              {daTurma?.faltas.ok && (
                <p className="apagado pequeno" style={{ marginTop: 10 }}>
                  {daTurma.faltas.dados} faltas nesta disciplina
                </p>
              )}
            </>
          )}
        </section>
        {ultimaAula && (
          <section className="cartao">
            <Titulo texto="Última aula" acao={<LinkAba texto="Todas as aulas" onClick={() => abrir('aulas')} />} />
            <p className="apagado pequeno">{dataCurta(ultimaAula.inicio)}</p>
            <p style={{ marginTop: 4, fontWeight: 600 }}>{ultimaAula.titulo}</p>
            {ultimaAula.anexos.length > 0 && (
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                {ultimaAula.anexos.map((a, i) =>
                  a.tipo === 'arquivo' && a.id ? (
                    <BotaoArquivo key={i} turmaId={id} id={a.id} titulo={a.titulo} />
                  ) : (
                    <span key={i} className="etiqueta" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Icone nome={a.tipo === 'tarefa' ? 'tarefa' : 'arquivo'} tamanho={12} />
                      {a.titulo || a.tipo}
                    </span>
                  )
                )}
              </span>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- Aulas e materiais

function AbaAulas({ id, dados }: { id: string; dados?: RespostaTurma }) {
  const [busca] = useSearchParams();
  const [termo, setTermo] = useState(() => busca.get('q') ?? '');
  const [escolhendo, setEscolhendo] = useState(false);
  return (
    <section className="cartao">
      <MostrarSecao secao={dados?.topicos}>
        {(lista) => {
          const t = termo.trim().toLocaleLowerCase('pt-BR');
          const filtrados = [...lista]
            .sort((a, b) => b.inicio.localeCompare(a.inicio))
            .filter((x) => !t || [x.titulo, x.texto, ...x.anexos.map((a) => a.titulo)].join(' ').toLocaleLowerCase('pt-BR').includes(t));
          const arquivos = lista.reduce((n, x) => n + x.anexos.filter((a) => a.tipo === 'arquivo').length, 0);
          const baixaveis = [...lista]
            .sort((a, b) => b.inicio.localeCompare(a.inicio))
            .flatMap((x) => x.anexos.filter((a) => a.tipo === 'arquivo' && a.id).map((a) => ({ ...a, id: a.id!, aula: x })));
          if (escolhendo) return <EscolherArquivos turmaId={id} arquivos={baixaveis} aoFechar={() => setEscolhendo(false)} />;
          return (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
                <label className="campo-busca">
                  <span className="so-leitor">Buscar nas aulas</span>
                  <input type="search" placeholder="Buscar nas aulas e arquivos" value={termo} onChange={(e) => setTermo(e.target.value)} />
                </label>
                <span className="apagado pequeno">
                  {lista.length} aulas · {arquivos} arquivos
                </span>
                {baixaveis.length > 1 && (
                  <button type="button" className="botao secundario" onClick={() => setEscolhendo(true)}>
                    <Icone nome="baixar" tamanho={18} /> Baixar materiais
                  </button>
                )}
              </div>
              {filtrados.length === 0 ? (
                <p className="vazio">Nada encontrado.</p>
              ) : (
                <ol className="lista">
                  {filtrados.map((x) => (
                    <li key={x.id} className="item" style={{ borderTop: '1px solid var(--borda)', borderRadius: 0 }}>
                      <span style={{ width: 44, flex: 'none', textAlign: 'center' }}>
                        <span style={{ display: 'block', fontSize: 20, fontWeight: 700, lineHeight: 1 }}>{new Date(x.inicio).getDate()}</span>
                        <span className="apagado pequeno">{new Date(x.inicio).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
                      </span>
                      <span className="item-corpo">
                        <span className="item-titulo" style={{ display: 'block' }}>
                          {x.titulo}
                        </span>
                        {x.texto && (
                          <span className="item-sub" style={{ display: 'block', whiteSpace: 'pre-line' }}>
                            {x.texto.length > 280 ? x.texto.slice(0, 280) + '…' : x.texto}
                          </span>
                        )}
                        {x.anexos.length > 0 && (
                          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                            {x.anexos.map((a, i) =>
                              a.tipo === 'arquivo' && a.id ? (
                                <BotaoArquivo key={i} turmaId={id} id={a.id} titulo={a.titulo} />
                              ) : (
                                <span key={i} className="etiqueta" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <Icone nome={a.tipo === 'tarefa' ? 'tarefa' : 'arquivo'} tamanho={12} />
                                  {a.titulo || a.tipo}
                                </span>
                              )
                            )}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          );
        }}
      </MostrarSecao>
    </section>
  );
}

/** Um arquivo da aula: toque para baixar. */
function BotaoArquivo({ turmaId, id, titulo }: { turmaId: string; id: string; titulo: string }) {
  const [estado, setEstado] = useState<'parado' | 'pedindo' | 'erro'>('parado');
  async function baixar() {
    setEstado('pedindo');
    try {
      await baixarArquivos(turmaId, [id]);
      setTimeout(() => setEstado('parado'), 3000);
    } catch {
      setEstado('erro');
    }
  }
  return (
    <button type="button" className="etiqueta arquivo-baixar" onClick={baixar} disabled={estado === 'pedindo'} title="Baixar">
      <Icone nome={estado === 'pedindo' ? 'atualizar' : 'baixar'} tamanho={12} espessura={2} />
      {titulo || 'Arquivo'}
      {estado === 'erro' && <span style={{ color: 'var(--vermelho-texto)' }}> · não baixou, toque de novo</span>}
    </button>
  );
}

/** Marcar vários arquivos da turma e baixar num .zip. */
function EscolherArquivos({
  turmaId,
  arquivos,
  aoFechar
}: {
  turmaId: string;
  arquivos: { id: string; titulo: string; aula: { titulo: string; inicio: string } }[];
  aoFechar: () => void;
}) {
  const [marcados, setMarcados] = useState(() => new Set(arquivos.map((a) => a.id)));
  const [estado, setEstado] = useState<'parado' | 'pedindo' | 'baixando' | 'erro'>('parado');
  const [erro, setErro] = useState('');
  const todos = marcados.size === arquivos.length;
  const alternar = (id: string) => {
    const novo = new Set(marcados);
    if (novo.has(id)) novo.delete(id);
    else novo.add(id);
    setMarcados(novo);
  };
  async function baixar() {
    setEstado('pedindo');
    try {
      await baixarArquivos(
        turmaId,
        arquivos.filter((a) => marcados.has(a.id)).map((a) => a.id)
      );
      setEstado('baixando');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para baixar agora.');
      setEstado('erro');
    }
  }
  const qtd = marcados.size;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <button type="button" className="link-botao" onClick={aoFechar} style={{ minHeight: 44 }}>
          <Icone nome="esquerda" /> Voltar às aulas
        </button>
        <button
          type="button"
          className="link-botao"
          onClick={() => setMarcados(todos ? new Set() : new Set(arquivos.map((a) => a.id)))}
          style={{ minHeight: 44 }}
        >
          {todos ? 'Desmarcar todos' : 'Marcar todos'}
        </button>
      </div>
      <p className="apagado pequeno" style={{ marginBottom: 8 }}>
        {qtd} de {arquivos.length} selecionados
      </p>
      <ul className="lista lista-escolha">
        {arquivos.map((a) => (
          <li key={a.id}>
            <label className="item clicavel">
              <input type="checkbox" checked={marcados.has(a.id)} onChange={() => alternar(a.id)} />
              <span className="item-corpo">
                <span className="item-titulo" style={{ display: 'block' }}>
                  {a.titulo || 'Arquivo'}
                </span>
                <span className="item-sub">
                  Aula de {dataCurta(a.aula.inicio)} · {a.aula.titulo}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="barra-acao">
        {estado === 'baixando' ? (
          <p role="status" style={{ margin: 0 }}>
            O download começou: o SIGAA entrega um arquivo de cada vez, então pode demorar um pouco. Pode sair desta tela.
          </p>
        ) : (
          <>
            {estado === 'erro' && (
              <p className="aviso erro" role="alert" style={{ marginBottom: 8 }}>
                {erro}
              </p>
            )}
            <button type="button" className="botao" style={{ width: '100%' }} disabled={qtd === 0 || estado === 'pedindo'} onClick={baixar}>
              <Icone nome="baixar" tamanho={18} />
              {estado === 'pedindo' ? 'Preparando…' : qtd === 0 ? 'Escolha os arquivos' : qtd === 1 ? 'Baixar 1 arquivo' : `Baixar ${qtd} arquivos (.zip)`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Desempenho

function AbaDesempenho({ id }: { id: string }) {
  const notas = useDados<RespostaNotas>('/notas');
  const freq = useDados<Frequencia>(`/turmas/${encodeURIComponent(id)}/frequencia`);
  const daTurma = notas.dados?.turmas.find((t) => t.turmaId === id);
  return (
    <div className="colunas">
      <section className="principal cartao" aria-label="Notas">
        <Titulo texto="Notas" />
        {notas.erro && !notas.dados ? (
          <ErroCarregar erro={notas.erro} tentarDeNovo={notas.recarregar} />
        ) : !daTurma ? (
          <Esqueleto linhas={3} altura={28} />
        ) : !daTurma.notas.ok ? (
          <p className="aviso">{daTurma.notas.erro}</p>
        ) : (
          <>
            <GraficoNotas grupos={daTurma.notas.dados} />
            <Simulacao grupos={daTurma.notas.dados} detalhes />
          </>
        )}
      </section>
      <aside className="lateral">
        <section className="cartao" aria-label="Frequência">
          <Titulo texto="Frequência" acao={freq.dados && <span className="apagado pequeno">{freq.dados.totalFaltas} faltas</span>} />
          {freq.erro && !freq.dados ? (
            <ErroCarregar erro={freq.erro} tentarDeNovo={freq.recarregar} />
          ) : !freq.dados ? (
            <Esqueleto linhas={3} />
          ) : (
            <MapaFrequencia f={freq.dados} />
          )}
        </section>
      </aside>
    </div>
  );
}

function MapaFrequencia({ f }: { f: Frequencia }) {
  const registradas = f.dias.filter((d) => d.faltas !== null);
  const comFalta = registradas.filter((d) => (d.faltas ?? 0) > 0).length;
  const extras = f.estatisticas.filter((e) => !/total de faltas/i.test(e.rotulo));
  return (
    <>
      <div className="mapa-frequencia" role="list" aria-label="Cada quadrado é uma aula">
        {f.dias.map((d) => {
          const rotulo = `${new Date(d.data).toLocaleDateString('pt-BR')}: ${d.faltas === null ? 'não registrada' : d.faltas === 0 ? 'presente' : `${d.faltas} falta(s)`}`;
          return <span key={d.data} role="listitem" title={rotulo} aria-label={rotulo} className={d.faltas === null ? 'nr' : d.faltas === 0 ? 'p' : 'f'} />;
        })}
      </div>
      <div className="legenda" style={{ marginTop: 10 }}>
        <span>
          <span className="ponto mapa-p" />
          Presente ({registradas.length - comFalta})
        </span>
        <span>
          <span className="ponto mapa-f" />
          Falta ({comFalta})
        </span>
        <span>
          <span className="ponto mapa-nr" />
          Não registrada ({f.dias.length - registradas.length})
        </span>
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
    </>
  );
}

// ---------------------------------------------------------------- Atividades

type Filtro = 'todas' | 'pendentes' | 'enviadas' | 'encerradas';

function AbaAtividades({ lista }: { lista: Tarefa[] }) {
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const agora = Date.now();
  const grupo = (t: Tarefa): Exclude<Filtro, 'todas'> =>
    t.enviada || t.corrigida ? 'enviadas' : new Date(t.fim).getTime() > agora ? 'pendentes' : 'encerradas';
  const filtros: [Filtro, string][] = [
    ['todas', 'Todas'],
    ['pendentes', 'Pendentes'],
    ['enviadas', 'Enviadas'],
    ['encerradas', 'Encerradas']
  ];
  const visiveis = [...lista].filter((t) => filtro === 'todas' || grupo(t) === filtro).sort((a, b) => b.fim.localeCompare(a.fim));
  return (
    <section className="cartao">
      <div className="segmentos" role="group" aria-label="Filtrar atividades">
        {filtros.map(([k, nome]) => (
          <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>
            {nome} · {k === 'todas' ? lista.length : lista.filter((t) => grupo(t) === k).length}
          </button>
        ))}
      </div>
      {visiveis.length === 0 ? (
        <p className="vazio">Nenhuma atividade aqui.</p>
      ) : (
        <ul className="lista" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {visiveis.map((t) => {
            const g = grupo(t);
            const [sit, classe] = t.corrigida
              ? ['Corrigida', 'verde']
              : g === 'enviadas'
                ? ['Enviada', 'azul']
                : g === 'pendentes'
                  ? ['Pendente', 'laranja']
                  : t.enviada === false
                    ? ['Não entregue · prazo encerrado', 'vermelho']
                    : ['Prazo encerrado', ''];
            return (
              <li key={t.id ?? t.titulo} className="item" style={{ background: 'var(--superficie-2)' }}>
                <span className="item-icone" style={{ background: 'var(--azul-fundo)', color: 'var(--azul-claro)' }}>
                  <Icone nome="tarefa" tamanho={18} />
                </span>
                <span className="item-corpo">
                  <span style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                    <strong>{t.titulo}</strong>
                    <span style={{ display: 'flex', gap: 6 }}>
                      <span className={`etiqueta ${classe}`}>{sit}</span>
                      {t.valeNota && <span className="etiqueta">Vale nota</span>}
                    </span>
                  </span>
                  {t.descricao && <span style={{ display: 'block', marginTop: 4, color: 'var(--texto-suave)', fontSize: 14 }}>{t.descricao}</span>}
                  <span className="item-sub" style={{ display: 'block', marginTop: 4 }}>
                    {g === 'pendentes' ? `Até ${dataHora(t.fim)}` : `De ${dataHora(t.inicio)} até ${dataHora(t.fim)}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Turma (participantes)

function AbaParticipantes({ id }: { id: string }) {
  const { dados, erro, recarregar } = useDados<Participantes>(`/turmas/${encodeURIComponent(id)}/participantes`);
  if (erro && !dados) return <ErroCarregar erro={erro} tentarDeNovo={recarregar} />;
  if (!dados) return <Esqueleto linhas={6} altura={28} />;
  return (
    <div className="colunas">
      <section className="lateral cartao" aria-labelledby="titulo-docentes" style={{ order: -1 }}>
        <Titulo texto={`Docentes · ${dados.docentes.length}`} />
        {dados.docentes.map((d, i) => (
          <div key={d.email ?? i} className="item" style={{ background: 'var(--superficie-2)', marginBottom: 8, flexDirection: 'column', gap: 2 }}>
            <strong style={{ overflowWrap: 'anywhere' }}>{d.nome || d.email || 'Docente'}</strong>
            {d.email && d.nome && (
              <a href={`mailto:${d.email}`} style={{ overflowWrap: 'anywhere' }}>
                {d.email}
              </a>
            )}
            <span className="apagado pequeno">{[d.formacao, d.departamento].filter(Boolean).join(' · ')}</span>
          </div>
        ))}
      </section>
      <section className="principal cartao" aria-labelledby="titulo-discentes">
        <Titulo texto={`Discentes · ${dados.discentes.length}`} />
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
                </span>
              </li>
            ))}
        </ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- Sobre a disciplina

function AbaSobre({ id, cargaHoraria, codigo }: { id: string; cargaHoraria: number | null; codigo: string }) {
  const { dados, erro, recarregar } = useDados<PlanoDeCurso>(`/turmas/${encodeURIComponent(id)}/plano`);
  const blocos: [string, string | null][] = dados
    ? [
        ['Metodologia', dados.metodologia],
        ['Avaliação', dados.avaliacao],
        ['Horário de atendimento', dados.horarioAtendimento]
      ]
    : [];
  return (
    <div className="colunas">
      <section className="principal cartao" aria-label="Plano de curso">
        <Titulo texto="Plano de curso" />
        {erro && !dados ? (
          <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
        ) : !dados ? (
          <Esqueleto linhas={5} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {blocos
              .filter(([, t]) => t)
              .map(([titulo, texto]) => (
                <div key={titulo}>
                  <h3 className="rotulo-secao">{titulo}</h3>
                  <p style={{ color: 'var(--texto-suave)', whiteSpace: 'pre-line' }}>{texto}</p>
                </div>
              ))}
            {dados.cronograma.length > 0 && (
              <div>
                <h3 className="rotulo-secao">Cronograma</h3>
                <ol className="lista">
                  {dados.cronograma.map((c, i) => (
                    <li key={i} style={{ display: 'flex', gap: 12, padding: '6px 0', borderTop: i ? '1px solid var(--borda)' : undefined }}>
                      <span className="apagado pequeno numeros" style={{ width: 92, flex: 'none' }}>
                        {c.inicio ? dataCurta(c.inicio) : ''}
                        {c.fim ? ` – ${dataCurta(c.fim)}` : ''}
                      </span>
                      <span>{c.descricao}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {dados.referencias.length + dados.complementares.length > 0 && (
              <div>
                <h3 className="rotulo-secao">Referências</h3>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--texto-suave)' }}>
                  {[...dados.referencias, ...dados.complementares].map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
            {blocos.every(([, t]) => !t) && dados.cronograma.length === 0 && dados.referencias.length === 0 && (
              <p className="apagado">O professor ainda não publicou o plano de curso.</p>
            )}
          </div>
        )}
      </section>
      <aside className="lateral cartao">
        <dl className="estatisticas" style={{ marginTop: 0 }}>
          <div>
            <dt>Código</dt>
            <dd>{codigo}</dd>
          </div>
          {cargaHoraria !== null && (
            <div>
              <dt>Carga horária</dt>
              <dd style={{ whiteSpace: 'nowrap' }}>{cargaHoraria} h</dd>
            </div>
          )}
        </dl>
      </aside>
    </div>
  );
}
